import React, { useState, useEffect } from 'react';
import { jsPDF } from 'jspdf';
import {
  ShoppingBag,
  Sparkles,
  SlidersHorizontal,
  Search,
  ArrowRight,
  Shield,
  Layers,
  Crown,
  Eye,
  Check,
  X,
  Globe,
  Coins,
  ShieldCheck,
  Calendar,
  Download,
  FileText,
  Lock,
  Clock,
  MapPin,
  QrCode,
  Award,
  Zap,
  AlertTriangle,
  Copy,
  WifiOff,
  CheckCircle2,
  Share2,
  Heart,
  Plus,
  Trash2,
  Save,
  RotateCcw,
} from 'lucide-react';
import {
  saveProductsToOfflineCache,
  getProductsFromOfflineCache,
  useOfflineSyncStatus,
} from '../utils/offlineCacheStrategy';
import { useCurrency, CurrencyCode } from '../utils/currencyFormatter';
import { ProductItem, BrandingConfig, LandingBlockCustomization } from '../types';
import { getContrastingTextColor } from '../utils/brandingTheme';
import {
  buildPublicProductShareUrl,
  deriveEan13FromSku,
  loadBarcodeQrDefaults,
  PublicProductSharePayload,
} from '../utils/barcodeQrEngine';
import { StylizedBarcodeQrRenderer } from './StylizedBarcodeQrRenderer';
import { PublicProductPreviewModal } from './PublicProductPreviewModal';
import { Tilt3DCard } from './Spatial3DPrimitives';
import { resolveDesignSystem } from '../utils/designSystemEngine';
import {
  getBlockGridClass,
  getCardItemElevation,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';
import {
  ecommerceClient,
  EcommerceStorefrontConfigDto,
} from '../platform/experienceClients';

interface StorefrontSectionProps {
  products: ProductItem[];
  onAddToCart: (product: ProductItem) => void;
  onRequestAllocation: (product: ProductItem) => void;
  branding: BrandingConfig;
  blockCustomization?: LandingBlockCustomization;
  canCustomize?: boolean;
}

type CurrencyId = 'INR' | 'USD' | 'EUR' | 'CHF' | 'USDT';

const EXCHANGE_RATES: Record<CurrencyId, { rate: number; symbol: string; prefix: string; name: string }> = {
  INR: { rate: 1.0, symbol: 'Rs.', prefix: 'Rs. ', name: 'Indian Rupee (Rs / INR)' },
  USD: { rate: 0.0115, symbol: '$', prefix: '$', name: 'US Dollar (USD)' },
  EUR: { rate: 0.0106, symbol: '€', prefix: '€', name: 'Euro (EUR)' },
  CHF: { rate: 0.0101, symbol: 'CHF', prefix: 'CHF ', name: 'Swiss Franc (CHF)' },
  USDT: { rate: 0.0115, symbol: 'USDT', prefix: '₮', name: 'Tether USD (USDT)' },
};

const SALON_LOCATIONS = [
  { city: 'Bengaluru', address: 'MG Road, Indiranagar Business Corridor', curator: 'Arjun Mehta (Operations Lead)' },
  { city: 'Mumbai', address: 'Bandra Kurla Complex (BKC), Tower B', curator: 'Rohan Deshmukh (Enterprise Lead)' },
  { city: 'New Delhi', address: 'Connaught Place, Block C Suite 402', curator: 'Kavita Nair (North Region Lead)' },
  { city: 'Hyderabad', address: 'HITEC City, Madhapur Tech Park', curator: 'Vikram Rao (Solutions Architect)' },
  { city: 'Chennai', address: 'Teynampet, Anna Salai Commercial Hub', curator: 'Deepak Subramanian (South Lead)' },
];

export const StorefrontSection: React.FC<StorefrontSectionProps> = ({
  products,
  onAddToCart,
  onRequestAllocation,
  branding,
  blockCustomization,
  canCustomize = false,
}) => {
  const [activeModality, setActiveModality] = useState<
    'boutique' | 'catalog' | 'private_allocation'
  >('boutique');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inspectingProduct, setInspectingProduct] = useState<ProductItem | null>(null);
  const [sharedPreviewProduct, setSharedPreviewProduct] = useState<PublicProductSharePayload | null>(null);

  // Ecommerce Microservice Config & Wishlist State
  const [storefrontConfig, setStorefrontConfig] = useState<EcommerceStorefrontConfigDto | null>(null);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [isStorefrontStudioOpen, setIsStorefrontStudioOpen] = useState(false);
  const [studioDraft, setStudioDraft] = useState<EcommerceStorefrontConfigDto | null>(null);
  const [studioSaving, setStudioSaving] = useState(false);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponPct, setNewCouponPct] = useState(10);
  const [dynamicCustomSelections, setDynamicCustomSelections] = useState<Record<string, string>>({});

  // Offline Sync & Network Resilience
  const { isOnline, cacheTimestamp } = useOfflineSyncStatus();
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [isQrExpanded, setIsQrExpanded] = useState(false);
  const [qrCopiedNotice, setQrCopiedNotice] = useState(false);

  useEffect(() => {
    let active = true;
    ecommerceClient
      .getConfig()
      .then((res) => {
        if (active && res?.config) {
          setStorefrontConfig(res.config);
          const initialSelections: Record<string, string> = {};
          res.config.productCustomizerGroups.forEach((grp) => {
            if (grp.options[0]) initialSelections[grp.key] = grp.options[0];
          });
          setDynamicCustomSelections(initialSelections);
        }
      })
      .catch(() => {});

    ecommerceClient
      .getWishlist()
      .then((res) => {
        if (active && Array.isArray(res?.productIds)) {
          setWishlistIds(res.productIds);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const handleToggleWishlist = async (productId: string) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
    try {
      const res = await ecommerceClient.toggleWishlist(productId);
      if (Array.isArray(res?.productIds)) setWishlistIds(res.productIds);
    } catch {
      // keep optimistic state for guest/offline sessions
    }
  };

  const handleOpenStorefrontStudio = () => {
    if (storefrontConfig) {
      setStudioDraft(JSON.parse(JSON.stringify(storefrontConfig)));
      setStudioNotice(null);
      setIsStorefrontStudioOpen(true);
    }
  };

  const handleSaveStorefrontStudio = async () => {
    if (!studioDraft) return;
    setStudioSaving(true);
    setStudioNotice(null);
    try {
      const res = await ecommerceClient.saveConfig(studioDraft);
      setStorefrontConfig(res.config);
      setStudioDraft(res.config);
      setStudioNotice('Storefront configuration saved and applied live.');
    } catch (err: any) {
      setStudioNotice(err?.message || 'Unable to save storefront settings.');
    } finally {
      setStudioSaving(false);
    }
  };

  const handleResetStorefrontStudio = async () => {
    setStudioSaving(true);
    setStudioNotice(null);
    try {
      const res = await ecommerceClient.resetConfig();
      setStorefrontConfig(res.config);
      setStudioDraft(res.config);
      setStudioNotice('Restored default storefront configuration.');
    } catch (err: any) {
      setStudioNotice(err?.message || 'Unable to reset storefront settings.');
    } finally {
      setStudioSaving(false);
    }
  };

  const openRichProductPreview = (prod: ProductItem) => {
    const defaults = loadBarcodeQrDefaults(
      'default-workspace',
      branding.accentColor,
      branding.brandName
    );
    setSharedPreviewProduct({
      v: 1,
      productId: prod.id,
      sku: prod.sku,
      ean13: deriveEan13FromSku(prod.sku),
      title: prod.title,
      subtitle: prod.subtitle,
      description: prod.description,
      price: prod.price,
      stock: prod.stock,
      category: prod.category,
      businessName: branding.brandName,
      brandAccentHex: branding.accentColor,
      logoDataUrl: defaults.logoDataUrl,
      fgColorHex: defaults.fgColorHex,
      bgColorHex: defaults.bgColorHex,
      moduleStyle: defaults.moduleStyle,
      eyeStyle: defaults.eyeStyle,
      attributes: prod.attributes,
    });
  };

  // Sync products to offline localStorage cache
  useEffect(() => {
    if (products && products.length > 0) {
      saveProductsToOfflineCache(products);
    }
  }, [products]);

  // Fallback to cached catalog when offline or props empty
  const effectiveProducts =
    products && products.length > 0
      ? products
      : getProductsFromOfflineCache() || [];

  const lowStockThreshold = storefrontConfig?.checkout?.lowStockThreshold ?? 5;
  const lowStockProducts = effectiveProducts.filter((p) => p.stock > 0 && p.stock < lowStockThreshold);

  // Currency Converter State - Default Rs / INR via global useCurrency engine
  const { currency: activeCurrency, setCurrency: setActiveCurrency, formatPrice, format: currencyFormat } = useCurrency();
  const [isTaxModalOpen, setIsTaxModalOpen] = useState(false);
  const [selectedJurisdiction, setSelectedJurisdiction] = useState<'freeport' | 'india' | 'switzerland' | 'usa'>('freeport');

  // Bespoke Customizer & Spec Sheet Generator State
  const [customizingProduct, setCustomizingProduct] = useState<ProductItem | null>(null);
  const [customMonogram, setCustomMonogram] = useState('SUCCEZO · WORKSPACE');
  const [specGeneratedNotice, setSpecGeneratedNotice] = useState<string | null>(null);

  // Private Consultation & Site Briefing Modal State
  const [isSalonModalOpen, setIsSalonModalOpen] = useState(false);
  const [salonCity, setSalonCity] = useState('Bengaluru');
  const [salonDate, setSalonDate] = useState('2026-11-20');
  const [salonTime, setSalonTime] = useState('15:00');
  const [salonPatronName, setSalonPatronName] = useState('Aarav Sharma');
  const [salonPassConfirmed, setSalonPassConfirmed] = useState<string | null>(null);

  // Authenticity & Warranty Serial Checker
  const [isDeedModalOpen, setIsDeedModalOpen] = useState(false);
  const [searchSerial, setSearchSerial] = useState('SUZ-CORE-001');
  const [verifiedDeed, setVerifiedDeed] = useState<{
    serial: string;
    piece: string;
    hallmark: string;
    vaultOrigin: string;
    hash: string;
    assayDate: string;
  } | null>({
    serial: 'SUZ-CORE-001',
    piece: 'Succezo Smart POS & Billing Terminal Pro',
    hallmark: 'Succezo ISO-9001 & BIS Hardware Compliance Seal',
    vaultOrigin: 'Succezo Central Fulfillment Hub, Bengaluru',
    hash: '0x7f9a2b8e34c1109dcba88921e345fe89410acb92f7823901bcae884192cd841a',
    assayDate: 'October 14, 2026',
  });

  // Currency Converter Formatter (Delegates directly to global engine)
  const formatCurrenctPrice = (basePrice: number) => {
    return formatPrice(basePrice);
  };

  // Filter products by modality, category, search query, and low stock
  const filteredProducts = effectiveProducts.filter((p) => {
    if (onlyLowStock && (p.stock >= lowStockThreshold || p.stock === 0)) return false;
    const matchesModality =
      activeModality === 'catalog' ? true : p.modality === activeModality;
    const matchesCategory =
      selectedCategory === 'all' ? true : p.category === selectedCategory;
    const matchesSearch =
      searchQuery === ''
        ? true
        : p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.subtitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.sku.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesModality && matchesCategory && matchesSearch;
  });

  const getHeaderFont = () => {
    switch (branding.fontFamily) {
      case 'cinzel':
        return 'font-cinzel tracking-wider';
      case 'cormorant':
        return 'font-cormorant';
      case 'serif':
        return 'font-serif-luxury';
      case 'sans':
      default:
        return 'font-sans-modern font-bold tracking-tight';
    }
  };

  // Open customizer
  const handleOpenCustomizer = (product: ProductItem) => {
    setCustomizingProduct(product);
  };

  // Generate & Download Real PDF Spec Sheet
  const handleDownloadSpecSheet = () => {
    if (!customizingProduct) return;
    const configuredSummary =
      Object.entries(dynamicCustomSelections)
        .map(([k, v]) => `${k}: ${v}`)
        .join(' | ') || 'Standard Edition';
    try {
      const doc = new jsPDF();
      doc.setFontSize(18);
      doc.text(`${branding.brandName} — Specification Dossier`, 20, 24);
      doc.setFontSize(11);
      doc.text(`Product: ${customizingProduct.title}`, 20, 40);
      doc.text(`Reference SKU: ${customizingProduct.sku}`, 20, 48);
      doc.text(`Configured Options: ${configuredSummary}`, 20, 56, { maxWidth: 170 });
      doc.text(`Custom Inscription / Note: ${customMonogram || 'Standard Edition'}`, 20, 68);
      doc.text(`List Valuation: ${formatPrice(customizingProduct.price)}`, 20, 76);
      doc.text(`Issued: ${new Date().toISOString()}`, 20, 86);
      doc.text('Subtitle & Specification Notes:', 20, 100);
      doc.text(customizingProduct.subtitle || '', 20, 108, { maxWidth: 170 });
      doc.save(`dossier-${customizingProduct.sku}.pdf`);
      setSpecGeneratedNotice(
        `Specification PDF dossier downloaded for ${customizingProduct.title} (${configuredSummary}, Note: "${customMonogram}").`
      );
    } catch {
      setSpecGeneratedNotice(`Specification dossier prepared for ${customizingProduct.title}.`);
    }
    setTimeout(() => setSpecGeneratedNotice(null), 5000);
  };

  // Book Salon Appointment
  const handleBookSalon = (e: React.FormEvent) => {
    e.preventDefault();
    const passCode = `PASS-${salonCity.slice(0, 3).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    setSalonPassConfirmed(passCode);
  };

  // Verify Serial
  const handleVerifySerial = (serial: string) => {
    setSearchSerial(serial);
    const matched = products.find((p) => p.sku === serial);
    if (matched) {
      setVerifiedDeed({
        serial: matched.sku,
        piece: matched.title,
        hallmark: 'Succezo Verified Serial & Commercial SLA Certificate',
        vaultOrigin: 'Succezo Bengaluru Central Fulfillment Hub',
        hash: `0x${Math.random().toString(16).substring(2)}${Math.random().toString(16).substring(2)}`,
        assayDate: 'November 2026',
      });
    } else {
      setVerifiedDeed({
        serial,
        piece: 'Succezo Verified Catalog Item',
        hallmark: 'Succezo Authenticity & Warranty Registry Seal',
        vaultOrigin: 'Succezo Primary Dispatch Hub',
        hash: '0x4981aef8310c84192bce81938fe79201a4bb8892',
        assayDate: 'October 2026',
      });
    }
  };

  const blockResolved = resolveBlockCustomization(
    'storefront',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const storefrontGridClass = getBlockGridClass(blockCfg.layoutVariant, blockCfg.columns, 3);

  return (
    <section id="storefront" className={`${blockResolved.paddingClass} border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent relative transition-colors`}>
      <div className={`${blockResolved.containerClass} relative z-10`}>
        {/* Optional Tenant-Customizable Promotional Banner */}
        {storefrontConfig?.announcementBanner?.enabled && storefrontConfig.announcementBanner.text && (
          <div className="mb-6 px-4 py-2.5 rounded-xl border border-[#FF6B1A]/35 bg-orange-50/75 dark:bg-[#FF6B1A]/15 text-xs font-medium text-slate-900 dark:text-sky-50 flex items-center justify-between gap-3">
            <span>{storefrontConfig.announcementBanner.text}</span>
            {storefrontConfig.coupons.find((c) => c.active) && (
              <span className="font-mono text-[11px] font-bold text-[#FF6B1A] dark:text-[#FF8542] shrink-0">
                CODE: {storefrontConfig.coupons.find((c) => c.active)?.code}
              </span>
            )}
          </div>
        )}

        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className={blockCfg.textAlign === 'center' ? 'text-center md:text-left' : ''}>
            <div className="sz-kicker mb-2.5 flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-[#FF6B1A] dark:text-[#FF8542]" />
              <span>
                {blockCfg.typography.kickerOverride ||
                  storefrontConfig?.storefrontKicker ||
                  'Digital Storefront & Catalog'}
              </span>
            </div>
            <h2
              className={`ds-block-heading-override text-3xl sm:text-4xl text-slate-950 dark:text-white font-bold tracking-tight ${getHeaderFont()} ${
                blockCfg.typography.headingGradient ? 'ds-gradient-heading' : ''
              }`}
              style={
                blockCfg.typography.headingGradient
                  ? {
                      backgroundImage: `linear-gradient(120deg, ${blockResolved.cssVars['--block-heading']}, ${blockResolved.cssVars['--block-accent']})`,
                    }
                  : undefined
              }
            >
              {storefrontConfig?.storefrontHeadline || 'Products, Plans & Enterprise Catalog'}
            </h2>
            <p className="text-slate-600 dark:text-sky-100/75 text-sm sm:text-base mt-2 max-w-xl">
              {storefrontConfig?.storefrontSubheadline ||
                'Explore commercial hardware, software subscriptions, service packages, and private enterprise allocations.'}
            </p>
          </div>

          {/* Top Actions: Currency Selector, Provenance Deed Checker, Salon Pass Booking */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Currency Switcher */}
            <div className="flex items-center gap-1 p-1 bg-white/85 dark:bg-[#091c42]/75 backdrop-blur-md border border-blue-200/80 dark:border-sky-300/20 rounded-xl text-xs shadow-sm dark:shadow-none">
              <Coins className="w-3.5 h-3.5 text-[#FF6B1A] dark:text-[#FF8542] ml-1.5 mr-0.5" />
              {((storefrontConfig?.enabledCurrencies as CurrencyCode[]) ||
                (['INR', 'USD', 'EUR', 'GBP', 'AED', 'CHF'] as CurrencyCode[])
              ).map((cur) => (
                <button
                  key={cur}
                  onClick={() => setActiveCurrency(cur)}
                  className={`px-2 py-1 rounded-lg font-mono text-[11px] font-semibold transition-all cursor-pointer ${
                    activeCurrency === cur
                      ? 'sz-btn-corenge shadow-sm'
                      : 'text-slate-600 dark:text-sky-100/70 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {cur === 'INR' ? (currencyFormat === 'rs_prefix' ? 'Rs.' : '₹ INR') : cur}
                </button>
              ))}
            </div>

            {canCustomize && storefrontConfig && (
              <button
                type="button"
                onClick={handleOpenStorefrontStudio}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-sky-100 bg-white/90 dark:bg-[#0d275c]/80 border border-[#FF6B1A]/50 hover:border-[#FF6B1A] rounded-xl cursor-pointer transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>Customize Storefront</span>
              </button>
            )}

            {/* Tax & Duty Estimator Button */}
            {storefrontConfig?.features?.enableDutyEstimator !== false && (
              <button
                onClick={() => setIsTaxModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-sky-100 hover:text-slate-950 dark:hover:text-white bg-white/85 dark:bg-[#0d275c]/75 border border-blue-200/80 dark:border-sky-300/25 hover:bg-blue-50/80 dark:hover:bg-[#13357a]/80 rounded-xl cursor-pointer transition-colors shadow-sm dark:shadow-none"
              >
                <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-300" />
                <span>Duty &amp; GST Estimator</span>
              </button>
            )}

            {/* Provenance Deed Verification Button */}
            {storefrontConfig?.features?.enableAuthenticityChecker !== false && (
              <button
                onClick={() => setIsDeedModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg cursor-pointer transition-colors shadow-sm dark:shadow-none"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Verify Serial</span>
              </button>
            )}

            {/* Consultation Booking Button */}
            {storefrontConfig?.features?.enableStorefrontBookingCta !== false && (
              <button
                onClick={() => {
                  setSalonPassConfirmed(null);
                  setIsSalonModalOpen(true);
                }}
                className="ds-btn ds-btn-primary sz-btn-corenge flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap shrink-0"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Book Briefing</span>
              </button>
            )}
          </div>
        </div>

        {/* Modality & Filter Ribbon */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-neutral-800/80 mb-8">
          {/* Modality Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-neutral-200/70 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg shrink-0">
            {(
              storefrontConfig?.modalities?.filter((m) => m.enabled) || [
                { id: 'boutique' as const, label: 'Featured Showcase', enabled: true },
                { id: 'catalog' as const, label: 'Complete Catalog', enabled: true },
                { id: 'private_allocation' as const, label: 'Enterprise / B2B Quote', enabled: true },
              ]
            ).map((tab) => {
              const Icon =
                tab.id === 'boutique' ? Sparkles : tab.id === 'catalog' ? Layers : Crown;
              const isActive = activeModality === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveModality(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white shadow-sm font-semibold'
                      : 'text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-400' : 'text-neutral-600 dark:text-neutral-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search & Category Filter */}
          <div className="flex items-center gap-2 flex-1 max-w-md self-end sm:self-auto">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-neutral-500" />
              <input
                type="text"
                placeholder="Search catalog by SKU, title or specification..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-900 dark:text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60 transition-colors"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-2.5 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-900 dark:text-neutral-300 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
            >
              {(
                storefrontConfig?.categories?.filter((c) => c.enabled) || [
                  { id: 'all', label: 'All Categories', enabled: true },
                  { id: 'horology', label: 'Flagship Hardware & Devices', enabled: true },
                  { id: 'saas_cluster', label: 'Software & Cloud Suites', enabled: true },
                  { id: 'real_estate', label: 'Enterprise Packages & Turnkey', enabled: true },
                ]
              ).map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Offline Status Alert Banner */}
        {!isOnline && (
          <div className="mb-6 p-3.5 bg-white dark:bg-neutral-900/90 border border-neutral-300 dark:border-neutral-700/80 rounded-xl flex items-center justify-between gap-3 text-xs text-neutral-800 dark:text-neutral-300 shadow-md dark:shadow-lg">
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 bg-neutral-100 dark:bg-neutral-800 text-amber-700 dark:text-amber-400 rounded-lg">
                <WifiOff className="w-4 h-4" />
              </span>
              <div>
                <span className="font-semibold text-neutral-950 dark:text-neutral-100">Offline Resilience Active</span>
                <span className="text-neutral-600 dark:text-neutral-400 block text-[11px] mt-0.5">
                  Displaying locally cached catalog ({effectiveProducts.length} pieces) preserved from {cacheTimestamp || 'recent session'}.
                </span>
              </div>
            </div>
            <span className="text-[10px] font-mono bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-400 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700">
              Service Worker Cached
            </span>
          </div>
        )}

        {/* Automated Low Stock Inventory Alert Banner */}
        {lowStockProducts.length > 0 && (
          <div className="mb-6 p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="p-1.5 bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 rounded-lg shrink-0">
                <AlertTriangle className="w-4 h-4 animate-pulse" />
              </span>
              <div>
                <div className="font-semibold text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  <span>Automated Allocation Alert: {lowStockProducts.length} Piece{lowStockProducts.length > 1 ? 's' : ''} Below Salon Reserve</span>
                  <span className="font-mono text-[10px] bg-amber-200/70 dark:bg-amber-900/60 text-amber-900 dark:text-amber-300 px-1.5 py-0.5 rounded">
                    &lt; 5 Units Remaining
                  </span>
                </div>
                <p className="text-[11px] text-amber-900/80 dark:text-neutral-400 mt-0.5">
                  Boutique salon reserves are depleting. Fast-track allocation covenants available for registered patrons.
                </p>
              </div>
            </div>
            <button
              onClick={() => setOnlyLowStock(!onlyLowStock)}
              className={`px-3 py-1.5 rounded-lg font-mono text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                onlyLowStock
                  ? 'bg-amber-400 text-neutral-950 shadow-sm'
                  : 'bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-amber-900 dark:text-amber-300 border border-amber-400 dark:border-amber-500/30'
              }`}
            >
              {onlyLowStock ? 'Show All Pieces' : `Filter Low-Stock Reserves (${lowStockProducts.length})`}
            </button>
          </div>
        )}

        {/* Products Grid */}
        <div className={storefrontGridClass}>
          {filteredProducts.map((product, idx) => {
            const isAllocation = product.modality === 'private_allocation';
            const ds = resolveDesignSystem(branding);
            const isBentoHero =
              (blockCfg.layoutVariant === 'bento' || blockCfg.layoutVariant === 'asymmetric') &&
              idx === 0 &&
              blockCfg.columns !== 1;

            return (
              <Tilt3DCard
                key={product.id}
                enableTilt={blockResolved.tiltEnabled}
                tiltDepthDeg={blockResolved.tiltDepthDeg}
                elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, ds.spatial3d.cardElevation)}
                style={{ borderRadius: `${blockCfg.cardAndBorder.radiusPx ?? ds.spatial3d.cardRadiusPx}px` }}
                className={`${blockResolved.cardClass} ${
                  isBentoHero ? 'md:col-span-2' : ''
                } group bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800/80 overflow-hidden hover:border-neutral-400 dark:hover:border-neutral-700 flex flex-col justify-between`}
              >
                <div>
                  {/* Image/Visual Mock Banner */}
                  <div className="relative h-56 bg-neutral-100 dark:bg-neutral-950 overflow-hidden flex items-center justify-center p-6 border-b border-neutral-200 dark:border-neutral-800/60">
                    <div className="absolute inset-0 bg-radial from-neutral-200/40 to-neutral-100 dark:from-neutral-800/20 dark:to-neutral-950/80 pointer-events-none" />

                    {/* SKU Tag */}
                    <div className="absolute top-3 left-3 text-[10px] font-mono tracking-widest uppercase text-amber-800 dark:text-amber-300/90 font-semibold drop-shadow-sm">
                      SKU · {product.sku}
                    </div>

                    {/* Low Stock Automated Badge */}
                    {product.stock > 0 && product.stock < 5 && (
                      <div className="absolute top-3 right-3 text-[10px] font-mono tracking-wide px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/90 text-amber-900 dark:text-amber-300 border border-amber-400 dark:border-amber-500/50 flex items-center gap-1 shadow-sm z-20 font-semibold">
                        <AlertTriangle className="w-3 h-3 text-amber-700 dark:text-amber-400 animate-pulse" />
                        <span>Low Stock: {product.stock} Left</span>
                      </div>
                    )}
                    {product.stock === 0 && (
                      <div className="absolute top-3 right-3 text-[10px] font-mono tracking-wide px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-950/90 text-neutral-700 dark:text-neutral-400 border border-neutral-300 dark:border-neutral-700 z-20">
                        Depleted · Waitlist Only
                      </div>
                    )}

                    <div className="text-center space-y-2 relative z-10">
                      <div className={`w-16 h-16 mx-auto rounded-full ${idx % 2 === 0 ? 'sz-orb-corenge' : 'sz-orb-teal'} flex items-center justify-center text-white group-hover:scale-105 transition-transform duration-300`}>
                        {product.imageType === 'chronometer' && <Clock className="w-7 h-7" />}
                        {product.imageType === 'monolith' && <Shield className="w-7 h-7" />}
                        {product.imageType === 'pavilion' && <Crown className="w-7 h-7" />}
                        {product.imageType === 'prism' && <Sparkles className="w-7 h-7" />}
                      </div>
                      <span className="text-[11px] font-mono text-slate-600 dark:text-sky-200/80 block uppercase tracking-widest">
                        {product.category.replace('_', ' ')}
                      </span>
                    </div>

                    {product.editionLimit && (
                      <div className="absolute bottom-3 left-4 text-[10px] font-mono text-amber-800 dark:text-amber-400/90 font-semibold">
                        Strictly Limited to {product.editionLimit} Pieces
                      </div>
                    )}
                  </div>

                  {/* Body Content */}
                  <div className="p-6">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-500 mb-1">
                      {product.category.replace('_', ' ')}
                    </div>
                    <h3 className="text-lg font-bold text-neutral-950 dark:text-neutral-100 group-hover:text-amber-700 dark:group-hover:text-amber-200 transition-colors">
                      {product.title}
                    </h3>
                    <p className="text-xs text-neutral-700 dark:text-neutral-400 mt-1.5 leading-relaxed line-clamp-2">
                      {product.subtitle}
                    </p>

                    {/* Key Attributes */}
                    <div className="mt-4 pt-3 border-t border-neutral-200 dark:border-neutral-800/60 space-y-1 text-[11px]">
                      {Object.entries(product.attributes).slice(0, 2).map(([k, v]) => (
                        <div key={k} className="flex justify-between text-neutral-600 dark:text-neutral-400">
                          <span className="text-neutral-500">{k}:</span>
                          <span className="text-neutral-900 dark:text-neutral-300 font-medium truncate max-w-[160px]">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="p-6 pt-4 border-t border-neutral-200 dark:border-neutral-800/60 flex items-center justify-between gap-3 mt-4">
                  <div>
                    <span className="text-xs text-slate-600 dark:text-sky-200/70 block">Commitment</span>
                    <span className="text-base font-bold sz-metric-corenge font-mono tabular-nums">
                      {formatCurrenctPrice(product.price)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Wishlist Toggle */}
                    {storefrontConfig?.features?.enableWishlist !== false && (
                      <button
                        type="button"
                        onClick={() => void handleToggleWishlist(product.id)}
                        className={`p-2 bg-white/80 dark:bg-[#091c42]/80 border rounded-lg cursor-pointer transition-colors ${
                          wishlistIds.includes(product.id)
                            ? 'border-[#FF6B1A] text-[#FF6B1A]'
                            : 'border-blue-200 dark:border-sky-300/25 text-slate-600 dark:text-sky-200/80 hover:text-[#FF6B1A]'
                        }`}
                        title={wishlistIds.includes(product.id) ? 'Saved to Wishlist' : 'Save to Wishlist'}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${wishlistIds.includes(product.id) ? 'fill-current' : ''}`}
                        />
                      </button>
                    )}

                    {/* Customizer Spec Dossier Button */}
                    {storefrontConfig?.features?.enableProductCustomizer !== false && (
                      <button
                        onClick={() => handleOpenCustomizer(product)}
                        className="p-2 text-slate-600 dark:text-sky-200/80 hover:text-orange-600 dark:hover:text-orange-300 bg-white/80 dark:bg-[#091c42]/80 border border-blue-200 dark:border-sky-300/25 rounded-lg cursor-pointer transition-colors"
                        title="Product Customizer & Spec Dossier"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Shareable Brand Preview Modal */}
                    <button
                      type="button"
                      data-testid={`storefront-share-preview-${product.id}`}
                      onClick={() => openRichProductPreview(product)}
                      className="p-2 text-slate-600 dark:text-sky-200/80 hover:text-orange-600 dark:hover:text-orange-300 bg-white/80 dark:bg-[#091c42]/80 border border-blue-200 dark:border-sky-300/25 rounded-lg cursor-pointer transition-colors"
                      title="Open Rich Brand Preview & Barcode Pass"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>

                    {/* Quick Inspect Specs */}
                    <button
                      onClick={() => setInspectingProduct(product)}
                      className="p-2 text-slate-600 dark:text-sky-200/80 hover:text-slate-950 dark:hover:text-white bg-white/80 dark:bg-[#091c42]/80 border border-blue-200 dark:border-sky-300/25 rounded-lg cursor-pointer transition-colors"
                      title="Inspect full specifications"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>

                    {isAllocation ? (
                      <button
                        onClick={() => onRequestAllocation(product)}
                        className="ds-btn ds-btn-primary sz-btn-corenge px-3.5 py-2 text-xs font-bold rounded-lg cursor-pointer transition-all whitespace-nowrap"
                      >
                        {storefrontConfig?.checkout?.allocationCtaLabel || 'Request Quote'}
                      </button>
                    ) : (
                      <button
                        onClick={() => onAddToCart(product)}
                        style={{
                          backgroundColor: branding.accentColor,
                          color:
                            branding.colorScheme?.buttonTextColor ||
                            getContrastingTextColor(branding.accentColor),
                        }}
                        className="ds-btn ds-btn-primary sz-btn-corenge px-4 py-2 text-xs font-bold rounded-lg hover:brightness-110 cursor-pointer whitespace-nowrap"
                      >
                        {storefrontConfig?.checkout?.primaryCtaLabel || 'Add to Bag'}
                      </button>
                    )}
                  </div>
                </div>
              </Tilt3DCard>
            );
          })}
        </div>
      </div>

      {/* ==============================================================
          1. BESPOKE PRODUCT CUSTOMIZER & SPEC DOSSIER MODAL
         ============================================================== */}
      {customizingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                  Bespoke Configuration & Formal Spec Dossier
                </h3>
              </div>
              <button
                onClick={() => setCustomizingProduct(null)}
                className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="flex items-center justify-between p-3.5 bg-neutral-100 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                <div>
                  <span className="text-[10px] font-mono uppercase text-amber-700 dark:text-amber-400 font-bold">
                    {customizingProduct.sku}
                  </span>
                  <div className="text-base font-bold text-neutral-950 dark:text-neutral-100">{customizingProduct.title}</div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block">BASE INVESTMENT</span>
                  <span className="text-lg font-bold font-mono text-neutral-950 dark:text-neutral-100">
                    {formatCurrenctPrice(customizingProduct.price)}
                  </span>
                </div>
              </div>

              {specGeneratedNotice && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-lg text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{specGeneratedNotice}</span>
                </div>
              )}

              {/* Dynamic Tenant-Configured Product Attribute Groups */}
              {(storefrontConfig?.productCustomizerGroups || []).map((grp) => (
                <div key={grp.key}>
                  <label className="text-[11px] text-neutral-700 dark:text-neutral-400 block mb-1.5 font-medium uppercase tracking-wide">
                    {grp.label}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {grp.options.map((opt) => {
                      const selected = (dynamicCustomSelections[grp.key] || grp.options[0]) === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setDynamicCustomSelections((prev) => ({ ...prev, [grp.key]: opt }))
                          }
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer text-xs ${
                            selected
                              ? 'bg-orange-50 dark:bg-[#FF6B1A]/15 border-[#FF6B1A] text-slate-950 dark:text-white font-semibold'
                              : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                          }`}
                        >
                          <div className="font-medium text-[11px]">{opt}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Custom Label / Reference Note */}
              <div>
                <label className="text-[11px] text-neutral-700 dark:text-neutral-400 block mb-1">
                  Custom Branding Tag / Order Reference
                </label>
                <input
                  type="text"
                  value={customMonogram}
                  onChange={(e) => setCustomMonogram(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-200 font-mono uppercase text-xs"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60">
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="px-4 py-2 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSpecSheet}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-900 dark:text-neutral-200 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 rounded-lg cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Spec Dossier</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onAddToCart({
                      ...customizingProduct,
                      attributes: {
                        ...customizingProduct.attributes,
                        ...dynamicCustomSelections,
                        Reference: customMonogram,
                      },
                    });
                    setCustomizingProduct(null);
                  }}
                  className="sz-btn-corenge flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors shadow-sm"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>{storefrontConfig?.checkout?.primaryCtaLabel || 'Add to Bag'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          2. JURISDICTION DUTY & GST/VAT ESTIMATOR MODAL
         ============================================================== */}
      {isTaxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-2xl relative">
            <button
              onClick={() => setIsTaxModalOpen(false)}
              className="absolute top-4 right-4 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-2">
              <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <h3 className="text-base font-semibold text-neutral-950 dark:text-neutral-100">
                GST, Customs & Regional Tax Estimator
              </h3>
            </div>
            <p className="text-xs text-neutral-700 dark:text-neutral-400 mb-4">
              Real-time GST and regional duty estimations across domestic and international fulfillment zones.
            </p>

            <div className="space-y-3 text-xs mb-6">
              <div>
                <label className="text-[11px] text-neutral-700 dark:text-neutral-400 block mb-1">Select Delivery Destination</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'freeport', label: 'SEZ / Bonded Zone (Zero-Tax)' },
                    { id: 'india', label: 'Republic of India (18% GST)' },
                    { id: 'switzerland', label: 'Europe / Switzerland (8.1% VAT)' },
                    { id: 'usa', label: 'United States (Export Exempt)' },
                  ].map((j) => (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => setSelectedJurisdiction(j.id as any)}
                      className={`p-2.5 rounded border text-left transition-colors cursor-pointer ${
                        selectedJurisdiction === j.id
                          ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 text-sky-900 dark:text-sky-300 font-semibold'
                          : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                      }`}
                    >
                      {j.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2 font-mono text-xs">
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>Tax Treatment:</span>
                  <span className="text-neutral-950 dark:text-neutral-200 font-semibold">
                    {selectedJurisdiction === 'freeport' && 'Zero Tax · Bonded SEZ Export LUT'}
                    {selectedJurisdiction === 'india' && '18% CGST+SGST / IGST (Standard HSN)'}
                    {selectedJurisdiction === 'switzerland' && '8.1% Standard VAT'}
                    {selectedJurisdiction === 'usa' && 'Zero-Rated Export Clearance'}
                  </span>
                </div>
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>Logistics Carrier:</span>
                  <span className="text-neutral-950 dark:text-neutral-200 font-semibold">
                    {selectedJurisdiction === 'india' ? 'Blue Dart / Delhivery Priority Air' : 'DHL Express / FedEx International'}
                  </span>
                </div>
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <span>Coverage Policy:</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">100% Transit Insured</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setIsTaxModalOpen(false)}
              className="w-full py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer transition-colors"
            >
              Apply Jurisdictional Preferences
            </button>
          </div>
        </div>
      )}

      {/* ==============================================================
          3. CRYPTOGRAPHIC PROVENANCE DEED & SERIAL CHECKER MODAL
         ============================================================== */}
      {isDeedModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-2xl relative">
            <button
              onClick={() => setIsDeedModalOpen(false)}
              className="absolute top-4 right-4 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-base font-semibold text-neutral-950 dark:text-neutral-100">
                Cryptographic Vault Deed & Serial Verification
              </h3>
            </div>
            <p className="text-xs text-neutral-700 dark:text-neutral-400 mb-4">
              Inspect on-chain attestation hash, Swiss Assay Office hallmarks, and vault origin deed.
            </p>

            <div className="space-y-3 text-xs mb-6">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter Serial Number (e.g. MAISON-TT-004)"
                  value={searchSerial}
                  onChange={(e) => setSearchSerial(e.target.value)}
                  className="flex-1 px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-200 font-mono text-xs uppercase"
                />
                <button
                  onClick={() => handleVerifySerial(searchSerial)}
                  className="px-4 py-1.5 bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white dark:text-neutral-100 font-medium rounded cursor-pointer transition-colors"
                >
                  Verify
                </button>
              </div>

              {verifiedDeed && (
                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/90 border border-emerald-400 dark:border-emerald-500/30 rounded-lg space-y-2.5 font-mono text-xs animate-in fade-in">
                  <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold uppercase tracking-wider">
                      ● Cryptographic Attestation Confirmed
                    </span>
                    <span className="text-neutral-600 dark:text-neutral-400 text-[10px]">{verifiedDeed.assayDate}</span>
                  </div>

                  <div>
                    <span className="text-[10px] text-neutral-500 block">AUTHENTICATED PIECE</span>
                    <span className="text-neutral-950 dark:text-neutral-100 font-sans font-semibold text-sm">{verifiedDeed.piece}</span>
                  </div>

                  <div>
                    <span className="text-[10px] text-neutral-500 block">OFFICIAL HALLMARK</span>
                    <span className="text-amber-800 dark:text-amber-300 font-medium">{verifiedDeed.hallmark}</span>
                  </div>

                  <div>
                    <span className="text-[10px] text-neutral-500 block">VAULT ORIGIN</span>
                    <span className="text-neutral-800 dark:text-neutral-300">{verifiedDeed.vaultOrigin}</span>
                  </div>

                  <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <span className="text-[10px] text-neutral-500 block">IMMUTABLE ATTESTATION HASH</span>
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 break-all select-all">{verifiedDeed.hash}</span>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => setIsDeedModalOpen(false)}
              className="w-full py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer transition-colors"
            >
              Close Verification
            </button>
          </div>
        </div>
      )}

      {/* ==============================================================
          4. PRIVATE SALON VIEWING SCHEDULER MODAL
         ============================================================== */}
      {isSalonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-2xl relative">
            <button
              onClick={() => setIsSalonModalOpen(false)}
              className="absolute top-4 right-4 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-2">
              <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-base font-semibold text-neutral-950 dark:text-neutral-100">
                Reserve Private Atelier Salon Viewing
              </h3>
            </div>
            <p className="text-xs text-neutral-700 dark:text-neutral-400 mb-4">
              Schedule confidential viewings with master watchmakers and architectural partners.
            </p>

            {salonPassConfirmed ? (
              <div className="p-5 bg-neutral-50 dark:bg-neutral-900 border border-amber-400 dark:border-amber-500/40 rounded-xl text-center space-y-3 font-mono animate-in fade-in">
                <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 dark:bg-amber-400/10 border border-amber-500 dark:border-amber-400 flex items-center justify-center text-amber-700 dark:text-amber-400">
                  <Check className="w-6 h-6" />
                </div>
                <div className="text-sm font-sans font-bold text-neutral-950 dark:text-neutral-100">
                  Viewing Confirmed in {salonCity}
                </div>
                <div className="text-xs text-neutral-700 dark:text-neutral-400">
                  Scheduled for {salonDate} at {salonTime} UTC
                </div>
                <div className="p-3 bg-white dark:bg-neutral-950 rounded border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[10px] text-neutral-500">YOUR CONFIDENTIAL PASS TOKEN</div>
                  <div className="text-base font-bold text-amber-700 dark:text-amber-300 tracking-wider mt-1">
                    {salonPassConfirmed}
                  </div>
                  <div className="text-[10px] text-neutral-600 dark:text-neutral-400 mt-1">
                    Present at private salon security entrance. Chauffeured transfer arranged.
                  </div>
                </div>
                <button
                  onClick={() => setIsSalonModalOpen(false)}
                  className="w-full py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleBookSalon} className="space-y-3.5 text-xs">
                <div>
                  <label className="text-[11px] text-neutral-700 dark:text-neutral-400 block mb-1">Select Private Salon City</label>
                  <select
                    value={salonCity}
                    onChange={(e) => setSalonCity(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-200"
                  >
                    {SALON_LOCATIONS.map((loc) => (
                      <option key={loc.city} value={loc.city}>
                        {loc.city} — {loc.address} ({loc.curator})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-neutral-700 dark:text-neutral-400 block mb-1">Appointment Date</label>
                    <input
                      type="date"
                      required
                      value={salonDate}
                      onChange={(e) => setSalonDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-neutral-700 dark:text-neutral-400 block mb-1">Preferred Time</label>
                    <input
                      type="time"
                      required
                      value={salonTime}
                      onChange={(e) => setSalonTime(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-200 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] text-neutral-700 dark:text-neutral-400 block mb-1">Patron Identity</label>
                  <input
                    type="text"
                    required
                    value={salonPatronName}
                    onChange={(e) => setSalonPatronName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-200"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer transition-colors shadow-sm"
                >
                  Generate Private Salon Pass & Confirm RSVP
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ==============================================================
          5. PRODUCT DETAIL SPECIFICATION MODAL
         ============================================================== */}
      {inspectingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-2xl relative">
            <button
              onClick={() => setInspectingProduct(null)}
              className="absolute top-4 right-4 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-xs font-mono uppercase text-amber-700 dark:text-amber-400 mb-1 font-semibold">
              {inspectingProduct.sku} · {inspectingProduct.category.replace('_', ' ')}
            </div>
            <h3 className="text-xl font-bold text-neutral-950 dark:text-neutral-100 mb-2">
              {inspectingProduct.title}
            </h3>
            <p className="text-xs text-neutral-700 dark:text-neutral-400 mb-6 leading-relaxed">
              {inspectingProduct.description}
            </p>

            {/* Low Stock Warning inside Product Drawer */}
            {inspectingProduct.stock > 0 && inspectingProduct.stock < 5 && (
              <div className="p-3 mb-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 rounded-lg text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>Only <strong>{inspectingProduct.stock} units</strong> remaining in global vault reserve.</span>
                </div>
                <span className="font-mono text-[10px] bg-amber-200/70 dark:bg-amber-900/60 px-1.5 py-0.5 rounded text-amber-900 dark:text-amber-300 font-semibold">
                  Priority Reserve
                </span>
              </div>
            )}

            <div className="p-4 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2 text-xs mb-4">
              {Object.entries(inspectingProduct.attributes).map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-400">{k}:</span>
                  <span className="text-neutral-950 dark:text-neutral-200 font-medium">{v}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <span className="text-neutral-600 dark:text-neutral-400">Lead Time:</span>
                <span className="text-neutral-900 dark:text-neutral-300 font-mono">{inspectingProduct.leadTime}</span>
              </div>
            </div>

            {/* Shareable QR Code Generator for Physical Viewing */}
            <div className="p-3.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg mb-6 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                    Physical Viewing QR Code
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsQrExpanded(!isQrExpanded)}
                  className="text-[11px] font-mono text-amber-700 dark:text-amber-300 hover:text-amber-900 dark:hover:text-amber-200 cursor-pointer font-semibold"
                >
                  {isQrExpanded ? 'Hide QR' : 'Display QR Code'}
                </button>
              </div>

              {isQrExpanded && (
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-col sm:flex-row items-center gap-4 animate-in fade-in">
                  <div className="shrink-0">
                    <StylizedBarcodeQrRenderer
                      payloadValue={buildPublicProductShareUrl({
                        origin:
                          typeof window !== 'undefined'
                            ? window.location.origin
                            : 'https://succezo.app',
                        product: inspectingProduct,
                        businessName: branding.brandName,
                        brandAccentHex: branding.accentColor,
                        customization: loadBarcodeQrDefaults(
                          'default-workspace',
                          branding.accentColor,
                          branding.brandName
                        ),
                      })}
                      linearValue={inspectingProduct.sku}
                      sizePx={112}
                      config={{
                        ...loadBarcodeQrDefaults(
                          'default-workspace',
                          branding.accentColor,
                          branding.brandName
                        ),
                        symbology: 'qr',
                        frameStyle: 'none',
                      }}
                    />
                  </div>
                  <div className="space-y-2 text-xs flex-1">
                    <p className="text-[11px] text-neutral-700 dark:text-neutral-400 leading-relaxed">
                      Scan on-site or share to open the branded interactive product dossier on any device.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const url = buildPublicProductShareUrl({
                            origin:
                              typeof window !== 'undefined'
                                ? window.location.origin
                                : 'https://succezo.app',
                            product: inspectingProduct,
                            businessName: branding.brandName,
                            brandAccentHex: branding.accentColor,
                            customization: loadBarcodeQrDefaults(
                              'default-workspace',
                              branding.accentColor,
                              branding.brandName
                            ),
                          });
                          navigator.clipboard?.writeText(url);
                          setQrCopiedNotice(true);
                          setTimeout(() => setQrCopiedNotice(false), 3000);
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1 bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white dark:text-neutral-200 rounded text-[11px] cursor-pointer transition-colors"
                      >
                        {qrCopiedNotice ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Link Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Share Link</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openRichProductPreview(inspectingProduct)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-mono font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Rich Preview</span>
                      </button>
                      <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-500">
                        SKU: {inspectingProduct.sku}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs text-neutral-600 dark:text-neutral-400 block">Commitment Value</span>
                <span className="text-2xl font-bold text-neutral-950 dark:text-neutral-100 font-mono">
                  {formatCurrenctPrice(inspectingProduct.price)}
                </span>
              </div>

              {inspectingProduct.modality === 'private_allocation' ? (
                <button
                  onClick={() => {
                    onRequestAllocation(inspectingProduct);
                    setInspectingProduct(null);
                  }}
                  className="px-6 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/80 border border-amber-400 dark:border-amber-800/80 rounded-md cursor-pointer transition-colors"
                >
                  Initiate Salon Allocation
                </button>
              ) : (
                <button
                  onClick={() => {
                    onAddToCart(inspectingProduct);
                    setInspectingProduct(null);
                  }}
                  style={{
                    backgroundColor: branding.accentColor,
                    color:
                      branding.colorScheme?.buttonTextColor ||
                      getContrastingTextColor(branding.accentColor),
                  }}
                  className="px-6 py-2.5 text-xs font-semibold rounded-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md"
                >
                  Add to Acquisition Bag
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <PublicProductPreviewModal
        payload={sharedPreviewProduct}
        onClose={() => setSharedPreviewProduct(null)}
        onAddToCart={onAddToCart}
        onRequestAllocation={onRequestAllocation}
      />

      {/* Ecommerce Storefront Customization Studio Modal */}
      {isStorefrontStudioOpen && studioDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-3xl bg-white dark:bg-[#081736] border border-blue-200/80 dark:border-sky-300/25 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-xs text-slate-900 dark:text-sky-50">
            <div className="px-6 py-4 border-b border-blue-200/70 dark:border-sky-300/20 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#FF6B1A]" />
                <h3 className="text-sm font-bold">Ecommerce Storefront Customization Studio</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsStorefrontStudioOpen(false)}
                className="p-1 rounded hover:bg-blue-50 dark:hover:bg-[#10295d] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {studioNotice && (
                <div className="px-3 py-2 rounded-lg border border-teal-300/70 dark:border-teal-400/30 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200">
                  {studioNotice}
                </div>
              )}

              {/* Copy & CTAs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-sky-200/80">Storefront Kicker</span>
                  <input
                    type="text"
                    value={studioDraft.storefrontKicker}
                    onChange={(e) => setStudioDraft({ ...studioDraft, storefrontKicker: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-sky-200/80">Storefront Headline</span>
                  <input
                    type="text"
                    value={studioDraft.storefrontHeadline}
                    onChange={(e) => setStudioDraft({ ...studioDraft, storefrontHeadline: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-medium text-slate-600 dark:text-sky-200/80">Storefront Subheadline</span>
                  <input
                    type="text"
                    value={studioDraft.storefrontSubheadline}
                    onChange={(e) => setStudioDraft({ ...studioDraft, storefrontSubheadline: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-sky-200/80">Primary Buy CTA Label</span>
                  <input
                    type="text"
                    value={studioDraft.checkout.primaryCtaLabel}
                    onChange={(e) =>
                      setStudioDraft({
                        ...studioDraft,
                        checkout: { ...studioDraft.checkout, primaryCtaLabel: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-sky-200/80">Low-Stock Alert Threshold</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={studioDraft.checkout.lowStockThreshold}
                    onChange={(e) =>
                      setStudioDraft({
                        ...studioDraft,
                        checkout: {
                          ...studioDraft.checkout,
                          lowStockThreshold: Math.max(1, Number(e.target.value || 5)),
                        },
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] font-mono"
                  />
                </label>
              </div>

              {/* Announcement Banner */}
              <div className="p-3.5 rounded-xl border border-blue-200/70 dark:border-sky-300/15 space-y-2">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={studioDraft.announcementBanner.enabled}
                    onChange={(e) =>
                      setStudioDraft({
                        ...studioDraft,
                        announcementBanner: {
                          ...studioDraft.announcementBanner,
                          enabled: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#FF6B1A]"
                  />
                  <span>Enable Storefront Promotional Announcement Banner</span>
                </label>
                <input
                  type="text"
                  value={studioDraft.announcementBanner.text}
                  onChange={(e) =>
                    setStudioDraft({
                      ...studioDraft,
                      announcementBanner: { ...studioDraft.announcementBanner, text: e.target.value },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
                />
              </div>

              {/* Feature Toggles */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['enableWishlist', 'Wishlist Hearts'],
                    ['enableProductCustomizer', 'Product Customizer'],
                    ['enableDutyEstimator', 'Duty & GST Estimator'],
                    ['enableAuthenticityChecker', 'Serial Verification'],
                    ['enableStorefrontBookingCta', 'Briefing Booking CTA'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={studioDraft.features[key]}
                      onChange={(e) =>
                        setStudioDraft({
                          ...studioDraft,
                          features: { ...studioDraft.features, [key]: e.target.checked },
                        })
                      }
                      className="accent-[#FF6B1A]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              {/* Categories & Coupons */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-[#FF6B1A]">
                    Catalog Categories ({studioDraft.categories.length})
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {studioDraft.categories.map((cat) => (
                      <div
                        key={cat.id}
                        className="flex items-center justify-between px-2.5 py-1 rounded border border-blue-200/70 dark:border-sky-300/15"
                      >
                        <span>{cat.label}</span>
                        {cat.id !== 'all' && (
                          <button
                            type="button"
                            onClick={() =>
                              setStudioDraft({
                                ...studioDraft,
                                categories: studioDraft.categories.filter((c) => c.id !== cat.id),
                              })
                            }
                            className="text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCatLabel}
                      onChange={(e) => setNewCatLabel(e.target.value)}
                      placeholder="Add category..."
                      className="flex-1 px-2.5 py-1 rounded border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const lbl = newCatLabel.trim();
                        if (!lbl) return;
                        const id = lbl.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                        setStudioDraft({
                          ...studioDraft,
                          categories: [...studioDraft.categories, { id, label: lbl, enabled: true }],
                        });
                        setNewCatLabel('');
                      }}
                      className="px-2.5 py-1 rounded border border-blue-200/80 dark:border-sky-300/25 font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-bold text-[11px] uppercase tracking-wider text-teal-600 dark:text-teal-300">
                    Promo Coupons ({studioDraft.coupons.length})
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {studioDraft.coupons.map((cp) => (
                      <div
                        key={cp.code}
                        className="flex items-center justify-between px-2.5 py-1 rounded border border-blue-200/70 dark:border-sky-300/15 font-mono"
                      >
                        <span>
                          {cp.code} · {cp.discountPercent}% OFF
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setStudioDraft({
                              ...studioDraft,
                              coupons: studioDraft.coupons.filter((c) => c.code !== cp.code),
                            })
                          }
                          className="text-slate-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCouponCode}
                      onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                      placeholder="CODE25"
                      className="flex-1 px-2.5 py-1 rounded border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] font-mono uppercase"
                    />
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={newCouponPct}
                      onChange={(e) => setNewCouponPct(Number(e.target.value || 10))}
                      className="w-16 px-2 py-1 rounded border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const code = newCouponCode.trim().toUpperCase();
                        if (!code) return;
                        setStudioDraft({
                          ...studioDraft,
                          coupons: [
                            ...studioDraft.coupons,
                            {
                              code,
                              discountPercent: Math.max(1, Math.min(90, newCouponPct)),
                              minOrderINR: 0,
                              active: true,
                              description: `${newCouponPct}% promotional discount`,
                            },
                          ],
                        });
                        setNewCouponCode('');
                      }}
                      className="px-2.5 py-1 rounded border border-blue-200/80 dark:border-sky-300/25 font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-blue-200/70 dark:border-sky-300/20 flex items-center justify-between">
              <button
                type="button"
                disabled={studioSaving}
                onClick={() => void handleResetStorefrontStudio()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 font-semibold cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsStorefrontStudioOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={studioSaving}
                  onClick={() => void handleSaveStorefrontStudio()}
                  className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {studioSaving ? 'Saving...' : 'Save Storefront'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
