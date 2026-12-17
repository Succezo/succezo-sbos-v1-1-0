import React, { useState, useEffect } from 'react';
import {
  Building2,
  UserCheck,
  Users,
  Database,
  ShieldCheck,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Globe,
  Server,
} from 'lucide-react';
import {
  BusinessEntityType,
  OperatingMode,
  TenantBusinessProfile,
  WorkspaceDataMode,
} from '../types';
import { INDUSTRY_PACKS, IndustryPackId } from '../data/industryPacks';
import {
  useI18n,
  SCHEDULED_LANGUAGES_REGISTRY,
  getTranslationCoverageReport,
  IndianLanguageCode,
} from '../i18n';
import {
  CURRENCY_REGISTRY,
  CurrencyCode,
  setAppCurrency,
} from '../utils/currencyFormatter';
import { getContrastingTextColor } from '../utils/brandingTheme';
import {
  isValidEmail,
  isValidIndianGst,
  isValidIndianIfsc,
  isValidIndianPan,
  isValidPincodeOrZip,
  isValidUpiVpa,
} from '../utils/fieldValidation';

interface BusinessSetupProfileProps {
  profile: TenantBusinessProfile;
  onSaveProfile: (updated: TenantBusinessProfile) => Promise<void> | void;
  onSwitchDataMode: (mode: WorkspaceDataMode) => void;
  accentColor?: string;
}

interface RuntimeHealthSnapshot {
  status: string;
  db: {
    configuredProvider: string;
    activeEngine: string;
  };
  ai: {
    geminiConfigured: boolean;
    ollamaConfigured: boolean;
    defaultRoutingPolicy: string;
  };
  deployment?: {
    hostingProfile: string;
    ragEngine: string;
    queueEngine: string;
    storageEngine: string;
    sharedMaxBpsKbps: number;
    sharedMaxUploadMb: number;
    sharedMaxConcurrentJobs: number;
  };
  uptimeSec: number;
}

const ENTITY_OPTIONS: { value: BusinessEntityType; label: string; hint: string }[] = [
  { value: 'sole_proprietorship', label: 'Sole Proprietorship', hint: 'Individual proprietor with GST/Udyam' },
  { value: 'opc', label: 'One Person Company (OPC)', hint: 'MCA-registered single-director entity' },
  { value: 'freelancer', label: 'Independent Consultant / Solo Creator', hint: 'Professional services (44ADA)' },
  { value: 'llp', label: 'Limited Liability Partnership (LLP)', hint: 'Partners + Form 8/11 statutory filings' },
  { value: 'pvt_ltd', label: 'Private Limited Company', hint: 'Board, ROC AOC-4/MGT-7 & statutory audit' },
  { value: 'partnership', label: 'Partnership Firm', hint: 'Registered partnership deed' },
  { value: 'trust_ngo', label: 'Trust / Section 8 / NGO / Society', hint: '12A/80G, grant & donor accounting' },
  { value: 'huf', label: 'Hindu Undivided Family (HUF)', hint: 'Separate PAN, ITR-2/3 & family holdings' },
  { value: 'corporation', label: 'Public Ltd / International Corp (LLC/Inc)', hint: 'Multi-entity corporate & board governance' },
  { value: 'other', label: 'Other / Cooperative / Custom Entity', hint: 'Flexible statutory & ledger setup' },
];

type TaxRegimeId = 'india_gst' | 'global_vat' | 'sales_tax' | 'tax_exempt';

const TAX_REGIME_OPTIONS: Array<{
  id: TaxRegimeId;
  label: string;
  taxLabel: string;
  taxIdLabel: string;
  fyStartMonth: number;
  countryCode: string;
}> = [
  { id: 'india_gst', label: 'India GST (CGST + SGST / IGST)', taxLabel: 'GST', taxIdLabel: 'GSTIN', fyStartMonth: 4, countryCode: 'IN' },
  { id: 'global_vat', label: 'UK / EU / International VAT', taxLabel: 'VAT', taxIdLabel: 'VAT ID', fyStartMonth: 1, countryCode: 'GLOBAL' },
  { id: 'sales_tax', label: 'US / Canada Sales Tax', taxLabel: 'Sales Tax', taxIdLabel: 'EIN / State Tax ID', fyStartMonth: 1, countryCode: 'US' },
  { id: 'tax_exempt', label: 'Zero-Tax / Exempt / Nonprofit', taxLabel: 'Tax', taxIdLabel: 'Registration ID', fyStartMonth: 1, countryCode: 'GLOBAL' },
];

