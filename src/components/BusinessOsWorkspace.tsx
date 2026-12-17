import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { AppErrorBoundary } from './AppErrorBoundary';
import {
  Activity,
  Compass,
  Scale,
  FileSignature,
  CalendarCheck,
  Users,
  Store,
  Receipt,
  MapPin,
  Share2,
  Calendar,
  CheckSquare,
  LifeBuoy,
  UserCog,
  Layers,
  Building2,
  QrCode,
  GraduationCap,
  Globe,
  Menu,
  X,
  Languages,
  GitBranch,
  Search,
  Factory,
  UtensilsCrossed,
  Stethoscope,
  Sprout,
  Wrench,
  Truck,
  PackageX,
  BarChart3,
  ScanLine,
  Wallet,
  HardHat,
  Gem,
  Scissors,
  TrendingUp,
  Contact2,
  ArrowRight,
  Sparkles,
  Server,
  Palette,
  Package,
  Calculator,
  ShieldCheck,
  ShoppingBag,
  Briefcase,
  ShoppingCart,
  Utensils,
  ChefHat,
  Star,
  PiggyBank,
  ClipboardCheck,
  Bell,
  MessageSquare,
  FileText,
  LayoutTemplate,
  Sliders,
  ClipboardList,
  Cpu,
  Bot,
  Database,
  HardDrive,
  FlaskConical,
  Radio,
  BookOpen,
  LayoutGrid,
} from 'lucide-react';
import { createInvoiceJournalEntry } from '../utils/accountingEngine';
import { useI18n, IndianLanguageCode } from '../i18n';
import { INDUSTRY_PACKS, IndustryPackId } from '../data/industryPacks';
import { useIndustryBranding } from '../utils/industryBrandingPresets';
import { IndustryWorkspaceSidebar, WorkspaceNavItem } from './IndustryWorkspaceSidebar';
import { WorkspaceQuickActionDock } from './WorkspaceQuickActionDock';
import { WorkspaceCommandPalette } from './WorkspaceCommandPalette';
import { WorkspaceEvolutionDrawer } from './WorkspaceEvolutionDrawer';
import { DesignCustomizerDrawer } from './DesignCustomizerDrawer';
import { useTheme } from '../utils/themeManager';
import {
  getButtonVariantClasses,
  getNavSurfaceStyles,
  resolveDesignSystem,
} from '../utils/designSystemEngine';
import {
  buildCommandPaletteEntries,
  clearWorkspaceBehaviorProfile,
  computeWorkspaceBehaviorSummary,
  dispatchWorkspaceHandoff,
  loadWorkspaceBehaviorProfile,
  recordInteractionBehavior,
  recordTabTransitionBehavior,
  resolveWorkspaceGridLayout,
  WorkspaceBehaviorProfile,
} from '../utils/workspaceFlowEngine';
import {
  BankStatementTx,
  BusinessKnowledgeDoc,
  ComplianceItem,
  CustomerProfile360,
  CustomerTimelineEvent,
  ExpenseRecord,
  FinancialStatementsSnapshot,
  FounderNoteItem,
  JournalEntry,
  LeadSubmission,
  LedgerAccount,
  OrderItem,
  ProductItem,
  ProposalContractItem,
  RetainerSchedule,
  SalesPipelineStage,
  SiteTemplateConfig,
  TenantBusinessProfile,
  WorkspaceDataMode,
} from '../types';
import { SoloFounderCockpit } from './SoloFounderCockpit';
import { ContractsRetainersModule } from './ContractsRetainersModule';
import { ComplianceCalendarModule } from './ComplianceCalendarModule';
import { BusinessSetupProfile } from './BusinessSetupProfile';
import { CrmPipelineManager } from './CrmPipelineManager';
import { BillingInvoicingStudio } from './BillingInvoicingStudio';
import { GrowthStudio } from './GrowthStudio';
import { ReputationManagementTab } from './ReputationManagementTab';
import { OmnichannelSocialSuite } from './OmnichannelSocialSuite';
import { AppointmentsBookingsModule } from './AppointmentsBookingsModule';
import { ProjectTaskTracker } from './ProjectTaskTracker';
import { CustomerSupportDesk } from './CustomerSupportDesk';
import { IntegrationHub } from './IntegrationHub';
import { QrCollateralGenerator } from './QrCollateralGenerator';
import { LmsWorkspaceModal } from './LmsWorkspaceModal';
import { GoogleWorkspaceHubPanel } from './GoogleWorkspaceHubPanel';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import { WorkflowAutomationStudio } from './WorkflowAutomationStudio';
import { SeoManagerModule } from './SeoManagerModule';
import { IndustryVerticalsHubModule } from './verticals/IndustryVerticalsHubModule';
import { HospitalityRecreationModule } from './verticals/HospitalityRecreationModule';
import { HealthcarePharmaModule } from './verticals/HealthcarePharmaModule';
import { AgroDairyColdChainModule } from './verticals/AgroDairyColdChainModule';
import { AutoElectronicsServiceModule } from './verticals/AutoElectronicsServiceModule';
import { InstitutionLogisticsIndiaModule } from './verticals/InstitutionLogisticsIndiaModule';
import { ManufacturingBomModule } from './verticals/ManufacturingBomModule';
import { RealEstateConstructionBoqModule } from './verticals/RealEstateConstructionBoqModule';
import { JewelleryBullionKarigarModule } from './verticals/JewelleryBullionKarigarModule';
import { SalonSpaMembershipModule } from './verticals/SalonSpaMembershipModule';
import { ReturnsDamagesModule } from './ReturnsDamagesModule';
import { IndustryIntelligenceDashboard } from './IndustryIntelligenceDashboard';
import { AnalyticsDashboardTab } from './AnalyticsDashboardTab';
import { AssetInventoryQrEngine } from './AssetInventoryQrEngine';
import { StaffVCardStudio } from './StaffVCardStudio';
import { ClientVCardScannerModal } from './ClientVCardScannerModal';
import { FieldExpenseWorkflowModule } from './FieldExpenseWorkflowModule';
import { UniversalPlatformConsole } from './UniversalPlatformConsole';
import { useModuleEntitlements } from '../utils/moduleEntitlementsClient';
import {
  AccountingLedgerServiceView,
  AiServiceView,
  AnalyticsServiceView,
  BookingServiceView,
  CmsServiceView,
  CommerceServiceView,
  CommunicationHubServiceView,
  CrmMicroserviceServiceView,
  CustomizationServiceView,
  DatabaseServiceView,
  DineServiceView,
  EcommerceServiceView,
  EducationServiceView,
  FinanceFpaServiceView,
  FoodRestaurantServiceView,
  HrmsCoreServiceView,
  IntegrationHubServiceView,
  InventoryWarehouseServiceView,
  IotServiceView,
  LandingCmsServiceView,
  ModuleServiceBoundaryShell,
  MultiAgentServiceView,
  NotificationsServiceView,
  OnboardingServiceView,
  PayrollEngineServiceView,
  PosTerminalServiceView,
  ReviewsServiceView,
  SalesServiceView,
  SeedDataServiceView,
  StorageServiceView,
  SurveysServiceView,
} from '../modules/SplitModularViews';
import { prefetchHrHcmOverview } from '../modules/hrHcm/hrHcmClientCache';
import {
  HrHcmModuleShimmerSkeleton,
  PayrollModuleShimmerSkeleton,
  WorkspaceHydrationBar,
  WorkspaceModuleSkeleton,
} from './WorkspaceHydrationSkeleton';
import { MODULE_MANIFEST_BY_ID, ModuleServiceId } from '../modules/moduleRegistry';
import { BlueprintArchitectureHub } from '../modules/BlueprintArchitectureHub';
import { ModuleDiagnosticDashboard } from './ModuleDiagnosticDashboard';
import { ModuleHealthDashboard } from './ModuleHealthDashboard';
import { CrossFunctionalFlowHub } from './CrossFunctionalFlowHub';
import { CrossFunctionalWorkbenchBar } from './CrossFunctionalWorkbenchBar';

export type BusinessOsTabId =
  | 'cockpit'
  | 'industry_intelligence'
  | 'analytics_dashboard'
  | 'finance'
  | 'finance_fpa'
  | 'contracts'
  | 'compliance'
  | 'crm'
  | 'sales'
  | 'commerce'
  | 'ecommerce'
  | 'dine'
  | 'food_restaurant'
  | 'reviews'
  | 'pos'
  | 'inventory'
  | 'returns_damages'
  | 'billing'
  | 'growth'
  | 'reputation_management'
  | 'social'
  | 'seo_manager'
  | 'bookings'
  | 'tasks'
  | 'onboarding'
  | 'notifications'
  | 'communication_hub'
  | 'cms'
  | 'landing_cms'
  | 'customization'
  | 'surveys'
  | 'ai_service'
  | 'multi_agent'
  | 'database'
  | 'storage'
  | 'seed_data'
  | 'iot'
  | 'education'
  | 'support'
  | 'workflows'
  | 'lms'
  | 'workspace_suite'
  | 'integrations'
  | 'qr_collateral'
  | 'qr_asset_engine'
  | 'staff_vcards'
  | 'field_expenses'
  | 'hrms'
  | 'payroll'
  | 'setup'
  | 'platform_governance'
  | 'blueprint_architecture'
  | 'module_diagnostics'
  | 'module_health_heatmap'
  | 'cross_functional_flows'
  | 'verticals_hub'
  | 'hospitality_ops'
  | 'healthcare_pharma'
  | 'agro_dairy'
  | 'auto_electronics'
  | 'institution_logistics'
  | 'manufacturing_bom'
  | 'real_estate_boq'
  | 'jewellery_bullion'
  | 'salon_studio';

