import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  Unlock,
  ShieldCheck,
  Palette,
  FileText,
  Boxes,
  Layout,
  Download,
  Upload,
  RefreshCw,
  Users,
  Check,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Cloud,
  CloudUpload,
  LogIn,
  LogOut,
  User,
  Search,
  Sparkles,
  SlidersHorizontal,
  Copy,
  Plus,
  Compass,
  Clock,
  Layers,
  Building,
  Plane,
  Gem,
  Watch,
  Anchor,
  SunMedium,
  CheckCircle2,
  ExternalLink,
  Store,
  Building2,
  TrendingUp,
  Receipt,
  MessageSquare,
  Calendar,
  CheckSquare,
  LifeBuoy,
  BarChart3,
  Bot,
  Crown,
  Activity,
  Server,
  Moon,
  QrCode,
} from 'lucide-react';
import { CurrencySwitcher } from './CurrencySwitcher';
import { useTheme } from '../utils/themeManager';
import { QrCollateralGenerator } from './QrCollateralGenerator';
import { ProductionDeploymentGuideModal } from './ProductionDeploymentGuideModal';
import { SeoAnalyticsView } from './SeoAnalyticsView';
import { PosInventoryMaster } from './PosInventoryMaster';
import { SupplierDirectory } from './SupplierDirectory';
import { D3RevenueVelocityChart } from './D3RevenueVelocityChart';
import { BillingInvoicingStudio } from './BillingInvoicingStudio';
import { WhatsAppCatalogSync } from './WhatsAppCatalogSync';
import { AppointmentsBookingsModule } from './AppointmentsBookingsModule';
import { HrmsPayrollModule } from './HrmsPayrollModule';
import { ProjectTaskTracker } from './ProjectTaskTracker';
import { CustomerSupportDesk } from './CustomerSupportDesk';
import { IntegrationHub } from './IntegrationHub';
import { OmnichannelDispatcher } from './OmnichannelDispatcher';
import { AiCopyAssistant } from './AiCopyAssistant';
import { PerformanceAnalyticsModule } from './PerformanceAnalyticsModule';
import { SmartImageUploader } from './SmartImageUploader';
import { ContentCustomizerPanel } from './ContentCustomizerPanel';
import { DevStressTestPanel, DevStressTestInjectPayload } from './DevStressTestPanel';
import { EventBusDebugger } from './EventBusDebugger';
import type { StressTestBenchmarkResult } from '../utils/stressTestGenerator';
import {
  BRAND_COLOR_SCHEME_PRESETS,
  getContrastingTextColor,
  sanitizeHeaderNavLinks,
} from '../utils/brandingTheme';
import { evaluateLeadPriority } from '../utils/aiLeadScoring';
import { calculateLeadScore } from '../utils/crmScoring';
import {
  SiteTemplateConfig,
  LeadSubmission,
  SectionVisibility,
  ModelType,
  MaterialFinish,
  DynamicUiElementsState,
  ProductItem,
  CustomerProfile360,
  OrderItem,
  BlogPost,
  UserRole,
  ConvertedMediaAsset,
  CropAspectRatio,
  ImageCompressionSettings,
  JournalEntry,
  LedgerAccount,
} from '../types';
import {
  DEFAULT_DYNAMIC_UI_STATE,
  DEFAULT_IMAGE_COMPRESSION_SETTINGS,
} from '../data/defaultDynamicUi';
import { DEFAULT_TEMPLATES } from '../data/defaultTemplates';
import { AdminBlockStudio } from './AdminBlockStudio';
import { extractSectionStylesRecord, syncGlobalBrandToBlocks } from '../utils/landingBlockEngine';
import { resolveDesignSystem } from '../utils/designSystemEngine';
import type { DesignFontFamily } from '../types';

interface AdminDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  config: SiteTemplateConfig;
  onUpdateConfig: (updated: SiteTemplateConfig) => void;
  leads: LeadSubmission[];
  onClearLeads: () => void;
  onDeleteLead: (id: string) => void;
  sections: SectionVisibility[];
  onUpdateSections: (sections: SectionVisibility[]) => void;
  onResetToDefaults: () => void;
  isAdminLoggedIn: boolean;
  onLogin: () => void;
  onLogout: () => void;
  currentUser: { email: string | null; displayName: string | null; photoURL: string | null } | null;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onSyncToFirestore: () => Promise<void>;
  isFirestoreSyncing: boolean;
  autoSyncToCloud?: boolean;
  onToggleAutoSyncToCloud?: (enabled: boolean) => void;
  autoSyncStatus?: 'idle' | 'pending' | 'syncing' | 'synced' | 'error';
  lastAutoSyncedAt?: string | null;
  autoSyncError?: string | null;
  templates?: Record<string, SiteTemplateConfig>;
  currentTemplateId?: string;
  onSelectTemplate?: (id: string) => void;
  onCloneTemplate?: (newTemplate: SiteTemplateConfig) => void;
  onDeleteCustomTemplate?: (id: string) => void;
  dynamicUiState?: DynamicUiElementsState;
  onUpdateDynamicUiState?: (state: DynamicUiElementsState) => void;
  products?: ProductItem[];
  customers?: CustomerProfile360[];
  orders?: OrderItem[];
  onUpdateProducts?: (products: ProductItem[]) => void;
  blogPosts?: BlogPost[];
  onAddBlogPost?: (post: BlogPost) => void;
  initialTab?: string;
  enableAiChatAssistant?: boolean;
  onToggleAiChatAssistant?: (enabled: boolean) => void;
  activeRole?: UserRole;
  onSwitchRole?: (role: UserRole) => void;
  authError?: string | null;
  tenantId?: string;
  industryPackId?: string;
  brandName?: string;
  gstin?: string;
  upiVpa?: string;
  baseCurrency?: 'INR' | 'USD' | 'CHF' | 'EUR' | 'GBP' | 'AED';
  onPostJournalEntry?: (entry: any) => Promise<void> | void;
  mediaAssets?: ConvertedMediaAsset[];
  onMediaAssetsChange?: (assets: ConvertedMediaAsset[]) => void;
  journalEntries?: JournalEntry[];
  ledgerAccounts?: LedgerAccount[];
  onDevStressTestInject?: (payload: DevStressTestInjectPayload) => Promise<StressTestBenchmarkResult>;
  onDevStressTestPurge?: () => Promise<StressTestBenchmarkResult>;
  focusedSectionId?: string | null;
  onClearFocusedSection?: () => void;
}

