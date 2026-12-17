/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { Palette } from 'lucide-react';
import { DEFAULT_TEMPLATES } from './data/defaultTemplates';
import { DEFAULT_GALLERY_ITEMS } from './data/defaultBlogPosts';
import { DEFAULT_BUSINESS_KNOWLEDGE } from './data/defaultCrm';
import {
  getIndustryShowcaseConfig,
  type IndustryPackDefinition,
  type IndustryPackId,
} from './data/industryPacks';
import type {
  BankStatementTx,
  BlogPost,
  BusinessKnowledgeDoc,
  CartItem,
  ComplianceItem,
  ConvertedMediaAsset,
  CustomerProfile360,
  CustomerTimelineEvent,
  DynamicUiElementsState,
  ExpenseRecord,
  FounderNoteItem,
  GalleryItem,
  IndustryTemplateId,
  JournalEntry,
  LeadSubmission,
  LedgerAccount,
  MarketingIntegrationConfig,
  ModelType,
  OrderItem,
  ProductItem,
  ProposalContractItem,
  RetainerSchedule,
  SalesPipelineStage,
  SectionVisibility,
  SiteTemplateConfig,
  TenantBusinessProfile,
  UserRole,
  WorkspaceDataMode,
} from './types';
import { Navbar } from './components/Navbar';
import { TemplateSwitcher } from './components/TemplateSwitcher';
import { HeroSection } from './components/HeroSection';
import { BentoCapabilities } from './components/BentoCapabilities';
import { StorefrontSection } from './components/StorefrontSection';
import { BookingLandingSection } from './components/BookingLandingSection';
import { BlogGallerySection } from './components/BlogGallerySection';
import { CaseStudiesSection } from './components/CaseStudiesSection';
import { PricingTiersSection } from './components/PricingTiersSection';
import { TestimonialsSection } from './components/TestimonialsSection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { KineticWavefield } from './components/KineticWavefield';
import { ParallaxScrollBanner } from './components/ParallaxScrollBanner';
import { LuxuryCountdownTimer } from './components/LuxuryCountdownTimer';
import { BeforeAfterImageSlider } from './components/BeforeAfterImageSlider';
import { IndustryLandingPreviewBar } from './components/IndustryLandingPreviewBar';
import { LandingBlockShell } from './components/LandingBlockShell';
import {
  LandingSideNavRail,
  getSideRailPlacement,
  isTopBarVisible,
} from './components/Spatial3DPrimitives';
import type { DevStressTestInjectPayload } from './components/DevStressTestPanel';
import type { StressTestBenchmarkResult } from './utils/stressTestGenerator';
import type { PublicVCardSharePayload } from './utils/staffVCardEngine';
import type { PublicProductSharePayload } from './utils/barcodeQrEngine';
import { useTheme } from './utils/themeManager';
import {
  extractSectionStylesRecord,
  hydrateSectionsWithTemplateStyles,
  syncGlobalBrandToBlocks,
} from './utils/landingBlockEngine';
import {
  applyDesignSystemToDocument,
  getButtonVariantClasses,
  resolveDesignSystem,
} from './utils/designSystemEngine';
import { applyBrandingToDocument, getContrastingTextColor } from './utils/brandingTheme';
import { listMediaAssets } from './utils/offlineUgcDb';
import { appServices, type AuthUserSummary, type CheckoutOrderInput } from './services';
import { bootstrapClientModuleRegistry, clientModuleRegistry } from './platform/moduleManifests';
import { authorizedFetch } from './utils/apiClient';
import {
  createDebouncedSiteConfigAutoSync,
  type SiteConfigAutoSyncState,
} from './utils/siteConfigAutoSync';

import type { BusinessOsTabId } from './components/BusinessOsWorkspace';
const AdminDrawer = lazy(() => import('./components/AdminDrawer').then((module) => ({ default: module.AdminDrawer })));
const AiChatAssistant = lazy(() => import('./components/AiChatAssistant').then((module) => ({ default: module.AiChatAssistant })));
const CartDrawer = lazy(() => import('./components/CartDrawer').then((module) => ({ default: module.CartDrawer })));
const RbacPortalModal = lazy(() => import('./components/RbacPortalModal').then((module) => ({ default: module.RbacPortalModal })));
const WhatsAppConciergeModal = lazy(() => import('./components/WhatsAppConciergeModal').then((module) => ({ default: module.WhatsAppConciergeModal })));
const ClientPortalModal = lazy(() => import('./components/ClientPortalModal').then((module) => ({ default: module.ClientPortalModal })));
const UnifiedCommandCenter = lazy(() => import('./components/UnifiedCommandCenter').then((module) => ({ default: module.UnifiedCommandCenter })));
const AppointmentsBookingsModule = lazy(() => import('./components/AppointmentsBookingsModule').then((module) => ({ default: module.AppointmentsBookingsModule })));
const HrmsPayrollModule = lazy(() => import('./components/HrmsPayrollModule').then((module) => ({ default: module.HrmsPayrollModule })));
const ProjectTaskTracker = lazy(() => import('./components/ProjectTaskTracker').then((module) => ({ default: module.ProjectTaskTracker })));
const CustomerSupportDesk = lazy(() => import('./components/CustomerSupportDesk').then((module) => ({ default: module.CustomerSupportDesk })));
const IntegrationHub = lazy(() => import('./components/IntegrationHub').then((module) => ({ default: module.IntegrationHub })));
const ProductionDeploymentGuideModal = lazy(() => import('./components/ProductionDeploymentGuideModal').then((module) => ({ default: module.ProductionDeploymentGuideModal })));
const BusinessOsWorkspace = lazy(() => import('./components/BusinessOsWorkspace').then((module) => ({ default: module.BusinessOsWorkspace })));
const LmsWorkspaceModal = lazy(() => import('./components/LmsWorkspaceModal').then((module) => ({ default: module.LmsWorkspaceModal })));
const PublicStaffVCardModal = lazy(() => import('./components/PublicStaffVCardModal').then((module) => ({ default: module.PublicStaffVCardModal })));
const PublicProductPreviewModal = lazy(() => import('./components/PublicProductPreviewModal').then((module) => ({ default: module.PublicProductPreviewModal })));
const DesignCustomizerDrawer = lazy(() => import('./components/DesignCustomizerDrawer').then((module) => ({ default: module.DesignCustomizerDrawer })));