interface BusinessOsWorkspaceProps {
  isOpen: boolean;
  initialTab?: BusinessOsTabId;
  onClose: () => void;
  onPreviewIndustryLanding?: (packId: IndustryPackId) => void;
  brandName: string;
  accentColor: string;
  currentUserEmail: string;
  tenantProfile: TenantBusinessProfile;
  onSaveTenantProfile: (updated: TenantBusinessProfile) => Promise<void> | void;
  onSwitchDataMode: (mode: WorkspaceDataMode) => void;
  financialSnapshot: FinancialStatementsSnapshot;
  accounts: LedgerAccount[];
  entries: JournalEntry[];
  expenses: ExpenseRecord[];
  bankTransactions: BankStatementTx[];
  onSaveAccount: (acc: LedgerAccount) => Promise<void> | void;
  onSaveJournalEntry: (entry: JournalEntry) => Promise<void> | void;
  onReverseJournalEntry: (original: JournalEntry, reversal: JournalEntry) => Promise<void> | void;
  onSaveExpense: (expense: ExpenseRecord, autoJournal?: JournalEntry) => Promise<void> | void;
  onImportBankTransactions: (txs: BankStatementTx[]) => Promise<void> | void;
  onUpdateBankTransaction: (tx: BankStatementTx) => Promise<void> | void;
  proposals: ProposalContractItem[];
  retainers: RetainerSchedule[];
  onSaveProposal: (doc: ProposalContractItem) => Promise<void> | void;
  onSaveRetainer: (retainer: RetainerSchedule) => Promise<void> | void;
  onConvertProposalToTaskOrInvoice?: (doc: ProposalContractItem, target: 'task' | 'invoice') => Promise<void> | void;
  complianceItems: ComplianceItem[];
  onSaveComplianceItem: (item: ComplianceItem) => Promise<void> | void;
  founderNotes: FounderNoteItem[];
  onSaveFounderNote: (note: FounderNoteItem) => Promise<void> | void;
  onDeleteFounderNote: (noteId: string) => Promise<void> | void;
  customers: CustomerProfile360[];
  onUpdateCustomer: (updated: CustomerProfile360) => void;
  onUpdateCustomerStage: (customerId: string, stage: SalesPipelineStage) => void;
  onAddCustomerTimeline: (customerId: string, event: CustomerTimelineEvent) => void;
  leads: LeadSubmission[];
  onUpdateLeadStatus?: (leadId: string, status: 'new' | 'contacted' | 'closed') => void;
  products: ProductItem[];
  onUpdateProducts: (products: ProductItem[]) => void;
  orders: OrderItem[];
  siteConfig: SiteTemplateConfig;
  onUpdateSiteConfig: (updated: SiteTemplateConfig) => void;
  knowledgeDocs?: BusinessKnowledgeDoc[];
  isHydrating?: boolean;
}

const NAV_ITEMS: WorkspaceNavItem[] = [
  // Core System (Always Accessible)
  { id: 'cockpit', labelKey: 'nav.cockpit', fallbackLabel: 'Founder Cockpit', icon: Compass, group: 'core', domain: 'core_system' },
  { id: 'setup', labelKey: 'nav.setup', fallbackLabel: 'Business Setup', icon: Building2, group: 'core', domain: 'core_system' },
  { id: 'platform_governance', labelKey: 'nav.platform_governance', fallbackLabel: 'SuperAdmin & Governance', icon: Server, group: 'core', domain: 'core_system' },
  { id: 'blueprint_architecture', labelKey: 'nav.blueprint_architecture', fallbackLabel: 'Architecture & Blueprint', icon: GitBranch, group: 'core', domain: 'core_system' },
  { id: 'module_diagnostics', labelKey: 'nav.module_diagnostics', fallbackLabel: 'System Diagnostics', icon: Activity, group: 'core', domain: 'core_system' },
  { id: 'module_health_heatmap', labelKey: 'nav.module_health_heatmap', fallbackLabel: 'Module Health Heatmap', icon: LayoutGrid, group: 'core', domain: 'core_system' },
  { id: 'cross_functional_flows', labelKey: 'nav.cross_functional_flows', fallbackLabel: 'Cross-Functional Flow Hub', icon: GitBranch, group: 'core', domain: 'core_system' },

  // Domain 1: Commercial, Revenue & Customer Experience (01-10)
  { id: 'commerce', labelKey: 'nav.commerce', fallbackLabel: 'Commerce Core', icon: ShoppingBag, group: 'revenue', domain: 'commercial_cx', blueprintNumber: '01' },
  { id: 'crm', labelKey: 'nav.crm', fallbackLabel: 'CRM 360', icon: Users, group: 'revenue', domain: 'commercial_cx', blueprintNumber: '02' },
  { id: 'sales', labelKey: 'nav.sales', fallbackLabel: 'Sales & Pipeline', icon: Briefcase, group: 'revenue', domain: 'commercial_cx', blueprintNumber: '03' },
  { id: 'ecommerce', labelKey: 'nav.ecommerce', fallbackLabel: 'Ecommerce Storefront', icon: ShoppingCart, group: 'revenue', domain: 'commercial_cx', blueprintNumber: '04' },
  { id: 'bookings', labelKey: 'nav.bookings', fallbackLabel: 'Booking & Scheduling', icon: Calendar, group: 'ops', domain: 'commercial_cx', blueprintNumber: '05' },
  { id: 'dine', labelKey: 'nav.dine', fallbackLabel: 'Dine (Guest Table QR)', icon: Utensils, group: 'revenue', domain: 'commercial_cx', blueprintNumber: '06' },
  { id: 'food_restaurant', labelKey: 'nav.food_restaurant', fallbackLabel: 'Food & Kitchen KDS', icon: ChefHat, group: 'ops', domain: 'commercial_cx', blueprintNumber: '07' },
  { id: 'hospitality_ops', labelKey: 'nav.hospitality_ops', fallbackLabel: 'Hospitality & PMS', icon: UtensilsCrossed, group: 'verticals', domain: 'commercial_cx', blueprintNumber: '08' },
  { id: 'reviews', labelKey: 'nav.reviews', fallbackLabel: 'Reviews & Reputation', icon: Star, group: 'revenue', domain: 'commercial_cx', blueprintNumber: '09' },
  { id: 'reputation_management', labelKey: 'nav.reputation_management', fallbackLabel: 'Reputation Management', icon: ShieldCheck, group: 'revenue', domain: 'commercial_cx' },
  { id: 'growth', labelKey: 'nav.growth', fallbackLabel: 'GBP & Local Growth', icon: MapPin, group: 'revenue', domain: 'commercial_cx', blueprintNumber: '10' },
  { id: 'seo_manager', labelKey: 'nav.seo', fallbackLabel: 'SEO Manager', icon: Search, group: 'revenue', domain: 'commercial_cx' },
  { id: 'qr_collateral', labelKey: 'nav.qr', fallbackLabel: 'QR Collateral Studio', icon: QrCode, group: 'revenue', domain: 'commercial_cx' },
  { id: 'staff_vcards', labelKey: 'nav.staff_vcards', fallbackLabel: 'Staff vCards', icon: Contact2, group: 'revenue', domain: 'commercial_cx' },

  // Domain 2: Enterprise Operations & Back Office (11-16)
  { id: 'tasks', labelKey: 'nav.tasks', fallbackLabel: 'Projects & Delivery', icon: CheckSquare, group: 'ops', domain: 'enterprise_ops', blueprintNumber: '11' },
  { id: 'finance', labelKey: 'nav.finance', fallbackLabel: 'Accounting & Ledger', icon: Scale, group: 'core', domain: 'enterprise_ops', blueprintNumber: '12' },
  { id: 'finance_fpa', labelKey: 'nav.finance_fpa', fallbackLabel: 'Finance FP&A & Treasury', icon: PiggyBank, group: 'core', domain: 'enterprise_ops', blueprintNumber: '13' },
  { id: 'field_expenses', labelKey: 'nav.field_expenses', fallbackLabel: 'Field Expenses', icon: Wallet, group: 'ops', domain: 'enterprise_ops' },
  { id: 'inventory', labelKey: 'nav.inventory', fallbackLabel: 'Inventory & Warehouse', icon: Package, group: 'revenue', domain: 'enterprise_ops', blueprintNumber: '14' },
  { id: 'returns_damages', labelKey: 'nav.returns_damages', fallbackLabel: 'Returns & Damages', icon: PackageX, group: 'revenue', domain: 'enterprise_ops' },
  { id: 'qr_asset_engine', labelKey: 'nav.qr_asset_engine', fallbackLabel: 'Asset & Inventory QR', icon: ScanLine, group: 'revenue', domain: 'enterprise_ops' },
  { id: 'hrms', labelKey: 'nav.hrms', fallbackLabel: 'HR / HCM Core', icon: UserCog, group: 'optional_team', domain: 'enterprise_ops', blueprintNumber: '15' },
  { id: 'onboarding', labelKey: 'nav.onboarding', fallbackLabel: 'Onboarding Engine', icon: ClipboardCheck, group: 'ops', domain: 'enterprise_ops', blueprintNumber: '16' },

  // Domain 3: Content, Engagement & Growth (17-22)
  { id: 'notifications', labelKey: 'nav.notifications', fallbackLabel: 'Notifications Service', icon: Bell, group: 'ops', domain: 'content_growth', blueprintNumber: '17' },
  { id: 'communication_hub', labelKey: 'nav.communication_hub', fallbackLabel: 'Communication-Hub', icon: MessageSquare, group: 'ops', domain: 'content_growth', blueprintNumber: '18' },
  { id: 'cms', labelKey: 'nav.cms', fallbackLabel: 'CMS Content Hub', icon: FileText, group: 'revenue', domain: 'content_growth', blueprintNumber: '19' },
  { id: 'landing_cms', labelKey: 'nav.landing_cms', fallbackLabel: 'Landing-CMS Builder', icon: LayoutTemplate, group: 'revenue', domain: 'content_growth', blueprintNumber: '20' },
  { id: 'customization', labelKey: 'nav.customization', fallbackLabel: 'Customization & Flags', icon: Sliders, group: 'ops', domain: 'content_growth', blueprintNumber: '21' },
  { id: 'surveys', labelKey: 'nav.surveys', fallbackLabel: 'Surveys & NPS', icon: ClipboardList, group: 'revenue', domain: 'content_growth', blueprintNumber: '22' },

  // Domain 4: Platform, Intelligence & Data Foundation (23-30)
  { id: 'ai_service', labelKey: 'nav.ai_service', fallbackLabel: 'AI-Service Gateway', icon: Cpu, group: 'ops', domain: 'platform_data', blueprintNumber: '23' },
  { id: 'multi_agent', labelKey: 'nav.multi_agent', fallbackLabel: 'Multi-Agent Runtime', icon: Bot, group: 'ops', domain: 'platform_data', blueprintNumber: '24' },
  { id: 'workflows', labelKey: 'nav.workflows', fallbackLabel: 'Workflow Automation', icon: GitBranch, group: 'ops', domain: 'platform_data' },
  { id: 'analytics_dashboard', labelKey: 'nav.analytics_dashboard', fallbackLabel: 'Analytics Dashboard', icon: TrendingUp, group: 'core', domain: 'platform_data', blueprintNumber: '25' },
  { id: 'industry_intelligence', labelKey: 'nav.industry_intelligence', fallbackLabel: 'Industry Intelligence', icon: BarChart3, group: 'core', domain: 'platform_data' },
  { id: 'integrations', labelKey: 'nav.integrations', fallbackLabel: 'Integration-Hub', icon: Layers, group: 'ops', domain: 'platform_data', blueprintNumber: '26' },
  { id: 'workspace_suite', labelKey: 'nav.workspace_suite', fallbackLabel: 'Google Workspace Bridge', icon: Globe, group: 'ops', domain: 'platform_data' },
  { id: 'database', labelKey: 'nav.database', fallbackLabel: 'Database Governance', icon: Database, group: 'ops', domain: 'platform_data', blueprintNumber: '27' },
  { id: 'storage', labelKey: 'nav.storage', fallbackLabel: 'Storage & Objects', icon: HardDrive, group: 'ops', domain: 'platform_data', blueprintNumber: '28' },
  { id: 'seed_data', labelKey: 'nav.seed_data', fallbackLabel: 'Seed-Data Sandbox', icon: FlaskConical, group: 'ops', domain: 'platform_data', blueprintNumber: '29' },
  { id: 'iot', labelKey: 'nav.iot', fallbackLabel: 'IoT Fleet & Edge', icon: Radio, group: 'ops', domain: 'platform_data', blueprintNumber: '30' },

  // Domain 5: Industry Solutions (31-32)
  { id: 'education', labelKey: 'nav.education', fallbackLabel: 'Education Platform', icon: BookOpen, group: 'ops', domain: 'industry_solutions', blueprintNumber: '31' },
  { id: 'lms', labelKey: 'nav.lms', fallbackLabel: 'Academy LMS', icon: GraduationCap, group: 'ops', domain: 'industry_solutions' },
  { id: 'healthcare_pharma', labelKey: 'nav.healthcare_pharma', fallbackLabel: 'Healthcare & Clinical', icon: Stethoscope, group: 'verticals', domain: 'industry_solutions', blueprintNumber: '32' },

  // Domain 6: Specialized Add-On Suites (India/Sector Extensions)
  { id: 'pos', labelKey: 'nav.pos', fallbackLabel: 'POS Terminal', icon: Store, group: 'revenue', domain: 'specialized_addons' },
  { id: 'billing', labelKey: 'nav.billing', fallbackLabel: 'GST Invoicing', icon: Receipt, group: 'revenue', domain: 'specialized_addons' },
  { id: 'contracts', labelKey: 'nav.contracts', fallbackLabel: 'Contracts & Retainers', icon: FileSignature, group: 'core', domain: 'specialized_addons' },
  { id: 'compliance', labelKey: 'nav.compliance', fallbackLabel: 'Compliance & Tax', icon: CalendarCheck, group: 'core', domain: 'specialized_addons' },
  { id: 'payroll', labelKey: 'nav.payroll', fallbackLabel: 'Payroll & Statutory', icon: Calculator, group: 'optional_team', domain: 'specialized_addons' },
  { id: 'social', labelKey: 'nav.social', fallbackLabel: 'Social Suite', icon: Share2, group: 'revenue', domain: 'specialized_addons' },
  { id: 'support', labelKey: 'nav.support', fallbackLabel: 'Support Helpdesk', icon: LifeBuoy, group: 'ops', domain: 'specialized_addons' },
  { id: 'verticals_hub', labelKey: 'nav.verticals_hub', fallbackLabel: 'Industry Hub (28+)', icon: Factory, group: 'verticals', domain: 'specialized_addons' },
  { id: 'manufacturing_bom', labelKey: 'nav.manufacturing_bom', fallbackLabel: 'Manufacturing BoM', icon: Factory, group: 'verticals', domain: 'specialized_addons' },
  { id: 'real_estate_boq', labelKey: 'nav.real_estate_boq', fallbackLabel: 'Real Estate & BOQ', icon: HardHat, group: 'verticals', domain: 'specialized_addons' },
  { id: 'jewellery_bullion', labelKey: 'nav.jewellery_bullion', fallbackLabel: 'Jewellery HUID', icon: Gem, group: 'verticals', domain: 'specialized_addons' },
  { id: 'salon_studio', labelKey: 'nav.salon_studio', fallbackLabel: 'Salon & Memberships', icon: Scissors, group: 'verticals', domain: 'specialized_addons' },
  { id: 'agro_dairy', labelKey: 'nav.agro_dairy', fallbackLabel: 'Agro & Dairy', icon: Sprout, group: 'verticals', domain: 'specialized_addons' },
  { id: 'auto_electronics', labelKey: 'nav.auto_electronics', fallbackLabel: 'Auto, Tech & AMC', icon: Wrench, group: 'verticals', domain: 'specialized_addons' },
  { id: 'institution_logistics', labelKey: 'nav.institution_logistics', fallbackLabel: 'Fleet & India Suites', icon: Truck, group: 'verticals', domain: 'specialized_addons' },
];

