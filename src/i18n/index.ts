import { useState, useEffect, useCallback } from 'react';

export type SupportedLocaleCode = 'en' | 'ta';

export type IndianLanguageCode =
  | 'en'
  | 'as'
  | 'bn'
  | 'brx'
  | 'doi'
  | 'gu'
  | 'hi'
  | 'kn'
  | 'ks'
  | 'kok'
  | 'mai'
  | 'ml'
  | 'mni'
  | 'mr'
  | 'ne'
  | 'or'
  | 'pa'
  | 'sa'
  | 'sat'
  | 'sd'
  | 'ta'
  | 'te'
  | 'ur';

export interface LanguagePackMeta {
  code: IndianLanguageCode;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  status: 'verified_operational' | 'extensible_pack_ready';
  reviewStatus: 'human_verified' | 'fallback_en';
}

export const SCHEDULED_LANGUAGES_REGISTRY: LanguagePackMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', status: 'verified_operational', reviewStatus: 'human_verified' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', dir: 'ltr', status: 'verified_operational', reviewStatus: 'human_verified' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'or', nativeName: 'ଓଡ଼ିଆ', englishName: 'Odia', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'as', nativeName: 'অসমীয়া', englishName: 'Assamese', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', dir: 'rtl', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'ks', nativeName: 'कॉशुर / كٲشُر', englishName: 'Kashmiri', dir: 'rtl', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'sd', nativeName: 'سنڌي', englishName: 'Sindhi', dir: 'rtl', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'kok', nativeName: 'कोंकणी', englishName: 'Konkani', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'mni', nativeName: 'মৈতৈলোন্', englishName: 'Manipuri (Meitei)', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'ne', nativeName: 'नेपाली', englishName: 'Nepali', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'sa', nativeName: 'संस्कृतम्', englishName: 'Sanskrit', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'mai', nativeName: 'मैथिली', englishName: 'Maithili', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'doi', nativeName: 'डोगरी', englishName: 'Dogri', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'brx', nativeName: 'बड़ो', englishName: 'Bodo', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
  { code: 'sat', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', englishName: 'Santali', dir: 'ltr', status: 'extensible_pack_ready', reviewStatus: 'fallback_en' },
];

export interface TranslationDictionary {
  'app.name': string;
  'app.tagline': string;
  'nav.cockpit': string;
  'nav.industry_intelligence': string;
  'nav.analytics_dashboard': string;
  'nav.finance': string;
  'nav.contracts': string;
  'nav.compliance': string;
  'nav.setup': string;
  'nav.crm': string;
  'nav.billing': string;
  'nav.pos': string;
  'nav.inventory': string;
  'nav.returns_damages': string;
  'nav.qr': string;
  'nav.qr_asset_engine': string;
  'nav.staff_vcards': string;
  'nav.growth': string;
  'nav.social': string;
  'nav.bookings': string;
  'nav.tasks': string;
  'nav.support': string;
  'nav.lms': string;
  'nav.workspace_suite': string;
  'nav.integrations': string;
  'nav.hrms': string;
  'nav.payroll': string;
  'nav.field_expenses': string;
  'nav.workflows': string;
  'nav.platform_governance': string;
  'nav.blueprint_architecture': string;
  'nav.seo': string;
  'nav.verticals_hub': string;
  'nav.hospitality_ops': string;
  'nav.healthcare_pharma': string;
  'nav.agro_dairy': string;
  'nav.auto_electronics': string;
  'nav.institution_logistics': string;
  'nav.manufacturing_bom': string;
  'nav.real_estate_boq': string;
  'nav.jewellery_bullion': string;
  'nav.salon_studio': string;
  'nav.commerce': string;
  'nav.sales': string;
  'nav.ecommerce': string;
  'nav.dine': string;
  'nav.food_restaurant': string;
  'nav.reviews': string;
  'nav.reputation_management': string;
  'nav.finance_fpa': string;
  'nav.onboarding': string;
  'nav.notifications': string;
  'nav.communication_hub': string;
  'nav.cms': string;
  'nav.landing_cms': string;
  'nav.customization': string;
  'nav.surveys': string;
  'nav.ai_service': string;
  'nav.multi_agent': string;
  'nav.database': string;
  'nav.storage': string;
  'nav.seed_data': string;
  'nav.iot': string;
  'nav.education': string;
  'nav.module_diagnostics': string;
  'nav.module_health_heatmap': string;
  'nav.cross_functional_flows': string;
  'mode.solo': string;
  'mode.team': string;
  'mode.clean_production': string;
  'mode.demo_sandbox': string;
  'action.save': string;
  'action.cancel': string;
  'action.confirm': string;
  'action.search': string;
  'action.back_to_site': string;
  'status.online': string;
  'status.offline': string;
  'status.pending_sync': string;
  'cockpit.today_heading': string;
  'cockpit.cash_position': string;
  'cockpit.receivables': string;
  'cockpit.due_tasks': string;
  'cockpit.compliance_alerts': string;
  'pack.label': string;
  'pack.horology_note': string;
  'locale.language_label': string;
}