export default function App() {
  // Bootstrap the centralized 32-module client ModuleRegistry once on mount
  useEffect(() => {
    void bootstrapClientModuleRegistry(clientModuleRegistry, appServices);
  }, []);

  // 1. Site CMS & Template UI State (hydrated via ISiteCmsService)
  const [templateId, setTemplateId] = useState<IndustryTemplateId>('saas');
  const [templates, setTemplates] = useState<Record<string, SiteTemplateConfig>>(() =>
    appServices.siteCms.loadInitialTemplates()
  );
  const [sections, setSections] = useState<SectionVisibility[]>(() =>
    appServices.siteCms.loadInitialSections()
  );
  const [dynamicUiState, setDynamicUiState] = useState<DynamicUiElementsState>(() =>
    appServices.siteCms.loadInitialDynamicUi()
  );
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(() =>
    appServices.siteCms.loadInitialBlogPosts()
  );
  const [galleryItems] = useState<GalleryItem[]>(DEFAULT_GALLERY_ITEMS);
  const [marketingConfig, setMarketingConfig] = useState<MarketingIntegrationConfig>(() =>
    appServices.siteCms.loadInitialMarketingConfig()
  );
  const [knowledgeDocs] = useState<BusinessKnowledgeDoc[]>(DEFAULT_BUSINESS_KNOWLEDGE);
  const [enableAiChatAssistant, setEnableAiChatAssistant] = useState<boolean>(() =>
    appServices.siteCms.loadInitialAiChatEnabled()
  );
  const [autoSyncToCloud, setAutoSyncToCloud] = useState<boolean>(() =>
    appServices.siteCms.loadInitialAutoSyncCloudEnabled()
  );
  const [autoSyncState, setAutoSyncState] = useState<SiteConfigAutoSyncState>({
    status: 'idle',
    lastSyncedAt: null,
    lastError: null,
    pendingCount: 0,
  });

  // 2. Auth & Multi-Tenant Profile State (managed via IAuthTenantService)
  const [tenantProfile, setTenantProfile] = useState<TenantBusinessProfile>(() =>
    appServices.authTenant.loadInitialTenantProfile()
  );
  const isCleanProduction = tenantProfile.dataMode === 'clean_production';

  const [activeRole, setActiveRole] = useState<UserRole>('client');
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUserSummary | null>(null);
  const [firestoreRole, setFirestoreRole] = useState<UserRole | null>(null);

  // 3. Commerce State (managed via ICommerceService)
  const [products, setProducts] = useState<ProductItem[]>(() =>
    appServices.commerce.loadInitialProducts()
  );
  const [cart, setCart] = useState<CartItem[]>(() => appServices.commerce.loadInitialCart());
  const [orders, setOrders] = useState<OrderItem[]>(() =>
    appServices.commerce.loadInitialOrders(isCleanProduction)
  );

  // 4. CRM State (managed via ICrmService)
  const [leads, setLeads] = useState<LeadSubmission[]>(() =>
    appServices.crm.loadInitialLeads(isCleanProduction)
  );
  const [customers, setCustomers] = useState<CustomerProfile360[]>(() =>
    appServices.crm.loadInitialCustomers(isCleanProduction)
  );

  // 5. Finance & Accounting State (managed via IFinanceService)
  const [ledgerAccounts, setLedgerAccounts] = useState<LedgerAccount[]>(() =>
    appServices.finance.loadInitialLedgerAccounts(tenantProfile.tenantId)
  );
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() =>
    appServices.finance.loadInitialJournalEntries()
  );
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() =>
    appServices.finance.loadInitialExpenses()
  );
  const [bankTransactions, setBankTransactions] = useState<BankStatementTx[]>(() =>
    appServices.finance.loadInitialBankTransactions()
  );

  // 6. Operations State (managed via IOperationsService)
  const [proposals, setProposals] = useState<ProposalContractItem[]>(() =>
    appServices.operations.loadInitialProposals()
  );
  const [retainers, setRetainers] = useState<RetainerSchedule[]>(() =>
    appServices.operations.loadInitialRetainers()
  );
  const [complianceItems, setComplianceItems] = useState<ComplianceItem[]>(() =>
    appServices.operations.loadInitialComplianceItems(tenantProfile)
  );
  const [founderNotes, setFounderNotes] = useState<FounderNoteItem[]>(() =>
    appServices.operations.loadInitialFounderNotes()
  );

  const financialSnapshot = useMemo(
    () => appServices.finance.computeStatements(ledgerAccounts, journalEntries),
    [ledgerAccounts, journalEntries]
  );

  // 7. Pure UI Shell, Drawer & Modal State
  const [isRbacModalOpen, setIsRbacModalOpen] = useState(false);
  const [rbacRequestedSubTab, setRbacRequestedSubTab] = useState<
    'growth_studio' | 'social_suite' | null
  >(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<string | undefined>(undefined);
  const [focusedAdminBlockId, setFocusedAdminBlockId] = useState<string | null>(null);
  const [isClientPortalOpen, setIsClientPortalOpen] = useState(false);
  const [isCommandCenterOpen, setIsCommandCenterOpen] = useState(false);
  const [isDeploymentGuideOpen, setIsDeploymentGuideOpen] = useState(false);
  const [isBusinessOsOpen, setIsBusinessOsOpen] = useState(false);
  const [businessOsTab, setBusinessOsTab] = useState<BusinessOsTabId>('cockpit');

  const e2eVerifiedRef = useRef(false);

  // Server-verified E2E test harness bootstrap (only activates when test server validates PLAYWRIGHT_E2E_AUTH_TOKEN)
  useEffect(() => {
    if (typeof window === 'undefined' || !(window as any).__E2E_BEARER_TOKEN__) return;
    let cancelled = false;
    const bootstrapE2e = async () => {
      try {
        const res = await authorizedFetch('/api/platform/modules/effective');
        if (!res.ok || cancelled) return;
        e2eVerifiedRef.current = true;
        const params = new URLSearchParams(window.location.search);
        const requestedTab = params.get('e2eTab') as BusinessOsTabId | null;
        setActiveRole('superadmin');
        setFirestoreRole('superadmin');
        setIsAdminLoggedIn(true);
        setCurrentUser({
          uid: 'playwright-e2e-runner',
          email: 'e2e-runner@succezo.test',
          displayName: 'Playwright E2E Runner',
          photoURL: null,
        });
        if (requestedTab) {
          setBusinessOsTab(requestedTab);
        }
        setIsBusinessOsOpen(true);
      } catch {
        // Ignored when server is not in test mode
      }
    };
    void bootstrapE2e();
    return () => {
      cancelled = true;
    };
  }, []);
  const [previewIndustryPackId, setPreviewIndustryPackId] = useState<IndustryPackId | null>(null);
  const [isLmsOpen, setIsLmsOpen] = useState(false);
  const [isDesignStudioOpen, setIsDesignStudioOpen] = useState(false);
  const [activeOpsModule, setActiveOpsModule] = useState<
    'appointments' | 'hrms' | 'tasks' | 'support' | 'integrations' | null
  >(null);
  const [isFirestoreSyncing, setIsFirestoreSyncing] = useState(false);
  const [isIdbReady, setIsIdbReady] = useState(false);
  const [mediaAssets, setMediaAssets] = useState<ConvertedMediaAsset[]>([]);
  const { theme, toggleTheme } = useTheme();

  // Debounced Auto-Sync to Cloud controller & latest refs (declared before subscriptions)
  const latestSectionsRef = useRef<SectionVisibility[]>(sections);
  latestSectionsRef.current = sections;
  const autoSyncEnabledRef = useRef<boolean>(autoSyncToCloud);
  autoSyncEnabledRef.current = autoSyncToCloud;
  const isAdminLoggedInRef = useRef<boolean>(isAdminLoggedIn);
  isAdminLoggedInRef.current = isAdminLoggedIn;

  const autoSyncController = useMemo(
    () =>
      createDebouncedSiteConfigAutoSync({
        debounceMs: 1200,
        publishFn: async (tid, tplId, cfg, secs) => {
          setIsFirestoreSyncing(true);
          try {
            await appServices.siteCms.publishSiteConfigWithSections(tid, tplId, cfg, secs);
          } finally {
            setIsFirestoreSyncing(false);
          }
        },
        onStateChange: (next) => setAutoSyncState(next),
      }),
    []
  );

  useEffect(() => {
    return () => {
      autoSyncController.cancel();
    };
  }, [autoSyncController]);

  // Deep-link share tokens resolved cleanly via SiteCmsService (zero TDZ dependencies)
  const initialQuery = useMemo(
    () =>
      appServices.siteCms.resolveInitialUrlQuery(products, templates, templateId, tenantProfile),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [prefilledInterest, setPrefilledInterest] = useState<string>(initialQuery.prefilledInterest);
  const [sharedPublicVCard, setSharedPublicVCard] = useState<PublicVCardSharePayload | null>(
    initialQuery.sharedPublicVCard
  );
  const [sharedPublicProduct, setSharedPublicProduct] =
    useState<PublicProductSharePayload | null>(initialQuery.sharedPublicProduct);

  // Tenant profile persistence side effect
  useEffect(() => {
    appServices.authTenant.persistTenantLocal(tenantProfile);
    if (isIdbReady) {
      void appServices.persistence.saveSnapshot(
        tenantProfile.tenantId,
        'tenant_profile',
        tenantProfile
      );
    }
  }, [tenantProfile, isIdbReady]);

  // Global keyboard / event listeners & hash routing
  useEffect(() => {
    const handleOpenCmd = () => setIsCommandCenterOpen(true);
    window.addEventListener('sest:open_command_center', handleOpenCmd);
    return () => window.removeEventListener('sest:open_command_center', handleOpenCmd);
  }, []);

  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash;
      if (hash === '#lms') {
        setIsLmsOpen(true);
      } else if (hash.startsWith('#os/')) {
        const requestedTab = hash.slice(4) as BusinessOsTabId;
        if (isAdminLoggedIn) {
          setBusinessOsTab(requestedTab || 'cockpit');
          setIsBusinessOsOpen(true);
        }
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [isAdminLoggedIn]);

  // Subscribe to fail-closed Firebase Auth via AuthTenantService
  useEffect(() => {
    return appServices.authTenant.subscribeAuthState((snapshot) => {
      if (!snapshot.user && e2eVerifiedRef.current) return;
      setCurrentUser(snapshot.user);
      if (snapshot.tenantId) setTenantProfile((profile) => profile.tenantId === snapshot.tenantId ? profile : appServices.authTenant.createDefaultTenantProfile(snapshot.tenantId!));
      setFirestoreRole(snapshot.firestoreRole);
      setIsAdminLoggedIn(snapshot.isAdminLoggedIn);
      setActiveRole(snapshot.activeRole);
      if (snapshot.user) {
        setAuthError(null);
      } else {
        setIsBusinessOsOpen(false);
      }
    });
  }, []);

  // Reactive UI sync for decoupled EventBus reactions (e.g. orderCreated -> Finance auto-journal + CRM 360)
  useEffect(() => {
    const unsubFinance = appServices.finance.onOrderJournalAutoPosted?.((entry) => {
      setJournalEntries((prev) =>
        prev.some((existing) => existing.id === entry.id) ? prev : [entry, ...prev]
      );
    });
    const unsubCrm = appServices.crm.onCustomersAutoUpdated?.((updated) => {
      setCustomers(updated);
    });
    return () => {
      unsubFinance?.();
      unsubCrm?.();
    };
  }, []);

  // Media Library IndexedDB sync
  useEffect(() => {
    const syncMediaFromIdb = () => {
      listMediaAssets(tenantProfile.tenantId)
        .then((items) => setMediaAssets(items))
        .catch(() => {});
    };
    syncMediaFromIdb();
    window.addEventListener('succezo:ugc_db_changed', syncMediaFromIdb);
    return () => window.removeEventListener('succezo:ugc_db_changed', syncMediaFromIdb);
  }, [tenantProfile.tenantId]);

  // Hydrate all domain collections from IndexedDB snapshots via domain service interfaces
  useEffect(() => {
    let cancelled = false;
    const tid = tenantProfile.tenantId;
    (async () => {
      try {
        const outbox = await appServices.persistence.listOutbox();
        const [siteSnap, commerceSnap, crmSnap, financeSnap, opsSnap, tenantSnap] =
          await Promise.all([
            appServices.siteCms.hydrateFromSnapshots(templateId, outbox),
            appServices.commerce.hydrateFromSnapshots(outbox),
            appServices.crm.hydrateFromSnapshots(tid, outbox),
            appServices.finance.hydrateFromSnapshots(tid, outbox),
            appServices.operations.hydrateFromSnapshots(tid, outbox),
            appServices.persistence.loadSnapshot<TenantBusinessProfile>(tid, 'tenant_profile'),
          ]);

        if (cancelled) return;

        if (siteSnap.templates) {
          setTemplates(siteSnap.templates);
          if (siteSnap.templates[templateId]?.sectionStyles) {
            setSections((prev) =>
              hydrateSectionsWithTemplateStyles(prev, siteSnap.templates![templateId])
            );
          }
        }
        if (siteSnap.sections) setSections(siteSnap.sections);
        if (siteSnap.dynamicUiState) setDynamicUiState(siteSnap.dynamicUiState);
        if (siteSnap.blogPosts) setBlogPosts(siteSnap.blogPosts);
        if (siteSnap.marketingConfig) setMarketingConfig(siteSnap.marketingConfig);
        if (tenantSnap?.data) setTenantProfile(tenantSnap.data);

        if (commerceSnap.products) setProducts(commerceSnap.products);
        if (commerceSnap.orders) setOrders(commerceSnap.orders);

        if (crmSnap.leads) setLeads(crmSnap.leads);
        if (crmSnap.customers) setCustomers(crmSnap.customers);

        if (financeSnap.ledgerAccounts) setLedgerAccounts(financeSnap.ledgerAccounts);
        if (financeSnap.journalEntries) setJournalEntries(financeSnap.journalEntries);
        if (financeSnap.expenses) setExpenses(financeSnap.expenses);
        if (financeSnap.bankTransactions) setBankTransactions(financeSnap.bankTransactions);

        if (opsSnap.proposals) setProposals(opsSnap.proposals);
        if (opsSnap.retainers) setRetainers(opsSnap.retainers);
        if (opsSnap.complianceItems) setComplianceItems(opsSnap.complianceItems);
        if (opsSnap.founderNotes) setFounderNotes(opsSnap.founderNotes);
      } finally {
        if (!cancelled) setIsIdbReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantProfile.tenantId]);

  // Real-time Firestore sync delegated cleanly to each domain service container
  useEffect(() => {
    const unsubs: Array<() => void> = [
      appServices.commerce.subscribePublicCatalog(setProducts),
      appServices.siteCms.subscribePublicContent(templateId, isCleanProduction, {
        onBlogPosts: setBlogPosts,
        onSiteConfig: (remoteConfig) => {
          setTemplates((prev) => ({ ...prev, [templateId]: remoteConfig }));
          let nextSections = latestSectionsRef.current;
          if (remoteConfig.sectionStyles) {
            nextSections = hydrateSectionsWithTemplateStyles(latestSectionsRef.current, remoteConfig);
            setSections(nextSections);
          }
          autoSyncController.markRemoteSynced(templateId, remoteConfig, nextSections);
        },
      }),
    ];

    if (currentUser && appServices.persistence.hasAuthenticatedSession() && firestoreRole) {
      const isStaffMember =
        appServices.authTenant.isStaffRole(firestoreRole);

      if (isStaffMember) {
        unsubs.push(
          appServices.authTenant.subscribeTenantProfile(
            tenantProfile.tenantId,
            setTenantProfile,
            (err) => console.warn('Tenant profile note:', err.message)
          ),
          appServices.crm.subscribeCollections(tenantProfile.tenantId, isCleanProduction, {
            onLeads: setLeads,
            onCustomers: setCustomers,
          }),
          appServices.finance.subscribeCollections(tenantProfile.tenantId, {
            onLedgerAccounts: setLedgerAccounts,
            onJournalEntries: setJournalEntries,
            onExpenses: setExpenses,
            onBankTransactions: setBankTransactions,
          }),
          appServices.operations.subscribeCollections(tenantProfile.tenantId, {
            onProposals: setProposals,
            onRetainers: setRetainers,
            onComplianceItems: setComplianceItems,
            onFounderNotes: setFounderNotes,
          })
        );
      }

      unsubs.push(appServices.commerce.subscribeOrders(isStaffMember, setOrders));
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [templateId, currentUser, firestoreRole, tenantProfile.tenantId, isCleanProduction]);

  // Continuous local + IndexedDB persistence delegated to each domain service
  useEffect(() => {
    appServices.siteCms.persistSiteState(tenantProfile.tenantId, isIdbReady, {
      templates,
      sections,
      dynamicUiState,
      blogPosts,
      marketingConfig,
    });
  }, [templates, sections, dynamicUiState, blogPosts, marketingConfig, tenantProfile.tenantId, isIdbReady]);

  useEffect(() => {
    appServices.commerce.persistLocalAndSnapshots(isIdbReady, { products, cart, orders });
  }, [products, cart, orders, isIdbReady]);

  useEffect(() => {
    appServices.crm.persistLocalAndSnapshots(tenantProfile.tenantId, isIdbReady, {
      leads,
      customers,
    });
  }, [leads, customers, tenantProfile.tenantId, isIdbReady]);

  useEffect(() => {
    appServices.finance.persistLocalAndSnapshots(tenantProfile.tenantId, isIdbReady, {
      ledgerAccounts,
      journalEntries,
      expenses,
      bankTransactions,
    });
  }, [ledgerAccounts, journalEntries, expenses, bankTransactions, tenantProfile.tenantId, isIdbReady]);

  useEffect(() => {
    appServices.operations.persistLocalAndSnapshots(tenantProfile.tenantId, isIdbReady, {
      proposals,
      retainers,
      complianceItems,
      founderNotes,
    });
  }, [proposals, retainers, complianceItems, founderNotes, tenantProfile.tenantId, isIdbReady]);

  // Derived active branding & industry preview view model
  const currentConfig = templates[templateId] || DEFAULT_TEMPLATES.saas;
  const previewIndustryPack = useMemo(
    () => (previewIndustryPackId ? getIndustryShowcaseConfig(previewIndustryPackId) : null),
    [previewIndustryPackId]
  );

  const effectiveHero = useMemo(() => {
    if (!previewIndustryPack) return currentConfig.hero;
    return {
      ...currentConfig.hero,
      eyebrow: previewIndustryPack.landingPreset.eyebrow,
      headline: previewIndustryPack.landingPreset.headline,
      subheadline: previewIndustryPack.landingPreset.subheadline,
      primaryCtaText: previewIndustryPack.landingPreset.primaryCtaText,
      secondaryCtaText: previewIndustryPack.landingPreset.secondaryCtaText,
      stats: previewIndustryPack.landingPreset.stats,
      heroImageUrl: undefined,
    };
  }, [currentConfig.hero, previewIndustryPack]);

  const effectiveCapabilities = useMemo(() => {
    if (!previewIndustryPack) return currentConfig.capabilities;
    return previewIndustryPack.landingPreset.capabilities.map((cap, idx) => ({
      id: `${previewIndustryPack.id}-cap-${idx + 1}`,
      number: cap.number,
      title: cap.title,
      description: cap.description,
      outcome: cap.outcome,
      badgeCategory: cap.badgeCategory,
      span: idx === 0 || idx === 3 ? ('double' as const) : ('single' as const),
    }));
  }, [currentConfig.capabilities, previewIndustryPack]);

  const effectiveCapsTitle = previewIndustryPack
    ? `${previewIndustryPack.name} Architecture`
    : currentConfig.capabilitiesTitle;
  const effectiveCapsSubtitle = previewIndustryPack
    ? previewIndustryPack.description
    : currentConfig.capabilitiesSubtitle;

  useEffect(() => {
    applyBrandingToDocument(currentConfig);
    applyDesignSystemToDocument(
      resolveDesignSystem(currentConfig.branding),
      theme,
      currentConfig.branding.accentColor
    );
  }, [currentConfig, theme]);

  // Keep latestConfigRef synchronized with active template configuration
  const latestConfigRef = useRef<SiteTemplateConfig>(currentConfig);
  latestConfigRef.current = currentConfig;

  // Thin UI action handlers delegating exclusively to domain service interfaces
  const handleQuickEditBlock = (sectionId: string) => {
    setFocusedAdminBlockId(sectionId);
    setAdminInitialTab('sections');
    setIsAdminOpen(true);
  };

  const handleOpenAdminWithTab = (tabId: string) => {
    setAdminInitialTab(tabId);
    setIsAdminOpen(true);
  };

  const handleToggleAiChatAssistant = (enabled: boolean) => {
    setEnableAiChatAssistant(enabled);
    appServices.siteCms.saveAiChatEnabled(enabled);
  };

  const handleToggleAutoSyncToCloud = (enabled: boolean) => {
    setAutoSyncToCloud(enabled);
    autoSyncEnabledRef.current = enabled;
    appServices.siteCms.saveAutoSyncCloudEnabled(enabled);
    if (!enabled) {
      autoSyncController.cancel();
      return;
    }
    if (isAdminLoggedInRef.current) {
      autoSyncController.schedule({
        tenantId: tenantProfile.tenantId,
        templateId,
        config: latestConfigRef.current,
        sections: latestSectionsRef.current,
      });
    }
  };

  const handleSaveTenantProfile = async (updated: TenantBusinessProfile) => {
    setTenantProfile(updated);
    await appServices.authTenant.saveTenantProfile(updated);
  };

  const handleSwitchDataMode = (mode: WorkspaceDataMode) => {
    const next = appServices.authTenant.buildModeSwitchResult(tenantProfile, mode, {
      orders,
      leads,
      customers,
    });
    setTenantProfile(next.profile);
    setOrders(next.orders);
    setLeads(next.leads);
    setCustomers(next.customers);
  };

  const handleSaveAccount = async (acc: LedgerAccount) => {
    setLedgerAccounts((prev) => [...prev.filter((a) => a.id !== acc.id), acc]);
    await appServices.finance.saveAccount(tenantProfile.tenantId, acc);
  };

  const handleSaveJournalEntry = async (entry: JournalEntry) => {
    setJournalEntries((prev) => [entry, ...prev.filter((e) => e.id !== entry.id)]);
    await appServices.finance.saveJournalEntry(tenantProfile.tenantId, entry);
  };

  const handleReverseJournalEntry = async (original: JournalEntry, reversal: JournalEntry) => {
    setJournalEntries((prev) => [
      reversal,
      ...prev.map((e) =>
        e.id === original.id ? { ...e, status: 'reversed' as const, reversedEntryId: reversal.id } : e
      ),
    ]);
    await appServices.finance.reverseJournalEntry(tenantProfile.tenantId, original, reversal);
  };

  const handleSaveExpense = async (expense: ExpenseRecord, autoJournal?: JournalEntry) => {
    setExpenses((prev) => [expense, ...prev.filter((e) => e.id !== expense.id)]);
    if (autoJournal) {
      setJournalEntries((prev) => [autoJournal, ...prev.filter((e) => e.id !== autoJournal.id)]);
    }
    await appServices.finance.saveExpense(tenantProfile.tenantId, expense, autoJournal);
  };

  const handleImportBankTransactions = async (txs: BankStatementTx[]) => {
    setBankTransactions((prev) => [...txs, ...prev]);
    await appServices.finance.importBankTransactions(tenantProfile.tenantId, txs);
  };

  const handleUpdateBankTransaction = async (tx: BankStatementTx) => {
    setBankTransactions((prev) => prev.map((t) => (t.id === tx.id ? tx : t)));
    await appServices.finance.updateBankTransaction(tenantProfile.tenantId, tx);
  };

  const handleSaveProposal = async (docItem: ProposalContractItem) => {
    setProposals((prev) => [docItem, ...prev.filter((d) => d.id !== docItem.id)]);
    await appServices.operations.saveProposal(tenantProfile.tenantId, docItem);
  };

  const handleSaveRetainer = async (retainer: RetainerSchedule) => {
    setRetainers((prev) => [retainer, ...prev.filter((r) => r.id !== retainer.id)]);
    await appServices.operations.saveRetainer(tenantProfile.tenantId, retainer);
  };

  const handleConvertProposalToTaskOrInvoice = async (
    docItem: ProposalContractItem,
    target: 'task' | 'invoice'
  ) => {
    const res = await appServices.operations.convertProposalToTaskOrInvoice({
      tenantProfile,
      ledgerAccounts,
      docItem,
      target,
      actorDisplayName: currentUser?.displayName || 'Founder',
      actorEmail: currentUser?.email || 'founder',
    });
    if (res.createdJournalEntry) {
      setJournalEntries((prev) => [
        res.createdJournalEntry!,
        ...prev.filter((e) => e.id !== res.createdJournalEntry!.id),
      ]);
    }
    setProposals((prev) => [
      res.updatedProposal,
      ...prev.filter((d) => d.id !== res.updatedProposal.id),
    ]);
    if (res.incrementInvoiceCounter) {
      setTenantProfile((prev) => ({
        ...prev,
        nextInvoiceNumber: (prev.nextInvoiceNumber || 1) + 1,
      }));
    }
  };

  const handleSaveComplianceItem = async (item: ComplianceItem) => {
    setComplianceItems((prev) => [item, ...prev.filter((c) => c.id !== item.id)]);
    await appServices.operations.saveComplianceItem(tenantProfile.tenantId, item);
  };

  const handleSaveFounderNote = async (note: FounderNoteItem) => {
    setFounderNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
    await appServices.operations.saveFounderNote(tenantProfile.tenantId, note);
  };

  const handleDeleteFounderNote = async (noteId: string) => {
    setFounderNotes((prev) => prev.filter((n) => n.id !== noteId));
    await appServices.operations.deleteFounderNote(tenantProfile.tenantId, noteId);
  };

  const handleAddToCart = (product: ProductItem) => {
    setCart((prev) => appServices.commerce.addToCart(prev, product));
    setIsCartOpen(true);
  };

  const handleUpdateCartQuantity = (productId: string, quantity: number) => {
    setCart((prev) => appServices.commerce.updateCartQuantity(prev, productId, quantity));
  };

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev) => appServices.commerce.removeFromCart(prev, productId));
  };

  const handleCheckout = async (orderData: CheckoutOrderInput): Promise<string> => {
    const result = await appServices.commerce.executeCheckout({
      tenantProfile,
      cart,
      products,
      customers,
      marketingConfig,
      orderData,
    });
    setOrders((prev) => [result.order, ...prev]);
    setProducts(result.updatedProducts);
    setCustomers(result.updatedCustomers);
    setCart([]);
    return result.orderNumber;
  };

  const handleUpdateProductStock = (productId: string, newStock: number) => {
    setProducts((prev) =>
      appServices.commerce.updateProductStock(tenantProfile.tenantId, prev, productId, newStock)
    );
  };

  const handleUpdateOrderStatus = (
    orderId: string,
    status: OrderItem['status'],
    tracking?: string,
    carrier?: string
  ) => {
    setOrders((prev) =>
      appServices.commerce.updateOrderStatus(
        tenantProfile.tenantId,
        prev,
        orderId,
        status,
        tracking,
        carrier
      )
    );
  };

  const handleUpdateCustomerStage = (customerId: string, newStage: SalesPipelineStage) => {
    setCustomers((prev) =>
      appServices.crm.updateCustomerStage(tenantProfile.tenantId, prev, customerId, newStage)
    );
  };

  const handleAddCustomerTimelineEvent = (customerId: string, event: CustomerTimelineEvent) => {
    setCustomers((prev) =>
      appServices.crm.addCustomerTimelineEvent(tenantProfile.tenantId, prev, customerId, event)
    );
  };

  const handleUpdateCustomerProfile = (updated: CustomerProfile360) => {
    setCustomers((prev) =>
      appServices.crm.upsertCustomerProfile(tenantProfile.tenantId, prev, updated)
    );
  };

  const handleAddBlogPost = (post: BlogPost) => {
    setBlogPosts((prev) => [post, ...prev]);
    appServices.siteCms.addBlogPost(tenantProfile.tenantId, post);
  };

  const handleDeleteBlogPost = (id: string) => {
    setBlogPosts((prev) => prev.filter((p) => p.id !== id));
    appServices.siteCms.deleteBlogPost(tenantProfile.tenantId, id);
  };

  const scrollToContact = (customInterest?: string) => {
    if (customInterest) setPrefilledInterest(customInterest);
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleRequestAllocation = (product: ProductItem) => {
    scrollToContact(`Private Salon Allocation Request: ${product.title} (${product.sku})`);
  };

  const handleLaunchIndustryModule = (pack: IndustryPackDefinition) => {
    const updatedProfile: TenantBusinessProfile = {
      ...tenantProfile,
      industryPack: pack.id,
      industry: pack.name,
      operatingMode: pack.defaultOperatingMode,
      updatedAt: new Date().toISOString(),
    };
    void handleSaveTenantProfile(updatedProfile).catch(() => {});
    setBusinessOsTab(pack.primaryVerticalTab);
    setIsBusinessOsOpen(true);
    if (!isAdminLoggedIn) setIsAdminOpen(true);
  };

  const handleUpdateCurrentConfig = (updated: SiteTemplateConfig) => {
    latestConfigRef.current = updated;
    setTemplates((prev) => ({ ...prev, [templateId]: updated }));
    if (autoSyncEnabledRef.current && isAdminLoggedInRef.current) {
      autoSyncController.schedule({
        tenantId: tenantProfile.tenantId,
        templateId,
        config: updated,
        sections: latestSectionsRef.current,
      });
    }
  };

  const handleUpdateSections = (updatedSections: SectionVisibility[]) => {
    latestSectionsRef.current = updatedSections;
    setSections(updatedSections);
    if (autoSyncEnabledRef.current && isAdminLoggedInRef.current) {
      autoSyncController.schedule({
        tenantId: tenantProfile.tenantId,
        templateId,
        config: latestConfigRef.current,
        sections: updatedSections,
      });
    }
  };

  const handleSyncToFirestore = async () => {
    await autoSyncController.flushNow({
      tenantId: tenantProfile.tenantId,
      templateId,
      config: latestConfigRef.current,
      sections: latestSectionsRef.current,
    });
  };

  const handleDevStressTestInject = async (
    payload: DevStressTestInjectPayload
  ): Promise<StressTestBenchmarkResult> => {
    const res = await appServices.stressTest.inject({
      tenantId: tenantProfile.tenantId,
      payload,
      currentEntries: journalEntries,
      currentProducts: products,
      currentAccounts: ledgerAccounts,
      onLiveProductUpdate: (product) => {
        setProducts((prev) => {
          const exists = prev.some((p) => p.id === product.id);
          return exists
            ? prev.map((p) => (p.id === product.id ? product : p))
            : [product, ...prev];
        });
      },
    });
    setJournalEntries(res.nextEntries);
    setProducts(res.nextProducts);
    if (res.nextAccounts !== ledgerAccounts) setLedgerAccounts(res.nextAccounts);
    return res.result;
  };

  const handleDevStressTestPurge = async (): Promise<StressTestBenchmarkResult> => {
    const res = await appServices.stressTest.purge({
      tenantId: tenantProfile.tenantId,
      currentEntries: journalEntries,
      currentProducts: products,
      currentAccounts: ledgerAccounts,
    });
    setJournalEntries(res.cleanedEntries);
    setProducts(res.cleanedProducts);
    setLedgerAccounts(res.cleanedAccounts);
    return res.result;
  };

  const handleResetToDefaults = () => {
    const resetConfig = { ...DEFAULT_TEMPLATES[templateId] };
    const resetSections = latestSectionsRef.current.map((sec) => ({
      id: sec.id,
      name: sec.name,
      enabled: sec.enabled,
    }));
    latestConfigRef.current = resetConfig;
    latestSectionsRef.current = resetSections;
    setTemplates((prev) => ({
      ...prev,
      [templateId]: resetConfig,
    }));
    setSections(resetSections);
    if (autoSyncEnabledRef.current && isAdminLoggedInRef.current) {
      autoSyncController.schedule({
        tenantId: tenantProfile.tenantId,
        templateId,
        config: resetConfig,
        sections: resetSections,
      });
    }
  };

  const handleCloneTemplate = (newTemplate: SiteTemplateConfig) => {
    setTemplates((prev) => ({ ...prev, [newTemplate.id]: newTemplate }));
    setTemplateId(newTemplate.id);
  };

  const handleDeleteCustomTemplate = (idToDelete: string) => {
    setTemplates((prev) => {
      const updated = { ...prev };
      delete updated[idToDelete];
      return updated;
    });
    if (templateId === idToDelete) setTemplateId('saas');
  };

  const handleModelChange = (model: ModelType) => {
    handleUpdateCurrentConfig({ ...currentConfig, modelType: model });
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await appServices.authTenant.signInWithGoogle();
    } catch (err: any) {
      setIsAdminLoggedIn(false);
      setAuthError(err?.message || 'Google authentication was cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    await appServices.authTenant.signOut();
    setIsAdminLoggedIn(false);
    setActiveRole('client');
    setFirestoreRole(null);
    setIsBusinessOsOpen(false);
    setAuthError(null);
  };

  const handleSwitchRoleGuarded = (role: UserRole) => {
    if (appServices.authTenant.canSwitchRole(firestoreRole, currentUser?.email)) {
      setActiveRole(role);
    }
  };

  const handleAddLead = async (leadData: Omit<LeadSubmission, 'id' | 'submittedAt'>) => {
    const newLead = await appServices.crm.submitLead(tenantProfile.tenantId, leadData);
    setLeads((prev) => [newLead, ...prev]);
  };

  const handleDeleteLead = async (id: string) => {
    setLeads((prev) => prev.filter((l) => l.id !== id));
    await appServices.crm.deleteLead(tenantProfile.tenantId, id);
  };

  const handleUpdateLeadStatus = (leadId: string, status: 'new' | 'contacted' | 'closed') => {
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status } : l)));
    void appServices.crm.updateLeadStatus(tenantProfile.tenantId, leadId, status).catch(() => {});
  };

  const handleClearLeads = () => setLeads([]);

  const handleNavigateModuleRoute = (route: string) => {
    const adminTabMap: Record<string, string> = {
      pos: 'pos_inventory',
      billing: 'billing_invoicing',
      suppliers: 'suppliers',
      performance_analytics: 'performance_analytics',
      whatsapp: 'whatsapp_catalog',
      ai_copy: 'ai_copy',
      templates: 'templates',
      seo: 'seo',
      leads: 'leads',
      qr_collateral: 'qr_collateral',
    };
    if (adminTabMap[route]) {
      handleOpenAdminWithTab(adminTabMap[route]);
    } else if (route === 'lms') {
      setIsLmsOpen(true);
    } else if (route === 'workspace_suite') {
      if (isAdminLoggedIn) {
        setBusinessOsTab('workspace_suite');
        setIsBusinessOsOpen(true);
      } else {
        setIsLmsOpen(true);
      }
    } else if (route === 'deploy') {
      setIsDeploymentGuideOpen(true);
    } else if (route === 'portal') {
      setIsClientPortalOpen(true);
    } else if (route === 'cart') {
      setIsCartOpen(true);
    } else if (route === 'storefront') {
      document.getElementById('storefront')?.scrollIntoView({ behavior: 'smooth' });
    } else if (route === '3d') {
      document.getElementById('showcase')?.scrollIntoView({ behavior: 'smooth' });
    } else if (route === 'crm') {
      setIsRbacModalOpen(true);
    } else if (route === 'growth_studio' || route === 'social_suite') {
      setRbacRequestedSubTab(route);
      setIsRbacModalOpen(true);
    } else {
      setActiveOpsModule(route as any);
    }
  };

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const activeDesignSystem = resolveDesignSystem(currentConfig.branding);
  const landingSideRail = getSideRailPlacement(activeDesignSystem.navigation.placement);
  const showLandingTopBar = isTopBarVisible(activeDesignSystem.navigation.placement);
  const landingBtnClasses = getButtonVariantClasses(
    activeDesignSystem.button.styleVariant,
    activeDesignSystem.button.hoverEffect
  );

  return (
    <Suspense fallback={<div role="status" className="p-6">Loading workspace…</div>}>
    <div
      style={
        currentConfig.branding.colorScheme?.backgroundColor
          ? { backgroundColor: currentConfig.branding.colorScheme.backgroundColor }
          : undefined
      }
      className="ds-landing-root sz-glassed-canvas min-h-screen bg-white text-neutral-950 dark:bg-neutral-950 dark:text-neutral-100 flex flex-col antialiased selection:bg-orange-500/25 selection:text-orange-950 dark:selection:text-orange-100 relative overflow-x-hidden transition-colors duration-200"
    >
      <KineticWavefield accentColor={currentConfig.branding.accentColor} themeMode={theme} />

      {authError && (
        <div className="relative z-50 px-6 py-2.5 bg-rose-50 dark:bg-rose-950/90 border-b border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-4">
          <span>Authentication Error: {authError}</span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="px-2 py-0.5 rounded border border-rose-300 dark:border-rose-700 font-mono text-[11px] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <Navbar
        branding={currentConfig.branding}
        tenantId={tenantProfile.tenantId}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenAdmin={() => setIsAdminOpen(true)}
        onOpenContact={() => scrollToContact()}
        onOpenRbacPortal={() => setIsRbacModalOpen(true)}
        onOpenCart={() => setIsCartOpen(true)}
        cartItemCount={totalCartCount}
        activeRole={activeRole}
        isAdminLoggedIn={isAdminLoggedIn}
        currentUser={currentUser}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onOpenClientPortal={() => setIsClientPortalOpen(true)}
        onOpenCommandCenter={() => setIsCommandCenterOpen(true)}
        onOpenDeploymentGuide={() => setIsDeploymentGuideOpen(true)}
        onOpenDesignStudio={() => setIsDesignStudioOpen(true)}
        hideOnDesktopRailOnly={!showLandingTopBar}
        onOpenBusinessOs={() => {
          setBusinessOsTab('cockpit');
          setIsBusinessOsOpen(true);
        }}
        onOpenLms={() => setIsLmsOpen(true)}
        onOpenModule={handleNavigateModuleRoute}
      />

      <TemplateSwitcher
        currentTemplateId={templateId}
        onSelectTemplate={(id) => setTemplateId(id)}
      />

      <div className="flex-1 w-full flex relative z-10 min-w-0">
        {landingSideRail === 'left' && (
          <LandingSideNavRail
            side="left"
            branding={currentConfig.branding}
            designSystem={activeDesignSystem}
            themeMode={theme}
            onToggleTheme={toggleTheme}
            onOpenDesignStudio={() => setIsDesignStudioOpen(true)}
            onOpenCommandCenter={() => setIsCommandCenterOpen(true)}
            onOpenCart={() => setIsCartOpen(true)}
            cartItemCount={totalCartCount}
            onOpenAdmin={() => setIsAdminOpen(true)}
            onOpenBusinessOs={() => {
              setBusinessOsTab('cockpit');
              setIsBusinessOsOpen(true);
            }}
            isAdminLoggedIn={isAdminLoggedIn}
          />
        )}

        <main className="flex-1 min-w-0 w-full flex flex-col">
          <IndustryLandingPreviewBar
            previewPackId={previewIndustryPackId}
            onSelectPreviewPack={setPreviewIndustryPackId}
            onLaunchIndustryModule={handleLaunchIndustryModule}
            accentColor={currentConfig.branding.accentColor}
          />

          {sections
            .filter((sec) => sec.enabled)
            .map((sec, visibleIdx, enabledSections) => {
              const blockCustomization =
                sec.customization || currentConfig.sectionStyles?.[sec.id];
              const themedBranding = { ...currentConfig.branding, themeMode: theme };

              const renderSectionContent = () => {
                switch (sec.id) {
                  case 'hero':
                    return (
                      <HeroSection
                        key="hero"
                        hero={effectiveHero}
                        branding={themedBranding}
                        modelType={currentConfig.modelType}
                        defaultFinish={currentConfig.defaultFinish}
                        onPrimaryCta={() =>
                          scrollToContact(
                            previewIndustryPack ? `${previewIndustryPack.name} Rollout` : undefined
                          )
                        }
                        onModelChange={handleModelChange}
                        enable3DShowcase={
                          previewIndustryPack
                            ? previewIndustryPack.enables3DShowcase
                            : tenantProfile.industryPack === 'horology_luxury' ||
                              templateId === 'horology' ||
                              templateId === 'couture'
                        }
                        activeIndustryPack={previewIndustryPack}
                        onLaunchIndustryModule={handleLaunchIndustryModule}
                        blockCustomization={blockCustomization}
                      />
                    );
                  case 'capabilities':
                    return (
                      <BentoCapabilities
                        key="capabilities"
                        title={effectiveCapsTitle}
                        subtitle={effectiveCapsSubtitle}
                        capabilities={effectiveCapabilities}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                      />
                    );
                  case 'comparison_slider':
                    return (
                      <BeforeAfterImageSlider
                        key="comparison_slider"
                        config={dynamicUiState.imageComparison}
                        accentColor={currentConfig.branding.accentColor}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                        onOpenCaseStudy={(preset) =>
                          scrollToContact(
                            `Case Study Inspector Inquiry: ${preset.title} (${preset.metric})`
                          )
                        }
                      />
                    );
                  case 'storefront':
                    return (
                      <StorefrontSection
                        key="storefront"
                        products={products}
                        onAddToCart={handleAddToCart}
                        onRequestAllocation={handleRequestAllocation}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                        canCustomize={isAdminLoggedIn}
                      />
                    );
                  case 'booking':
                    return (
                      <BookingLandingSection
                        key="booking"
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                        canCustomize={isAdminLoggedIn}
                        onOpenBookingStudio={() => setActiveOpsModule('appointments')}
                      />
                    );
                  case 'parallax_banner':
                    return (
                      <ParallaxScrollBanner
                        key="parallax_banner"
                        config={dynamicUiState.parallaxBanner}
                        accentColor={currentConfig.branding.accentColor}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                        onCtaClick={() =>
                          scrollToContact(
                            `Monograph Inquiry: ${dynamicUiState.parallaxBanner.headline}`
                          )
                        }
                      />
                    );
                  case 'journal':
                    return (
                      <BlogGallerySection
                        key="journal"
                        posts={blogPosts}
                        galleryItems={galleryItems}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                      />
                    );
                  case 'proof':
                    return (
                      <CaseStudiesSection
                        key="proof"
                        title={currentConfig.caseStudiesTitle}
                        subtitle={currentConfig.caseStudiesSubtitle}
                        caseStudies={currentConfig.caseStudies}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                        onOpenInquiry={(client) => scrollToContact(`Case Study Inquiry: ${client}`)}
                      />
                    );
                  case 'countdown_timer':
                    return (
                      <LuxuryCountdownTimer
                        key="countdown_timer"
                        config={dynamicUiState.countdownTimer}
                        accentColor={currentConfig.branding.accentColor}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                        onReserveClick={() =>
                          scrollToContact(
                            `Salon Allocation Pass Request: ${dynamicUiState.countdownTimer.title}`
                          )
                        }
                      />
                    );
                  case 'pricing':
                    return (
                      <PricingTiersSection
                        key="pricing"
                        title={currentConfig.pricingTitle}
                        subtitle={currentConfig.pricingSubtitle}
                        pricingTiers={currentConfig.pricingTiers}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                        onSelectTier={(tierName) =>
                          scrollToContact(`Engagement Tier: ${tierName}`)
                        }
                      />
                    );
                  case 'testimonials':
                    return (
                      <TestimonialsSection
                        key="testimonials"
                        title={currentConfig.testimonialsTitle}
                        subtitle={currentConfig.testimonialsSubtitle}
                        testimonials={currentConfig.testimonials}
                        branding={themedBranding}
                        blockCustomization={blockCustomization}
                      />
                    );
                  case 'contact':
                    return (
                      <ContactSection
                        key="contact"
                        title={currentConfig.contactTitle}
                        subtitle={currentConfig.contactSubtitle}
                        branding={themedBranding}
                        templateId={currentConfig.id}
                        onSubmitLead={handleAddLead}
                        prefilledInterest={prefilledInterest}
                        blockCustomization={blockCustomization}
                      />
                    );
                  default:
                    return null;
                }
              };

              return (
                <LandingBlockShell
                  key={sec.id}
                  sectionId={sec.id}
                  sectionName={sec.name}
                  blockIndex={visibleIdx}
                  totalBlocks={enabledSections.length}
                  customization={blockCustomization}
                  branding={currentConfig.branding}
                  themeMode={theme}
                  isHero={sec.id === 'hero'}
                  isAdminLoggedIn={isAdminLoggedIn}
                  onQuickEditBlock={handleQuickEditBlock}
                >
                  {renderSectionContent()}
                </LandingBlockShell>
              );
            })}
        </main>

        {landingSideRail === 'right' && (
          <LandingSideNavRail
            side="right"
            branding={currentConfig.branding}
            designSystem={activeDesignSystem}
            themeMode={theme}
            onToggleTheme={toggleTheme}
            onOpenDesignStudio={() => setIsDesignStudioOpen(true)}
            onOpenCommandCenter={() => setIsCommandCenterOpen(true)}
            onOpenCart={() => setIsCartOpen(true)}
            cartItemCount={totalCartCount}
            onOpenAdmin={() => setIsAdminOpen(true)}
            onOpenBusinessOs={() => {
              setBusinessOsTab('cockpit');
              setIsBusinessOsOpen(true);
            }}
            isAdminLoggedIn={isAdminLoggedIn}
          />
        )}
      </div>

      <button
        type="button"
        data-testid="landing-open-design-studio-btn"
        onClick={() => setIsDesignStudioOpen(true)}
        style={{
          backgroundColor: currentConfig.branding.accentColor,
          color: getContrastingTextColor(currentConfig.branding.accentColor),
        }}
        className={`${landingBtnClasses} ds-btn-primary fixed bottom-6 left-5 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold shadow-xl cursor-pointer`}
        title="Customize Buttons, H1-H5 Typography, 1-3 Colors, 3D Tilt & Navigation"
      >
        <Palette className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Design Studio</span>
      </button>

      <Footer branding={currentConfig.branding} onOpenAdmin={() => setIsAdminOpen(true)} />

      {isCartOpen && (
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveFromCart}
        onCheckout={handleCheckout}
        accentColor={currentConfig.branding.accentColor}
        upiVpa={tenantProfile.upiVpa}
        merchantName={tenantProfile.businessName}
      />
      )}

      {isRbacModalOpen && (
      <RbacPortalModal
        isOpen={isRbacModalOpen}
        onClose={() => setIsRbacModalOpen(false)}
        activeRole={activeRole}
        onSwitchRole={handleSwitchRoleGuarded}
        products={products}
        onUpdateProductStock={handleUpdateProductStock}
        orders={orders}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        leads={leads}
        currentUserEmail={currentUser?.email || undefined}
        accentColor={currentConfig.branding.accentColor}
        customers={customers}
        onUpdateCustomerProfile={handleUpdateCustomerProfile}
        onUpdateCustomerStage={handleUpdateCustomerStage}
        onAddCustomerTimelineEvent={handleAddCustomerTimelineEvent}
        marketingConfig={marketingConfig}
        onUpdateMarketingConfig={setMarketingConfig}
        knowledgeDocs={knowledgeDocs}
        blogPosts={blogPosts}
        onAddBlogPost={handleAddBlogPost}
        onDeleteBlogPost={handleDeleteBlogPost}
        galleryItems={galleryItems}
        requestedSubTab={rbacRequestedSubTab}
        onClearRequestedSubTab={() => setRbacRequestedSubTab(null)}
      />
      )}

      {isAdminOpen && (
      <AdminDrawer
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        config={currentConfig}
        onUpdateConfig={handleUpdateCurrentConfig}
        leads={leads}
        onClearLeads={handleClearLeads}
        onDeleteLead={handleDeleteLead}
        sections={sections}
        onUpdateSections={handleUpdateSections}
        onResetToDefaults={handleResetToDefaults}
        isAdminLoggedIn={isAdminLoggedIn}
        onLogin={handleGoogleSignIn}
        onLogout={handleSignOut}
        currentUser={currentUser}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onSyncToFirestore={handleSyncToFirestore}
        isFirestoreSyncing={isFirestoreSyncing}
        autoSyncToCloud={autoSyncToCloud}
        onToggleAutoSyncToCloud={handleToggleAutoSyncToCloud}
        autoSyncStatus={autoSyncState.status}
        lastAutoSyncedAt={autoSyncState.lastSyncedAt}
        autoSyncError={autoSyncState.lastError}
        templates={templates}
        currentTemplateId={templateId}
        onSelectTemplate={(id) => {
          setTemplateId(id);
          const nextTpl = templates[id];
          if (nextTpl?.sectionStyles) {
            setSections((prev) => hydrateSectionsWithTemplateStyles(prev, nextTpl));
          }
        }}
        onCloneTemplate={handleCloneTemplate}
        onDeleteCustomTemplate={handleDeleteCustomTemplate}
        dynamicUiState={dynamicUiState}
        onUpdateDynamicUiState={setDynamicUiState}
        products={products}
        customers={customers}
        orders={orders}
        onUpdateProducts={setProducts}
        blogPosts={blogPosts}
        onAddBlogPost={handleAddBlogPost}
        initialTab={adminInitialTab}
        enableAiChatAssistant={enableAiChatAssistant}
        onToggleAiChatAssistant={handleToggleAiChatAssistant}
        activeRole={activeRole}
        onSwitchRole={handleSwitchRoleGuarded}
        authError={authError}
        tenantId={tenantProfile.tenantId}
        industryPackId={tenantProfile.industryPack}
        brandName={tenantProfile.businessName || currentConfig.branding.brandName}
        gstin={tenantProfile.gstin}
        upiVpa={tenantProfile.upiVpa}
        baseCurrency={tenantProfile.baseCurrency}
        onPostJournalEntry={handleSaveJournalEntry}
        mediaAssets={mediaAssets}
        onMediaAssetsChange={setMediaAssets}
        journalEntries={journalEntries}
        ledgerAccounts={ledgerAccounts}
        onDevStressTestInject={import.meta.env.DEV ? handleDevStressTestInject : undefined}
        onDevStressTestPurge={import.meta.env.DEV ? handleDevStressTestPurge : undefined}
        focusedSectionId={focusedAdminBlockId}
        onClearFocusedSection={() => setFocusedAdminBlockId(null)}
      />
      )}

      {enableAiChatAssistant && (
      <AiChatAssistant
        knowledgeDocs={knowledgeDocs}
        currentConfig={currentConfig}
        enabled={enableAiChatAssistant}
        industryPackId={tenantProfile.industryPack}
        onOpenComplianceTab={() => {
          setBusinessOsTab('compliance');
          setIsBusinessOsOpen(true);
        }}
        onOpenContact={() => scrollToContact()}
      />
      )}

      <WhatsAppConciergeModal
        config={marketingConfig.whatsapp}
        latestOrder={orders.find((order) => Boolean(currentUser?.email) && order.clientEmail.toLowerCase() === currentUser!.email!.toLowerCase())}
        clientName={currentUser?.displayName || undefined}
      />

      {isClientPortalOpen && (
      <ClientPortalModal
        isOpen={isClientPortalOpen}
        onClose={() => setIsClientPortalOpen(false)}
        currentUser={currentUser}
        orders={orders.filter((order) => Boolean(currentUser?.email) && order.clientEmail.toLowerCase() === currentUser!.email!.toLowerCase())}
        leads={leads.filter((lead) => Boolean(currentUser?.email) && lead.email.toLowerCase() === currentUser!.email!.toLowerCase())}
        products={products}
        customerProfile={
          currentUser?.email
            ? customers.find((c) => c.email.toLowerCase() === currentUser.email?.toLowerCase())
            : undefined
        }
        accentColor={currentConfig.branding.accentColor}
        onOpenContact={scrollToContact}
        onUpdateCustomerProfile={handleUpdateCustomerProfile}
      />
      )}

      {isCommandCenterOpen && (
      <UnifiedCommandCenter
        isOpen={isCommandCenterOpen}
        onClose={() => setIsCommandCenterOpen(false)}
        onNavigate={handleNavigateModuleRoute}
        accentColor={currentConfig.branding.accentColor}
      />
      )}

      {activeOpsModule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl">
            {activeOpsModule === 'appointments' && (
              <AppointmentsBookingsModule
                accentColor={currentConfig.branding.accentColor}
                tenantId={tenantProfile.tenantId}
                onClose={() => setActiveOpsModule(null)}
              />
            )}
            {activeOpsModule === 'hrms' && (
              <HrmsPayrollModule
                accentColor={currentConfig.branding.accentColor}
                tenantId={tenantProfile.tenantId}
                industryPackId={tenantProfile.industryPack}
                onClose={() => setActiveOpsModule(null)}
              />
            )}
            {activeOpsModule === 'tasks' && (
              <ProjectTaskTracker
                accentColor={currentConfig.branding.accentColor}
                tenantId={tenantProfile.tenantId}
                industryPackId={tenantProfile.industryPack}
                onClose={() => setActiveOpsModule(null)}
              />
            )}
            {activeOpsModule === 'support' && (
              <CustomerSupportDesk
                accentColor={currentConfig.branding.accentColor}
                tenantId={tenantProfile.tenantId}
                knowledgeDocs={knowledgeDocs}
                onClose={() => setActiveOpsModule(null)}
              />
            )}
            {activeOpsModule === 'integrations' && (
              <IntegrationHub
                accentColor={currentConfig.branding.accentColor}
                onClose={() => setActiveOpsModule(null)}
              />
            )}
          </div>
        </div>
      )}

      {isBusinessOsOpen && isAdminLoggedIn && (
      <BusinessOsWorkspace
        isOpen={isBusinessOsOpen && isAdminLoggedIn}
        initialTab={businessOsTab}
        knowledgeDocs={knowledgeDocs}
        isHydrating={!isIdbReady || isFirestoreSyncing}
        onClose={() => setIsBusinessOsOpen(false)}
        onPreviewIndustryLanding={(packId) => {
          setPreviewIndustryPackId(packId);
          setIsBusinessOsOpen(false);
          if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        brandName={currentConfig.branding.brandName}
        accentColor={currentConfig.branding.accentColor}
        currentUserEmail={currentUser?.email || 'founder@succezo.internal'}
        tenantProfile={tenantProfile}
        onSaveTenantProfile={handleSaveTenantProfile}
        onSwitchDataMode={handleSwitchDataMode}
        financialSnapshot={financialSnapshot}
        accounts={ledgerAccounts}
        entries={journalEntries}
        expenses={expenses}
        bankTransactions={bankTransactions}
        onSaveAccount={handleSaveAccount}
        onSaveJournalEntry={handleSaveJournalEntry}
        onReverseJournalEntry={handleReverseJournalEntry}
        onSaveExpense={handleSaveExpense}
        onImportBankTransactions={handleImportBankTransactions}
        onUpdateBankTransaction={handleUpdateBankTransaction}
        proposals={proposals}
        retainers={retainers}
        onSaveProposal={handleSaveProposal}
        onSaveRetainer={handleSaveRetainer}
        onConvertProposalToTaskOrInvoice={handleConvertProposalToTaskOrInvoice}
        complianceItems={complianceItems}
        onSaveComplianceItem={handleSaveComplianceItem}
        founderNotes={founderNotes}
        onSaveFounderNote={handleSaveFounderNote}
        onDeleteFounderNote={handleDeleteFounderNote}
        customers={customers}
        onUpdateCustomer={handleUpdateCustomerProfile}
        onUpdateCustomerStage={handleUpdateCustomerStage}
        onAddCustomerTimeline={handleAddCustomerTimelineEvent}
        leads={leads}
        onUpdateLeadStatus={handleUpdateLeadStatus}
        products={products}
        onUpdateProducts={setProducts}
        orders={orders}
        siteConfig={currentConfig}
        onUpdateSiteConfig={handleUpdateCurrentConfig}
      />
      )}

      {isDeploymentGuideOpen && (
      <ProductionDeploymentGuideModal
        isOpen={isDeploymentGuideOpen}
        onClose={() => setIsDeploymentGuideOpen(false)}
        accentColor={currentConfig.branding.accentColor}
      />
      )}

      {isLmsOpen && (
      <LmsWorkspaceModal
        isOpen={isLmsOpen}
        onClose={() => setIsLmsOpen(false)}
        accentColor={currentConfig.branding.accentColor}
        currentUser={currentUser}
      />
      )}

      {sharedPublicVCard && (
      <PublicStaffVCardModal
        payload={sharedPublicVCard}
        onClose={() => {
          setSharedPublicVCard(null);
          appServices.siteCms.clearUrlSearchParams(['vcard']);
        }}
      />
      )}

      {sharedPublicProduct && (
      <PublicProductPreviewModal
        payload={sharedPublicProduct}
        onClose={() => {
          setSharedPublicProduct(null);
          appServices.siteCms.clearUrlSearchParams(['ptoken', 'product', 'sku']);
        }}
        onAddToCart={handleAddToCart}
      />
      )}

      {isDesignStudioOpen && (
      <DesignCustomizerDrawer
        isOpen={isDesignStudioOpen}
        onClose={() => setIsDesignStudioOpen(false)}
        branding={currentConfig.branding}
        onUpdateBranding={(nextBranding) => {
          handleUpdateCurrentConfig({ ...currentConfig, branding: nextBranding });
          void appServices.siteCms.syncLandingBranding(isAdminLoggedIn, nextBranding, theme);
        }}
        themeMode={theme}
        onToggleTheme={toggleTheme}
        contextLabel="Landing Page"
        sections={sections}
        onUpdateSections={(nextSections) => {
          setSections(nextSections);
          handleUpdateCurrentConfig({
            ...currentConfig,
            sectionStyles: extractSectionStylesRecord(nextSections),
          });
          void appServices.siteCms.syncLandingSections(isAdminLoggedIn, nextSections);
        }}
        onSyncGlobalBrand={() => {
          const result = syncGlobalBrandToBlocks(
            sections,
            { ...currentConfig.branding, themeMode: theme },
            theme
          );
          setSections(result.sections);
          handleUpdateCurrentConfig({
            ...currentConfig,
            branding: { ...currentConfig.branding, themeMode: theme },
            sectionStyles: extractSectionStylesRecord(result.sections),
          });
          return result;
        }}
      />
      )}
    </div>
    </Suspense>
  );
}