export const BusinessOsWorkspace: React.FC<BusinessOsWorkspaceProps> = ({
  isOpen,
  initialTab = 'cockpit',
  onClose,
  onPreviewIndustryLanding,
  brandName,
  accentColor,
  currentUserEmail,
  tenantProfile,
  onSaveTenantProfile,
  onSwitchDataMode,
  financialSnapshot,
  accounts,
  entries,
  expenses,
  bankTransactions,
  onSaveAccount,
  onSaveJournalEntry,
  onReverseJournalEntry,
  onSaveExpense,
  onImportBankTransactions,
  onUpdateBankTransaction,
  proposals,
  retainers,
  onSaveProposal,
  onSaveRetainer,
  onConvertProposalToTaskOrInvoice,
  complianceItems,
  onSaveComplianceItem,
  founderNotes,
  onSaveFounderNote,
  onDeleteFounderNote,
  customers,
  onUpdateCustomer,
  onUpdateCustomerStage,
  onAddCustomerTimeline,
  leads,
  onUpdateLeadStatus,
  products,
  onUpdateProducts,
  orders,
  siteConfig,
  onUpdateSiteConfig,
  knowledgeDocs,
  isHydrating = false,
}) => {
  const { locale, setLocale, t, availableLanguages } = useI18n();
  const [activeTab, setActiveTab] = useState<BusinessOsTabId>(initialTab);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [ledgerPostNotice, setLedgerPostNotice] = useState<string | null>(null);
  const [showAllSectors, setShowAllSectors] = useState(false);
  const [isClientVCardScannerOpen, setIsClientVCardScannerOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isEvolutionDrawerOpen, setIsEvolutionDrawerOpen] = useState(false);
  const [isDesignStudioOpen, setIsDesignStudioOpen] = useState(false);
  const [analyticsSurface, setAnalyticsSurface] = useState<'semantic_bi' | 'cockpit_summary'>('semantic_bi');
  const [integrationsSurface, setIntegrationsSurface] = useState<'integration_hub' | 'oauth_suite'>('integration_hub');
  const { theme: activeTheme, toggleTheme } = useTheme();
  const [behaviorProfile, setBehaviorProfile] = useState<WorkspaceBehaviorProfile>(() =>
    loadWorkspaceBehaviorProfile(tenantProfile.tenantId)
  );
  const tabEnteredAtRef = React.useRef<number>(Date.now());
  const activePackId: IndustryPackId = tenantProfile.industryPack || 'solo_consultant';
  const brandingState = useIndustryBranding(tenantProfile, accentColor, locale);
  const sectorBranding = brandingState.preset;
  const SectorBrandIcon = brandingState.icon;
  const effectiveAccentColor = brandingState.accentColor;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setViewportWidth(window.innerWidth);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const gridLayout = React.useMemo(
    () => resolveWorkspaceGridLayout(viewportWidth, isSidebarExpanded),
    [viewportWidth, isSidebarExpanded]
  );

  useEffect(() => {
    setBehaviorProfile(loadWorkspaceBehaviorProfile(tenantProfile.tenantId));
  }, [tenantProfile.tenantId]);

  useEffect(() => {
    setActiveTab(initialTab);
    tabEnteredAtRef.current = Date.now();
  }, [initialTab]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const expectedHash = `#os/${activeTab}`;
    if (window.location.hash !== expectedHash) {
      window.history.replaceState(null, '', expectedHash);
    }
  }, [isOpen, activeTab]);

  // Global Cmd+K / Ctrl+K shortcut for instant cross-module search & workflow jump
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleGlobalShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, [isOpen]);

  const behaviorSummary = React.useMemo(
    () =>
      computeWorkspaceBehaviorSummary({
        profile: behaviorProfile,
        industryPackId: activePackId,
        activeTab,
        customers,
        products,
        complianceItems,
      }),
    [behaviorProfile, activePackId, activeTab, customers, products, complianceItems]
  );

  const moduleEntitlements = useModuleEntitlements();

  const entitledNavItems = React.useMemo(
    () => NAV_ITEMS.filter((item) => moduleEntitlements.isTabEnabled(item.id)),
    [moduleEntitlements]
  );

  useEffect(() => {
    if (!moduleEntitlements.loading && !moduleEntitlements.isTabEnabled(activeTab)) {
      const fallbackTab = entitledNavItems[0]?.id || 'platform_governance';
      setActiveTab(fallbackTab);
    }
  }, [activeTab, entitledNavItems, moduleEntitlements]);

  // Idle background prefetch of HR/HCM overview cache so switching to HR/HCM renders instantly
  useEffect(() => {
    if (!isOpen || moduleEntitlements.loading || !moduleEntitlements.isTabEnabled('hrms')) return;
    if (typeof window === 'undefined') return;
    const tenantId = tenantProfile.tenantId;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => prefetchHrHcmOverview(tenantId), { timeout: 1500 });
      return () => {
        if (typeof win.cancelIdleCallback === 'function') {
          win.cancelIdleCallback(idleId);
        }
      };
    }
    const timer = window.setTimeout(() => prefetchHrHcmOverview(tenantId), 400);
    return () => window.clearTimeout(timer);
  }, [isOpen, moduleEntitlements.loading, moduleEntitlements, tenantProfile.tenantId]);

  const commandPaletteEntries = React.useMemo(
    () =>
      buildCommandPaletteEntries({
        activeTab,
        customers,
        products,
        behaviorSummary,
        navModules: entitledNavItems.map((item) => ({
          id: item.id,
          label:
            item.id === 'crm'
              ? brandingState.terminology.crmLabel
              : t(item.labelKey) || item.fallbackLabel,
        })),
      }),
    [activeTab, customers, products, behaviorSummary, brandingState.terminology.crmLabel, t, entitledNavItems]
  );

  if (!isOpen) return null;

  const activeNav =
    entitledNavItems.find((item) => item.id === activeTab) ||
    NAV_ITEMS.find((item) => item.id === activeTab) ||
    entitledNavItems[0] ||
    NAV_ITEMS[0];

  const handleSelectTab = (tab: BusinessOsTabId, viaHandoff = false) => {
    const now = Date.now();
    const dwellMs = now - tabEnteredAtRef.current;
    tabEnteredAtRef.current = now;
    setBehaviorProfile((prev) =>
      recordTabTransitionBehavior({
        profile: prev,
        fromTab: activeTab,
        toTab: tab,
        dwellMs,
        viaHandoff,
      })
    );
    setActiveTab(tab);
    setIsMobileSidebarOpen(false);
  };

  const handleNavigateModuleService = (targetModuleId: ModuleServiceId) => {
    const targetManifest = MODULE_MANIFEST_BY_ID[targetModuleId];
    const primaryTab = targetManifest?.workspaceTabs?.[0] as BusinessOsTabId | undefined;
    if (primaryTab && moduleEntitlements.isTabEnabled(primaryTab)) {
      trackBehaviorInteraction('handoff');
      handleSelectTab(primaryTab, true);
    }
  };

  const trackBehaviorInteraction = (
    type: 'handoff' | 'command_palette' | 'quick_action' | 'qr_scan'
  ) => {
    setBehaviorProfile((prev) => recordInteractionBehavior({ profile: prev, type }));
  };

  const handleVerticalPostToLedger = async (summary: { title: string; amountINR: number; partyName: string }) => {
    if (accounts.length === 0) return;
    const invNo = `VRT-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const entry = createInvoiceJournalEntry({
      tenantId: tenantProfile.tenantId,
      accounts,
      invoiceNumber: invNo,
      entryDate: new Date().toISOString().slice(0, 10),
      clientName: `${summary.partyName} · ${summary.title}`,
      subtotalINR: Math.max(0, summary.amountINR),
      gstAmountINR: 0,
      isPaid: false,
      createdBy: currentUserEmail,
    });
    await onSaveJournalEntry(entry);
    setLedgerPostNotice(`Posted ${invNo} (Rs. ${summary.amountINR.toLocaleString('en-IN')}) for ${summary.partyName} into Double-Entry GL.`);
  };

  const handleCloseWorkspace = () => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#os/')) {
      window.history.replaceState(null, '', '/');
    }
    onClose();
  };

  const compliancePendingCount = complianceItems.filter((c) => c.status !== 'filed').length;

  const renderSidebar = (collapsedRail: boolean, allowCollapseToggle: boolean) => (
    <IndustryWorkspaceSidebar
      tenantProfile={tenantProfile}
      brandName={brandName}
      industryPackId={activePackId}
      navItems={entitledNavItems}
      activeTab={activeTab}
      showAllSectors={showAllSectors}
      onToggleAllSectors={setShowAllSectors}
      compliancePendingCount={compliancePendingCount}
      onSelectTab={handleSelectTab}
      onCloseWorkspace={handleCloseWorkspace}
      accentColor={accentColor}
      collapsed={collapsedRail}
      onToggleCollapse={
        allowCollapseToggle ? () => setIsSidebarExpanded((prev) => !prev) : undefined
      }
    />
  );

  const designSystem = resolveDesignSystem(siteConfig?.branding);
  const navPlacement = designSystem.navigation.placement;
  const isRightDock = navPlacement === 'right' || navPlacement === 'top_right';
  const isTopModuleBar = navPlacement === 'top';
  const showSideRailInGrid = !isTopModuleBar && gridLayout.sidebarVisibleInGrid;
  const navSurface = getNavSurfaceStyles(
    designSystem.navigation,
    activeTheme,
    effectiveAccentColor
  );
  const wsBtnClasses = getButtonVariantClasses(
    designSystem.button.styleVariant,
    designSystem.button.hoverEffect
  );

  return (
    <MotionConfig reducedMotion="user">
    <div
      data-testid="business-os-workspace-grid"
      data-viewport-tier={gridLayout.viewportTier}
      data-sidebar-mode={gridLayout.sidebarMode}
      data-nav-placement={navPlacement}
      data-grid-template={gridLayout.gridTemplateColumns}
      style={{
        gridTemplateColumns: showSideRailInGrid
          ? isRightDock
            ? 'minmax(0, 1fr) auto'
            : 'auto minmax(0, 1fr)'
          : 'minmax(0, 1fr)',
      }}
      className="sz-glassed-workspace fixed inset-0 z-50 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 grid grid-rows-[minmax(0,1fr)] overflow-hidden"
    >
      {/* Dynamic Responsive Grid Track 1: Docked / Compact / Icon-Rail Sidebar (Left or Right) */}
      <AnimatePresence initial={false}>
        {showSideRailInGrid && (
          <motion.aside
            key={`workspace-grid-sidebar-${isRightDock ? 'right' : 'left'}`}
            data-testid="workspace-grid-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: gridLayout.sidebarWidthPx, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
            style={navSurface.style as React.CSSProperties}
            className={`min-w-0 h-full overflow-hidden shrink-0 ${navSurface.className} ${
              isRightDock
                ? 'order-2 border-l border-neutral-200 dark:border-neutral-800'
                : 'order-1 border-r border-neutral-200 dark:border-neutral-800'
            }`}
          >
            {renderSidebar(gridLayout.sidebarMode === 'rail' || designSystem.navigation.compactRail, true)}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile & Drawer Sidebar Overlay */}
      <AnimatePresence>
        {isMobileSidebarOpen && !showSideRailInGrid && (
          <motion.div
            key="mobile-workspace-sidebar-drawer"
            data-testid="mobile-workspace-sidebar-drawer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className={`fixed inset-0 z-60 flex bg-black/60 backdrop-blur-sm ${
              isRightDock ? 'flex-row-reverse' : 'flex-row'
            }`}
            onClick={() => setIsMobileSidebarOpen(false)}
          >
            {isRightDock ? (
              <motion.div
                key="mobile-workspace-sidebar-panel-right"
                onClick={(e) => e.stopPropagation()}
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 36 }}
                style={navSurface.style as React.CSSProperties}
                className={`w-72 max-w-[85vw] ${navSurface.className} border-l border-neutral-200 dark:border-neutral-800 h-full relative shadow-xl`}
              >
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="absolute top-3 right-3 p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer z-10"
                  aria-label="Close Workspace Menu"
                >
                  <X className="w-4 h-4" />
                </button>
                {renderSidebar(false, false)}
              </motion.div>
            ) : (
              <motion.div
                key="mobile-workspace-sidebar-panel-left"
                onClick={(e) => e.stopPropagation()}
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 36 }}
                style={navSurface.style as React.CSSProperties}
                className={`w-72 max-w-[85vw] ${navSurface.className} border-r border-neutral-200 dark:border-neutral-800 h-full relative shadow-xl`}
              >
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="absolute top-3 right-3 p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer z-10"
                  aria-label="Close Workspace Menu"
                >
                  <X className="w-4 h-4" />
                </button>
                {renderSidebar(false, false)}
              </motion.div>
            )}
            <div className="flex-1" onClick={() => setIsMobileSidebarOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dynamic Responsive Grid Track 2: Main Workspace Area */}
      <div className={`min-w-0 min-h-0 flex flex-col overflow-hidden ${isRightDock ? 'order-1' : 'order-2'}`}>
        {/* Top Bar: Responsive Single Row Breadcrumb & Priority Actions */}
        <header
          style={navSurface.style as React.CSSProperties}
          className={`h-12 sm:h-14 shrink-0 px-3 sm:px-6 border-b border-neutral-200 dark:border-neutral-800 ${navSurface.className} flex items-center justify-between gap-2 sm:gap-4`}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {!showSideRailInGrid && (
              <button
                type="button"
                data-testid="open-mobile-sidebar-btn"
                onClick={() => setIsMobileSidebarOpen(true)}
                className="p-1.5 rounded-md border border-neutral-300 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer shrink-0 transition-colors"
                aria-label="Open Workspace Menu"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            <div className="flex items-center gap-2 text-xs font-mono text-neutral-500 dark:text-neutral-400 truncate">
              <SectorBrandIcon className={`w-3.5 h-3.5 shrink-0 ${sectorBranding.accentTextClass}`} />
              <span className="truncate flex items-center">
                <span className="hidden sm:inline mr-1">{sectorBranding.shortLabel} /</span>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={activeTab}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                    className="text-neutral-950 dark:text-white font-semibold truncate"
                  >
                    {activeNav.id === 'crm'
                      ? brandingState.terminology.crmLabel
                      : t(activeNav.labelKey) || activeNav.fallbackLabel}
                  </motion.span>
                </AnimatePresence>
              </span>
              {moduleEntitlements.effective && (
                <button
                  type="button"
                  data-testid="workspace-active-scope-indicator"
                  onClick={() => handleSelectTab('platform_governance')}
                  title="Manage Agency & Client Modular Entitlements"
                  className="hidden xl:inline-flex items-center gap-1.5 pl-2 ml-1 border-l border-neutral-200 dark:border-neutral-800 text-[11px] font-sans text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-3 h-3 shrink-0" style={{ color: effectiveAccentColor }} />
                  <span className="truncate max-w-[220px]">
                    {moduleEntitlements.effective.agencyName} · {moduleEntitlements.effective.clientName}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto no-scrollbar">
            <button
              type="button"
              data-testid="workspace-open-design-studio-btn"
              onClick={() => setIsDesignStudioOpen(true)}
              className={`${wsBtnClasses} sz-btn-corenge inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-mono font-semibold whitespace-nowrap shrink-0 cursor-pointer`}
              title="Customize Buttons, H1-H5 Fonts, 1-3 Colors, 3D Cards & Navigation Layout"
            >
              <Palette className="w-3.5 h-3.5 shrink-0 text-white" />
              <span className="hidden lg:inline">Design Studio</span>
            </button>
            <button
              type="button"
              data-testid="open-command-palette-btn"
              onClick={() => setIsCommandPaletteOpen(true)}
              className={`${wsBtnClasses} inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white/85 dark:bg-[#0d275c]/75 hover:bg-blue-50/80 dark:hover:bg-[#13357a]/85 text-xs font-mono text-slate-800 dark:text-sky-100 whitespace-nowrap shrink-0 cursor-pointer`}
              title="Instant search & cross-module jump (Ctrl+K / Cmd+K)"
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: effectiveAccentColor }} />
              <span className="hidden md:inline">Jump · ⌘K</span>
              <span className="md:hidden">⌘K</span>
            </button>
            <button
              type="button"
              data-testid="open-evolution-plan-btn"
              onClick={() => setIsEvolutionDrawerOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white/85 dark:bg-[#0d275c]/75 hover:bg-blue-50/80 dark:hover:bg-[#13357a]/85 text-xs font-mono text-slate-800 dark:text-sky-100 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="View user behavior insights and 5-phase adaptive Evolve Plan"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: effectiveAccentColor }} />
              <span className="hidden xl:inline">Evolve Plan</span>
              <span className="tabular-nums text-[11px] text-slate-500 dark:text-sky-200/70">
                {behaviorSummary.frictionScore}
              </span>
            </button>
            <button
              type="button"
              data-testid="all-sectors-toggle"
              aria-pressed={showAllSectors}
              onClick={() => setShowAllSectors((prev) => !prev)}
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                showAllSectors
                  ? 'sz-btn-corenge font-semibold border-transparent'
                  : 'border-blue-200/80 dark:border-sky-300/20 bg-white/85 dark:bg-[#0d275c]/75 text-slate-800 dark:text-sky-100 hover:bg-blue-50/80 dark:hover:bg-[#13357a]/85'
              }`}
              title={
                showAllSectors
                  ? `Showing all ${entitledNavItems.length} entitled modules across all sectors`
                  : `Filtered to ${sectorBranding.shortLabel} — click to display all available modules`
              }
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>All Sectors</span>
            </button>
            <button
              type="button"
              data-testid="open-client-vcard-scanner-btn"
              onClick={() => setIsClientVCardScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="Scan client vCard QR code to import pre-filled CRM customer lead"
            >
              <ScanLine className="w-3.5 h-3.5 shrink-0" style={{ color: effectiveAccentColor }} />
              <span className="hidden lg:inline">Scan Client vCard</span>
              <span className="hidden sm:inline lg:hidden">Scan QR</span>
            </button>
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <OfflineIndicator />
              <PWAInstallButton compact />
            </div>
            <div className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0">
              <Languages className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              <select
                aria-label="Select Workspace Language"
                value={locale}
                onChange={(e) => setLocale(e.target.value as IndianLanguageCode)}
                className="bg-transparent text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none cursor-pointer"
              >
                {availableLanguages.map((lang) => (
                  <option key={lang.code} value={lang.code} className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100">
                    {lang.nativeName} ({lang.englishName}){lang.dir === 'rtl' ? ' · RTL' : ''}{lang.status === 'verified_operational' ? ' ✓' : ''}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleCloseWorkspace}
              className="px-2.5 sm:px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-mono text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Exit
            </button>
          </div>
        </header>

        {/* Non-blocking Workspace Hydration Bar during initial IDB/Firestore/entitlement sync */}
        <WorkspaceHydrationBar
          active={Boolean(isHydrating || moduleEntitlements.loading)}
          accentColor={effectiveAccentColor}
          label="Hydrating Business OS workspace data"
        />

        {/* Horizontal Top Module Navigation Bar when navigation.placement === 'top' */}
        {isTopModuleBar && (
          <nav
            data-testid="workspace-top-nav-strip"
            aria-label="Top Workspace Module Navigation"
            style={navSurface.style as React.CSSProperties}
            className={`hidden md:flex items-center gap-1 px-4 sm:px-6 py-1.5 border-b border-neutral-200 dark:border-neutral-800 overflow-x-auto no-scrollbar shrink-0 ${navSurface.className}`}
          >
            {entitledNavItems.slice(0, 18).map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  onMouseEnter={() => {
                    if (item.id === 'hrms') prefetchHrHcmOverview(tenantProfile.tenantId);
                  }}
                  onFocus={() => {
                    if (item.id === 'hrms') prefetchHrHcmOverview(tenantProfile.tenantId);
                  }}
                  style={
                    isActive
                      ? { backgroundColor: effectiveAccentColor, color: brandingState.contrastTextOnAccent }
                      : undefined
                  }
                  className={`ds-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isActive
                      ? 'font-semibold shadow-xs'
                      : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.id === 'crm' ? brandingState.terminology.crmLabel : t(item.labelKey) || item.fallbackLabel}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Adaptive Connected Flow Strip */}
        <div
          data-testid="workspace-flow-strip"
          className="px-3 sm:px-6 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar">
            <span className="text-[11px] font-mono text-neutral-500 whitespace-nowrap shrink-0">
              Next Suggested Flow:
            </span>
            {behaviorSummary.nextSuggestedFlows.map((flow) => (
              <button
                key={flow.id}
                type="button"
                data-testid={`flow-strip-action-${flow.id}`}
                onClick={() => {
                  if (flow.handoff) {
                    trackBehaviorInteraction('handoff');
                    dispatchWorkspaceHandoff(flow.handoff);
                    handleSelectTab(flow.targetTab, true);
                  } else {
                    handleSelectTab(flow.targetTab, false);
                  }
                }}
                title={flow.reason}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-neutral-400 dark:hover:border-neutral-600 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{flow.label}</span>
                <ArrowRight className="w-3 h-3 text-neutral-400 shrink-0" />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsEvolutionDrawerOpen(true)}
            className="hidden sm:inline-block text-[11px] font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0 tabular-nums text-left sm:text-right"
          >
            Friction: {behaviorSummary.frictionScore}/100 ({behaviorSummary.frictionLabel}) · {behaviorSummary.estimatedMinutesSaved}m saved
          </button>
        </div>

        {/* Active Module Flexible Content Grid Viewport */}
        <main className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-5 lg:p-6 pb-20 md:pb-16 bg-white dark:bg-neutral-950">
          <div
            data-testid="business-os-tab-content-grid"
            data-content-cols={gridLayout.contentGridColumns}
            className="w-full max-w-7xl mx-auto grid grid-cols-1 gap-4 sm:gap-6"
          >
            <AnimatePresence initial={false}>
              {ledgerPostNotice && (
                <motion.div
                  key="workspace-ledger-notice"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="px-3.5 py-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3"
                >
                  <span>{ledgerPostNotice}</span>
                  <button
                    type="button"
                    onClick={() => setLedgerPostNotice(null)}
                    className="font-mono text-[11px] underline cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                data-testid="workspace-tab-motion-panel"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="w-full min-w-0"
              >
                <AppErrorBoundary variant="module" resetKey={activeTab} moduleName={activeTab}>
            {moduleEntitlements.loading &&
            !moduleEntitlements.effective &&
            activeTab !== 'cockpit' &&
            activeTab !== 'setup' &&
            activeTab !== 'platform_governance' ? (
              activeTab === 'hrms' ? (
                <HrHcmModuleShimmerSkeleton
                  activeTab="people_org"
                  testId="business-os-initial-skeleton"
                />
              ) : activeTab === 'payroll' ? (
                <PayrollModuleShimmerSkeleton
                  includeHeader
                  testId="business-os-initial-skeleton"
                />
              ) : (
                <WorkspaceModuleSkeleton
                  includeHeader
                  kpiCount={6}
                  rowCount={5}
                  testId="business-os-initial-skeleton"
                />
              )
            ) : (
            <>
            {activeTab === 'cockpit' && (
              <SoloFounderCockpit
                tenantProfile={tenantProfile}
                financialSnapshot={financialSnapshot}
                complianceItems={complianceItems}
                retainers={retainers}
                proposals={proposals}
                notes={founderNotes}
                products={products}
                orders={orders}
                customers={customers}
                entries={entries}
                onSaveNote={onSaveFounderNote}
                onDeleteNote={onDeleteFounderNote}
                onNavigateTab={(tab) => handleSelectTab(tab as BusinessOsTabId)}
                accentColor={effectiveAccentColor}
              />
            )}

            {activeTab === 'industry_intelligence' && (
              <IndustryIntelligenceDashboard
                tenantProfile={tenantProfile}
                products={products}
                orders={orders}
                customers={customers}
                financialSnapshot={financialSnapshot}
                entries={entries}
                onApplyIndustryPack={async (nextPackId) => {
                  const nextPack = INDUSTRY_PACKS[nextPackId];
                  if (!nextPack) return;
                  await onSaveTenantProfile({
                    ...tenantProfile,
                    industryPack: nextPackId,
                    industry: nextPack.name,
                    operatingMode: nextPack.defaultOperatingMode,
                    updatedAt: new Date().toISOString(),
                  });
                }}
                onNavigateTab={(tab) => handleSelectTab(tab as BusinessOsTabId)}
              />
            )}

            {activeTab === 'analytics_dashboard' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setAnalyticsSurface('semantic_bi')}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                      analyticsSurface === 'semantic_bi'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Enterprise Semantic BI & Quality Gates (#25)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalyticsSurface('cockpit_summary')}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                      analyticsSurface === 'cockpit_summary'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Workspace Executive Summary
                  </button>
                </div>
                {analyticsSurface === 'semantic_bi' ? (
                  <AnalyticsServiceView
                    effective={moduleEntitlements.effective}
                    onNavigateModule={handleNavigateModuleService}
                  />
                ) : (
                  <AnalyticsDashboardTab
                    tenantProfile={tenantProfile}
                    orders={orders}
                    customers={customers}
                    entries={entries}
                    financialSnapshot={financialSnapshot}
                    accentColor={effectiveAccentColor}
                    onNavigateTab={(tab) => handleSelectTab(tab as BusinessOsTabId)}
                  />
                )}
              </div>
            )}

            {activeTab === 'finance' && (
              <AccountingLedgerServiceView
                effective={moduleEntitlements.effective}
                tenantId={tenantProfile.tenantId}
                accounts={accounts}
                entries={entries}
                expenses={expenses}
                bankTransactions={bankTransactions}
                onSaveAccount={onSaveAccount}
                onSaveJournalEntry={onSaveJournalEntry}
                onReverseJournalEntry={onReverseJournalEntry}
                onSaveExpense={onSaveExpense}
                onImportBankTransactions={onImportBankTransactions}
                onUpdateBankTransaction={onUpdateBankTransaction}
                createdByEmail={currentUserEmail}
                accentColor={accentColor}
              />
            )}

            {activeTab === 'contracts' && (
              <ModuleServiceBoundaryShell moduleId="billing" effective={moduleEntitlements.effective}>
                <ContractsRetainersModule
                  tenantId={tenantProfile.tenantId}
                  documents={proposals}
                  retainers={retainers}
                  onSaveDocument={onSaveProposal}
                  onSaveRetainer={onSaveRetainer}
                  onConvertToTaskOrInvoice={onConvertProposalToTaskOrInvoice}
                  onOpenConvertedTarget={(targetTab) => {
                    trackBehaviorInteraction('handoff');
                    handleSelectTab(targetTab, true);
                  }}
                  accentColor={accentColor}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'compliance' && (
              <ModuleServiceBoundaryShell moduleId="compliance" effective={moduleEntitlements.effective}>
                <ComplianceCalendarModule
                  tenantId={tenantProfile.tenantId}
                  entityType={tenantProfile.entityType}
                  industryPackId={tenantProfile.industryPack}
                  items={complianceItems}
                  onSaveItem={onSaveComplianceItem}
                  accentColor={accentColor}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'setup' && (
              <BusinessSetupProfile
                profile={tenantProfile}
                onSaveProfile={onSaveTenantProfile}
                onSwitchDataMode={onSwitchDataMode}
                accentColor={accentColor}
              />
            )}

            {activeTab === 'platform_governance' && (
              <UniversalPlatformConsole
                tenantId={tenantProfile.tenantId}
                accentColor={effectiveAccentColor}
              />
            )}

            {activeTab === 'blueprint_architecture' && (
              <BlueprintArchitectureHub
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}

            {activeTab === 'module_diagnostics' && (
              <ModuleDiagnosticDashboard tenantId={tenantProfile.tenantId} />
            )}

            {activeTab === 'module_health_heatmap' && (
              <ModuleHealthDashboard tenantId={tenantProfile.tenantId} />
            )}

            {activeTab === 'cross_functional_flows' && (
              <CrossFunctionalFlowHub
                tenantId={tenantProfile.tenantId}
                onNavigateModule={handleNavigateModuleService}
              />
            )}

            {activeTab === 'crm' && (
              <div className="space-y-3">
                <CrossFunctionalWorkbenchBar
                  variant="crm_lead_to_cash"
                  tenantId={tenantProfile.tenantId}
                  customerName={customers[0]?.name}
                  customerEmail={customers[0]?.email}
                  amountHintINR={customers[0]?.dealValue || 18500}
                  contextLabel={customers[0]?.company || tenantProfile.businessName}
                  onOpenFlowHub={() => handleSelectTab('cross_functional_flows', true)}
                />
                <CrmMicroserviceServiceView
                  effective={moduleEntitlements.effective}
                  tenantId={tenantProfile.tenantId}
                  accentColor={effectiveAccentColor}
                  onNavigateModule={handleNavigateModuleService}
                  legacyCustomer360Slot={
                    <CrmPipelineManager
                      customers={customers}
                      onUpdateCustomer={onUpdateCustomer}
                      onUpdateCustomerStage={onUpdateCustomerStage}
                      onAddTimelineEvent={onAddCustomerTimeline}
                      accentColor={effectiveAccentColor}
                      leads={leads}
                      industryPackId={activePackId}
                      tenantId={tenantProfile.tenantId}
                      onUpdateLeadStatus={onUpdateLeadStatus}
                      onConnectedHandoff={(targetTab) => {
                        trackBehaviorInteraction('handoff');
                        handleSelectTab(targetTab, true);
                      }}
                    />
                  }
                />
              </div>
            )}

            {activeTab === 'billing' && (
              <ModuleServiceBoundaryShell moduleId="billing" effective={moduleEntitlements.effective}>
                <BillingInvoicingStudio
                  orders={orders}
                  customers={customers}
                  accentColor={effectiveAccentColor}
                  brandName={tenantProfile.businessName || brandName}
                  gstin={tenantProfile.gstin}
                  upiVpa={tenantProfile.upiVpa}
                  tenantId={tenantProfile.tenantId}
                  industryPackId={activePackId}
                  baseCurrency={tenantProfile.baseCurrency}
                  taxLabel={tenantProfile.taxLabel}
                  taxIdLabel={tenantProfile.taxIdLabel}
                  businessAddress={`${tenantProfile.addressLine}, ${tenantProfile.city}, ${tenantProfile.state} ${tenantProfile.pincode}`}
                  onPostJournalEntry={onSaveJournalEntry}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'pos' && (
              <PosTerminalServiceView
                effective={moduleEntitlements.effective}
                products={products}
                customers={customers}
                onUpdateProducts={onUpdateProducts}
                onRecordPatronPurchase={(customerId, orderTotal, orderNumber, itemCount) => {
                  const patron = customers.find((c) => c.id === customerId);
                  if (!patron) return;
                  const posEvent: CustomerTimelineEvent = {
                    id: `evt-pos-${Date.now().toString(36)}`,
                    type: 'order',
                    title: `POS Sale ${orderNumber}`,
                    detail: `Counter checkout settled for ${itemCount} item(s) totaling ₹${orderTotal.toLocaleString()}.`,
                    timestamp: 'Just now',
                    actor: currentUserEmail || 'POS Counter',
                  };
                  onUpdateCustomer({
                    ...patron,
                    lifetimeValue: (patron.lifetimeValue || 0) + orderTotal,
                    lastContact: 'Just now',
                    timeline: [posEvent, ...(patron.timeline || [])],
                  });
                }}
                tenantId={tenantProfile.tenantId}
                brandName={tenantProfile.businessName || brandName}
                industryPackId={activePackId}
                onPostJournalEntry={onSaveJournalEntry}
              />
            )}

            {activeTab === 'inventory' && (
              <div className="space-y-3">
                <CrossFunctionalWorkbenchBar
                  variant="inventory_procure_to_pay"
                  tenantId={tenantProfile.tenantId}
                  skuHint={products[0]?.sku}
                  contextLabel={products[0]?.title || 'Multi-Warehouse Inventory'}
                  onOpenFlowHub={() => handleSelectTab('cross_functional_flows', true)}
                />
                <InventoryWarehouseServiceView
                  effective={moduleEntitlements.effective}
                  products={products}
                  customers={customers}
                  onUpdateProducts={onUpdateProducts}
                  onTriggerReplenishmentToCrm={(alert) => {
                    onUpdateCustomer({
                      id: `cust-repl-${Date.now().toString(36)}`,
                      name: alert.supplierName || 'Preferred Supplier Desk',
                      email: 'procurement@vendor.local',
                      phone: '+91 98000 11111',
                      company: alert.supplierName || 'Vendor Procurement',
                      tier: 'Enterprise',
                      lifetimeValue: 0,
                      stage: 'lead',
                      dealValue: alert.suggestedPoUnits * 1200,
                      tags: ['PO Replenishment', alert.sku],
                      assignedStaff: currentUserEmail || 'Procurement Lead',
                      acquisitionSource: 'Inventory Stock Alert',
                      lastContact: 'Just now',
                      leadScore: 86,
                      notes: `Auto-triggered replenishment request for ${alert.productName} (${alert.sku}) — Qty ${alert.suggestedPoUnits}.`,
                      timeline: [
                        {
                          id: `tl-${Date.now().toString(36)}`,
                          type: 'inquiry',
                          title: `Inventory Replenishment Follow-Up (${alert.sku})`,
                          detail: `Current stock ${alert.currentStock}; recommended reorder +${alert.suggestedPoUnits} units.`,
                          timestamp: new Date().toISOString(),
                          actor: 'Inventory Service',
                        },
                      ],
                      deals: [],
                    });
                    trackBehaviorInteraction('handoff');
                    setLedgerPostNotice(
                      `Created vendor follow-up in CRM 360 for ${alert.productName} (${alert.sku}).`
                    );
                  }}
                  tenantId={tenantProfile.tenantId}
                  brandName={tenantProfile.businessName || brandName}
                  industryPackId={activePackId}
                  onPostJournalEntry={onSaveJournalEntry}
                />
              </div>
            )}

            {activeTab === 'returns_damages' && (
              <ModuleServiceBoundaryShell moduleId="inventory" effective={moduleEntitlements.effective}>
                <ReturnsDamagesModule
                  tenantId={tenantProfile.tenantId}
                  brandName={tenantProfile.businessName || brandName}
                  currentUserEmail={currentUserEmail}
                  products={products}
                  orders={orders}
                  journalEntries={entries}
                  accounts={accounts}
                  onUpdateProducts={onUpdateProducts}
                  onSaveJournalEntry={onSaveJournalEntry}
                  onNavigateToFinance={() => handleSelectTab('finance')}
                  accentColor={accentColor}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'qr_asset_engine' && (
              <ModuleServiceBoundaryShell moduleId="inventory" effective={moduleEntitlements.effective}>
                <AssetInventoryQrEngine
                  tenantId={tenantProfile.tenantId}
                  dataMode={tenantProfile.dataMode}
                  brandName={tenantProfile.businessName || brandName}
                  currentUserEmail={currentUserEmail}
                  products={products}
                  onUpdateProducts={onUpdateProducts}
                  accentColor={effectiveAccentColor}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'qr_collateral' && (
              <ModuleServiceBoundaryShell moduleId="gbp" effective={moduleEntitlements.effective}>
                <QrCollateralGenerator
                  products={products}
                  brandName={tenantProfile.businessName || brandName}
                  accentColor={effectiveAccentColor}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'staff_vcards' && (
              <ModuleServiceBoundaryShell moduleId="crm" effective={moduleEntitlements.effective}>
                <StaffVCardStudio
                  tenantProfile={tenantProfile}
                  accentColor={effectiveAccentColor}
                  onOpenClientScanner={() => setIsClientVCardScannerOpen(true)}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'growth' && (
              <ModuleServiceBoundaryShell moduleId="gbp" effective={moduleEntitlements.effective}>
                <GrowthStudio
                  accentColor={accentColor}
                  products={products}
                  customers={customers}
                  tenantProfile={tenantProfile}
                  onNavigateModule={handleNavigateModuleService}
                  onConvertLeadToCrm={(leadData) => {
                    onUpdateCustomer({
                      id: `cust-soc-${Date.now().toString(36)}`,
                      name: leadData.patronName,
                      email: `${leadData.patronHandle.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'lead'}@social.lead`,
                      phone: '—',
                      company: 'Inbound Social Prospect',
                      stage: 'lead',
                      tier: 'Prospect',
                      lifetimeValue: 0,
                      tags: ['Social Lead', leadData.platform],
                      assignedStaff: 'Growth Desk',
                      acquisitionSource: leadData.platform.toUpperCase(),
                      lastContact: 'Just now',
                      leadScore: 76,
                      notes: `Converted from ${leadData.platform.toUpperCase()} (${leadData.sourcePostTitle}): ${leadData.messageText}`,
                      timeline: [
                        {
                          id: `evt-${Date.now()}`,
                          type: 'inquiry',
                          title: `Converted Social Lead (${leadData.platform})`,
                          detail: leadData.messageText,
                          timestamp: new Date().toISOString(),
                          actor: 'Growth Studio',
                        },
                      ],
                      deals: [],
                    });
                  }}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'reputation_management' && (
              <ModuleServiceBoundaryShell moduleId="gbp" effective={moduleEntitlements.effective}>
                <ReputationManagementTab
                  tenantProfile={tenantProfile}
                  brandName={brandName}
                  isDarkMode={activeTheme === 'dark'}
                  onNavigateModule={handleNavigateModuleService}
                  onOpenGrowthStudio={() => handleSelectTab('growth', true)}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'social' && (
              <ModuleServiceBoundaryShell moduleId="social" effective={moduleEntitlements.effective}>
                <OmnichannelSocialSuite
                  accentColor={accentColor}
                  products={products}
                  onConvertLeadToCrm={(leadData) => {
                    onUpdateCustomer({
                      id: `cust-soc-${Date.now().toString(36)}`,
                      name: leadData.patronName,
                      email: `${leadData.patronHandle.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'lead'}@social.lead`,
                      phone: '—',
                      company: 'Social Inbox Lead',
                      stage: 'lead',
                      tier: 'Prospect',
                      lifetimeValue: 0,
                      tags: ['Omnichannel', leadData.platform],
                      assignedStaff: 'Concierge Desk',
                      acquisitionSource: leadData.platform.toUpperCase(),
                      lastContact: 'Just now',
                      leadScore: 78,
                      notes: `Captured on ${leadData.platform.toUpperCase()} (${leadData.sourcePostTitle}): ${leadData.messageText}`,
                      timeline: [
                        {
                          id: `evt-${Date.now()}`,
                          type: 'inquiry',
                          title: `Social Inquiry (${leadData.platform})`,
                          detail: leadData.messageText,
                          timestamp: new Date().toISOString(),
                          actor: 'Social Inbox',
                        },
                      ],
                      deals: [],
                    });
                  }}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'bookings' && (
              <div className="space-y-3">
                <CrossFunctionalWorkbenchBar
                  variant="booking_to_invoice"
                  tenantId={tenantProfile.tenantId}
                  customerName={customers[0]?.name}
                  customerEmail={customers[0]?.email}
                  amountHintINR={3500}
                  contextLabel="Scheduled Service Completion"
                  onOpenFlowHub={() => handleSelectTab('cross_functional_flows', true)}
                />
                <BookingServiceView
                  effective={moduleEntitlements.effective}
                  accentColor={accentColor}
                  tenantId={tenantProfile.tenantId}
                  onNavigateModule={(modId) => {
                    const target = MODULE_MANIFEST_BY_ID[modId]?.workspaceTabs?.[0];
                    if (target) handleSelectTab(target as any);
                  }}
                />
              </div>
            )}

            {activeTab === 'tasks' && (
              <ModuleServiceBoundaryShell moduleId="projects" effective={moduleEntitlements.effective}>
                <ProjectTaskTracker
                  accentColor={effectiveAccentColor}
                  tenantId={tenantProfile.tenantId}
                  industryPackId={activePackId}
                  onNavigateToBilling={() => handleSelectTab('billing')}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'field_expenses' && (
              <ModuleServiceBoundaryShell moduleId="finance" effective={moduleEntitlements.effective}>
                <FieldExpenseWorkflowModule
                  tenantId={tenantProfile.tenantId}
                  dataMode={tenantProfile.dataMode}
                  brandName={tenantProfile.businessName || brandName}
                  currentUserEmail={currentUserEmail}
                  accounts={accounts}
                  onSaveExpense={onSaveExpense}
                  onNavigateToFinance={() => handleSelectTab('finance')}
                  accentColor={effectiveAccentColor}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'support' && (
              <ModuleServiceBoundaryShell moduleId="support" effective={moduleEntitlements.effective}>
                <div className="space-y-3">
                  <CrossFunctionalWorkbenchBar
                    variant="support_customer_360"
                    tenantId={tenantProfile.tenantId}
                    customerName={customers[0]?.name}
                    customerEmail={customers[0]?.email}
                    amountHintINR={2950}
                    contextLabel="Unified Helpdesk & RMA Resolution"
                    onOpenFlowHub={() => handleSelectTab('cross_functional_flows', true)}
                  />
                  <CustomerSupportDesk
                    accentColor={accentColor}
                    tenantId={tenantProfile.tenantId}
                    knowledgeDocs={knowledgeDocs}
                  />
                </div>
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'workflows' && (
              <ModuleServiceBoundaryShell moduleId="multi-agent" effective={moduleEntitlements.effective}>
                <WorkflowAutomationStudio tenantId={tenantProfile.tenantId} />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'lms' && (
              <ModuleServiceBoundaryShell moduleId="education" effective={moduleEntitlements.effective}>
                <LmsWorkspaceModal
                  isOpen={true}
                  embedded={true}
                  accentColor={accentColor}
                  currentUser={{ email: currentUserEmail, displayName: null }}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'workspace_suite' && (
              <ModuleServiceBoundaryShell moduleId="integration-hub" effective={moduleEntitlements.effective}>
                <GoogleWorkspaceHubPanel
                  accentColor={accentColor}
                  onOpenLmsAcademy={() => handleSelectTab('lms')}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'integrations' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setIntegrationsSurface('integration_hub')}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                      integrationsSurface === 'integration_hub'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Integration-Hub Engine (#26)
                  </button>
                  <button
                    type="button"
                    onClick={() => setIntegrationsSurface('oauth_suite')}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                      integrationsSurface === 'oauth_suite'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Connected Apps & OAuth Suite
                  </button>
                </div>
                {integrationsSurface === 'integration_hub' ? (
                  <IntegrationHubServiceView
                    effective={moduleEntitlements.effective}
                    onNavigateModule={handleNavigateModuleService}
                  />
                ) : (
                  <ModuleServiceBoundaryShell moduleId="integration-hub" effective={moduleEntitlements.effective}>
                    <IntegrationHub accentColor={accentColor} />
                  </ModuleServiceBoundaryShell>
                )}
              </div>
            )}

            {activeTab === 'seo_manager' && (
              <ModuleServiceBoundaryShell moduleId="gbp" effective={moduleEntitlements.effective}>
                <SeoManagerModule
                  config={siteConfig}
                  onUpdateConfig={onUpdateSiteConfig}
                  tenantProfile={tenantProfile}
                  accentColor={accentColor}
                />
              </ModuleServiceBoundaryShell>
            )}

            {/* Standalone Blueprint Modular Services (Domains 1-5) */}
            {activeTab === 'commerce' && (
              <CommerceServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'sales' && (
              <SalesServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'ecommerce' && (
              <EcommerceServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'dine' && (
              <DineServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'food_restaurant' && (
              <FoodRestaurantServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'reviews' && (
              <ReviewsServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'finance_fpa' && (
              <FinanceFpaServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'onboarding' && (
              <OnboardingServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'notifications' && (
              <NotificationsServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'communication_hub' && (
              <CommunicationHubServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'cms' && (
              <CmsServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'landing_cms' && (
              <LandingCmsServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'customization' && (
              <CustomizationServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'surveys' && (
              <SurveysServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'ai_service' && (
              <AiServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'multi_agent' && (
              <MultiAgentServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'database' && (
              <DatabaseServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'storage' && (
              <StorageServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'seed_data' && (
              <SeedDataServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'iot' && (
              <IotServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}
            {activeTab === 'education' && (
              <EducationServiceView
                effective={moduleEntitlements.effective}
                onNavigateModule={handleNavigateModuleService}
              />
            )}

            {activeTab === 'hrms' && (
              <div className="space-y-3">
                <CrossFunctionalWorkbenchBar
                  variant="hrms_hire_to_pay"
                  tenantId={tenantProfile.tenantId}
                  employeeEmail={currentUserEmail || 'hr.ops@succezo.in'}
                  contextLabel="Onboarding → Attendance → Payroll GL"
                  onOpenFlowHub={() => handleSelectTab('cross_functional_flows', true)}
                />
                <HrmsCoreServiceView
                  effective={moduleEntitlements.effective}
                  accentColor={effectiveAccentColor}
                  tenantId={tenantProfile.tenantId}
                  industryPackId={activePackId}
                  onOpenStaffVCards={() => handleSelectTab('staff_vcards')}
                />
              </div>
            )}

            {activeTab === 'payroll' && (
              <div className="space-y-3">
                <CrossFunctionalWorkbenchBar
                  variant="hrms_hire_to_pay"
                  tenantId={tenantProfile.tenantId}
                  employeeEmail={currentUserEmail || 'payroll@succezo.in'}
                  contextLabel="Balanced Payroll-to-GL Voucher Posting"
                  onOpenFlowHub={() => handleSelectTab('cross_functional_flows', true)}
                />
                <PayrollEngineServiceView
                  effective={moduleEntitlements.effective}
                  accentColor={effectiveAccentColor}
                  tenantId={tenantProfile.tenantId}
                  industryPackId={activePackId}
                  onOpenStaffVCards={() => handleSelectTab('staff_vcards')}
                />
              </div>
            )}

            {activeTab === 'verticals_hub' && (
              <ModuleServiceBoundaryShell moduleId="verticals" effective={moduleEntitlements.effective}>
                <IndustryVerticalsHubModule
                  tenantProfile={tenantProfile}
                  onSaveTenantProfile={onSaveTenantProfile}
                  onNavigateTab={handleSelectTab}
                  onPreviewIndustryLanding={(packId) => {
                    onPreviewIndustryLanding?.(packId);
                  }}
                  accentColor={accentColor}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'hospitality_ops' && (
              <ModuleServiceBoundaryShell moduleId="hospitality" effective={moduleEntitlements.effective}>
                <HospitalityRecreationModule
                  tenantId={tenantProfile.tenantId}
                  dataMode={tenantProfile.dataMode}
                  accentColor={accentColor}
                  onPostToLedger={handleVerticalPostToLedger}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'healthcare_pharma' && (
              <ModuleServiceBoundaryShell moduleId="healthcare" effective={moduleEntitlements.effective}>
                <HealthcarePharmaModule
                  tenantId={tenantProfile.tenantId}
                  dataMode={tenantProfile.dataMode}
                  accentColor={accentColor}
                  onPostToLedger={handleVerticalPostToLedger}
                />
              </ModuleServiceBoundaryShell>
            )}

            {activeTab === 'agro_dairy' && (
              <AgroDairyColdChainModule
                tenantId={tenantProfile.tenantId}
                dataMode={tenantProfile.dataMode}
                accentColor={accentColor}
                onPostToLedger={handleVerticalPostToLedger}
              />
            )}

            {activeTab === 'auto_electronics' && (
              <AutoElectronicsServiceModule
                tenantId={tenantProfile.tenantId}
                dataMode={tenantProfile.dataMode}
                accentColor={accentColor}
                onPostToLedger={handleVerticalPostToLedger}
              />
            )}

            {activeTab === 'institution_logistics' && (
              <InstitutionLogisticsIndiaModule
                tenantId={tenantProfile.tenantId}
                dataMode={tenantProfile.dataMode}
                accentColor={accentColor}
                onPostToLedger={handleVerticalPostToLedger}
              />
            )}

            {activeTab === 'manufacturing_bom' && (
              <ManufacturingBomModule
                tenantId={tenantProfile.tenantId}
                dataMode={tenantProfile.dataMode}
                accentColor={effectiveAccentColor}
                onPostToLedger={handleVerticalPostToLedger}
              />
            )}

            {activeTab === 'real_estate_boq' && (
              <RealEstateConstructionBoqModule
                tenantId={tenantProfile.tenantId}
                dataMode={tenantProfile.dataMode}
                accentColor={effectiveAccentColor}
                onPostToLedger={handleVerticalPostToLedger}
              />
            )}

            {activeTab === 'jewellery_bullion' && (
              <JewelleryBullionKarigarModule
                tenantId={tenantProfile.tenantId}
                dataMode={tenantProfile.dataMode}
                accentColor={effectiveAccentColor}
                onPostToLedger={handleVerticalPostToLedger}
              />
            )}

            {activeTab === 'salon_studio' && (
              <SalonSpaMembershipModule
                tenantId={tenantProfile.tenantId}
                dataMode={tenantProfile.dataMode}
                accentColor={effectiveAccentColor}
                onPostToLedger={handleVerticalPostToLedger}
              />
            )}
            </>
            )}
                </AppErrorBoundary>
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {/* Mobile Bottom Quick-Switch Tab Bar (<768px only) */}
        {gridLayout.showMobileBottomTabs && (
          <nav
            data-testid="mobile-workspace-tab-bar"
            aria-label="Mobile quick module switcher"
            className="h-12 shrink-0 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 grid grid-cols-5 items-center px-1"
          >
            {(
              [
                { id: 'cockpit', label: 'Cockpit', icon: Compass },
                { id: 'crm', label: 'CRM', icon: Users },
                { id: 'billing', label: 'Billing', icon: Receipt },
                { id: 'pos', label: 'POS', icon: Store },
              ] as const
            )
              .filter((item) => moduleEntitlements.isTabEnabled(item.id))
              .map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  style={isActive ? { color: effectiveAccentColor } : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'font-semibold'
                      : 'text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="mobile-workspace-active-tab-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      style={{ backgroundColor: effectiveAccentColor }}
                      className="absolute top-0 inset-x-3 h-0.5 rounded-full"
                      aria-hidden="true"
                    />
                  )}
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium text-neutral-600 dark:text-neutral-400 cursor-pointer whitespace-nowrap"
            >
              <Menu className="w-4 h-4 shrink-0" />
              <span>Modules</span>
            </button>
          </nav>
        )}
      </div>

      {/* Client vCard QR Scanner & Instant CRM Lead Importer */}
      <ClientVCardScannerModal
        isOpen={isClientVCardScannerOpen}
        onClose={() => setIsClientVCardScannerOpen(false)}
        existingCustomers={customers}
        industryPackId={activePackId}
        assignedStaff={currentUserEmail || 'Sales Desk'}
        accentColor={effectiveAccentColor}
        contrastTextColor={brandingState.contrastTextOnAccent}
        onImportCustomerLead={(newLead) => {
          onUpdateCustomer(newLead);
          trackBehaviorInteraction('qr_scan');
          trackBehaviorInteraction('handoff');
          setLedgerPostNotice(
            `Imported CRM lead "${newLead.name}" (${newLead.company}) via Client vCard QR Scan.`
          );
        }}
        onNavigateToCrm={() => {
          setIsClientVCardScannerOpen(false);
          handleSelectTab('crm', true);
        }}
      />

      {/* Global Cmd+K / Ctrl+K Search & Connected Workflow Palette */}
      <WorkspaceCommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        entries={commandPaletteEntries}
        accentColor={effectiveAccentColor}
        onNavigateTab={handleSelectTab}
        onOpenClientScanner={() => setIsClientVCardScannerOpen(true)}
        onOpenEvolutionPlan={() => setIsEvolutionDrawerOpen(true)}
        onRecordUsage={trackBehaviorInteraction}
      />

      {/* Live User Behavior & Adaptive 5-Phase Evolve Plan */}
      <WorkspaceEvolutionDrawer
        isOpen={isEvolutionDrawerOpen}
        onClose={() => setIsEvolutionDrawerOpen(false)}
        summary={behaviorSummary}
        industryLabel={sectorBranding.shortLabel}
        accentColor={effectiveAccentColor}
        contrastTextColor={brandingState.contrastTextOnAccent}
        onNavigateTab={handleSelectTab}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenClientScanner={() => setIsClientVCardScannerOpen(true)}
        onResetTelemetry={() =>
          setBehaviorProfile(clearWorkspaceBehaviorProfile(tenantProfile.tenantId))
        }
      />

      {/* Persistent Contextual Quick Action Floating Button */}
      <WorkspaceQuickActionDock
        activeTab={activeTab}
        industryPackId={activePackId}
        accentColor={effectiveAccentColor}
        contrastTextColor={brandingState.contrastTextOnAccent}
        onSelectTab={(tab) => handleSelectTab(tab, true)}
        onTriggerShortcut={() => trackBehaviorInteraction('quick_action')}
      />

      {/* Live Design & Layout Studio Drawer inside Workspace */}
      <DesignCustomizerDrawer
        isOpen={isDesignStudioOpen}
        onClose={() => setIsDesignStudioOpen(false)}
        branding={siteConfig.branding}
        onUpdateBranding={(nextBranding) =>
          onUpdateSiteConfig({
            ...siteConfig,
            branding: nextBranding,
          })
        }
        themeMode={activeTheme}
        onToggleTheme={toggleTheme}
        contextLabel="Business OS Workspace"
      />
    </div>
    </MotionConfig>
  );
};