export const AdminDrawer: React.FC<AdminDrawerProps> = ({
  isOpen,
  onClose,
  config,
  onUpdateConfig,
  leads,
  onClearLeads,
  onDeleteLead,
  sections,
  onUpdateSections,
  onResetToDefaults,
  isAdminLoggedIn,
  onLogin,
  onLogout,
  currentUser,
  onGoogleSignIn,
  onSignOut,
  onSyncToFirestore,
  isFirestoreSyncing,
  autoSyncToCloud = false,
  onToggleAutoSyncToCloud,
  autoSyncStatus = 'idle',
  lastAutoSyncedAt = null,
  autoSyncError = null,
  templates = DEFAULT_TEMPLATES,
  currentTemplateId = 'saas',
  onSelectTemplate,
  onCloneTemplate,
  onDeleteCustomTemplate,
  dynamicUiState = DEFAULT_DYNAMIC_UI_STATE,
  onUpdateDynamicUiState,
  products = [],
  customers = [],
  orders = [],
  onUpdateProducts,
  blogPosts = [],
  onAddBlogPost,
  initialTab,
  enableAiChatAssistant = true,
  onToggleAiChatAssistant,
  activeRole = 'client',
  onSwitchRole,
  authError,
  tenantId = 'global',
  industryPackId,
  brandName,
  gstin,
  upiVpa,
  baseCurrency = 'INR',
  onPostJournalEntry,
  mediaAssets,
  onMediaAssetsChange,
  journalEntries = [],
  ledgerAccounts = [],
  onDevStressTestInject,
  onDevStressTestPurge,
  focusedSectionId,
  onClearFocusedSection,
}) => {
  const { theme, setTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<
    'templates' | 'performance_analytics' | 'ai_copy' | 'qr_collateral' | 'dynamic_ui' | 'revenue_velocity' | 'billing_invoicing' | 'whatsapp_catalog' | 'pos_inventory' | 'suppliers' | 'branding' | 'hero' | 'content_studio' | '3d' | 'sections' | 'leads' | 'seo' | 'deploy' | 'appointments' | 'hrms' | 'tasks' | 'support' | 'integrations' | 'event_bus_debugger' | 'stress_test'
  >((initialTab as any) || 'templates');

  useEffect(() => {
    if (initialTab && isOpen) {
      setActiveTab(initialTab as any);
    }
  }, [initialTab, isOpen]);
  const [importNotice, setImportNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Clone template form state
  const [cloneName, setCloneName] = useState('');
  const [cloneIndustry, setCloneIndustry] = useState('');
  const [cloneDesc, setCloneDesc] = useState('');
  const [cloneAccent, setCloneAccent] = useState(config.branding.accentColor);
  const [cloneSuccessNotice, setCloneSuccessNotice] = useState<string | null>(null);

  // Local dynamic UI preview position
  const [comparisonMiniDrag, setComparisonMiniDrag] = useState(50);
  const [isDeploymentModalOpen, setIsDeploymentModalOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearLeads, setConfirmClearLeads] = useState(false);
  const [brandSyncBanner, setBrandSyncBanner] = useState<string | null>(null);

  const handleSyncGlobalBrandToBlocks = () => {
    const effectiveBranding = { ...config.branding, themeMode: theme };
    const result = syncGlobalBrandToBlocks(sections, effectiveBranding, theme);
    onUpdateSections(result.sections);
    onUpdateConfig({
      ...config,
      branding: effectiveBranding,
      sectionStyles: extractSectionStylesRecord(result.sections),
    });
    const preserved = new Set([
      ...result.skippedColorOverrideIds,
      ...result.skippedTypographyOverrideIds,
    ]).size;
    setBrandSyncBanner(
      `Synced theme colors (${result.syncedColorsCount} blocks) & typography (${result.syncedTypographyCount} blocks)` +
        (preserved > 0 ? ` · Preserved ${preserved} overridden block(s)` : '')
    );
  };

  const handleCloudSync = async () => {
    try {
      await onSyncToFirestore();
      setSyncNotice('Configuration synced to Cloud Firestore successfully!');
      setTimeout(() => setSyncNotice(null), 4000);
    } catch (err: any) {
      setSyncNotice(`Sync notice: ${err.message || 'Saved locally and pending cloud flush.'}`);
      setTimeout(() => setSyncNotice(null), 5000);
    }
  };

  // Export JSON configuration
  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(config, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${config.branding.brandName.toLowerCase().replace(/\s+/g, '-')}-config.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Download Customer Roster with Engagement Scores & Pipeline Stages CSV
  const handleDownloadCustomersCSV = () => {
    if (!customers || customers.length === 0) return;
    const headers = [
      'Customer ID',
      'Full Name',
      'Company / Office',
      'Email Address',
      'Phone Number',
      'Current Pipeline Stage',
      'Pipeline Stage Code',
      'Engagement Score (0-100)',
      'AI Priority',
      'VIP Tier',
      'Deal Value (INR)',
      'Lifetime Value (INR)',
      'Assigned Staff',
      'Last Contact',
      'Acquisition Source',
      'Tags',
      'Notes',
    ];

    const escapeCsv = (val: unknown): string => {
      if (val === undefined || val === null) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const stageLabels: Record<string, string> = {
      lead: 'Prospect',
      discovery: 'Qualified',
      proposal: 'Proposal',
      negotiation: 'Negotiation',
      won: 'Won',
    };

    const rows = customers.map((c) => {
      const breakdown = calculateLeadScore(c);
      const engagementScore = c.leadScore ?? breakdown.totalScore;
      const aiLead = evaluateLeadPriority({
        budget: c.budget,
        dealValue: c.dealValue,
        industry: c.industry || (c.tags && c.tags[0]),
        message: c.notes,
        company: c.company,
        tier: c.tier,
        name: c.name,
      });

      return [
        escapeCsv(c.id),
        escapeCsv(c.name),
        escapeCsv(c.company),
        escapeCsv(c.email),
        escapeCsv(c.phone),
        escapeCsv(stageLabels[c.stage] || c.stage),
        escapeCsv(c.stage),
        escapeCsv(engagementScore),
        escapeCsv(aiLead.priority),
        escapeCsv(c.tier),
        escapeCsv(c.dealValue || 0),
        escapeCsv(c.lifetimeValue || 0),
        escapeCsv(c.assignedStaff || 'Unassigned'),
        escapeCsv(c.lastContact || 'Recent'),
        escapeCsv(c.acquisitionSource || 'Private Client'),
        escapeCsv(c.tags ? c.tags.join('; ') : ''),
        escapeCsv(c.notes || ''),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sest-crm-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Export Inbound Leads CSV
  const handleExportLeadsCSV = () => {
    if (leads.length === 0) return;
    const headers = [
      'Lead ID',
      'Date Submitted',
      'Name',
      'Email',
      'Company',
      'Interest Category',
      'Stated Budget',
      'AI Priority',
      'AI Hurdle Score',
      'Status',
      'Inquiry Message',
    ];

    const escapeCsv = (val: unknown): string => {
      if (val === undefined || val === null) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = leads.map((l) => {
      const aiLead = evaluateLeadPriority({
        budget: l.budget,
        industry: l.templateId,
        templateId: l.templateId,
        message: l.message,
        company: l.company,
        name: l.name,
      });

      return [
        escapeCsv(l.id),
        escapeCsv(l.submittedAt),
        escapeCsv(l.name),
        escapeCsv(l.email),
        escapeCsv(l.company || 'Private Individual'),
        escapeCsv(l.interest || 'Mandate'),
        escapeCsv(l.budget || 'Undisclosed'),
        escapeCsv(aiLead.priority),
        escapeCsv(aiLead.score),
        escapeCsv(l.status || 'new'),
        escapeCsv(l.message || ''),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sest-inbound-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Import JSON configuration
  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const imported = JSON.parse(event.target?.result as string);
        if (imported && imported.branding && imported.hero) {
          onUpdateConfig(imported);
          setImportNotice({ type: 'ok', text: 'Configuration imported successfully.' });
        } else {
          setImportNotice({ type: 'err', text: 'Invalid configuration format.' });
        }
      } catch {
        setImportNotice({ type: 'err', text: 'Failed to parse JSON file.' });
      }
    };
    reader.readAsText(file);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 dark:bg-black/60 backdrop-blur-sm transition-all duration-300">
      <div className="w-full max-w-xl h-full bg-white dark:bg-neutral-950 border-l border-neutral-200 dark:border-neutral-800 flex flex-col shadow-2xl overflow-hidden text-neutral-950 dark:text-neutral-100">
        {/* Header */}
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/80">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                <span>Succezo Business OS Studio</span>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/40 flex items-center gap-1">
                  <Cloud className="w-2.5 h-2.5" />
                  <span>Firestore Live</span>
                </span>
              </h2>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                Live customization, verified Firebase Auth & cloud persistence
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {isAdminLoggedIn && (
              <button
                onClick={onLogout}
                className="text-xs text-neutral-600 dark:text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center gap-1 cursor-pointer transition-colors"
                title="Sign out of admin session"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auth Gate if not logged in */}
        {!isAdminLoggedIn ? (
          <div className="p-8 flex-1 flex flex-col items-center justify-center text-center max-w-sm mx-auto">
            <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center mb-4">
              <Lock className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            </div>
            <h3 className="text-lg font-bold text-neutral-950 dark:text-neutral-100 mb-1">Verified Admin Sign-In Required</h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-6 leading-relaxed">
              Sign in with a verified Google account assigned a <span className="font-mono font-semibold">staff</span>, <span className="font-mono font-semibold">admin</span>, or <span className="font-mono font-semibold">superadmin</span> role in Firestore.
            </p>

            {authError && (
              <div className="w-full p-2.5 mb-4 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/60 rounded-md">
                {authError}
              </div>
            )}

            {currentUser && !isAdminLoggedIn && (
              <div className="w-full p-3 mb-4 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 rounded-md">
                Signed in as <span className="font-mono font-semibold">{currentUser.email}</span> with role{' '}
                <span className="font-mono font-bold">{activeRole}</span>. Contact your Superadmin to elevate role permissions.
              </div>
            )}

            <button
              onClick={onGoogleSignIn}
              className="w-full py-2.5 px-4 mb-4 flex items-center justify-center gap-2.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700/80 rounded-md cursor-pointer transition-colors shadow-sm"
            >
              <LogIn className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{currentUser ? 'Switch Google Account' : 'Sign in with Google (Firebase)'}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Top Bar for Logged-In Admin User & Cloud Sync */}
            <div className="px-6 py-2.5 bg-neutral-50 dark:bg-neutral-900/60 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                {currentUser?.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.displayName || 'Admin'}
                    className="w-5 h-5 rounded-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-neutral-500 dark:text-neutral-400" />
                )}
                <span className="text-neutral-700 dark:text-neutral-300 font-medium truncate max-w-[200px]">
                  {currentUser?.email || 'Admin Session Active'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {onToggleAiChatAssistant && (
                  <button
                    onClick={() => onToggleAiChatAssistant(!enableAiChatAssistant)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono rounded border transition-colors cursor-pointer ${
                      enableAiChatAssistant
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 border-neutral-300 dark:border-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-200'
                    }`}
                    title="Toggle public Gemini AI Chat Assistant floating widget"
                  >
                    <Bot className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>AI Assistant: {enableAiChatAssistant ? 'ON' : 'OFF'}</span>
                  </button>
                )}

                {onToggleAutoSyncToCloud && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoSyncToCloud}
                    data-testid="admin-auto-sync-toggle"
                    onClick={() => onToggleAutoSyncToCloud(!autoSyncToCloud)}
                    className={`flex items-center gap-2 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                      autoSyncToCloud
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 border-neutral-300 dark:border-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-200'
                    }`}
                    title="Automatically debounce site configuration & block changes and publish to Cloud Firestore"
                  >
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
                        autoSyncToCloud
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white transition-transform ${
                          autoSyncToCloud ? 'translate-x-3' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                    <span>Auto-Sync to Cloud</span>
                    {autoSyncToCloud && (
                      <span
                        data-testid="admin-auto-sync-status"
                        className="font-mono text-[10px] opacity-80 tabular-nums"
                      >
                        {autoSyncStatus === 'syncing' || isFirestoreSyncing
                          ? '· Syncing…'
                          : autoSyncStatus === 'pending'
                          ? '· Queued…'
                          : autoSyncStatus === 'error'
                          ? '· Retry Needed'
                          : lastAutoSyncedAt
                          ? `· ${new Date(lastAutoSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                          : '· ON'}
                      </span>
                    )}
                  </button>
                )}

                <button
                  onClick={handleCloudSync}
                  disabled={isFirestoreSyncing}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-800/60 rounded cursor-pointer transition-colors"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>{isFirestoreSyncing ? 'Syncing...' : 'Sync to Firestore'}</span>
                </button>
              </div>
            </div>

            {syncNotice && (
              <div className="px-6 py-2 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-800 dark:text-emerald-300">
                {syncNotice}
              </div>
            )}

            {autoSyncToCloud && autoSyncError && !syncNotice && (
              <div
                data-testid="admin-auto-sync-error"
                className="px-6 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300"
              >
                Auto-Sync notice: {autoSyncError}
              </div>
            )}

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1 px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-x-auto text-xs font-medium">
              {[
                { id: 'templates', label: 'Template Library', icon: Sparkles },
                { id: 'performance_analytics', label: 'Performance Analytics', icon: BarChart3 },
                { id: 'ai_copy', label: 'AI Copy Assistant', icon: Sparkles },
                { id: 'pos_inventory', label: 'POS Inventory Master', icon: Store },
                { id: 'billing_invoicing', label: 'Billing & Invoicing', icon: Receipt },
                { id: 'appointments', label: 'Appointments & Bookings', icon: Calendar },
                { id: 'hrms', label: 'HRMS & Indian Payroll', icon: Users },
                { id: 'tasks', label: 'Projects & Tasks', icon: CheckSquare },
                { id: 'support', label: 'Support Helpdesk', icon: LifeBuoy },
                { id: 'integrations', label: 'Integrations Hub', icon: Layers },
                { id: 'suppliers', label: 'Supplier Directory', icon: Building2 },
                { id: 'whatsapp_catalog', label: 'WhatsApp Catalog & CRM', icon: MessageSquare },
                { id: 'revenue_velocity', label: 'Revenue Velocity (D3)', icon: TrendingUp },
                { id: 'dynamic_ui', label: 'Dynamic UI Elements', icon: SlidersHorizontal },
                { id: 'branding', label: 'Brand & Styling', icon: Palette },
                { id: 'hero', label: 'Hero & Copy', icon: FileText },
                { id: 'content_studio', label: 'Full Content CMS', icon: Layers },
                { id: '3d', label: '3D Studio', icon: Boxes },
                { id: 'sections', label: 'Block Studio', icon: Layout },
                { id: 'leads', label: `Inquiries (${leads.length})`, icon: Users },
                { id: 'qr_collateral', label: 'QR Collateral Studio', icon: QrCode },
                { id: 'seo', label: 'SEO Analytics', icon: Search },
                { id: 'deploy', label: 'Export & Deploy', icon: Download },
                { id: 'event_bus_debugger', label: 'Event Bus Debugger', icon: Activity },
                ...(import.meta.env.DEV
                  ? [{ id: 'stress_test', label: 'Stress Test (Dev)', icon: Activity }]
                  : []),
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-neutral-900 dark:bg-neutral-800 text-white font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Panel Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* TAB 0A: HIGH-END INDUSTRY TEMPLATE LIBRARY & CLONING */}
              {activeTab === 'templates' && (
                <div className="space-y-6">
                  {/* Section Title */}
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>High-End Industry Template Library</span>
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                      Explore handcrafted architectural templates across ultra-prime luxury sectors, or clone your current customized setup into a reusable new template.
                    </p>
                  </div>

                  {/* AI Chat Assistant Toggle Setting Card */}
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Bot className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                          AI Customer Chat Assistant Widget
                        </span>
                        <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/40 px-1.5 py-0.2 rounded">
                          Gemini Live
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                        Floating real-time intelligence assistant on the public storefront grounded in your verified Business Knowledge Base.
                      </p>
                    </div>
                    {onToggleAiChatAssistant && (
                      <button
                        onClick={() => onToggleAiChatAssistant(!enableAiChatAssistant)}
                        className={`px-3 py-1.5 rounded text-xs font-mono font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          enableAiChatAssistant
                            ? 'bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 text-neutral-950 shadow-sm'
                            : 'bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        {enableAiChatAssistant ? 'ACTIVE / ON' : 'DISABLED / OFF'}
                      </button>
                    )}
                  </div>

                  {/* Clone Current Layout as New Template Box */}
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                      <div className="flex items-center gap-2">
                        <Copy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                          Clone Current Custom Layout
                        </span>
                      </div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                        Active: {config.name}
                      </span>
                    </div>

                    <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      Capture your current customized typography, hero copywriting, 3D model choice, capability blocks, case studies, and pricing tiers into a distinct new template.
                    </p>

                    {cloneSuccessNotice && (
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/80 rounded-md text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{cloneSuccessNotice}</span>
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!cloneName.trim()) return;
                        const cloneId = `clone-${Date.now()}`;
                        const clonedTemplate: SiteTemplateConfig = {
                          ...config,
                          id: cloneId,
                          name: cloneName.trim(),
                          industryLabel: cloneIndustry.trim() || config.industryLabel,
                          description: cloneDesc.trim() || config.description,
                          branding: {
                            ...config.branding,
                            accentColor: cloneAccent || config.branding.accentColor,
                          },
                        };
                        if (onCloneTemplate) onCloneTemplate(clonedTemplate);
                        setCloneSuccessNotice(`Template "${cloneName.trim()}" successfully cloned and saved to library!`);
                        setCloneName('');
                        setCloneIndustry('');
                        setCloneDesc('');
                        setTimeout(() => setCloneSuccessNotice(null), 4000);
                      }}
                      className="space-y-3"
                    >
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            New Template Name
                          </label>
                          <input
                            type="text"
                            required
                            value={cloneName}
                            onChange={(e) => setCloneName(e.target.value)}
                            placeholder="e.g. Kyoto Bamboo Sanctuary Portfolio"
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Sector / Industry Label
                          </label>
                          <input
                            type="text"
                            value={cloneIndustry}
                            onChange={(e) => setCloneIndustry(e.target.value)}
                            placeholder="e.g. Private Zen Architecture"
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                          Template Description & Specialty
                        </label>
                        <input
                          type="text"
                          value={cloneDesc}
                          onChange={(e) => setCloneDesc(e.target.value)}
                          placeholder="e.g. Cantilevered cedar pavilions with geothermal energy and stone gardens."
                          className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                            Accent Color:
                          </label>
                          <input
                            type="color"
                            value={cloneAccent}
                            onChange={(e) => setCloneAccent(e.target.value)}
                            className="w-7 h-7 rounded border border-neutral-300 dark:border-neutral-700 bg-transparent cursor-pointer"
                          />
                          <span className="text-xs font-mono text-neutral-700 dark:text-neutral-300">{cloneAccent}</span>
                        </div>

                        <button
                          type="submit"
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-black bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 rounded cursor-pointer transition-colors shadow-sm"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Clone & Save as New Template</span>
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Catalog Grid of Available Templates */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Available Industry Templates ({Object.keys(templates).length})
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                      {Object.values(templates).map((tmpl) => {
                        const isCurrent = (currentTemplateId === tmpl.id) || (config.id === tmpl.id);
                        const isCustomClone = tmpl.id.startsWith('clone-') || tmpl.id.startsWith('custom-');

                        return (
                          <div
                            key={tmpl.id}
                            className={`p-4 rounded-lg border transition-all text-xs ${
                              isCurrent
                                ? 'bg-amber-50/40 dark:bg-neutral-900 border-amber-500 dark:border-amber-400/90 shadow-md ring-1 ring-amber-500/30 dark:ring-amber-400/30'
                                : 'bg-neutral-50 dark:bg-neutral-900/60 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3 mb-2">
                              <div>
                                <div className="flex items-center gap-2 mb-1">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: tmpl.branding.accentColor }}
                                  />
                                  <span className="font-semibold text-neutral-950 dark:text-white text-sm">
                                    {tmpl.name}
                                  </span>
                                  {isCurrent && (
                                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-amber-100 dark:bg-amber-400/20 text-amber-800 dark:text-amber-300 rounded border border-amber-300 dark:border-amber-400/40">
                                      Active Template
                                    </span>
                                  )}
                                  {isCustomClone && (
                                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded border border-blue-300 dark:border-blue-800/40">
                                      Cloned Layout
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 block">
                                  Sector: {tmpl.industryLabel} · Brand: {tmpl.branding.brandName}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {!isCurrent && onSelectTemplate && (
                                  <button
                                    onClick={() => onSelectTemplate(tmpl.id)}
                                    className="px-3 py-1.5 text-xs font-medium text-neutral-950 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 rounded cursor-pointer transition-colors"
                                  >
                                    Apply Template
                                  </button>
                                )}
                                {isCustomClone && onDeleteCustomTemplate && (
                                  <button
                                    onClick={() => onDeleteCustomTemplate(tmpl.id)}
                                    className="p-1.5 text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 rounded cursor-pointer transition-colors"
                                    title="Delete cloned template"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <p className="text-neutral-600 dark:text-neutral-400 text-xs mb-3 font-light leading-relaxed">
                              {tmpl.description}
                            </p>

                            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center justify-between text-[11px] text-neutral-500 font-mono">
                              <span>3D Object: <strong className="text-neutral-800 dark:text-neutral-300">{tmpl.modelType}</strong></span>
                              <span>Finish: <strong className="text-neutral-800 dark:text-neutral-300">{tmpl.defaultFinish}</strong></span>
                              <span>Accent: <strong className="text-neutral-800 dark:text-neutral-300">{tmpl.branding.accentName}</strong></span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 0B: PERFORMANCE ANALYTICS MODULE (SUPERADMIN ROLE) */}
              {activeTab === 'performance_analytics' && (
                <div className="space-y-6">
                  {activeRole !== 'superadmin' ? (
                    <div className="p-8 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl text-center space-y-4 max-w-md mx-auto">
                      <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 flex items-center justify-center mx-auto text-amber-700 dark:text-amber-400 shadow-inner">
                        <Crown className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-neutral-950 dark:text-neutral-100 font-sans-modern">
                          Superadmin Clearance Required
                        </h4>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
                          Lead conversion funnel analytics, gross merchandise value trends, and visitor behavioral telemetry require Tier 1 Superadmin privileges. Your current active role is{' '}
                          <span className="font-mono text-amber-700 dark:text-amber-300 font-bold">{activeRole}</span>.
                        </p>
                      </div>
                      {onSwitchRole && (
                        <button
                          onClick={() => onSwitchRole('superadmin')}
                          className="px-4 py-2 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-lg transition-colors cursor-pointer shadow-md"
                        >
                          Elevate to Superadmin Role
                        </button>
                      )}
                    </div>
                  ) : (
                    <PerformanceAnalyticsModule
                      leads={leads}
                      orders={orders}
                      products={products}
                      customers={customers}
                      accentColor={config.branding.accentColor}
                    />
                  )}
                </div>
              )}

              {/* TAB 0A-2: AI COPY ASSISTANT (GEMINI-POWERED) */}
              {activeTab === 'ai_copy' && (
                <AiCopyAssistant
                  templateId={config.id}
                  industryLabel={config.industryLabel}
                  siteName={config.branding.brandName}
                  accentColor={config.branding.accentColor}
                  currentHero={config.hero}
                  currentTestimonials={config.testimonials}
                  onApplyHero={(updatedHero) => {
                    onUpdateConfig({
                      ...config,
                      hero: updatedHero,
                    });
                  }}
                  onApplyTestimonials={(updatedTestimonials) => {
                    onUpdateConfig({
                      ...config,
                      testimonials: updatedTestimonials,
                    });
                  }}
                  onAddBlogPost={onAddBlogPost}
                />
              )}

              {/* TAB 0B: DYNAMIC UI ELEMENTS LIBRARY */}
              {activeTab === 'dynamic_ui' && (
                <div className="space-y-6">
                  {/* Header */}
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>Dynamic UI Elements Library</span>
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                      Configure, preview, and toggle interactive landing page elements. These high-end dynamic modules provide depth motion, allocation scarcity counters, and forensic before/after inspections.
                    </p>
                  </div>

                  {/* Element 1: Parallax Scroll Banner */}
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                      <div className="flex items-center gap-2">
                        <Compass className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <div>
                          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                            Parallax Scroll Monograph Banner
                          </div>
                          <div className="text-[11px] text-neutral-500">
                            Multi-layered depth with scroll velocity and ambient mouse tilt
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          if (onUpdateDynamicUiState) {
                            onUpdateDynamicUiState({
                              ...dynamicUiState,
                              parallaxBanner: {
                                ...dynamicUiState.parallaxBanner,
                                enabled: !dynamicUiState.parallaxBanner.enabled,
                              },
                            });
                          }
                        }}
                        className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                          dynamicUiState.parallaxBanner.enabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/80'
                            : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-500 border border-neutral-300 dark:border-neutral-700'
                        }`}
                      >
                        {dynamicUiState.parallaxBanner.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{dynamicUiState.parallaxBanner.enabled ? 'Active on Page' : 'Disabled'}</span>
                      </button>
                    </div>

                    {dynamicUiState.parallaxBanner.enabled && (
                      <div className="space-y-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Monograph Eyebrow Tag
                          </label>
                          <input
                            type="text"
                            value={dynamicUiState.parallaxBanner.eyebrow}
                            onChange={(e) => {
                              if (onUpdateDynamicUiState) {
                                onUpdateDynamicUiState({
                                  ...dynamicUiState,
                                  parallaxBanner: {
                                    ...dynamicUiState.parallaxBanner,
                                    eyebrow: e.target.value,
                                  },
                                });
                              }
                            }}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Master Headline
                          </label>
                          <input
                            type="text"
                            value={dynamicUiState.parallaxBanner.headline}
                            onChange={(e) => {
                              if (onUpdateDynamicUiState) {
                                onUpdateDynamicUiState({
                                  ...dynamicUiState,
                                  parallaxBanner: {
                                    ...dynamicUiState.parallaxBanner,
                                    headline: e.target.value,
                                  },
                                });
                              }
                            }}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Architectural Quote
                          </label>
                          <textarea
                            rows={2}
                            value={dynamicUiState.parallaxBanner.quote}
                            onChange={(e) => {
                              if (onUpdateDynamicUiState) {
                                onUpdateDynamicUiState({
                                  ...dynamicUiState,
                                  parallaxBanner: {
                                    ...dynamicUiState.parallaxBanner,
                                    quote: e.target.value,
                                  },
                                });
                              }
                            }}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white resize-none"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Author Name
                            </label>
                            <input
                              type="text"
                              value={dynamicUiState.parallaxBanner.author}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    parallaxBanner: {
                                      ...dynamicUiState.parallaxBanner,
                                      author: e.target.value,
                                    },
                                  });
                                }
                              }}
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Author Title
                            </label>
                            <input
                              type="text"
                              value={dynamicUiState.parallaxBanner.authorTitle}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    parallaxBanner: {
                                      ...dynamicUiState.parallaxBanner,
                                      authorTitle: e.target.value,
                                    },
                                  });
                                }
                              }}
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Background Image URL
                          </label>
                          <input
                            type="text"
                            value={dynamicUiState.parallaxBanner.backgroundImageUrl}
                            onChange={(e) => {
                              if (onUpdateDynamicUiState) {
                                onUpdateDynamicUiState({
                                  ...dynamicUiState,
                                  parallaxBanner: {
                                    ...dynamicUiState.parallaxBanner,
                                    backgroundImageUrl: e.target.value,
                                  },
                                });
                              }
                            }}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Element 2: Luxury Countdown Timer */}
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <div>
                          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                            Limited Salon Allocation Countdown Timer
                          </div>
                          <div className="text-[11px] text-neutral-500">
                            Dynamic scarcity countdown with live ticking seconds & quota track
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          if (onUpdateDynamicUiState) {
                            onUpdateDynamicUiState({
                              ...dynamicUiState,
                              countdownTimer: {
                                ...dynamicUiState.countdownTimer,
                                enabled: !dynamicUiState.countdownTimer.enabled,
                              },
                            });
                          }
                        }}
                        className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                          dynamicUiState.countdownTimer.enabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/80'
                            : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-500 border border-neutral-300 dark:border-neutral-700'
                        }`}
                      >
                        {dynamicUiState.countdownTimer.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{dynamicUiState.countdownTimer.enabled ? 'Active on Page' : 'Disabled'}</span>
                      </button>
                    </div>

                    {dynamicUiState.countdownTimer.enabled && (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Offer Title
                            </label>
                            <input
                              type="text"
                              value={dynamicUiState.countdownTimer.title}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    countdownTimer: {
                                      ...dynamicUiState.countdownTimer,
                                      title: e.target.value,
                                    },
                                  });
                                }
                              }}
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Allocation Expiration Date
                            </label>
                            <input
                              type="text"
                              value={dynamicUiState.countdownTimer.targetDate}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    countdownTimer: {
                                      ...dynamicUiState.countdownTimer,
                                      targetDate: e.target.value,
                                    },
                                  });
                                }
                              }}
                              placeholder="YYYY-MM-DDTHH:mm:ss"
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white font-mono"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Offer Subtitle & Scope
                          </label>
                          <input
                            type="text"
                            value={dynamicUiState.countdownTimer.subtitle}
                            onChange={(e) => {
                              if (onUpdateDynamicUiState) {
                                onUpdateDynamicUiState({
                                  ...dynamicUiState,
                                  countdownTimer: {
                                    ...dynamicUiState.countdownTimer,
                                    subtitle: e.target.value,
                                  },
                                });
                              }
                            }}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Total Custody Slots
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={dynamicUiState.countdownTimer.allocationSlotsTotal}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    countdownTimer: {
                                      ...dynamicUiState.countdownTimer,
                                      allocationSlotsTotal: parseInt(e.target.value, 10) || 1,
                                    },
                                  });
                                }
                              }}
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white font-mono"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Claimed Slots
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={dynamicUiState.countdownTimer.allocationSlotsClaimed}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    countdownTimer: {
                                      ...dynamicUiState.countdownTimer,
                                      allocationSlotsClaimed: parseInt(e.target.value, 10) || 0,
                                    },
                                  });
                                }
                              }}
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white font-mono"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              CTA Text
                            </label>
                            <input
                              type="text"
                              value={dynamicUiState.countdownTimer.ctaText}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    countdownTimer: {
                                      ...dynamicUiState.countdownTimer,
                                      ctaText: e.target.value,
                                    },
                                  });
                                }
                              }}
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Element 3: Interactive Image Comparison Slider */}
                  <div className="p-4 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <div>
                          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                            Interactive Before/After Image Comparison Slider
                          </div>
                          <div className="text-[11px] text-neutral-500">
                            Draggable divider handle comparing raw materials against finished masterworks
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          if (onUpdateDynamicUiState) {
                            onUpdateDynamicUiState({
                              ...dynamicUiState,
                              imageComparison: {
                                ...dynamicUiState.imageComparison,
                                enabled: !dynamicUiState.imageComparison.enabled,
                              },
                            });
                          }
                        }}
                        className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                          dynamicUiState.imageComparison.enabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/80'
                            : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-500 border border-neutral-300 dark:border-neutral-700'
                        }`}
                      >
                        {dynamicUiState.imageComparison.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{dynamicUiState.imageComparison.enabled ? 'Active on Page' : 'Disabled'}</span>
                      </button>
                    </div>

                    {dynamicUiState.imageComparison.enabled && (
                      <div className="space-y-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                            Active Case Study Preset
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            {dynamicUiState.imageComparison.presets.map((p) => {
                              const isPresetActive = dynamicUiState.imageComparison.activePresetId === p.id;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    if (onUpdateDynamicUiState) {
                                      onUpdateDynamicUiState({
                                        ...dynamicUiState,
                                        imageComparison: {
                                          ...dynamicUiState.imageComparison,
                                          activePresetId: p.id,
                                          title: p.title,
                                          subtitle: p.subtitle,
                                          beforeImage: p.beforeImage,
                                          afterImage: p.afterImage,
                                          beforeLabel: p.beforeLabel,
                                          afterLabel: p.afterLabel,
                                          metric: p.metric,
                                          metricLabel: p.metricLabel,
                                        },
                                      });
                                    }
                                  }}
                                  className={`p-2 rounded text-left border cursor-pointer transition-colors ${
                                    isPresetActive
                                      ? 'bg-amber-50 dark:bg-neutral-800 border-amber-500 dark:border-amber-400 text-neutral-950 dark:text-white'
                                      : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                                  }`}
                                >
                                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-200">{p.label}</div>
                                  <div className="text-[10px] text-neutral-500 truncate">{p.title}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Interactive Mini Preview Slider inside Admin Drawer */}
                        <div>
                          <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Live Slider Preview (Drag thumb left/right)
                          </label>
                          <div className="relative w-full h-36 bg-neutral-100 dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded overflow-hidden select-none">
                            <img
                              src={dynamicUiState.imageComparison.afterImage}
                              alt="After preview"
                              className="absolute inset-0 w-full h-full object-cover"
                            />
                            <div
                              className="absolute inset-0 overflow-hidden"
                              style={{ width: `${comparisonMiniDrag}%` }}
                            >
                              <img
                                src={dynamicUiState.imageComparison.beforeImage}
                                alt="Before preview"
                                className="absolute inset-0 w-full h-full object-cover max-w-none"
                                style={{ width: '400px' }}
                              />
                            </div>
                            <div
                              className="absolute top-0 bottom-0 w-[2px] bg-amber-400 cursor-ew-resize"
                              style={{ left: `${comparisonMiniDrag}%` }}
                            >
                              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white dark:bg-black border border-amber-500 dark:border-amber-400 shadow-md" />
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={comparisonMiniDrag}
                              onChange={(e) => setComparisonMiniDrag(Number(e.target.value))}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                            />
                            <div className="absolute bottom-1 right-2 text-[10px] font-mono text-neutral-100 bg-black/70 px-1 rounded pointer-events-none">
                              {comparisonMiniDrag}%
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Before Label
                            </label>
                            <input
                              type="text"
                              value={dynamicUiState.imageComparison.beforeLabel}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    imageComparison: {
                                      ...dynamicUiState.imageComparison,
                                      beforeLabel: e.target.value,
                                    },
                                  });
                                }
                              }}
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              After Label
                            </label>
                            <input
                              type="text"
                              value={dynamicUiState.imageComparison.afterLabel}
                              onChange={(e) => {
                                if (onUpdateDynamicUiState) {
                                  onUpdateDynamicUiState({
                                    ...dynamicUiState,
                                    imageComparison: {
                                      ...dynamicUiState.imageComparison,
                                      afterLabel: e.target.value,
                                    },
                                  });
                                }
                              }}
                              className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-950 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Element 4: Global Image Compression, Dimensions, SrcSet & Cropper Preferences */}
                  {(() => {
                    const comp: ImageCompressionSettings = {
                      ...DEFAULT_IMAGE_COMPRESSION_SETTINGS,
                      ...(dynamicUiState.imageCompression || {}),
                    };
                    const updateComp = (patch: Partial<ImageCompressionSettings>) => {
                      if (!onUpdateDynamicUiState) return;
                      onUpdateDynamicUiState({
                        ...dynamicUiState,
                        imageCompression: {
                          ...comp,
                          ...patch,
                        },
                      });
                    };

                    return (
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                          <div className="flex items-center gap-2">
                            <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            <div>
                              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                                Image Compression &amp; Responsive SrcSet Preferences
                              </div>
                              <div className="text-[11px] text-neutral-500">
                                Persists global HTML5 Canvas quality, dimensions, cropper, and multi-resolution breakpoints
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => updateComp({ ...DEFAULT_IMAGE_COMPRESSION_SETTINGS })}
                            className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
                          >
                            Reset Defaults
                          </button>
                        </div>

                        {/* Quality Slider (0.1 to 1.0) */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <label className="font-medium text-neutral-800 dark:text-neutral-200">
                              Target Compression Quality (0.1 – 1.0)
                            </label>
                            <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                              {comp.quality.toFixed(2)} ({Math.round(comp.quality * 100)}%)
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.1}
                            max={1.0}
                            step={0.05}
                            value={comp.quality}
                            onChange={(e) => updateComp({ quality: Number(e.target.value) })}
                            className="w-full accent-amber-500 cursor-pointer"
                          />
                          <div className="flex justify-between text-[10px] font-mono text-neutral-500">
                            <span>0.10 (Smallest)</span>
                            <span>0.65 (Mobile Fast)</span>
                            <span>0.85 (Balanced)</span>
                            <span>1.00 (Max Fidelity)</span>
                          </div>
                        </div>

                        {/* Max Width & Max Height + Quick Presets */}
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                                Max Width (px)
                              </label>
                              <input
                                type="number"
                                min={320}
                                max={3840}
                                step={40}
                                value={comp.maxWidth}
                                onChange={(e) =>
                                  updateComp({
                                    maxWidth: Math.max(320, Math.min(3840, Number(e.target.value) || 1600)),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                                Max Height (px)
                              </label>
                              <input
                                type="number"
                                min={240}
                                max={2160}
                                step={40}
                                value={comp.maxHeight}
                                onChange={(e) =>
                                  updateComp({
                                    maxHeight: Math.max(240, Math.min(2160, Number(e.target.value) || 1600)),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                                Default Format
                              </label>
                              <select
                                value={comp.targetFormat}
                                onChange={(e) =>
                                  updateComp({ targetFormat: e.target.value as 'webp' | 'avif' | 'auto' })
                                }
                                className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                              >
                                <option value="webp">WebP</option>
                                <option value="avif">AVIF</option>
                                <option value="auto">Auto Best</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                                Default Crop Ratio
                              </label>
                              <select
                                value={comp.defaultAspectRatio}
                                onChange={(e) =>
                                  updateComp({ defaultAspectRatio: e.target.value as CropAspectRatio })
                                }
                                className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                              >
                                <option value="free">Free Crop</option>
                                <option value="1:1">1:1 Product</option>
                                <option value="4:3">4:3 Card</option>
                                <option value="16:9">16:9 Hero</option>
                                <option value="3:4">3:4 Portrait</option>
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[10px] font-mono text-neutral-500">Presets:</span>
                            {[
                              { label: 'Compact 1080px · Q0.75', w: 1080, h: 1080, q: 0.75 },
                              { label: 'Standard 1600px · Q0.85', w: 1600, h: 1600, q: 0.85 },
                              { label: 'Crisp Hero 2048px · Q0.90', w: 2048, h: 1280, q: 0.9 },
                            ].map((p) => (
                              <button
                                key={p.label}
                                type="button"
                                onClick={() => updateComp({ maxWidth: p.w, maxHeight: p.h, quality: p.q })}
                                className="px-2 py-0.5 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:border-amber-500 text-[10px] font-mono text-neutral-700 dark:text-neutral-300 cursor-pointer"
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Toggles */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                          <label className="flex items-center gap-2 text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={comp.generateSrcSet}
                              onChange={(e) => updateComp({ generateSrcSet: e.target.checked })}
                              className="rounded border-neutral-300"
                            />
                            <span>Auto-generate responsive srcset ({comp.responsiveWidths.join('w, ')}w)</span>
                          </label>
                          <label className="flex items-center gap-2 text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={comp.enableCropper}
                              onChange={(e) => updateComp({ enableCropper: e.target.checked })}
                              className="rounded border-neutral-300"
                            />
                            <span>Open Canvas Crop &amp; Focal Point tool on upload</span>
                          </label>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* TAB: D3 REVENUE VELOCITY */}
              {activeTab === 'revenue_velocity' && (
                <D3RevenueVelocityChart orders={orders} accentColor={config.branding.accentColor} />
              )}

              {/* TAB: ENTERPRISE BILLING & INVOICING SUITE */}
              {activeTab === 'billing_invoicing' && (
                <BillingInvoicingStudio
                  orders={orders}
                  customers={customers}
                  accentColor={config.branding.accentColor}
                  brandName={brandName || config.branding.brandName}
                  gstin={gstin}
                  upiVpa={upiVpa}
                  tenantId={tenantId}
                  industryPackId={industryPackId}
                  baseCurrency={baseCurrency}
                  onPostJournalEntry={onPostJournalEntry}
                />
              )}

              {/* TAB: WHATSAPP BUSINESS CATALOG & BI-DIRECTIONAL CRM SYNC */}
              {activeTab === 'whatsapp_catalog' && (
                <WhatsAppCatalogSync
                  products={products}
                  customers={customers}
                  onUpdateProducts={onUpdateProducts}
                  accentColor={config.branding.accentColor}
                />
              )}

              {/* TAB: POS INVENTORY MASTER */}
              {activeTab === 'pos_inventory' && (
                <PosInventoryMaster
                  products={products}
                  customers={customers}
                  onUpdateProducts={onUpdateProducts}
                  tenantId={tenantId}
                  brandName={brandName || config.branding.brandName}
                  industryPackId={industryPackId}
                  onPostJournalEntry={onPostJournalEntry}
                />
              )}

              {/* TAB: SUPPLIER DIRECTORY & PERFORMANCE ANALYTICS */}
              {activeTab === 'suppliers' && (
                <SupplierDirectory products={products} />
              )}

              {/* TAB 1: BRANDING & STYLING */}
              {activeTab === 'branding' && (
                <div className="space-y-6">
                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 mb-1">Brand Identity &amp; Design Studio</h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          Customize the name, appearance theme, color scheme, typography system, and sync global brand tokens across non-overridden landing blocks.
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="branding-sync-global-brand-btn"
                        onClick={handleSyncGlobalBrandToBlocks}
                        style={{
                          backgroundColor: config.branding.accentColor,
                          color: getContrastingTextColor(config.branding.accentColor),
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                        title="Propagate current theme colors and typography choices to all non-overridden LandingBlockShells"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Sync Global Brand</span>
                      </button>
                    </div>

                    {brandSyncBanner && (
                      <div
                        data-testid="branding-sync-global-brand-notice"
                        className="mb-4 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2"
                      >
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{brandSyncBanner}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setBrandSyncBanner(null)}
                          className="text-[11px] font-mono underline cursor-pointer shrink-0"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}

                    <div className="space-y-4">
                      {/* Global Theme Appearance Selector (Dark / Light Mode) */}
                      <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <label className="text-xs font-bold text-neutral-900 dark:text-neutral-200 block">
                              Global Appearance Theme
                            </label>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                              Switch between default Dark Mode and high-contrast Light Mode across all portals and 3D views.
                            </p>
                          </div>
                          <div className="flex items-center gap-1 p-1 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shrink-0">
                            <button
                              type="button"
                              onClick={() => setTheme('light')}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                                theme === 'light'
                                  ? 'bg-amber-500 text-neutral-950 font-semibold shadow-sm'
                                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                              }`}
                            >
                              <SunMedium className="w-3.5 h-3.5" />
                              <span>Light</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setTheme('dark')}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                                theme === 'dark'
                                  ? 'bg-neutral-800 text-amber-400 font-semibold shadow-sm'
                                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                              }`}
                            >
                              <Moon className="w-3.5 h-3.5" />
                              <span>Dark</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Global Store Currency Settings */}
                      <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-neutral-900 dark:text-neutral-200">
                            Store Currency System (Default: ₹ INR / Rs.)
                          </label>
                          <CurrencySwitcher variant="compact" />
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                          Default is set to the Indian Rupee (₹ / Rs.) with Indian comma formatting (Lakhs & Crores). Patrons can also switch dynamically to USD, EUR, GBP, AED, or CHF.
                        </p>
                        <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80">
                          <CurrencySwitcher variant="inline" showFormatToggle={true} />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                          Brand Wordmark / Name
                        </label>
                        <input
                          type="text"
                          value={config.branding.brandName}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              branding: { ...config.branding, brandName: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                          Brand Tagline
                        </label>
                        <input
                          type="text"
                          value={config.branding.tagline}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              branding: { ...config.branding, tagline: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                          Display Typography Pairing
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: 'sans', dsFont: 'plus-jakarta' as DesignFontFamily, label: 'Plus Jakarta Sans', sub: 'Modern Geometric' },
                            { id: 'serif', dsFont: 'playfair' as DesignFontFamily, label: 'Playfair Display', sub: 'Architectural Serif' },
                            { id: 'cormorant', dsFont: 'cormorant' as DesignFontFamily, label: 'Cormorant Garamond', sub: 'Creative Editorial' },
                            { id: 'cinzel', dsFont: 'cinzel' as DesignFontFamily, label: 'Cinzel Roman', sub: 'Haute Horology' },
                          ].map((f) => (
                            <button
                              key={f.id}
                              onClick={() => {
                                const currentDs = resolveDesignSystem(config.branding);
                                onUpdateConfig({
                                  ...config,
                                  branding: {
                                    ...config.branding,
                                    fontFamily: f.id as any,
                                    designSystem: config.branding.designSystem
                                      ? {
                                          ...currentDs,
                                          headings: {
                                            ...currentDs.headings,
                                            h1: { ...currentDs.headings.h1, fontFamily: f.dsFont },
                                            h2: { ...currentDs.headings.h2, fontFamily: f.dsFont },
                                          },
                                        }
                                      : undefined,
                                  },
                                });
                              }}
                              className={`p-2.5 rounded-md border text-left cursor-pointer transition-all ${
                                config.branding.fontFamily === f.id
                                  ? 'border-amber-500 dark:border-amber-400 bg-amber-50/40 dark:bg-neutral-900 text-neutral-950 dark:text-white'
                                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 hover:border-neutral-400 dark:hover:border-neutral-700'
                              }`}
                            >
                              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">{f.label}</div>
                              <div className="text-[10px] text-neutral-500">{f.sub}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Accent & Full Color Scheme Studio */}
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <label className="block text-xs font-bold text-neutral-900 dark:text-neutral-100">
                              Full Color Scheme Studio
                            </label>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                              Pick a curated palette or tune primary, secondary, button contrast, and surface accents.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateConfig({
                                ...config,
                                branding: {
                                  ...config.branding,
                                  colorScheme: undefined,
                                },
                              })
                            }
                            className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
                          >
                            Reset Scheme
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {BRAND_COLOR_SCHEME_PRESETS.map((preset) => {
                            const active =
                              config.branding.accentColor.toLowerCase() === preset.accentColor.toLowerCase() &&
                              (config.branding.colorScheme?.secondaryColor || '').toLowerCase() ===
                                preset.secondaryColor.toLowerCase();
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  const currentDs = resolveDesignSystem(config.branding);
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      accentColor: preset.accentColor,
                                      accentName: preset.name,
                                      colorScheme: {
                                        ...config.branding.colorScheme,
                                        secondaryColor: preset.secondaryColor,
                                        buttonTextColor: preset.buttonTextColor,
                                        backgroundColor:
                                          theme === 'dark' ? preset.surfaceTintDark : preset.surfaceTintLight,
                                      },
                                      designSystem: config.branding.designSystem
                                        ? {
                                            ...currentDs,
                                            fontColors: {
                                              ...currentDs.fontColors,
                                              color2: preset.accentColor,
                                              color3: preset.secondaryColor,
                                            },
                                          }
                                        : undefined,
                                    },
                                  });
                                }}
                                className={`flex items-center gap-2 p-2 rounded-md border text-left text-xs cursor-pointer transition-all ${
                                  active
                                    ? 'border-neutral-950 dark:border-white bg-white dark:bg-neutral-800 font-semibold shadow-sm'
                                    : 'border-neutral-200 dark:border-neutral-800 bg-white/70 dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
                                }`}
                              >
                                <span className="flex items-center -space-x-1 shrink-0">
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-white dark:border-neutral-900"
                                    style={{ backgroundColor: preset.accentColor }}
                                  />
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-white dark:border-neutral-900"
                                    style={{ backgroundColor: preset.secondaryColor }}
                                  />
                                </span>
                                <span className="truncate text-[11px]">{preset.name}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Granular Color Controls */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Primary Accent
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={config.branding.accentColor}
                                onChange={(e) => {
                                  const currentDs = resolveDesignSystem(config.branding);
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      accentColor: e.target.value,
                                      accentName: 'Custom',
                                      designSystem: config.branding.designSystem
                                        ? {
                                            ...currentDs,
                                            fontColors: {
                                              ...currentDs.fontColors,
                                              color2: e.target.value,
                                            },
                                          }
                                        : undefined,
                                    },
                                  });
                                }}
                                className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-800 bg-transparent cursor-pointer"
                              />
                              <input
                                type="text"
                                value={config.branding.accentColor}
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      accentColor: e.target.value,
                                      accentName: 'Custom',
                                    },
                                  })
                                }
                                className="flex-1 px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono uppercase"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Secondary Accent
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={config.branding.colorScheme?.secondaryColor || config.branding.accentColor}
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      colorScheme: {
                                        ...config.branding.colorScheme,
                                        secondaryColor: e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-800 bg-transparent cursor-pointer"
                              />
                              <input
                                type="text"
                                value={config.branding.colorScheme?.secondaryColor || config.branding.accentColor}
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      colorScheme: {
                                        ...config.branding.colorScheme,
                                        secondaryColor: e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="flex-1 px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono uppercase"
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                                CTA Button Text Contrast
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      colorScheme: {
                                        ...config.branding.colorScheme,
                                        buttonTextColor: getContrastingTextColor(config.branding.accentColor),
                                      },
                                    },
                                  })
                                }
                                className="text-[10px] font-mono text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                              >
                                Auto Contrast
                              </button>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={
                                  config.branding.colorScheme?.buttonTextColor ||
                                  getContrastingTextColor(config.branding.accentColor)
                                }
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      colorScheme: {
                                        ...config.branding.colorScheme,
                                        buttonTextColor: e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-800 bg-transparent cursor-pointer"
                              />
                              <input
                                type="text"
                                value={
                                  config.branding.colorScheme?.buttonTextColor ||
                                  getContrastingTextColor(config.branding.accentColor)
                                }
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      colorScheme: {
                                        ...config.branding.colorScheme,
                                        buttonTextColor: e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="flex-1 px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono uppercase"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                              Canvas Background Tint
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={
                                  config.branding.colorScheme?.backgroundColor ||
                                  (theme === 'dark' ? '#0A0A0A' : '#FFFFFF')
                                }
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      colorScheme: {
                                        ...config.branding.colorScheme,
                                        backgroundColor: e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="w-8 h-8 rounded border border-neutral-300 dark:border-neutral-800 bg-transparent cursor-pointer"
                              />
                              <input
                                type="text"
                                value={config.branding.colorScheme?.backgroundColor || 'DEFAULT'}
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      colorScheme: {
                                        ...config.branding.colorScheme,
                                        backgroundColor: e.target.value === 'DEFAULT' ? undefined : e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="flex-1 px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono uppercase"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Body Font & Corner Radius */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                          <label className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                            Body Font Family
                          </label>
                          <select
                            value={config.branding.bodyFontFamily || 'dm-sans'}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                branding: {
                                  ...config.branding,
                                  bodyFontFamily: e.target.value as any,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                          >
                            <option value="dm-sans">DM Sans (Clean Editorial)</option>
                            <option value="jakarta">Plus Jakarta Sans</option>
                            <option value="mono">JetBrains Mono</option>
                          </select>
                        </div>

                        <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                          <label className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                            UI Corner Geometry
                          </label>
                          <div className="grid grid-cols-4 gap-1">
                            {(['sharp', 'subtle', 'rounded', 'pill'] as const).map((rad) => (
                              <button
                                key={rad}
                                type="button"
                                onClick={() =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: { ...config.branding, cornerRadius: rad },
                                  })
                                }
                                className={`py-1.5 rounded text-[11px] font-mono capitalize cursor-pointer border ${
                                  (config.branding.cornerRadius || 'rounded') === rad
                                    ? 'bg-neutral-900 dark:bg-neutral-800 text-white border-neutral-900 dark:border-neutral-600'
                                    : 'bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800'
                                }`}
                              >
                                {rad}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Brand Logo & Favicon Auto-Converter (Raw discarded immediately) */}
                      <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                        <SmartImageUploader
                          label="Brand Logo (Converted to WebP/AVIF)"
                          hint="Max 640px · Transparent alpha preserved · Raw uploaded file deleted immediately."
                          purpose="logo"
                          currentUrl={config.branding.logoUrl}
                          currentAssetId={config.branding.logoAssetId}
                          tenantId={tenantId}
                          accentColor={config.branding.accentColor}
                          compressionSettings={dynamicUiState?.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS}
                          onConverted={({ dataUrl, assetId }) =>
                            onUpdateConfig({
                              ...config,
                              branding: {
                                ...config.branding,
                                logoUrl: dataUrl,
                                logoAssetId: assetId,
                                logoAlt: config.branding.brandName,
                              },
                            })
                          }
                          onClear={() =>
                            onUpdateConfig({
                              ...config,
                              branding: {
                                ...config.branding,
                                logoUrl: undefined,
                                logoAssetId: undefined,
                              },
                            })
                          }
                        />

                        {config.branding.logoUrl && (
                          <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                            <div>
                              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                                Navbar Logo Height ({config.branding.logoHeightPx || 32}px)
                              </label>
                              <input
                                type="range"
                                min={20}
                                max={56}
                                value={config.branding.logoHeightPx || 32}
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      logoHeightPx: Number(e.target.value),
                                    },
                                  })
                                }
                                className="w-full"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                                Logo Mask Shape
                              </label>
                              <select
                                value={config.branding.logoShape || 'rounded'}
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      logoShape: e.target.value as any,
                                    },
                                  })
                                }
                                className="w-full px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                              >
                                <option value="none">Unframed</option>
                                <option value="rounded">Soft Rounded</option>
                                <option value="square">Architectural Square</option>
                                <option value="circle">Circular Crest</option>
                              </select>
                            </div>

                            <label className="inline-flex items-center gap-2 text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer pt-3 sm:pt-0">
                              <input
                                type="checkbox"
                                checked={config.branding.showBrandTextWithLogo !== false}
                                onChange={(e) =>
                                  onUpdateConfig({
                                    ...config,
                                    branding: {
                                      ...config.branding,
                                      showBrandTextWithLogo: e.target.checked,
                                    },
                                  })
                                }
                              />
                              <span>Show Wordmark Text</span>
                            </label>
                          </div>
                        )}

                        <SmartImageUploader
                          label="Browser Favicon Override (128x128)"
                          hint="Updates browser tab icon cleanly in WebP/AVIF; raw upload discarded."
                          purpose="favicon"
                          currentUrl={config.branding.faviconUrl}
                          tenantId={tenantId}
                          accentColor={config.branding.accentColor}
                          compressionSettings={dynamicUiState?.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS}
                          onConverted={({ dataUrl }) =>
                            onUpdateConfig({
                              ...config,
                              branding: { ...config.branding, faviconUrl: dataUrl },
                            })
                          }
                          onClear={() =>
                            onUpdateConfig({
                              ...config,
                              branding: { ...config.branding, faviconUrl: undefined },
                            })
                          }
                        />
                      </div>

                      {/* Header Navigation Links CRUD */}
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <label className="block text-xs font-bold text-neutral-900 dark:text-neutral-100">
                              Header Navigation Menu
                            </label>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                              Customize navbar link labels and section anchors.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const currentLinks = sanitizeHeaderNavLinks(config.branding.headerNavLinks);
                              onUpdateConfig({
                                ...config,
                                branding: {
                                  ...config.branding,
                                  headerNavLinks: [
                                    ...currentLinks,
                                    { id: `nav-${Date.now()}`, label: 'Custom Link', href: '#contact' },
                                  ],
                                },
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-900 dark:bg-neutral-800 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Link</span>
                          </button>
                        </div>

                        <div className="space-y-2">
                          {sanitizeHeaderNavLinks(config.branding.headerNavLinks).map((link, idx, arr) => (
                            <div key={link.id} className="grid grid-cols-12 gap-2 items-center">
                              <input
                                type="text"
                                value={link.label}
                                onChange={(e) => {
                                  const next = arr.map((item) =>
                                    item.id === link.id ? { ...item, label: e.target.value } : item
                                  );
                                  onUpdateConfig({
                                    ...config,
                                    branding: { ...config.branding, headerNavLinks: next },
                                  });
                                }}
                                placeholder="Label"
                                className="col-span-5 px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                              />
                              <input
                                type="text"
                                value={link.href}
                                onChange={(e) => {
                                  const next = arr.map((item) =>
                                    item.id === link.id ? { ...item, href: e.target.value } : item
                                  );
                                  onUpdateConfig({
                                    ...config,
                                    branding: { ...config.branding, headerNavLinks: next },
                                  });
                                }}
                                placeholder="#section"
                                className="col-span-5 px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                              />
                              <button
                                type="button"
                                disabled={arr.length <= 1}
                                onClick={() => {
                                  const next = arr.filter((item) => item.id !== link.id);
                                  onUpdateConfig({
                                    ...config,
                                    branding: { ...config.branding, headerNavLinks: next },
                                  });
                                }}
                                className="col-span-2 p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded disabled:opacity-30 cursor-pointer flex justify-center"
                                title="Remove link"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Footer & Social Presence Customization */}
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
                        <label className="block text-xs font-bold text-neutral-900 dark:text-neutral-100">
                          Footer Metadata & Official Channels
                        </label>
                        <div>
                          <label className="block text-[11px] text-neutral-600 dark:text-neutral-400 mb-1">
                            Footer Brand Bio
                          </label>
                          <textarea
                            rows={2}
                            value={config.branding.footerDescription || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                branding: { ...config.branding, footerDescription: e.target.value },
                              })
                            }
                            placeholder="Unified Business OS & bespoke client portal engineered for verifiable execution."
                            className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs resize-none"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={config.branding.footerLocations || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                branding: { ...config.branding, footerLocations: e.target.value },
                              })
                            }
                            placeholder="Locations (e.g. Bengaluru · Mumbai · Global)"
                            className="px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                          />
                          <input
                            type="text"
                            value={config.branding.footerBadgeText || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                branding: { ...config.branding, footerBadgeText: e.target.value },
                              })
                            }
                            placeholder="Status Badge (e.g. End-to-End Encrypted)"
                            className="px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                          />
                        </div>
                        <input
                          type="text"
                          value={config.branding.footerCopyright || ''}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              branding: { ...config.branding, footerCopyright: e.target.value },
                            })
                          }
                          placeholder={`Copyright line (defaults to © ${new Date().getFullYear()} ${config.branding.brandName})`}
                          className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <input
                            type="text"
                            value={config.branding.socialLinks?.instagramHandle || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                branding: {
                                  ...config.branding,
                                  socialLinks: {
                                    ...config.branding.socialLinks,
                                    instagramHandle: e.target.value,
                                  },
                                },
                              })
                            }
                            placeholder="Instagram Handle (@brand)"
                            className="px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={config.branding.socialLinks?.whatsappNumber || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                branding: {
                                  ...config.branding,
                                  socialLinks: {
                                    ...config.branding.socialLinks,
                                    whatsappNumber: e.target.value,
                                  },
                                },
                              })
                            }
                            placeholder="WhatsApp Number (+91 ...)"
                            className="px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={config.branding.socialLinks?.linkedinLabel || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                branding: {
                                  ...config.branding,
                                  socialLinks: {
                                    ...config.branding.socialLinks,
                                    linkedinLabel: e.target.value,
                                  },
                                },
                              })
                            }
                            placeholder="LinkedIn Page Title"
                            className="px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                          />
                          <input
                            type="text"
                            value={config.branding.socialLinks?.twitterHandle || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                branding: {
                                  ...config.branding,
                                  socialLinks: {
                                    ...config.branding.socialLinks,
                                    twitterHandle: e.target.value,
                                  },
                                },
                              })
                            }
                            placeholder="X / Twitter Handle"
                            className="px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: HERO & COPY CONTENT */}
              {activeTab === 'hero' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 mb-1">Hero Value Proposition</h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-3">
                      Directly edit the primary messaging displayed in the above-the-fold hero.
                    </p>

                    {/* Gemini AI Copy Quick Jump */}
                    <div className="mb-4 p-3 rounded-lg border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <div>
                          <div className="text-xs font-medium text-amber-900 dark:text-amber-200">Generate with Gemini AI Copy Assistant</div>
                          <div className="text-[10px] text-amber-700 dark:text-amber-300/70 font-mono">Compose ultra-luxury headlines, subheads, and stats for {config.industryLabel}</div>
                        </div>
                      </div>
                      <button
                        onClick={() => setActiveTab('ai_copy')}
                        className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold tracking-wide transition-all shrink-0 cursor-pointer"
                      >
                        Launch AI Copy
                      </button>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                          Eyebrow Tagline
                        </label>
                        <input
                          type="text"
                          value={config.hero.eyebrow}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              hero: { ...config.hero, eyebrow: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                          Dominant Headline
                        </label>
                        <input
                          type="text"
                          value={config.hero.headline}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              hero: { ...config.hero, headline: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                          Subheadline Prose
                        </label>
                        <textarea
                          rows={3}
                          value={config.hero.subheadline}
                          onChange={(e) =>
                            onUpdateConfig({
                              ...config,
                              hero: { ...config.hero, subheadline: e.target.value },
                            })
                          }
                          className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-500 resize-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                            Primary CTA Button
                          </label>
                          <input
                            type="text"
                            value={config.hero.primaryCtaText}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                hero: { ...config.hero, primaryCtaText: e.target.value },
                              })
                            }
                            className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                            Secondary CTA Button
                          </label>
                          <input
                            type="text"
                            value={config.hero.secondaryCtaText}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                hero: { ...config.hero, secondaryCtaText: e.target.value },
                              })
                            }
                            className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-neutral-500"
                          />
                        </div>
                      </div>

                      {/* Stats Editor */}
                      <div className="pt-2">
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                          Proof Strip Metrics
                        </label>
                        <div className="space-y-3">
                          {config.hero.stats.map((st, i) => (
                            <div
                              key={i}
                              className="p-3 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-md grid grid-cols-3 gap-2 text-xs"
                            >
                              <input
                                type="text"
                                value={st.value}
                                onChange={(e) => {
                                  const newStats = [...config.hero.stats];
                                  newStats[i].value = e.target.value;
                                  onUpdateConfig({
                                    ...config,
                                    hero: { ...config.hero, stats: newStats },
                                  });
                                }}
                                placeholder="Metric Value"
                                className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 font-mono"
                              />
                              <input
                                type="text"
                                value={st.label}
                                onChange={(e) => {
                                  const newStats = [...config.hero.stats];
                                  newStats[i].label = e.target.value;
                                  onUpdateConfig({
                                    ...config,
                                    hero: { ...config.hero, stats: newStats },
                                  });
                                }}
                                placeholder="Metric Label"
                                className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100"
                              />
                              <input
                                type="text"
                                value={st.context}
                                onChange={(e) => {
                                  const newStats = [...config.hero.stats];
                                  newStats[i].context = e.target.value;
                                  onUpdateConfig({
                                    ...config,
                                    hero: { ...config.hero, stats: newStats },
                                  });
                                }}
                                placeholder="Contextual Proof"
                                className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-600 dark:text-neutral-400"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Hero Visual Showcase Uploader (Converts raw image & discards raw file) */}
                      <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
                        <SmartImageUploader
                          label="Hero Showcase Visual (Auto WebP/AVIF)"
                          hint="Replaces raw uploads with compact WebP/AVIF + responsive srcset; raw upload deleted immediately."
                          purpose="hero"
                          currentUrl={config.hero.heroImageUrl}
                          currentAssetId={config.hero.heroImageAssetId}
                          tenantId={tenantId}
                          accentColor={config.branding.accentColor}
                          compressionSettings={dynamicUiState?.imageCompression ?? DEFAULT_IMAGE_COMPRESSION_SETTINGS}
                          onConverted={({ dataUrl, assetId, srcSet, focalPoint }) =>
                            onUpdateConfig({
                              ...config,
                              hero: {
                                ...config.hero,
                                heroImageUrl: dataUrl,
                                heroImageAssetId: assetId,
                                heroImageSrcSet: srcSet,
                                heroImageFocalPoint: focalPoint,
                              },
                            })
                          }
                          onClear={() =>
                            onUpdateConfig({
                              ...config,
                              hero: {
                                ...config.hero,
                                heroImageUrl: undefined,
                                heroImageAssetId: undefined,
                                heroImageSrcSet: undefined,
                                heroImageFocalPoint: undefined,
                              },
                            })
                          }
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={config.hero.heroImageCaption || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                hero: { ...config.hero, heroImageCaption: e.target.value },
                              })
                            }
                            placeholder="Hero visual caption badge"
                            className="px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                          />
                          <input
                            type="text"
                            value={config.hero.heroImageAlt || ''}
                            onChange={(e) =>
                              onUpdateConfig({
                                ...config,
                                hero: { ...config.hero, heroImageAlt: e.target.value },
                              })
                            }
                            placeholder="Hero image alt text (SEO)"
                            className="px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2B: FULL CONTENT CMS & MEDIA VAULT */}
              {activeTab === 'content_studio' && (
                <ContentCustomizerPanel
                  config={config}
                  onUpdateConfig={onUpdateConfig}
                  dynamicUiState={dynamicUiState}
                  onUpdateDynamicUiState={onUpdateDynamicUiState}
                  tenantId={tenantId}
                  mediaAssets={mediaAssets}
                  onMediaAssetsChange={onMediaAssetsChange}
                />
              )}

              {/* TAB 3: 3D STUDIO CONFIGURATION */}
              {activeTab === '3d' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 mb-1">
                      3D Stage & Centerpiece
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-4">
                      Configure default procedural models, PBR physical finish, and studio lighting.
                    </p>

                    <div className="space-y-5">
                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                          Default Procedural Model
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: 'monolith', label: 'Engine Monolith', desc: 'Enterprise compute' },
                            { id: 'chronometer', label: 'Grand Horology', desc: 'Tourbillon complication' },
                            { id: 'pavilion', label: 'Modern Sanctuary', desc: 'Architectural pavilion' },
                            { id: 'prism', label: 'Crystalline Prism', desc: 'Haute couture gem' },
                          ].map((m) => (
                            <button
                              key={m.id}
                              onClick={() =>
                                onUpdateConfig({
                                  ...config,
                                  modelType: m.id as ModelType,
                                })
                              }
                              className={`p-3 rounded-md border text-left cursor-pointer transition-all ${
                                config.modelType === m.id
                                  ? 'border-amber-500 dark:border-amber-400 bg-amber-50/40 dark:bg-neutral-900 text-neutral-950 dark:text-white'
                                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 hover:border-neutral-400 dark:hover:border-neutral-700'
                              }`}
                            >
                              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">{m.label}</div>
                              <div className="text-[10px] text-neutral-500">{m.desc}</div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                          Default Material Finish
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            { id: 'titanium', label: 'Aerospace Titanium' },
                            { id: 'gold', label: 'Champagne Gold' },
                            { id: 'onyx', label: 'Obsidian Onyx' },
                            { id: 'crystal', label: 'Optical Crystal' },
                          ].map((f) => (
                            <button
                              key={f.id}
                              onClick={() =>
                                onUpdateConfig({
                                  ...config,
                                  defaultFinish: f.id as MaterialFinish,
                                })
                              }
                              className={`p-2.5 rounded-md border text-xs cursor-pointer transition-all ${
                                config.defaultFinish === f.id
                                  ? 'border-amber-500 dark:border-amber-400 bg-amber-50/40 dark:bg-neutral-900 text-neutral-950 dark:text-white font-medium'
                                  : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 hover:border-neutral-400 dark:hover:border-neutral-700'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: LAYOUT & BLOCK STUDIO MANAGER */}
              {activeTab === 'sections' && (
                <AdminBlockStudio
                  sections={sections}
                  onUpdateSections={onUpdateSections}
                  branding={config.branding}
                  themeMode={theme}
                  focusedSectionId={focusedSectionId}
                  onClearFocusedSection={onClearFocusedSection}
                  onSyncAllStylesToTemplate={(nextSections) => {
                    onUpdateConfig({
                      ...config,
                      sectionStyles: extractSectionStylesRecord(nextSections),
                    });
                  }}
                />
              )}

              {/* TAB 5: LEADS & INQUIRIES CRM */}
              {activeTab === 'leads' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                        <span>Client Inquiries CRM</span>
                        <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.2 rounded border border-emerald-300 dark:border-emerald-800/40">
                          Firestore Synced
                        </span>
                      </h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        {leads.length} recorded leads and client mandates.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {customers && customers.length > 0 && (
                        <button
                          onClick={handleDownloadCustomersCSV}
                          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 hover:border-amber-500 dark:hover:border-amber-400/50 rounded cursor-pointer transition-colors shadow-sm"
                          title="Download CRM customers with engagement scores and pipeline stages as CSV"
                        >
                          <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Download Patrons CSV ({customers.length})</span>
                        </button>
                      )}
                      {leads.length > 0 && (
                        <>
                          <button
                            onClick={handleExportLeadsCSV}
                            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 hover:border-emerald-500 dark:hover:border-emerald-400/50 rounded cursor-pointer transition-colors shadow-sm"
                            title="Download leads inquiry queue as CSV"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Download Leads CSV ({leads.length})</span>
                          </button>
                          {confirmClearLeads ? (
                            <div className="flex items-center gap-1.5 text-[11px] font-mono">
                              <button
                                type="button"
                                onClick={() => {
                                  onClearLeads();
                                  setConfirmClearLeads(false);
                                }}
                                className="px-2 py-0.5 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                              >
                                Confirm Clear
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmClearLeads(false)}
                                className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmClearLeads(true)}
                              className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition-colors"
                              title="Clear all leads"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {leads.length === 0 ? (
                    <div className="p-8 text-center bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-md">
                      <Users className="w-8 h-8 text-neutral-400 dark:text-neutral-600 mx-auto mb-2" />
                      <div className="text-xs text-neutral-600 dark:text-neutral-400">No client inquiries received yet.</div>
                      <div className="text-[11px] text-neutral-500 mt-1">
                        Submissions from the public inquiry form will sync to Firestore in real time.
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {leads.map((lead) => (
                        <div
                          key={lead.id}
                          className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md text-xs space-y-2 relative"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-neutral-950 dark:text-neutral-100">{lead.name}</span>
                            <span className="text-[10px] text-neutral-500 font-mono">
                              {lead.submittedAt}
                            </span>
                          </div>

                          <div className="text-neutral-600 dark:text-neutral-400">
                            <span className="text-neutral-900 dark:text-neutral-200 font-medium">{lead.email}</span>
                            {lead.company && ` · ${lead.company}`}
                          </div>

                          {(() => {
                            const aiLead = evaluateLeadPriority({
                              budget: lead.budget,
                              industry: lead.templateId,
                              templateId: lead.templateId,
                              message: lead.message,
                              company: lead.company,
                              name: lead.name,
                            });
                            return (
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] border ${aiLead.badgeColor.bg} ${aiLead.badgeColor.text} ${aiLead.badgeColor.border}`}>
                                  {aiLead.priority} Priority ({aiLead.score}/100)
                                </span>
                                <span className="px-1.5 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-300 rounded font-mono">
                                  Budget: {lead.budget}
                                </span>
                                <span className="px-1.5 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-300 rounded font-mono">
                                  {lead.interest}
                                </span>
                                <span className="text-[10px] text-neutral-500 font-mono">
                                  {aiLead.budgetRatio}x Hurdle
                                </span>
                              </div>
                            );
                          })()}

                          {lead.message && (
                            <p className="text-neutral-700 dark:text-neutral-400 italic bg-white dark:bg-neutral-950 p-2.5 rounded border border-neutral-200 dark:border-neutral-800/80 mt-2">
                              "{lead.message}"
                            </p>
                          )}

                          <button
                            onClick={() => onDeleteLead(lead.id)}
                            className="absolute top-4 right-4 text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                            title="Delete lead record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: EXPORT & DEPLOY STUDIO */}
              {activeTab === 'deploy' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 mb-1">
                      Export & Easy Deployment
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-4">
                      Export your customized site settings, load new brand presets, or reset to defaults.
                    </p>

                    <div className="space-y-4">
                      {/* Non-Technical Cloud & Shared Hosting Guide Card */}
                      <div className="p-4 bg-gradient-to-r from-amber-50 via-white to-emerald-50 dark:from-amber-950/40 dark:via-neutral-900 dark:to-emerald-950/40 border border-amber-300 dark:border-amber-500/40 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                            <Server className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span>1-Click Production & Shared Hosting Guide</span>
                            <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-1.5 py-0.2 rounded border border-emerald-300 dark:border-emerald-800/40">
                              cPanel • Docker • Cloud
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
                            Step-by-step visual guides for cPanel, Apache (.htaccess), Docker, Render, Vercel, and PM2 VPS deployment.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsDeploymentModalOpen(true)}
                          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-neutral-950 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 rounded cursor-pointer transition-all shadow shrink-0"
                        >
                          <Server className="w-3.5 h-3.5" />
                          <span>Open Deployment Wizard</span>
                        </button>
                      </div>

                      {/* Cloud Sync Action */}
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-emerald-300 dark:border-emerald-800/40 rounded-md space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                              <Cloud className="w-3.5 h-3.5" />
                              <span>Save to Cloud Firestore</span>
                            </div>
                            <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                              Persists the active template configuration and block styles to your live Firebase database.
                            </div>
                          </div>
                          <button
                            onClick={handleCloudSync}
                            disabled={isFirestoreSyncing}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-950 bg-emerald-400 hover:bg-emerald-300 rounded cursor-pointer transition-colors shrink-0"
                          >
                            <CloudUpload className="w-3.5 h-3.5" />
                            <span>{isFirestoreSyncing ? 'Syncing...' : 'Sync Now'}</span>
                          </button>
                        </div>

                        {onToggleAutoSyncToCloud && (
                          <div className="pt-3 border-t border-emerald-200/70 dark:border-emerald-900/50 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                                Auto-Sync to Cloud
                              </div>
                              <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                                Debounces site configuration and section edits (1.2s) and automatically publishes them to Firestore.
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={autoSyncToCloud}
                              data-testid="deploy-auto-sync-toggle"
                              onClick={() => onToggleAutoSyncToCloud(!autoSyncToCloud)}
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                autoSyncToCloud
                                  ? 'bg-emerald-600 dark:bg-emerald-500'
                                  : 'bg-neutral-300 dark:bg-neutral-700'
                              }`}
                              aria-label="Auto-Sync to Cloud"
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                  autoSyncToCloud ? 'translate-x-4.5' : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Export Config */}
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                            Download Site Blueprint (JSON)
                          </div>
                          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                            Exports full brand tokens, hero copy, 3D setup, and section layouts.
                          </div>
                        </div>
                        <button
                          onClick={handleExportJSON}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-950 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 rounded cursor-pointer transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export JSON</span>
                        </button>
                      </div>

                      {/* Import Config */}
                      {importNotice && (
                        <div className={`p-3 rounded-md text-xs border ${importNotice.type === 'ok' ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300' : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'}`}>
                          {importNotice.text}
                        </div>
                      )}
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                            Import Site Blueprint
                          </div>
                          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                            Load an exported JSON file to instantly re-skin the website.
                          </div>
                        </div>
                        <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 rounded cursor-pointer transition-colors">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Load File</span>
                          <input
                            type="file"
                            accept=".json"
                            onChange={handleImportJSON}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {/* Reset to Factory Defaults */}
                      <div className="p-4 bg-rose-50/50 dark:bg-neutral-900/60 border border-rose-300 dark:border-rose-900/30 rounded-md flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                            Reset Industry Defaults
                          </div>
                          <div className="text-[11px] text-neutral-600 dark:text-neutral-500">
                            Revert all modifications to the initial template values.
                          </div>
                        </div>
                        {confirmReset ? (
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                onResetToDefaults();
                                setConfirmReset(false);
                              }}
                              className="px-3 py-1.5 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer transition-colors"
                            >
                              Confirm Revert
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmReset(false)}
                              className="px-3 py-1.5 font-medium text-neutral-700 dark:text-neutral-300 bg-neutral-200 dark:bg-neutral-800 rounded cursor-pointer transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmReset(true)}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:text-rose-950 dark:hover:text-white bg-rose-100 dark:bg-rose-950/40 hover:bg-rose-200 dark:hover:bg-rose-900/60 border border-rose-300 dark:border-rose-800/60 rounded cursor-pointer transition-colors"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Business OS Operational Modules */}
              {activeTab === 'appointments' && (
                <div className="p-4">
                  <AppointmentsBookingsModule
                    accentColor={config.branding.accentColor}
                    tenantId={tenantId}
                  />
                </div>
              )}

              {activeTab === 'hrms' && (
                <div className="p-4">
                  <HrmsPayrollModule
                    accentColor={config.branding.accentColor}
                    tenantId={tenantId}
                    industryPackId={industryPackId}
                  />
                </div>
              )}

              {activeTab === 'tasks' && (
                <div className="p-4">
                  <ProjectTaskTracker
                    accentColor={config.branding.accentColor}
                    tenantId={tenantId}
                    industryPackId={industryPackId}
                  />
                </div>
              )}

              {activeTab === 'support' && (
                <div className="p-4">
                  <CustomerSupportDesk
                    accentColor={config.branding.accentColor}
                    tenantId={tenantId}
                  />
                </div>
              )}

              {activeTab === 'integrations' && (
                <div className="space-y-6">
                  {/* Omnichannel Blog & Monograph Social Media Dispatcher */}
                  <OmnichannelDispatcher
                    blogPosts={blogPosts}
                    accentColor={config.branding.accentColor}
                  />

                  {/* Integration Hub: Webhooks, Zapier, Slack, Payments */}
                  <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800">
                    <IntegrationHub accentColor={config.branding.accentColor} />
                  </div>
                </div>
              )}

              {/* TAB: QR COLLATERAL STUDIO */}
              {activeTab === 'qr_collateral' && (
                <QrCollateralGenerator
                  products={products}
                  brandName={config.branding.brandName}
                  accentColor={config.branding.accentColor}
                />
              )}

              {/* TAB: SEO ANALYTICS */}
              {activeTab === 'seo' && (
                <SeoAnalyticsView config={config} onUpdateConfig={onUpdateConfig} />
              )}

              {/* TAB: EVENT BUS DEBUGGER */}
              {activeTab === 'event_bus_debugger' && (
                <EventBusDebugger tenantId={tenantId} />
              )}

              {/* TAB: STRESS TEST (DEVELOPMENT ONLY) */}
              {import.meta.env.DEV && activeTab === 'stress_test' && (
                <DevStressTestPanel
                  tenantId={tenantId}
                  userEmail={currentUser?.email}
                  journalEntries={journalEntries}
                  ledgerAccounts={ledgerAccounts}
                  products={products}
                  onInjectStressData={onDevStressTestInject}
                  onPurgeStressData={onDevStressTestPurge}
                  onSyncToFirestore={onSyncToFirestore}
                  isFirestoreSyncing={isFirestoreSyncing}
                />
              )}
            </div>
          </>
        )}
      </div>

      {/* Production Deployment Guide Modal */}
      <ProductionDeploymentGuideModal
        isOpen={isDeploymentModalOpen}
        onClose={() => setIsDeploymentModalOpen(false)}
        accentColor={config.branding.accentColor}
      />
    </div>
  );
};
