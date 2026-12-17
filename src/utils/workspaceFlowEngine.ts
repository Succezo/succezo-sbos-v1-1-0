import { INDUSTRY_PACKS, IndustryPackId } from '../data/industryPacks';
import {
  ComplianceItem,
  CustomerProfile360,
  ProductItem,
  SalesPipelineStage,
} from '../types';
import type { BusinessOsTabId } from '../components/BusinessOsWorkspace';

export type WorkspaceViewportTier = 'mobile' | 'tablet' | 'desktop' | 'wide';
export type WorkspaceSidebarMode = 'drawer' | 'rail' | 'docked_compact' | 'docked_full' | 'docked_wide';

export interface WorkspaceResponsiveGridLayout {
  viewportWidth: number;
  viewportTier: WorkspaceViewportTier;
  sidebarMode: WorkspaceSidebarMode;
  sidebarVisibleInGrid: boolean;
  sidebarWidthPx: number;
  gridTemplateColumns: string;
  contentGridColumns: 1 | 2 | 3;
  showMobileBottomTabs: boolean;
  showCompactHeaderActions: boolean;
}

export function resolveWorkspaceGridLayout(
  viewportWidth: number,
  sidebarExpanded = true
): WorkspaceResponsiveGridLayout {
  const safeWidth = Number.isFinite(viewportWidth) && viewportWidth > 0 ? Math.round(viewportWidth) : 1280;

  if (safeWidth < 768) {
    return {
      viewportWidth: safeWidth,
      viewportTier: 'mobile',
      sidebarMode: 'drawer',
      sidebarVisibleInGrid: false,
      sidebarWidthPx: 0,
      gridTemplateColumns: 'minmax(0, 1fr)',
      contentGridColumns: 1,
      showMobileBottomTabs: true,
      showCompactHeaderActions: true,
    };
  }

  if (safeWidth < 1024) {
    const docked = sidebarExpanded;
    const widthPx = docked ? 220 : 0;
    return {
      viewportWidth: safeWidth,
      viewportTier: 'tablet',
      sidebarMode: docked ? 'docked_compact' : 'drawer',
      sidebarVisibleInGrid: docked,
      sidebarWidthPx: widthPx,
      gridTemplateColumns: docked ? `${widthPx}px minmax(0, 1fr)` : 'minmax(0, 1fr)',
      contentGridColumns: 2,
      showMobileBottomTabs: false,
      showCompactHeaderActions: true,
    };
  }

  if (safeWidth < 1440) {
    const widthPx = sidebarExpanded ? 256 : 68;
    return {
      viewportWidth: safeWidth,
      viewportTier: 'desktop',
      sidebarMode: sidebarExpanded ? 'docked_full' : 'rail',
      sidebarVisibleInGrid: true,
      sidebarWidthPx: widthPx,
      gridTemplateColumns: `${widthPx}px minmax(0, 1fr)`,
      contentGridColumns: 2,
      showMobileBottomTabs: false,
      showCompactHeaderActions: false,
    };
  }

  const widthPx = sidebarExpanded ? 272 : 68;
  return {
    viewportWidth: safeWidth,
    viewportTier: 'wide',
    sidebarMode: sidebarExpanded ? 'docked_wide' : 'rail',
    sidebarVisibleInGrid: true,
    sidebarWidthPx: widthPx,
    gridTemplateColumns: `${widthPx}px minmax(0, 1fr)`,
    contentGridColumns: 3,
    showMobileBottomTabs: false,
    showCompactHeaderActions: false,
  };
}

export type WorkspaceHandoffKind =
  | 'invoice_from_customer'
  | 'task_from_customer'
  | 'appointment_from_customer'
  | 'invoice_from_proposal'
  | 'task_from_proposal'
  | 'restock_pos_sku'
  | 'open_customer_360';

export interface WorkspaceHandoffPayload {
  id: string;
  kind: WorkspaceHandoffKind;
  sourceTab: BusinessOsTabId;
  targetTab: BusinessOsTabId;
  createdAt: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerCompany?: string;
  customerAddress?: string;
  title?: string;
  description?: string;
  amountINR?: number;
  sku?: string;
  productTitle?: string;
  suggestedQuantity?: number;
  notes?: string;
}