const EN_CATALOG: TranslationDictionary = {
  'app.name': 'Succezo Business OS',
  'app.tagline': 'India-first Solo Founder & Multi-Branch Business Operating System',
  'nav.cockpit': 'Founder Cockpit',
  'nav.industry_intelligence': 'Industry Intelligence',
  'nav.analytics_dashboard': 'Analytics Dashboard',
  'nav.finance': 'Accounting & GST',
  'nav.contracts': 'Contracts & Retainers',
  'nav.compliance': 'Compliance',
  'nav.setup': 'Business Setup',
  'nav.crm': 'CRM Pipeline 360',
  'nav.billing': 'GST Invoicing',
  'nav.pos': 'POS Terminal',
  'nav.inventory': 'Inventory & Warehouse',
  'nav.returns_damages': 'Returns & Damages',
  'nav.qr': 'QR Collateral Studio',
  'nav.qr_asset_engine': 'Asset & Inventory QR',
  'nav.staff_vcards': 'Staff vCards',
  'nav.growth': 'Growth Studio (GBP)',
  'nav.social': 'Social Suite',
  'nav.bookings': 'Appointments',
  'nav.tasks': 'Projects & Tasks',
  'nav.support': 'Support Helpdesk',
  'nav.lms': 'Academy LMS',
  'nav.workspace_suite': 'Google Workspace & AI',
  'nav.integrations': 'Integrations Hub',
  'nav.hrms': 'HRMS Core',
  'nav.payroll': 'Payroll & Statutory Tax',
  'nav.field_expenses': 'Field Expenses',
  'nav.workflows': 'Workflow Automation',
  'nav.platform_governance': 'AI Agents, RAG & Infra',
  'nav.blueprint_architecture': 'Architecture & Blueprint',
  'nav.seo': 'SEO Manager',
  'nav.verticals_hub': 'Industry Verticals (28+)',
  'nav.hospitality_ops': 'Dining, Hotels & Gym',
  'nav.healthcare_pharma': 'Pharma & Healthcare',
  'nav.agro_dairy': 'Farming, Dairy & Cold-Chain',
  'nav.auto_electronics': 'Auto, Electronics & AMC',
  'nav.institution_logistics': 'Edu, Fleet & India Suites',
  'nav.manufacturing_bom': 'Manufacturing BoM & Floor',
  'nav.real_estate_boq': 'Real Estate & BOQ',
  'nav.jewellery_bullion': 'Jewellery HUID & Karigar',
  'nav.salon_studio': 'Salon, Spa & Memberships',
  'nav.commerce': 'Commerce Core',
  'nav.sales': 'Sales & Pipeline',
  'nav.ecommerce': 'Ecommerce Storefront',
  'nav.dine': 'Dine (Guest Table QR)',
  'nav.food_restaurant': 'Food & Kitchen KDS',
  'nav.reviews': 'Reviews & Reputation',
  'nav.reputation_management': 'Reputation Management',
  'nav.finance_fpa': 'Finance FP&A & Treasury',
  'nav.onboarding': 'Onboarding Engine',
  'nav.notifications': 'Notifications Service',
  'nav.communication_hub': 'Communication-Hub',
  'nav.cms': 'CMS Content Hub',
  'nav.landing_cms': 'Landing-CMS Builder',
  'nav.customization': 'Customization & Flags',
  'nav.surveys': 'Surveys & NPS',
  'nav.ai_service': 'AI-Service Gateway',
  'nav.multi_agent': 'Multi-Agent Runtime',
  'nav.database': 'Database Governance',
  'nav.storage': 'Storage & Objects',
  'nav.seed_data': 'Seed-Data Sandbox',
  'nav.iot': 'IoT Fleet & Edge',
  'nav.education': 'Education Platform',
  'nav.module_diagnostics': 'System Diagnostics',
  'nav.module_health_heatmap': 'Module Health Heatmap',
  'nav.cross_functional_flows': 'Cross-Functional Flow Hub',
  'mode.solo': 'Solo Founder / OPC',
  'mode.team': 'Team / Multi-Staff',
  'mode.clean_production': 'Clean Production Ledger',
  'mode.demo_sandbox': 'Demo Sandbox',
  'action.save': 'Save Changes',
  'action.cancel': 'Cancel',
  'action.confirm': 'Confirm',
  'action.search': 'Search workspace',
  'action.back_to_site': 'Back to Public Site',
  'status.online': 'Online',
  'status.offline': 'Offline (Outbox Queued)',
  'status.pending_sync': 'Pending Sync',
  'cockpit.today_heading': 'Today — Founder Priority Command',
  'cockpit.cash_position': 'Cash & Bank Position',
  'cockpit.receivables': 'Receivables & Invoices Due',
  'cockpit.due_tasks': 'Deliverables & Tasks Due',
  'cockpit.compliance_alerts': 'Compliance & Renewal Deadlines',
  'pack.label': 'Industry Pack',
  'pack.horology_note': 'Luxury showcase and 3D stage isolated inside the optional Horology Luxury pack.',
  'locale.language_label': 'Language / மொழி',
};