const BUSINESS_ARCHETYPE_PRESETS: Array<{
  id: string;
  title: string;
  subtitle: string;
  packId: IndustryPackId;
  operatingMode: OperatingMode;
  entityType: BusinessEntityType;
}> = [
  { id: 'retail', title: 'Retail & Multi-Counter POS', subtitle: 'Barcode checkout, omnichannel stock, loyalty', packId: 'retail_pos', operatingMode: 'team', entityType: 'pvt_ltd' },
  { id: 'services', title: 'Agency / SaaS / Consulting', subtitle: 'Retainers, DRM contracts, project time billing', packId: 'solo_consultant', operatingMode: 'solo', entityType: 'freelancer' },
  { id: 'healthcare', title: 'Clinic / Pharmacy / Lab', subtitle: 'Batch expiry FEFO, appointments, billing', packId: 'pharma_medical', operatingMode: 'team', entityType: 'llp' },
  { id: 'food', title: 'Restaurant / Cafe / Cloud Kitchen', subtitle: 'Menu tables, fast POS KOT, recipe stock', packId: 'restaurant_cloud_kitchen', operatingMode: 'team', entityType: 'partnership' },
  { id: 'manufacturing', title: 'Manufacturing & Wholesale', subtitle: 'BoM, shopfloor lots, B2B distributor orders', packId: 'manufacturing_lite', operatingMode: 'team', entityType: 'pvt_ltd' },
  { id: 'realestate', title: 'Real Estate & Construction', subtitle: 'BOQ milestones, unit ledger, escrow invoices', packId: 'construction_realestate', operatingMode: 'team', entityType: 'pvt_ltd' },
  { id: 'wellness', title: 'Salon, Spa & Fitness', subtitle: 'Bookings, staff commissions, memberships', packId: 'salon_wellness', operatingMode: 'team', entityType: 'sole_proprietorship' },
  { id: 'education', title: 'Education, Academy & NGO', subtitle: 'Cohorts, LMS, donor/fee compliance', packId: 'education_institution', operatingMode: 'team', entityType: 'trust_ngo' },
];