const HANDOFF_EVENT_NAME = 'succezo:handoff';
let bufferedHandoff: { payload: WorkspaceHandoffPayload; expiresAt: number } | null = null;

export function dispatchWorkspaceHandoff(
  input: Omit<WorkspaceHandoffPayload, 'id' | 'createdAt'>
): WorkspaceHandoffPayload {
  const payload: WorkspaceHandoffPayload = {
    ...input,
    id: `hof-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  bufferedHandoff = {
    payload,
    expiresAt: Date.now() + 8000,
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<WorkspaceHandoffPayload>(HANDOFF_EVENT_NAME, { detail: payload }));
  }
  return payload;
}

export function consumeWorkspaceHandoff(
  targetTab: BusinessOsTabId,
  allowedKinds?: WorkspaceHandoffKind[]
): WorkspaceHandoffPayload | null {
  if (!bufferedHandoff) return null;
  if (Date.now() > bufferedHandoff.expiresAt) {
    bufferedHandoff = null;
    return null;
  }
  const { payload } = bufferedHandoff;
  if (payload.targetTab !== targetTab) return null;
  if (allowedKinds && !allowedKinds.includes(payload.kind)) return null;
  bufferedHandoff = null;
  return payload;
}

export function subscribeWorkspaceHandoff(
  targetTab: BusinessOsTabId,
  onReceive: (payload: WorkspaceHandoffPayload) => void,
  allowedKinds?: WorkspaceHandoffKind[]
): () => void {
  // Check buffered payload on mount immediately
  const pending = consumeWorkspaceHandoff(targetTab, allowedKinds);
  if (pending) {
    onReceive(pending);
  }

  if (typeof window === 'undefined') {
    return () => {};
  }

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<WorkspaceHandoffPayload>;
    const detail = customEvent.detail;
    if (!detail || detail.targetTab !== targetTab) return;
    if (allowedKinds && !allowedKinds.includes(detail.kind)) return;
    // Clear matching buffered handoff so it isn't processed twice
    if (bufferedHandoff?.payload.id === detail.id) {
      bufferedHandoff = null;
    }
    onReceive(detail);
  };

  window.addEventListener(HANDOFF_EVENT_NAME, handler);
  return () => window.removeEventListener(HANDOFF_EVENT_NAME, handler);
}

// -----------------------------------------------------------------------------
// User Behavior Tracking & Adaptive Evolution Engine
// -----------------------------------------------------------------------------

export interface TabVisitMetric {
  count: number;
  totalDwellMs: number;
  lastVisitedAt: string;
}

export interface WorkspaceBehaviorProfile {
  tenantId: string;
  updatedAt: string;
  tabVisits: Record<string, TabVisitMetric>;
  transitions: Record<string, number>;
  handoffsCompleted: number;
  commandPaletteUses: number;
  quickActionUses: number;
  qrScansCompleted: number;
  manualSwitchStreak: number;
}

export interface TopModuleUsage {
  tabId: BusinessOsTabId;
  label: string;
  visits: number;
  avgDwellSeconds: number;
  lastVisitedAt: string;
}

export interface TransitionPattern {
  fromTab: BusinessOsTabId;
  toTab: BusinessOsTabId;
  fromLabel: string;
  toLabel: string;
  count: number;
}

export interface AdaptiveNextFlowSuggestion {
  id: string;
  label: string;
  reason: string;
  targetTab: BusinessOsTabId;
  handoff?: Omit<WorkspaceHandoffPayload, 'id' | 'createdAt'>;
}

export interface EvolutionPlanPhase {
  phaseNumber: string;
  id: string;
  title: string;
  status: 'active_now' | 'recommended_next' | 'evolving';
  detectedBehaviorSignal: string;
  frictionReductionImpact: string;
  connectedFlowChain: string;
  actionLabel: string;
  targetTab: BusinessOsTabId;
  commandAction?: 'open_command_palette' | 'open_scanner' | 'navigate_tab';
}

export interface WorkspaceBehaviorSummary {
  totalVisits: number;
  totalTransitions: number;
  handoffsCompleted: number;
  commandPaletteUses: number;
  quickActionUses: number;
  qrScansCompleted: number;
  frictionScore: number; // 0 (zero friction) -> 100 (high manual friction)
  frictionLabel: 'Streamlined' | 'Moderate Friction' | 'High Manual Re-Entry';
  estimatedMinutesSaved: number;
  topModules: TopModuleUsage[];
  topTransitions: TransitionPattern[];
  nextSuggestedFlows: AdaptiveNextFlowSuggestion[];
  adaptiveEvolvePlan: EvolutionPlanPhase[];
}

export const WORKSPACE_TAB_LABELS: Record<string, string> = {
  cockpit: 'Founder Cockpit',
  industry_intelligence: 'Industry Intelligence',
  analytics_dashboard: 'Analytics Dashboard',
  finance: 'Accounting & GST',
  contracts: 'Contracts & Retainers',
  compliance: 'Compliance Calendar',
  setup: 'Business Setup',
  platform_governance: 'AI Agents, RAG & Infra',
  verticals_hub: 'Industry Hub',
  manufacturing_bom: 'Manufacturing BoM',
  real_estate_boq: 'Real Estate & BOQ',
  jewellery_bullion: 'Jewellery & Karigar',
  salon_studio: 'Salon & Spa',
  hospitality_ops: 'Hospitality & Gym',
  healthcare_pharma: 'Pharma & Clinic',
  agro_dairy: 'Agro & Dairy',
  auto_electronics: 'Auto & Tech Service',
  institution_logistics: 'Edu & Fleet Suites',
  crm: 'CRM Pipeline 360',
  billing: 'GST Invoicing',
  pos: 'POS & Inventory',
  returns_damages: 'Returns & Damages',
  qr_asset_engine: 'Asset & Inventory QR',
  qr_collateral: 'QR Collateral Studio',
  staff_vcards: 'Staff vCard Studio',
  growth: 'Growth Studio',
  social: 'Social Suite',
  seo_manager: 'SEO Manager',
  bookings: 'Appointments',
  tasks: 'Projects & Tasks',
  field_expenses: 'Field Expenses',
  support: 'Support Helpdesk',
  workflows: 'Workflow Automation',
  lms: 'Academy LMS',
  workspace_suite: 'Google Workspace & AI',
  integrations: 'Integrations Hub',
  hrms: 'HRMS & Payroll',
};

export function createEmptyBehaviorProfile(tenantId: string): WorkspaceBehaviorProfile {
  return {
    tenantId,
    updatedAt: new Date().toISOString(),
    tabVisits: {
      cockpit: { count: 1, totalDwellMs: 4000, lastVisitedAt: new Date().toISOString() },
    },
    transitions: {},
    handoffsCompleted: 0,
    commandPaletteUses: 0,
    quickActionUses: 0,
    qrScansCompleted: 0,
    manualSwitchStreak: 0,
  };
}

function getStorageKey(tenantId: string): string {
  return `succezo_behavior_v1_${tenantId || 'default-workspace'}`;
}

export function loadWorkspaceBehaviorProfile(tenantId: string): WorkspaceBehaviorProfile {
  if (typeof localStorage === 'undefined') {
    return createEmptyBehaviorProfile(tenantId);
  }
  try {
    const raw = localStorage.getItem(getStorageKey(tenantId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceBehaviorProfile>;
      if (parsed && typeof parsed === 'object' && parsed.tabVisits) {
        return {
          ...createEmptyBehaviorProfile(tenantId),
          ...parsed,
          tenantId,
        };
      }
    }
  } catch {
    // Ignore storage failures
  }
  return createEmptyBehaviorProfile(tenantId);
}

export function saveWorkspaceBehaviorProfile(profile: WorkspaceBehaviorProfile): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(profile.tenantId), JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearWorkspaceBehaviorProfile(tenantId: string): WorkspaceBehaviorProfile {
  const clean = createEmptyBehaviorProfile(tenantId);
  saveWorkspaceBehaviorProfile(clean);
  return clean;
}

export function recordTabTransitionBehavior(params: {
  profile: WorkspaceBehaviorProfile;
  fromTab: BusinessOsTabId | null;
  toTab: BusinessOsTabId;
  dwellMs?: number;
  viaHandoff?: boolean;
  nowIso?: string;
}): WorkspaceBehaviorProfile {
  const { profile, fromTab, toTab, dwellMs = 0, viaHandoff = false } = params;
  const now = params.nowIso || new Date().toISOString();
  const nextVisits = { ...profile.tabVisits };

  if (fromTab) {
    const prevMetric = nextVisits[fromTab] || {
      count: 1,
      totalDwellMs: 0,
      lastVisitedAt: now,
    };
    nextVisits[fromTab] = {
      ...prevMetric,
      totalDwellMs: prevMetric.totalDwellMs + Math.max(0, Math.min(dwellMs, 3_600_000)),
    };
  }

  const targetPrev = nextVisits[toTab] || { count: 0, totalDwellMs: 0, lastVisitedAt: now };
  nextVisits[toTab] = {
    count: targetPrev.count + 1,
    totalDwellMs: targetPrev.totalDwellMs,
    lastVisitedAt: now,
  };

  const nextTransitions = { ...profile.transitions };
  if (fromTab && fromTab !== toTab) {
    const key = `${fromTab}->${toTab}`;
    nextTransitions[key] = (nextTransitions[key] || 0) + 1;
  }

  const next: WorkspaceBehaviorProfile = {
    ...profile,
    updatedAt: now,
    tabVisits: nextVisits,
    transitions: nextTransitions,
    manualSwitchStreak:
      fromTab && fromTab !== toTab
        ? viaHandoff
          ? 0
          : profile.manualSwitchStreak + 1
        : profile.manualSwitchStreak,
  };
  saveWorkspaceBehaviorProfile(next);
  return next;
}

export function recordInteractionBehavior(params: {
  profile: WorkspaceBehaviorProfile;
  type: 'handoff' | 'command_palette' | 'quick_action' | 'qr_scan';
  nowIso?: string;
}): WorkspaceBehaviorProfile {
  const { profile, type } = params;
  const next: WorkspaceBehaviorProfile = {
    ...profile,
    updatedAt: params.nowIso || new Date().toISOString(),
    handoffsCompleted:
      type === 'handoff' ? profile.handoffsCompleted + 1 : profile.handoffsCompleted,
    commandPaletteUses:
      type === 'command_palette' ? profile.commandPaletteUses + 1 : profile.commandPaletteUses,
    quickActionUses:
      type === 'quick_action' ? profile.quickActionUses + 1 : profile.quickActionUses,
    qrScansCompleted:
      type === 'qr_scan' ? profile.qrScansCompleted + 1 : profile.qrScansCompleted,
    manualSwitchStreak: type === 'handoff' ? 0 : Math.max(0, profile.manualSwitchStreak - 1),
  };
  saveWorkspaceBehaviorProfile(next);
  return next;
}

export function computeWorkspaceBehaviorSummary(params: {
  profile: WorkspaceBehaviorProfile;
  industryPackId: IndustryPackId;
  activeTab: BusinessOsTabId;
  customers?: CustomerProfile360[];
  products?: ProductItem[];
  complianceItems?: ComplianceItem[];
}): WorkspaceBehaviorSummary {
  const {
    profile,
    industryPackId,
    activeTab,
    customers = [],
    products = [],
    complianceItems = [],
  } = params;
  const pack = INDUSTRY_PACKS[industryPackId] || INDUSTRY_PACKS.solo_consultant;

  const visitEntries = Object.entries(profile.tabVisits);
  const totalVisits = visitEntries.reduce((sum, [, m]) => sum + (m.count || 0), 0);
  const totalTransitions = Object.values(profile.transitions).reduce((sum, v) => sum + v, 0);

  const topModules: TopModuleUsage[] = visitEntries
    .map(([tabId, metric]) => ({
      tabId: tabId as BusinessOsTabId,
      label: WORKSPACE_TAB_LABELS[tabId] || tabId,
      visits: metric.count,
      avgDwellSeconds:
        metric.count > 0 ? Math.round((metric.totalDwellMs || 0) / metric.count / 1000) : 0,
      lastVisitedAt: metric.lastVisitedAt,
    }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 5);

  const topTransitions: TransitionPattern[] = Object.entries(profile.transitions)
    .map(([key, count]) => {
      const [fromTab, toTab] = key.split('->') as [BusinessOsTabId, BusinessOsTabId];
      return {
        fromTab,
        toTab,
        fromLabel: WORKSPACE_TAB_LABELS[fromTab] || fromTab,
        toLabel: WORKSPACE_TAB_LABELS[toTab] || toTab,
        count,
      };
    })
    .filter((t) => t.fromTab && t.toTab)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  // Friction score calculation: decreases when connected handoffs, command palette, quick actions, and QR scans are leveraged
  const connectedActionsTotal =
    profile.handoffsCompleted +
    profile.commandPaletteUses +
    profile.quickActionUses +
    profile.qrScansCompleted;

  const baseManualFriction = Math.min(72, Math.max(18, profile.manualSwitchStreak * 9 + 24));
  const frictionCredit = Math.min(64, connectedActionsTotal * 8);
  const frictionScore = Math.max(8, Math.min(95, baseManualFriction - frictionCredit));
  const frictionLabel: WorkspaceBehaviorSummary['frictionLabel'] =
    frictionScore <= 30
      ? 'Streamlined'
      : frictionScore <= 60
      ? 'Moderate Friction'
      : 'High Manual Re-Entry';

  const estimatedMinutesSaved = Math.round(
    profile.handoffsCompleted * 3.5 +
      profile.qrScansCompleted * 2.5 +
      profile.commandPaletteUses * 0.8 +
      profile.quickActionUses * 1.2
  );

  // Contextual Next-Step Suggestions tailored to current module + observed state
  const leadCustomer = customers.find((c) => c.stage === 'lead' || c.stage === 'proposal') || customers[0];
  const lowStockProduct = products.find((p) => (Number(p.stock) || 0) <= 10) || products[0];
  const pendingComplianceCount = complianceItems.filter((c) => c.status !== 'filed').length;

  const nextSuggestedFlows: AdaptiveNextFlowSuggestion[] = [];

  if (activeTab === 'crm' && leadCustomer) {
    nextSuggestedFlows.push(
      {
        id: 'suggest-crm-invoice',
        label: `Invoice ${leadCustomer.name}`,
        reason: 'Carry customer profile directly to GST Invoicing',
        targetTab: 'billing',
        handoff: {
          kind: 'invoice_from_customer',
          sourceTab: 'crm',
          targetTab: 'billing',
          customerId: leadCustomer.id,
          customerName: leadCustomer.name,
          customerEmail: leadCustomer.email,
          customerPhone: leadCustomer.phone,
          customerCompany: leadCustomer.company,
          customerAddress: leadCustomer.address,
          amountINR: leadCustomer.dealValue || 25000,
          title: leadCustomer.deals?.[0]?.title || `${leadCustomer.company} Engagement`,
        },
      },
      {
        id: 'suggest-crm-task',
        label: `Create Delivery Task`,
        reason: 'Assign milestone linked to CRM deal',
        targetTab: 'tasks',
        handoff: {
          kind: 'task_from_customer',
          sourceTab: 'crm',
          targetTab: 'tasks',
          customerId: leadCustomer.id,
          customerName: leadCustomer.name,
          customerCompany: leadCustomer.company,
          title: `Deliverable: ${leadCustomer.company || leadCustomer.name}`,
          amountINR: leadCustomer.dealValue || 15000,
        },
      }
    );
  } else if (activeTab === 'billing') {
    nextSuggestedFlows.push(
      {
        id: 'suggest-billing-finance',
        label: 'Verify in Accounting & GST',
        reason: 'Confirm auto-posted AR journal & GST liability',
        targetTab: 'finance',
      },
      {
        id: 'suggest-billing-crm',
        label: 'Back to CRM Pipeline',
        reason: 'Update deal stage after invoicing',
        targetTab: 'crm',
      }
    );
  } else if (activeTab === 'pos' && lowStockProduct) {
    nextSuggestedFlows.push(
      {
        id: 'suggest-pos-returns',
        label: 'Check Returns & RMA',
        reason: 'Reconcile quarantined stock & credit notes',
        targetTab: 'returns_damages',
      },
      {
        id: 'suggest-pos-billing',
        label: 'Issue Wholesale GST Invoice',
        reason: 'Turn stocked items into a formal B2B invoice',
        targetTab: 'billing',
      }
    );
  } else if (activeTab === 'staff_vcards') {
    nextSuggestedFlows.push(
      {
        id: 'suggest-vcard-hrms',
        label: 'Sync Team from HRMS',
        reason: 'Update employee designations & codes',
        targetTab: 'hrms',
      },
      {
        id: 'suggest-vcard-crm',
        label: 'View Imported CRM Leads',
        reason: 'Follow up with scanned client cards',
        targetTab: 'crm',
      }
    );
  } else {
    if (leadCustomer) {
      nextSuggestedFlows.push({
        id: 'suggest-global-crm-invoice',
        label: `Bill ${leadCustomer.name}`,
        reason: `Pre-filled CRM -> GST Invoice handoff`,
        targetTab: 'billing',
        handoff: {
          kind: 'invoice_from_customer',
          sourceTab: activeTab,
          targetTab: 'billing',
          customerId: leadCustomer.id,
          customerName: leadCustomer.name,
          customerEmail: leadCustomer.email,
          customerPhone: leadCustomer.phone,
          customerCompany: leadCustomer.company,
          customerAddress: leadCustomer.address,
          amountINR: leadCustomer.dealValue || 25000,
          title: `${leadCustomer.company} Supply / Retainer`,
        },
      });
    }
    if (lowStockProduct && (Number(lowStockProduct.stock) || 0) <= 15) {
      nextSuggestedFlows.push({
        id: 'suggest-global-restock',
        label: `Restock ${lowStockProduct.sku || lowStockProduct.title.slice(0, 18)}`,
        reason: `Stock at ${lowStockProduct.stock} units`,
        targetTab: 'pos',
        handoff: {
          kind: 'restock_pos_sku',
          sourceTab: activeTab,
          targetTab: 'pos',
          sku: lowStockProduct.sku,
          productTitle: lowStockProduct.title,
          suggestedQuantity: Math.max(10, 30 - (Number(lowStockProduct.stock) || 0)),
        },
      });
    }
    if (pendingComplianceCount > 0) {
      nextSuggestedFlows.push({
        id: 'suggest-global-compliance',
        label: `Review ${pendingComplianceCount} Compliance Due`,
        reason: 'Prioritized GSTR / TDS / RoC filings',
        targetTab: 'compliance',
      });
    }
  }

  // Fallback to pack flagship module if list is short
  if (nextSuggestedFlows.length < 2) {
    const primarySectorTab = pack.recommendedTabs.find((t) => t !== activeTab && t !== 'cockpit') || 'crm';
    nextSuggestedFlows.push({
      id: `suggest-pack-${primarySectorTab}`,
      label: `Open ${WORKSPACE_TAB_LABELS[primarySectorTab] || primarySectorTab}`,
      reason: `Primary workflow for ${pack.name}`,
      targetTab: primarySectorTab as BusinessOsTabId,
    });
  }

  // Dynamic 5-Phase Evolution Plan prioritized from observed behavior
  const adaptiveEvolvePlan: EvolutionPlanPhase[] = [
    {
      phaseNumber: '01',
      id: 'phase-context-handoffs',
      title: 'Zero-Re-Entry Cross-Module Handoffs',
      status: profile.handoffsCompleted > 0 ? 'active_now' : 'recommended_next',
      detectedBehaviorSignal:
        profile.handoffsCompleted > 0
          ? `${profile.handoffsCompleted} connected CRM/Proposal/Stock handoffs completed cleanly.`
          : `${profile.manualSwitchStreak} manual tab switches observed without carrying customer or SKU context.`,
      frictionReductionImpact: 'Eliminates repetitive typing across CRM, Invoicing, Tasks & Appointments (~3.5 min saved/flow).',
      connectedFlowChain: 'CRM 360 / Proposals -> Pre-filled GST Invoice, Project Task, or Booking',
      actionLabel: 'Open CRM 360 Flow',
      targetTab: 'crm',
      commandAction: 'navigate_tab',
    },
    {
      phaseNumber: '02',
      id: 'phase-command-palette',
      title: 'Global Command Jump (Cmd+K / Ctrl+K)',
      status: profile.commandPaletteUses > 0 ? 'active_now' : 'recommended_next',
      detectedBehaviorSignal:
        profile.commandPaletteUses > 0
          ? `${profile.commandPaletteUses} instant entity/module jumps executed via Command Palette.`
          : `Users navigate across ${Math.max(1, Object.keys(profile.tabVisits).length)} tabs via sidebar clicks.`,
      frictionReductionImpact: 'Cuts navigation hops to 1 keystroke for modules, customers, and inventory SKUs.',
      connectedFlowChain: 'Any Screen -> Cmd+K Search -> Direct Customer / SKU / Module Execution',
      actionLabel: 'Launch Command Palette',
      targetTab: activeTab,
      commandAction: 'open_command_palette',
    },
    {
      phaseNumber: '03',
      id: 'phase-qr-lead-capture',
      title: 'QR Identity & Instant Lead Capture Loop',
      status: profile.qrScansCompleted > 0 ? 'active_now' : 'recommended_next',
      detectedBehaviorSignal:
        profile.qrScansCompleted > 0
          ? `${profile.qrScansCompleted} client vCards scanned into CRM with pre-filled details.`
          : 'Staff vCards & QR scanner ready to bridge offline client meetings directly into CRM 360.',
      frictionReductionImpact: 'Turns printed cards & client QR badges into qualified CRM leads in under 5 seconds.',
      connectedFlowChain: 'Staff vCard Studio <-> Client QR Scan -> CRM Pipeline 360',
      actionLabel: 'Scan Client vCard',
      targetTab: 'crm',
      commandAction: 'open_scanner',
    },
    {
      phaseNumber: '04',
      id: 'phase-predictive-stock-sync',
      title: 'Predictive Shortage -> One-Click Reorder Loop',
      status: totalTransitions >= 4 ? 'active_now' : 'evolving',
      detectedBehaviorSignal: `${products.filter((p) => (p.stock || 0) <= 10).length} low-stock SKUs monitored across ${pack.name} rules.`,
      frictionReductionImpact: 'Connects Cockpit Stock Demand alerts directly into POS stock replenishment & vendor POs.',
      connectedFlowChain: 'Cockpit Stock Demand -> POS Reorder Focus -> Accounting Ledger Post',
      actionLabel: 'Review Stock & Alerts',
      targetTab: 'pos',
      commandAction: 'navigate_tab',
    },
    {
      phaseNumber: '05',
      id: 'phase-autonomous-workflows',
      title: 'Behavior-Driven Workflow Rules & Auto-Triggers',
      status: 'evolving',
      detectedBehaviorSignal:
        topTransitions.length > 0
          ? `Strongest habit: ${topTransitions[0].fromLabel} -> ${topTransitions[0].toLabel} (${topTransitions[0].count}x).`
          : `Building behavioral baseline across ${pack.name} modules.`,
      frictionReductionImpact: 'Promotes recurring multi-step habits into 1-click Workflow Automation rules.',
      connectedFlowChain: 'Observed Transition Habit -> Workflow Automation Rule -> Background Sync',
      actionLabel: 'Automate Workflows',
      targetTab: 'workflows',
      commandAction: 'navigate_tab',
    },
  ];

  return {
    totalVisits,
    totalTransitions,
    handoffsCompleted: profile.handoffsCompleted,
    commandPaletteUses: profile.commandPaletteUses,
    quickActionUses: profile.quickActionUses,
    qrScansCompleted: profile.qrScansCompleted,
    frictionScore,
    frictionLabel,
    estimatedMinutesSaved,
    topModules,
    topTransitions,
    nextSuggestedFlows: nextSuggestedFlows.slice(0, 3),
    adaptiveEvolvePlan,
  };
}

// -----------------------------------------------------------------------------
// Global Command Palette Search Index Builder
// -----------------------------------------------------------------------------

export interface CommandPaletteItem {
  id: string;
  category: 'workflow' | 'module' | 'customer' | 'product';
  title: string;
  subtitle: string;
  targetTab: BusinessOsTabId;
  keywords: string;
  handoff?: Omit<WorkspaceHandoffPayload, 'id' | 'createdAt'>;
  specialAction?: 'open_client_scanner' | 'open_evolution_plan';
  secondaryAction?: {
    label: string;
    targetTab: BusinessOsTabId;
    handoff: Omit<WorkspaceHandoffPayload, 'id' | 'createdAt'>;
  };
}

export function buildCommandPaletteEntries(params: {
  activeTab: BusinessOsTabId;
  customers: CustomerProfile360[];
  products: ProductItem[];
  behaviorSummary: WorkspaceBehaviorSummary;
  navModules: Array<{ id: BusinessOsTabId; label: string }>;
}): CommandPaletteItem[] {
  const { activeTab, customers, products, behaviorSummary, navModules } = params;
  const entries: CommandPaletteItem[] = [];

  // 1. Contextual & Behavioral Connected Workflows
  for (const flow of behaviorSummary.nextSuggestedFlows) {
    entries.push({
      id: `cmd-flow-${flow.id}`,
      category: 'workflow',
      title: flow.label,
      subtitle: `Suggested Flow · ${flow.reason}`,
      targetTab: flow.targetTab,
      keywords: `${flow.label} ${flow.reason} suggested flow`,
      handoff: flow.handoff,
    });
  }

  entries.push(
    {
      id: 'cmd-scan-client-vcard',
      category: 'workflow',
      title: 'Scan Client vCard QR -> Import CRM Lead',
      subtitle: 'Camera, QR image, or pasted vCard to pre-filled CRM lead',
      targetTab: 'crm',
      keywords: 'scan qr vcard lead import camera crm',
      specialAction: 'open_client_scanner',
    },
    {
      id: 'cmd-open-evolve-plan',
      category: 'workflow',
      title: 'View User Behavior & Adaptive Evolve Plan',
      subtitle: `Friction Score ${behaviorSummary.frictionScore}/100 · ${behaviorSummary.handoffsCompleted} connected handoffs`,
      targetTab: activeTab,
      keywords: 'evolve plan behavior telemetry friction analytics',
      specialAction: 'open_evolution_plan',
    }
  );

  // 2. Modules
  for (const mod of navModules) {
    entries.push({
      id: `cmd-mod-${mod.id}`,
      category: 'module',
      title: mod.label,
      subtitle: `Workspace Module`,
      targetTab: mod.id,
      keywords: `${mod.label} ${mod.id} module`,
    });
  }

  // 3. Customers / Leads with instant 1-click GST Invoice secondary handoff
  for (const cust of customers.slice(0, 15)) {
    entries.push({
      id: `cmd-cust-${cust.id}`,
      category: 'customer',
      title: cust.name,
      subtitle: `${cust.company || 'Client'} · Stage: ${cust.stage} · ${cust.email}`,
      targetTab: 'crm',
      keywords: `${cust.name} ${cust.company} ${cust.email} ${cust.phone} customer lead`,
      handoff: {
        kind: 'open_customer_360',
        sourceTab: activeTab,
        targetTab: 'crm',
        customerId: cust.id,
        customerName: cust.name,
      },
      secondaryAction: {
        label: 'Invoice',
        targetTab: 'billing',
        handoff: {
          kind: 'invoice_from_customer',
          sourceTab: activeTab,
          targetTab: 'billing',
          customerId: cust.id,
          customerName: cust.name,
          customerEmail: cust.email,
          customerPhone: cust.phone,
          customerCompany: cust.company,
          customerAddress: cust.address,
          amountINR: cust.dealValue || 25000,
          title: cust.deals?.[0]?.title || `${cust.company || cust.name} Invoice`,
        },
      },
    });
  }

  // 4. Inventory SKUs
  for (const prod of products.slice(0, 15)) {
    entries.push({
      id: `cmd-prod-${prod.id}`,
      category: 'product',
      title: prod.title,
      subtitle: `SKU: ${prod.sku || prod.id} · Stock: ${prod.stock ?? 0} · ${prod.formattedPrice}`,
      targetTab: 'pos',
      keywords: `${prod.title} ${prod.sku || ''} ${prod.category} product inventory stock`,
      handoff: {
        kind: 'restock_pos_sku',
        sourceTab: activeTab,
        targetTab: 'pos',
        sku: prod.sku || prod.id,
        productTitle: prod.title,
        suggestedQuantity: 20,
      },
    });
  }

  return entries;
}