const TA_CATALOG: TranslationDictionary = {
  'app.name': 'சக்செசோ வணிக இயங்குதளம் (Succezo OS)',
  'app.tagline': 'தனிநபர் தொழில்முனைவோர் மற்றும் பல கிளை நிறுவனங்களுக்கான முழுமையான வணிக இயங்குதளம்',
  'nav.cockpit': 'நிறுவனர் முகப்பு',
  'nav.industry_intelligence': 'தொழில் துறை நுண்ணறிவு',
  'nav.analytics_dashboard': 'பகுப்பாய்வு டாஷ்போர்டு',
  'nav.finance': 'கணக்கியல் & ஜிஎஸ்டி',
  'nav.contracts': 'ஒப்பந்தங்கள் & சேவைகள்',
  'nav.compliance': 'இணக்கப் பட்டியல்',
  'nav.setup': 'நிறுவன அமைப்புகள்',
  'nav.crm': 'வாடிக்கையாளர் உறவு (CRM)',
  'nav.billing': 'ஜிஎஸ்டி விலைப்பட்டியல்',
  'nav.pos': 'விற்பனை முனையம் (POS)',
  'nav.inventory': 'சரக்கு & கிடங்கு மேலாண்மை',
  'nav.returns_damages': 'திரும்பப் பெறுதல் & சேதம்',
  'nav.qr': 'QR குறியீடு உருவாக்கி',
  'nav.qr_asset_engine': 'சரக்கு & சொத்து QR',
  'nav.staff_vcards': 'ஊழியர் வி-கார்டு',
  'nav.growth': 'வளர்ச்சி மையம் (GBP)',
  'nav.social': 'சமூக ஊடக மேலாண்மை',
  'nav.bookings': 'சந்திப்பு முன்பதிவுகள்',
  'nav.tasks': 'திட்டங்கள் & பணிகள்',
  'nav.support': 'வாடிக்கையாளர் உதவி மையம்',
  'nav.lms': 'கற்றல் மேலாண்மை (LMS)',
  'nav.workspace_suite': 'கூகுள் வொர்க்ஸ்பேஸ் & AI',
  'nav.integrations': 'ஒருங்கிணைப்பு மையம்',
  'nav.hrms': 'பணியாளர் மேலாண்மை (HRMS)',
  'nav.payroll': 'சம்பளப் பட்டியல் & வரி',
  'nav.field_expenses': 'களச் செலவு ஒப்புதல்',
  'nav.workflows': 'தானியங்கி பணிப்பாய்வு',
  'nav.platform_governance': 'AI முகவர், RAG & கட்டமைப்பு',
  'nav.blueprint_architecture': 'கட்டமைப்பு & 32-தொகுதி திட்டம்',
  'nav.seo': 'தேடுபொறி (SEO) மேலாளர்',
  'nav.verticals_hub': 'தொழில் துறை மையம் (28+)',
  'nav.hospitality_ops': 'உணவகம், விடுதி & உடற்பயிற்சி',
  'nav.healthcare_pharma': 'மருந்தகம் & மருத்துவமனை',
  'nav.agro_dairy': 'வேளாண்மை & பால் பண்ணை',
  'nav.auto_electronics': 'வாகனம், மின்னணு & சேவை',
  'nav.institution_logistics': 'கல்வி, சரக்கு & இந்திய வர்த்தகம்',
  'nav.manufacturing_bom': 'உற்பத்தி BoM & தொழிற்சாலை',
  'nav.real_estate_boq': 'கட்டுமானம் & BOQ கணக்கு',
  'nav.jewellery_bullion': 'நகை HUID & ஆசாரி கணக்கு',
  'nav.salon_studio': 'சலூன், ஸ்பா & உறுப்பினர்',
  'nav.commerce': 'வணிக மையம் (Commerce)',
  'nav.sales': 'விற்பனை குழாய் (Sales)',
  'nav.ecommerce': 'இணையக் கடை (Ecommerce)',
  'nav.dine': 'உணவு மேசை QR (Dine)',
  'nav.food_restaurant': 'சமையலறை KDS',
  'nav.reviews': 'மதிப்புரைகள் (Reviews)',
  'nav.reputation_management': 'நற்பெயர் மேலாண்மை (GBP)',
  'nav.finance_fpa': 'நிதி திட்டமிடல் (FP&A)',
  'nav.onboarding': 'இணைப்பு இயந்திரம்',
  'nav.notifications': 'அறிவிப்பு சேவை',
  'nav.communication_hub': 'உரையாடல் மையம்',
  'nav.cms': 'உள்ளடக்க மேலாண்மை (CMS)',
  'nav.landing_cms': 'இறங்குபக்க உருவாக்கி',
  'nav.customization': 'தனிப்பயனாக்கம்',
  'nav.surveys': 'கருத்துக்கணிப்பு & NPS',
  'nav.ai_service': 'AI சேவை நுழைவாயில்',
  'nav.multi_agent': 'பல-முகவர் இயக்கம்',
  'nav.database': 'தரவுத்தள ஆளுமை',
  'nav.storage': 'கோப்பு சேமிப்பகம்',
  'nav.seed_data': 'மாதிரி தரவு (Seed-Data)',
  'nav.iot': 'IoT சாதன மேலாண்மை',
  'nav.education': 'கல்வி தளம்',
  'nav.module_diagnostics': 'கணினி & 32-தொகுதி ஆய்வு',
  'nav.module_health_heatmap': '32-தொகுதி நல வெப்பவரைபடம்',
  'nav.cross_functional_flows': 'குறுக்கு-செயல்பாட்டு ஓட்ட மையம்',
  'mode.solo': 'தனிநபர் நிறுவனர் / OPC',
  'mode.team': 'குழு / பல பணியாளர்கள்',
  'mode.clean_production': 'தூய உற்பத்தி கணக்கு',
  'mode.demo_sandbox': 'மாதிரி பயிற்சி தளம்',
  'action.save': 'மாற்றங்களைச் சேமி',
  'action.cancel': 'ரத்து செய்',
  'action.confirm': 'உறுதிப்படுத்து',
  'action.search': 'தேடுக',
  'action.back_to_site': 'பொதுத் தளத்திற்குத் திரும்பு',
  'status.online': 'இணைப்பில் உள்ளது',
  'status.offline': 'இணையம் இல்லை (வரிசை சேமிப்பு)',
  'status.pending_sync': 'ஒத்திசைவு நிலுவையில்',
  'cockpit.today_heading': 'இன்றைய நிறுவனர் முன்னுரிமைகள்',
  'cockpit.cash_position': 'ரொக்கம் மற்றும் வங்கி இருப்பு',
  'cockpit.receivables': 'வரவேண்டிய நிலுவைத் தொகை',
  'cockpit.due_tasks': 'இன்றைய பணிகள் & இலக்குகள்',
  'cockpit.compliance_alerts': 'வரி & உரிமம் புதுப்பித்தல்',
  'pack.label': 'தொழில் துறை தொகுப்பு',
  'pack.horology_note': 'ஆடம்பர மற்றும் 3D காட்சிப்பகுதி விருப்பத் தொகுப்பாக தனிமைப்படுத்தப்பட்டுள்ளது.',
  'locale.language_label': 'Language / மொழி',
};