export const BusinessSetupProfile: React.FC<BusinessSetupProfileProps> = ({
  profile,
  onSaveProfile,
  onSwitchDataMode,
  accentColor = '#d97706',
}) => {
  const { locale, setLocale, t } = useI18n();
  const [form, setForm] = useState<TenantBusinessProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmCleanSwitch, setConfirmCleanSwitch] = useState(false);
  const [runtimeHealth, setRuntimeHealth] = useState<RuntimeHealthSnapshot | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [showAllLanguages, setShowAllLanguages] = useState(false);

  const activePackId: IndustryPackId = form.industryPack || 'solo_consultant';
  const activePack = INDUSTRY_PACKS[activePackId] || INDUSTRY_PACKS.solo_consultant;
  const coverage = getTranslationCoverageReport();

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  useEffect(() => {
    let mounted = true;
    fetch('/api/ready')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (mounted) {
          setRuntimeHealth(data);
          setRuntimeError(null);
        }
      })
      .catch((err) => {
        if (mounted) setRuntimeError(err?.message || 'Unable to reach /api/ready');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanBusinessName = form.businessName.trim();
    const cleanEmail = (form.supportEmail || '').trim();
    const cleanPan = (form.pan || '').trim().toUpperCase();
    const cleanGstin = (form.gstin || '').trim().toUpperCase();
    const cleanIfsc = (form.ifscCode || '').trim().toUpperCase();
    const cleanUpi = (form.upiVpa || '').trim();
    const cleanPincode = (form.pincode || '').trim();
    const cleanPrefix = (form.invoicePrefix || '').trim();
    const nextNum = Number(form.nextInvoiceNumber ?? 1);
    const regime: TaxRegimeId =
      form.taxRegime || (form.baseCurrency === 'INR' ? 'india_gst' : 'global_vat');

    if (!cleanBusinessName || cleanBusinessName.length > 160) {
      setNotice({ type: 'err', text: 'Business display name is required (1-160 characters).' });
      return;
    }
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      setNotice({ type: 'err', text: 'Please provide a valid support / billing email address.' });
      return;
    }
    if (regime === 'india_gst' && cleanPan && !isValidIndianPan(cleanPan)) {
      setNotice({ type: 'err', text: 'Invalid PAN format. Expected 10 characters (e.g. ABCDE1234F).' });
      return;
    }
    if (regime === 'india_gst' && cleanGstin && !isValidIndianGst(cleanGstin)) {
      setNotice({ type: 'err', text: 'Invalid Indian GSTIN format. Expected 15 characters (e.g. 27AABCU9603R1ZM).' });
      return;
    }
    if (form.baseCurrency === 'INR' && cleanIfsc && !isValidIndianIfsc(cleanIfsc)) {
      setNotice({ type: 'err', text: 'Invalid IFSC format. Expected 11 characters (e.g. HDFC0001234).' });
      return;
    }
    if (form.baseCurrency === 'INR' && cleanUpi && !isValidUpiVpa(cleanUpi)) {
      setNotice({ type: 'err', text: 'Invalid UPI VPA format (e.g. merchant@hdfcbank).' });
      return;
    }
    if (cleanPincode && !isValidPincodeOrZip(cleanPincode)) {
      setNotice({ type: 'err', text: 'Invalid PIN / Postal Code format.' });
      return;
    }
    if (cleanPrefix.length > 24) {
      setNotice({ type: 'err', text: 'Invoice prefix must be 24 characters or fewer.' });
      return;
    }
    if (!Number.isInteger(nextNum) || nextNum < 1) {
      setNotice({ type: 'err', text: 'Next invoice number must be a positive integer.' });
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        ...form,
        businessName: cleanBusinessName,
        legalName: (form.legalName || '').trim(),
        supportEmail: cleanEmail,
        pan: cleanPan,
        gstin: cleanGstin,
        ifscCode: cleanIfsc,
        upiVpa: cleanUpi,
        pincode: cleanPincode,
        invoicePrefix: cleanPrefix || 'INV',
        nextInvoiceNumber: nextNum,
        locale,
        updatedAt: new Date().toISOString(),
      });
      setNotice({ type: 'ok', text: 'Business identity, industry pack & operating mode saved.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save business profile.' });
    } finally {
      setSaving(false);
    }
  };

  const setField = <K extends keyof TenantBusinessProfile>(key: K, value: TenantBusinessProfile[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectPack = (packId: IndustryPackId) => {
    const def = INDUSTRY_PACKS[packId];
    setForm((prev) => ({
      ...prev,
      industryPack: packId,
      industry: def.name,
      operatingMode: def.defaultOperatingMode,
    }));
  };

  const handleApplyArchetype = (preset: (typeof BUSINESS_ARCHETYPE_PRESETS)[number]) => {
    const def = INDUSTRY_PACKS[preset.packId];
    setForm((prev) => ({
      ...prev,
      industryPack: preset.packId,
      industry: def?.name || preset.title,
      operatingMode: preset.operatingMode,
      entityType: preset.entityType,
    }));
    setNotice({
      type: 'ok',
      text: `Applied "${preset.title}" business template. Review currency/details below and click Save Changes.`,
    });
  };

  const activeTaxRegime: TaxRegimeId =
    form.taxRegime || (form.baseCurrency === 'INR' ? 'india_gst' : 'global_vat');
  const activeTaxMeta =
    TAX_REGIME_OPTIONS.find((opt) => opt.id === activeTaxRegime) || TAX_REGIME_OPTIONS[0];

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5" style={{ color: accentColor }} />
            <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
              Business Identity, Entity Setup &amp; Operating Mode
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Configure your legal registration, statutory GST/PAN identifiers, industry pack, live UI language, and Clean Production workspace mode.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          style={{ backgroundColor: accentColor, color: getContrastingTextColor(accentColor) }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60 shadow-sm shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving Profile...' : t('action.save')}</span>
        </button>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg text-xs border flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Quick-Start Business Archetype Selector (Fits Any Industry Worldwide) */}
      <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-950 dark:text-neutral-100">
              1-Click Business Type Setup
            </h3>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
              Tailors navigation tabs, tax categories, POS scanner rules, and CRM custom fields for any type of business.
            </p>
          </div>
          <span className="font-mono text-[10px] text-neutral-500 uppercase">
            Active Sector: {activePack.name}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {BUSINESS_ARCHETYPE_PRESETS.map((preset) => {
            const isSelected = activePackId === preset.packId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyArchetype(preset)}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                    : 'bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                }`}
              >
                <div className="text-xs font-bold leading-snug">{preset.title}</div>
                <div
                  className={`text-[10px] mt-0.5 leading-snug ${
                    isSelected ? 'text-neutral-300 dark:text-neutral-600' : 'text-neutral-500'
                  }`}
                >
                  {preset.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Operating Mode + Workspace Data Mode Switchers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center justify-between">
            <span>Workspace Operating Mode</span>
            <span className="font-mono text-[10px] uppercase text-neutral-600 dark:text-neutral-400">
              {form.operatingMode === 'solo' ? t('mode.solo') : t('mode.team')}
            </span>
          </div>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Solo Mode surfaces Founder Cockpit, Double-Entry Ledger, Contracts, and Compliance directly while tucking away multi-branch HRMS clutter.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {([
              { id: 'solo', label: t('mode.solo'), icon: UserCheck },
              { id: 'team', label: t('mode.team'), icon: Users },
            ] as { id: OperatingMode; label: string; icon: any }[]).map((opt) => {
              const Icon = opt.icon;
              const active = form.operatingMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setField('operatingMode', opt.id)}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                    active
                      ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                      : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center justify-between">
            <span>Workspace Data Mode</span>
            <span className="font-mono text-[10px] uppercase text-neutral-600 dark:text-neutral-400">
              {profile.dataMode === 'clean_production' ? t('mode.clean_production') : t('mode.demo_sandbox')}
            </span>
          </div>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Clean Production Mode starts with zero sample transactions so every KPI reflects real bookings, expenses, and journals.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (profile.dataMode !== 'clean_production') {
                  setConfirmCleanSwitch(true);
                }
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                profile.dataMode === 'clean_production'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('mode.clean_production')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setField('dataMode', 'demo_sandbox');
                onSwitchDataMode('demo_sandbox');
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                profile.dataMode === 'demo_sandbox'
                  ? 'bg-amber-500 text-neutral-950 border-amber-500'
                  : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>{t('mode.demo_sandbox')}</span>
            </button>
          </div>
          {confirmCleanSwitch && (
            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-[11px] flex items-center justify-between gap-2">
              <span className="text-amber-900 dark:text-amber-200">
                Switch workspace to Clean Production Mode? Sample demo orders/leads will be hidden from live cockpit totals.
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmCleanSwitch(false);
                    setField('dataMode', 'clean_production');
                    onSwitchDataMode('clean_production');
                  }}
                  className="px-2.5 py-1 rounded bg-neutral-950 text-white font-semibold cursor-pointer"
                >
                  {t('action.confirm')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCleanSwitch(false)}
                  className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 cursor-pointer"
                >
                  {t('action.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Industry Pack & Localization + Live Runtime Provider Inspection */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Industry Pack Selector */}
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
            <Layers className="w-4 h-4" style={{ color: accentColor }} />
            <span>{t('pack.label')}</span>
          </div>
          <select
            value={activePackId}
            onChange={(e) => handleSelectPack(e.target.value as IndustryPackId)}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          >
            {Object.values(INDUSTRY_PACKS).map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.name}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
            {activePack.description}
          </p>
          <div className="flex flex-wrap gap-2 text-[10px] font-mono text-neutral-500">
            <span className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700">
              Tax: {activePack.defaultTaxCategory}
            </span>
            <span className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700">
              3D Stage: {activePack.enables3DShowcase ? 'Opt-In Enabled' : 'Disabled (Light Core)'}
            </span>
          </div>
        </div>

        {/* Language & Regional Script Selector */}
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Globe className="w-4 h-4" style={{ color: accentColor }} />
              <span>{t('locale.language_label')}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowAllLanguages((v) => !v)}
              className="text-[10px] font-mono underline text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            >
              {showAllLanguages ? 'Hide 22 Registry' : `22 Scheduled (${coverage.totalKeys} keys)`}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['en', 'ta'] as IndianLanguageCode[]).map((code) => {
              const lang = SCHEDULED_LANGUAGES_REGISTRY.find((l) => l.code === code)!;
              const active = locale === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setLocale(code);
                    setField('locale', code);
                  }}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-all ${
                    active
                      ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 border-neutral-950 dark:border-white'
                      : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                  }`}
                >
                  {lang.nativeName} ({lang.englishName})
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
            English &amp; தமிழ் (Tamil) carry 100% verified dictionary parity. Architecture supports all 22 Indian Scheduled Languages with automatic RTL direction for Urdu, Kashmiri &amp; Sindhi.
          </p>

          {showAllLanguages && (
            <div className="max-h-36 overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-lg bg-white dark:bg-neutral-950 divide-y divide-neutral-200 dark:divide-neutral-800">
              {coverage.languages.map((lang) => (
                <div key={lang.code} className="px-2.5 py-1.5 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-neutral-800 dark:text-neutral-200">
                    {lang.englishName} ({lang.code})
                  </span>
                  <span className="tabular-nums text-neutral-500">
                    {lang.coveragePercent}% · {lang.status === 'verified_operational' ? 'Operational' : 'Extensible'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Read-only Runtime & DB Provider Inspection */}
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
            <Server className="w-4 h-4" style={{ color: accentColor }} />
            <span>Runtime &amp; Database Inspection</span>
          </div>
          {runtimeError ? (
            <div className="text-[11px] font-mono text-rose-700 dark:text-rose-400">
              Runtime check unavailable: {runtimeError}
            </div>
          ) : runtimeHealth ? (
            <div className="space-y-1.5 text-[11px] font-mono">
              <div className="flex justify-between">
                <span className="text-neutral-500">DB_PROVIDER:</span>
                <span className="text-neutral-900 dark:text-neutral-100 font-semibold uppercase">
                  {runtimeHealth.db.configuredProvider}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Active Engine:</span>
                <span className="text-neutral-900 dark:text-neutral-100">{runtimeHealth.db.activeEngine}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Gemini Cloud AI:</span>
                <span className="text-neutral-900 dark:text-neutral-100">
                  {runtimeHealth.ai.geminiConfigured ? 'Configured' : 'Unconfigured'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Ollama Local AI:</span>
                <span className="text-neutral-900 dark:text-neutral-100">
                  {runtimeHealth.ai.ollamaConfigured ? 'Configured' : 'Unconfigured'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">AI Policy:</span>
                <span className="text-neutral-900 dark:text-neutral-100">{runtimeHealth.ai.defaultRoutingPolicy}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Server Uptime:</span>
                <span className="tabular-nums text-neutral-900 dark:text-neutral-100">{runtimeHealth.uptimeSec}s</span>
              </div>
              {runtimeHealth.deployment && (
                <>
                  <div className="flex justify-between pt-1.5 mt-1.5 border-t border-neutral-200 dark:border-neutral-800">
                    <span className="text-neutral-500">Hosting Profile:</span>
                    <span className="text-neutral-900 dark:text-neutral-100 font-semibold">
                      {runtimeHealth.deployment.hostingProfile === 'vps_docker' ? 'Self-Hosted VPS' : 'Shared / Edge'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">RAG &amp; Queue:</span>
                    <span className="text-neutral-900 dark:text-neutral-100">
                      {runtimeHealth.deployment.ragEngine} · {runtimeHealth.deployment.queueEngine}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">BPS Stream Cap:</span>
                    <span className="tabular-nums text-neutral-900 dark:text-neutral-100">
                      {runtimeHealth.deployment.sharedMaxBpsKbps} kbps ({runtimeHealth.deployment.sharedMaxUploadMb} MB max)
                    </span>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="text-[11px] font-mono text-neutral-500">Inspecting /api/ready...</div>
          )}
        </div>
      </div>

      {/* Business Identity Fields */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800">
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Brand / Trading Name *
          </label>
          <input
            type="text"
            required
            value={form.businessName}
            onChange={(e) => setField('businessName', e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Registered Legal Name
          </label>
          <input
            type="text"
            value={form.legalName}
            onChange={(e) => setField('legalName', e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Entity Constitution
          </label>
          <select
            value={form.entityType}
            onChange={(e) => setField('entityType', e.target.value as BusinessEntityType)}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          >
            {ENTITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Base Workspace Currency *
          </label>
          <select
            value={form.baseCurrency || 'INR'}
            onChange={(e) => {
              const nextCur = e.target.value as CurrencyCode;
              setField('baseCurrency', nextCur);
              setAppCurrency(nextCur);
            }}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
          >
            {Object.values(CURRENCY_REGISTRY).map((cur) => (
              <option key={cur.code} value={cur.code}>
                {cur.code} ({cur.symbol}) · {cur.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Taxation &amp; Compliance Regime
          </label>
          <select
            value={activeTaxRegime}
            onChange={(e) => {
              const regimeId = e.target.value as TaxRegimeId;
              const opt = TAX_REGIME_OPTIONS.find((r) => r.id === regimeId) || TAX_REGIME_OPTIONS[0];
              setForm((prev) => ({
                ...prev,
                taxRegime: regimeId,
                taxLabel: opt.taxLabel,
                taxIdLabel: opt.taxIdLabel,
                countryCode: opt.countryCode,
                financialYearStartMonth: opt.fyStartMonth,
              }));
            }}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          >
            {TAX_REGIME_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            {activeTaxRegime === 'india_gst' ? 'PAN (10-Character Tax ID)' : 'Business Registration / Tax ID'}
          </label>
          <input
            type="text"
            maxLength={24}
            value={form.pan}
            onChange={(e) => setField('pan', e.target.value.toUpperCase())}
            placeholder={activeTaxRegime === 'india_gst' ? 'ABCDE1234F' : 'EIN / Reg # (optional)'}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono uppercase"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            {activeTaxMeta.taxIdLabel} (optional if exempt)
          </label>
          <input
            type="text"
            maxLength={24}
            value={form.gstin}
            onChange={(e) => setField('gstin', e.target.value.toUpperCase())}
            placeholder={activeTaxRegime === 'india_gst' ? '27ABCDE1234F1Z5' : 'VAT / Tax ID #'}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono uppercase"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            {activeTaxRegime === 'india_gst' ? 'Udyam / CIN / LLPIN' : 'Company Incorporation #'}
          </label>
          <input
            type="text"
            value={form.cinOrLlpin || form.udyamNumber || ''}
            onChange={(e) => setField('cinOrLlpin', e.target.value.toUpperCase())}
            placeholder={activeTaxRegime === 'india_gst' ? 'UDYAM-MH-00-0000000 or U72900...' : 'CORP-REG-0001'}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono uppercase"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Invoice Prefix
          </label>
          <input
            type="text"
            value={form.invoicePrefix}
            onChange={(e) => setField('invoicePrefix', e.target.value.toUpperCase())}
            placeholder="INV-FY26-"
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Next Invoice Sequence #
          </label>
          <input
            type="number"
            min={1}
            value={form.nextInvoiceNumber}
            onChange={(e) => setField('nextInvoiceNumber', Math.max(1, Number(e.target.value) || 1))}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono tabular-nums"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Financial Year Start Month
          </label>
          <select
            value={form.financialYearStartMonth}
            onChange={(e) => setField('financialYearStartMonth', Number(e.target.value))}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          >
            <option value={4}>April (FY: Apr – Mar)</option>
            <option value={1}>January (Calendar Year: Jan – Dec)</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            {form.baseCurrency === 'INR' ? 'Business UPI VPA (Dynamic QR)' : 'Instant Payment Handle / PayID / UPI'}
          </label>
          <input
            type="text"
            value={form.upiVpa}
            onChange={(e) => setField('upiVpa', e.target.value.trim())}
            placeholder={form.baseCurrency === 'INR' ? 'yourcompany@bankupi' : 'pay.yourcompany.com or handle'}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Bank Name &amp; {form.baseCurrency === 'INR' ? 'IFSC' : 'SWIFT / Routing'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={form.bankName}
              onChange={(e) => setField('bankName', e.target.value)}
              placeholder={form.baseCurrency === 'INR' ? 'HDFC / ICICI' : 'Bank Name'}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
            />
            <input
              type="text"
              value={form.ifscCode}
              onChange={(e) => setField('ifscCode', e.target.value.toUpperCase())}
              placeholder={form.baseCurrency === 'INR' ? 'HDFC0000001' : 'SWIFT / Routing'}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono uppercase"
            />
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Support Email
          </label>
          <input
            type="email"
            value={form.supportEmail}
            onChange={(e) => setField('supportEmail', e.target.value)}
            placeholder="founder@succezo.internal"
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
            Registered Office Address
          </label>
          <input
            type="text"
            value={form.addressLine}
            onChange={(e) => setField('addressLine', e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setField('city', e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">State</label>
            <input
              type="text"
              value={form.state}
              onChange={(e) => setField('state', e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">PIN</label>
            <input
              type="text"
              value={form.pincode}
              onChange={(e) => setField('pincode', e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs font-mono"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-2">
        <span className="font-mono">
          Tenant Key: <strong className="text-neutral-800 dark:text-neutral-200">{profile.tenantId}</strong>
        </span>
        <button
          type="button"
          onClick={() => setForm(profile)}
          className="inline-flex items-center gap-1 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset Unsaved Edits</span>
        </button>
      </div>
    </form>
  );
};