const CATALOGS: Record<string, Partial<TranslationDictionary>> = {
  en: EN_CATALOG,
  ta: TA_CATALOG,
};

const LOCALE_STORAGE_KEY = 'succezo_locale_v1';

export function getStoredLocale(): IndianLanguageCode {
  if (typeof window === 'undefined') return 'en';
  try {
    const val = localStorage.getItem(LOCALE_STORAGE_KEY) as IndianLanguageCode | null;
    if (val && SCHEDULED_LANGUAGES_REGISTRY.some((l) => l.code === val)) {
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function getLanguageMeta(code: IndianLanguageCode): LanguagePackMeta {
  return (
    SCHEDULED_LANGUAGES_REGISTRY.find((l) => l.code === code) ||
    SCHEDULED_LANGUAGES_REGISTRY[0]
  );
}

export function setAppLocale(locale: IndianLanguageCode): void {
  const meta = getLanguageMeta(locale);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore
    }
    document.documentElement.lang = locale;
    document.documentElement.dir = meta.dir;
    window.dispatchEvent(new CustomEvent('succezo:locale_changed', { detail: { locale } }));
  }
}

export function translateKey(
  key: keyof TranslationDictionary,
  locale: IndianLanguageCode = 'en'
): string {
  const pack = CATALOGS[locale];
  return (pack && pack[key]) || EN_CATALOG[key];
}

export function getTranslationCoverageReport(): {
  totalKeys: number;
  languages: Array<{ code: string; englishName: string; translatedKeys: number; coveragePercent: number; status: string }>;
} {
  const keys = Object.keys(EN_CATALOG) as (keyof TranslationDictionary)[];
  return {
    totalKeys: keys.length,
    languages: SCHEDULED_LANGUAGES_REGISTRY.map((lang) => {
      const pack = CATALOGS[lang.code] || {};
      const translatedKeys = keys.filter((k) => Boolean(pack[k])).length;
      return {
        code: lang.code,
        englishName: lang.englishName,
        translatedKeys,
        coveragePercent: Math.round((translatedKeys / keys.length) * 100),
        status: lang.status,
      };
    }),
  };
}

export function formatLocalizedDate(isoOrDate: string | Date, locale: IndianLanguageCode = 'en', timeZone = 'Asia/Kolkata'): string {
  try {
    const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
    const intlLocale = locale === 'ta' ? 'ta-IN' : 'en-IN';
    return new Intl.DateTimeFormat(intlLocale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone,
    }).format(d);
  } catch {
    return String(isoOrDate);
  }
}

export function useI18n() {
  const [locale, setLocaleState] = useState<IndianLanguageCode>(getStoredLocale);

  useEffect(() => {
    const meta = getLanguageMeta(locale);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.documentElement.dir = meta.dir;
    }
    const handler = (e: Event) => {
      const next = (e as CustomEvent)?.detail?.locale as IndianLanguageCode | undefined;
      if (next) setLocaleState(next);
    };
    window.addEventListener('succezo:locale_changed', handler);
    return () => window.removeEventListener('succezo:locale_changed', handler);
  }, [locale]);

  const changeLocale = useCallback((next: IndianLanguageCode) => {
    setAppLocale(next);
    setLocaleState(next);
  }, []);

  const t = useCallback(
    (key: keyof TranslationDictionary) => translateKey(key, locale),
    [locale]
  );

  return {
    locale,
    meta: getLanguageMeta(locale),
    setLocale: changeLocale,
    t,
    availableLanguages: SCHEDULED_LANGUAGES_REGISTRY,
    verifiedLanguages: SCHEDULED_LANGUAGES_REGISTRY.filter((l) => l.status === 'verified_operational'),
  };
}
