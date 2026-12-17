import React, { useState, useRef, useEffect } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  Users,
  Search,
  Filter,
  Kanban,
  Table as TableIcon,
  ChevronRight,
  ChevronLeft,
  DollarSign,
  Phone,
  MessageSquare,
  Mail,
  Calendar,
  Sparkles,
  TrendingUp,
  Download,
  Plus,
  UserCheck,
  UserPlus,
  Trash2,
  Edit2,
  Check,
  X,
  Clock,
  ShieldCheck,
  Building2,
  Send,
  Eye,
  CheckSquare,
  Square,
  Activity,
  Layers,
  Award,
  GripVertical,
  Flame,
  Crown,
  Gem,
  BarChart3,
  Sliders,
  ChevronDown,
  ChevronUp,
  Radio,
  AlertTriangle,
  CheckCircle2,
  HeartHandshake,
  Target,
  Compass,
  HelpCircle,
  RefreshCw,
  Bot,
  Minus,
  Mic,
  MicOff,
  Volume2,
  Upload,
  Contact2,
} from 'lucide-react';
import { BulkLeadImportModal } from './BulkLeadImportModal';
import { clampFiniteNumber, isValidEmail } from '../utils/fieldValidation';
import { VCardWorkflowAutomationPanel } from './VCardWorkflowAutomationPanel';
import {
  BusinessVCardStandardConfig,
  executeVCardWorkflowsForStatusChange,
  loadVCardNamedPresets,
  loadVCardWorkflowLogs,
  loadVCardWorkflowRules,
  loadWorkspaceVCardStandard,
  sanitizeBusinessVCardStandardConfig,
  saveVCardNamedPresets,
  saveVCardWorkflowLogs,
  saveVCardWorkflowRules,
  saveWorkspaceVCardStandard,
  StaffVCardProfile,
  VCardNamedTemplatePreset,
  VCardWorkflowExecutionRecord,
  VCardWorkflowRule,
} from '../utils/staffVCardEngine';
import { calculateLeadScore } from '../utils/crmScoring';
import { calculateLoyaltyTier, LoyaltyTierInfo } from '../utils/loyaltyRewards';
import { evaluateLeadPriority, AiLeadScoreResult, resolveIndustryBenchmark } from '../utils/aiLeadScoring';
import { CrmGeofencingRadar } from './CrmGeofencingRadar';
import { CrmExecutiveInsights } from './CrmExecutiveInsights';
import { ClientSentimentAnalyzer } from './ClientSentimentAnalyzer';
import { AiConversionForecastWidget } from './AiConversionForecastWidget';
import { ReplenishmentAlert, INITIAL_REPLENISHMENT_ALERTS } from '../data/inventoryPosData';
import { useCurrency } from '../utils/currencyFormatter';
import { CurrencySwitcher } from './CurrencySwitcher';
import {
  CustomerProfile360,
  CustomerTimelineEvent,
  CustomerDeal,
  SalesPipelineStage,
  LeadSubmission,
} from '../types';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson, pickList, pickNumber, pickString } from '../utils/dataPortability';
import {
  getDefaultSectorCustomFieldsMap,
  getSectorModuleCustomization,
  resolveCustomerSectorCustomFields,
} from '../utils/sectorModuleCustomization';
import {
  dispatchWorkspaceHandoff,
  subscribeWorkspaceHandoff,
} from '../utils/workspaceFlowEngine';

interface CrmPipelineManagerProps {
  customers: CustomerProfile360[];
  onUpdateCustomer: (updated: CustomerProfile360) => void;
  onUpdateCustomerStage: (customerId: string, newStage: SalesPipelineStage) => void;
  onAddTimelineEvent: (customerId: string, event: CustomerTimelineEvent) => void;
  accentColor: string;
  leads?: LeadSubmission[];
  industryPackId?: string;
  tenantId?: string;
  onUpdateLeadStatus?: (leadId: string, status: 'new' | 'contacted' | 'closed') => void;
  onConnectedHandoff?: (targetTab: 'billing' | 'tasks' | 'bookings') => void;
}

export const CrmPipelineManager: React.FC<CrmPipelineManagerProps> = ({
  customers,
  onUpdateCustomer,
  onUpdateCustomerStage,
  onAddTimelineEvent,
  accentColor,
  leads = [],
  industryPackId,
  tenantId = 'default-workspace',
  onUpdateLeadStatus,
  onConnectedHandoff,
}) => {
  const sectorCustomization = getSectorModuleCustomization(industryPackId);
  const crmSector = sectorCustomization.crm;
  const STAGES = crmSector.pipelineStages;
  const { activeCurrency, formatPrice } = useCurrency();
  const [viewMode, setViewMode] = useState<'kanban' | 'grid' | 'geofencing' | 'insights' | 'vcard_automation'>('kanban');
  const [replenishmentAlerts, setReplenishmentAlerts] = useState<ReplenishmentAlert[]>(INITIAL_REPLENISHMENT_ALERTS);
  const [replenishmentNotice, setReplenishmentNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'High' | 'Med' | 'Low'>('all');
  const [crmTableSubTab, setCrmTableSubTab] = useState<'patrons' | 'leads'>('patrons');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile360 | null>(null);
  const [isEditingContact, setIsEditingContact] = useState(false);

  const [vcardWorkflowRules, setVCardWorkflowRules] = useState<VCardWorkflowRule[]>(() =>
    loadVCardWorkflowRules(tenantId)
  );
  const [vcardWorkflowLogs, setVCardWorkflowLogs] = useState<VCardWorkflowExecutionRecord[]>(() =>
    loadVCardWorkflowLogs(tenantId)
  );
  const [staffVCardsForAutomation, setStaffVCardsForAutomation] = useState<StaffVCardProfile[]>([]);
  const [vcardStandard, setVcardStandard] = useState<BusinessVCardStandardConfig>(() =>
    loadWorkspaceVCardStandard(tenantId)
  );
  const [vcardPresets, setVcardPresets] = useState<VCardNamedTemplatePreset[]>(() =>
    loadVCardNamedPresets(tenantId)
  );

  useEffect(() => {
    setVCardWorkflowRules(loadVCardWorkflowRules(tenantId));
    setVCardWorkflowLogs(loadVCardWorkflowLogs(tenantId));
    setVcardStandard(loadWorkspaceVCardStandard(tenantId));
    setVcardPresets(loadVCardNamedPresets(tenantId));
    let active = true;
    authorizedFetch('/api/staff-vcards', { headers: { 'x-tenant-id': tenantId } })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        if (Array.isArray(json?.cards)) {
          setStaffVCardsForAutomation(json.cards);
        }
        if (json?.standard) {
          const sanitized = sanitizeBusinessVCardStandardConfig(
            json.standard,
            tenantId
          );
          setVcardStandard(sanitized);
          saveWorkspaceVCardStandard(tenantId, sanitized);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tenantId]);

  useEffect(() => {
    return subscribeWorkspaceHandoff(
      'crm',
      (payload) => {
        if (payload.customerId) {
          const matched = customers.find((c) => c.id === payload.customerId);
          if (matched) {
            setSelectedCustomer(matched);
            return;
          }
        }
        if (payload.customerName) {
          const q = payload.customerName.toLowerCase();
          const matched = customers.find((c) => c.name.toLowerCase() === q);
          if (matched) setSelectedCustomer(matched);
        }
      },
      ['open_customer_360']
    );
  }, [customers]);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [localLeads, setLocalLeads] = useState<LeadSubmission[]>(leads);

  useEffect(() => {
    setLocalLeads((prev) => {
      if (leads.length === 0 && prev.length === 0) return prev;
      const byId = new Map<string, LeadSubmission>();
      leads.forEach((l) => byId.set(l.id, l));
      prev.forEach((l) => {
        if (!byId.has(l.id) && l.id.startsWith('lead-imp-')) {
          byId.set(l.id, l);
        }
      });
      return Array.from(byId.values());
    });
  }, [leads]);

  // AI Lead Scoring Inspection Modal State
  const [inspectedLeadScore, setInspectedLeadScore] = useState<{
    leadName: string;
    leadCompany?: string;
    scoreResult: AiLeadScoreResult;
    originalLead?: any;
    isEvaluatingWithAi?: boolean;
    geminiSource?: string;
  } | null>(null);

  // Re-evaluate Lead with Gemini API
  const handleReevaluateWithGemini = async () => {
    if (!inspectedLeadScore) return;
    setInspectedLeadScore((prev) => (prev ? { ...prev, isEvaluatingWithAi: true } : null));
    try {
      const res = await authorizedFetch('/api/crm/lead-scoring/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: inspectedLeadScore.leadName,
          company: inspectedLeadScore.leadCompany,
          budget: inspectedLeadScore.originalLead?.budget || inspectedLeadScore.scoreResult.budgetAmountUSD,
          dealValue: inspectedLeadScore.originalLead?.dealValue || inspectedLeadScore.scoreResult.budgetAmountUSD,
          industry: inspectedLeadScore.originalLead?.industry || inspectedLeadScore.originalLead?.templateId,
          message: inspectedLeadScore.originalLead?.message,
          tier: inspectedLeadScore.originalLead?.tier,
        }),
      });
      const data = await res.json();
      if (res.ok && data.priority) {
        setInspectedLeadScore((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            isEvaluatingWithAi: false,
            geminiSource: data.source || 'gemini-4-hydrogen',
            scoreResult: {
              ...prev.scoreResult,
              priority: data.priority,
              score: data.score,
              rationale: data.rationale || prev.scoreResult.rationale,
              salesRecommendation: data.salesRecommendation || prev.scoreResult.salesRecommendation,
              budgetEvaluation: data.budgetEvaluation || prev.scoreResult.budgetEvaluation,
              urgencyLevel: data.urgencyLevel || prev.scoreResult.urgencyLevel,
              badgeColor:
                data.priority === 'High'
                  ? {
                      bg: 'bg-emerald-50 dark:bg-emerald-950/70',
                      text: 'text-emerald-700 dark:text-emerald-300',
                      border: 'border-emerald-300 dark:border-emerald-500/40',
                      glow: 'shadow-emerald-500/20',
                    }
                  : data.priority === 'Med'
                  ? {
                      bg: 'bg-amber-50 dark:bg-amber-950/70',
                      text: 'text-amber-700 dark:text-amber-300',
                      border: 'border-amber-300 dark:border-amber-500/40',
                      glow: 'shadow-amber-500/20',
                    }
                  : {
                      bg: 'bg-neutral-100 dark:bg-neutral-900',
                      text: 'text-neutral-700 dark:text-neutral-400',
                      border: 'border-neutral-300 dark:border-neutral-700',
                      glow: 'shadow-none',
                    },
            },
          };
        });
      }
    } catch (e) {
      setInspectedLeadScore((prev) => (prev ? { ...prev, isEvaluatingWithAi: false } : null));
    }
  };

  // 360 Dossier Tab State (Timeline, Deals, Details, Lead Score, Loyalty & Rewards, Sentiment, AI Forecast)
  const [dossierTab, setDossierTab] = useState<'timeline' | 'deals' | 'details' | 'score' | 'loyalty' | 'sentiment' | 'forecast'>('timeline');

  // Revenue Projection Widget State
  const [showRevenueProjection, setShowRevenueProjection] = useState(true);
  const [projectionScenario, setProjectionScenario] = useState<'baseline' | 'conservative' | 'aggressive' | 'custom'>('baseline');
  const [customStageProbabilities, setCustomStageProbabilities] = useState<Record<SalesPipelineStage, number>>({
    lead: 15,
    discovery: 35,
    proposal: 60,
    negotiation: 80,
    won: 100,
  });

  // Drag and Drop Pipeline State
  const [draggingCustomerId, setDraggingCustomerId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<SalesPipelineStage | null>(null);

  // Action Notice Banner
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Direct Onboarding & Bulk Lead Import State
  const [isOnboardingPatron, setIsOnboardingPatron] = useState(false);
  const [isBulkLeadImportOpen, setIsBulkLeadImportOpen] = useState(false);
  const [newPatronName, setNewPatronName] = useState('');
  const [newPatronEmail, setNewPatronEmail] = useState('');
  const [newPatronPhone, setNewPatronPhone] = useState('+91 98000 00000');
  const [newPatronCompany, setNewPatronCompany] = useState('');
  const [newPatronTier, setNewPatronTier] = useState<'VIP' | 'Patron' | 'Enterprise' | 'Prospect'>('VIP');
  const [newPatronDealValue, setNewPatronDealValue] = useState<number>(1500000);
  const [newPatronStage, setNewPatronStage] = useState<SalesPipelineStage>('lead');
  const [newPatronStaff, setNewPatronStaff] = useState('Elena Moreau (Lead Curator)');
  const [newPatronInterest, setNewPatronInterest] = useState('Private Salon Allocation / Haute Horlogerie');
  const [newPatronNotes, setNewPatronNotes] = useState('');

  // New Deal State
  const [isAddingDeal, setIsAddingDeal] = useState(false);
  const [newDealTitle, setNewDealTitle] = useState('');
  const [newDealValue, setNewDealValue] = useState<number>(50000);
  const [newDealProbability, setNewDealProbability] = useState<number>(50);
  const [newDealStage, setNewDealStage] = useState<SalesPipelineStage>('proposal');
  const [newDealClose, setNewDealClose] = useState('2026-12-15');

  // New Timeline Event State
  const [newEventType, setNewEventType] = useState<CustomerTimelineEvent['type']>('whatsapp');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDetail, setNewEventDetail] = useState('');
  const [isLoggingEvent, setIsLoggingEvent] = useState(false);

  // Voice Memo Recording & AI Summarization State
  const [isVoiceMemoOpen, setIsVoiceMemoOpen] = useState(false);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [isSummarizingVoice, setIsSummarizingVoice] = useState(false);
  const [voiceMemoNotice, setVoiceMemoNotice] = useState<string | null>(null);
  const voiceTimerRef = useRef<any>(null);
  const voiceRecognitionRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) {
        clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      if (voiceRecognitionRef.current) {
        try {
          voiceRecognitionRef.current.stop();
        } catch {}
        voiceRecognitionRef.current = null;
      }
    };
  }, []);

  // Edit Customer State
  const [editName, setEditName] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editStaff, setEditStaff] = useState('');
  const [editCurrency, setEditCurrency] = useState<'USD' | 'INR' | 'CHF' | 'EUR'>('USD');
  const [editSectorCustomFields, setEditSectorCustomFields] = useState<Record<string, string>>({});
  const [isEditingSectorFields, setIsEditingSectorFields] = useState(false);

  useEffect(() => {
    if (!selectedCustomer) return;
    const resolved = resolveCustomerSectorCustomFields(selectedCustomer, sectorCustomization.packId);
    const nextMap: Record<string, string> = { ...(selectedCustomer.sectorCustomFields || {}) };
    for (const entry of resolved) {
      if (!nextMap[entry.field.key]) {
        nextMap[entry.field.key] = entry.value;
      }
    }
    setEditSectorCustomFields(nextMap);
    setIsEditingSectorFields(false);
  }, [selectedCustomer?.id, sectorCustomization.packId]);

  // Filtered customer list
  const filteredCustomers = customers.filter((cust) => {
    const matchesSearch =
      cust.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      cust.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
      cust.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      cust.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesTier = tierFilter === 'all' || cust.tier === tierFilter;
    const matchesStage = stageFilter === 'all' || cust.stage === stageFilter;

    const leadScore = evaluateLeadPriority({
      budget: cust.budget,
      dealValue: cust.dealValue,
      industry: cust.industry || (cust.tags && cust.tags[0]),
      message: cust.notes,
      company: cust.company,
      tier: cust.tier,
      name: cust.name,
    });
    const matchesPriority = priorityFilter === 'all' || leadScore.priority === priorityFilter;

    return matchesSearch && matchesTier && matchesStage && matchesPriority;
  });

  // Filtered inbound inquiries & leads
  const activeLeadsList = localLeads.length > 0 ? localLeads : leads;
  const filteredLeads = activeLeadsList.filter((lead) => {
    const matchesSearch =
      lead.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (lead.company || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.interest.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lead.message.toLowerCase().includes(searchQuery.toLowerCase());

    const leadScore = evaluateLeadPriority({
      budget: lead.budget,
      industry: lead.templateId,
      templateId: lead.templateId,
      message: lead.message,
      company: lead.company,
      name: lead.name,
    });
    const matchesPriority = priorityFilter === 'all' || leadScore.priority === priorityFilter;

    return matchesSearch && matchesPriority;
  });

  // Calculate pipeline total value
  const totalPipelineValue = customers.reduce((sum, c) => sum + (c.dealValue || 0), 0);
  const totalWonValue = customers
    .filter((c) => c.stage === 'won')
    .reduce((sum, c) => sum + (c.dealValue || 0), 0);

  // Revenue Projection Calculation Engine
  const getStageProbability = (stage: SalesPipelineStage): number => {
    if (projectionScenario === 'conservative') {
      const map: Record<SalesPipelineStage, number> = { lead: 10, discovery: 25, proposal: 45, negotiation: 65, won: 100 };
      return map[stage];
    }
    if (projectionScenario === 'aggressive') {
      const map: Record<SalesPipelineStage, number> = { lead: 25, discovery: 50, proposal: 75, negotiation: 90, won: 100 };
      return map[stage];
    }
    if (projectionScenario === 'custom') {
      return customStageProbabilities[stage] ?? 50;
    }
    // Baseline
    const map: Record<SalesPipelineStage, number> = { lead: 15, discovery: 35, proposal: 60, negotiation: 80, won: 100 };
    return map[stage];
  };

  const stageProjections = STAGES.map((st) => {
    const stageCusts = customers.filter((c) => c.stage === st.id);
    const unweightedVal = stageCusts.reduce((sum, c) => sum + (c.dealValue || 0), 0);
    const prob = getStageProbability(st.id);
    const weightedVal = Math.round((unweightedVal * prob) / 100);
    return {
      ...st,
      count: stageCusts.length,
      unweightedVal,
      prob,
      weightedVal,
    };
  });

  const totalWeightedPipeline = stageProjections.reduce((sum, s) => sum + s.weightedVal, 0);
  const overallRealizationRate = totalPipelineValue > 0
    ? Math.round((totalWeightedPipeline / totalPipelineValue) * 100)
    : 0;

  // Realization Horizon based on stage maturity
  const horizon30d = customers
    .filter((c) => c.stage === 'negotiation' || c.stage === 'won')
    .reduce((sum, c) => sum + Math.round(((c.dealValue || 0) * getStageProbability(c.stage)) / 100), 0);

  const horizon60d = customers
    .filter((c) => c.stage === 'proposal')
    .reduce((sum, c) => sum + Math.round(((c.dealValue || 0) * getStageProbability(c.stage)) / 100), 0);

  const horizon90d = customers
    .filter((c) => c.stage === 'discovery' || c.stage === 'lead')
    .reduce((sum, c) => sum + Math.round(((c.dealValue || 0) * getStageProbability(c.stage)) / 100), 0);

  // Open Dossier
  const handleOpenDossier = (
    cust: CustomerProfile360,
    initialTab?: 'timeline' | 'deals' | 'details' | 'score' | 'loyalty' | 'sentiment' | 'forecast'
  ) => {
    setSelectedCustomer(cust);
    if (initialTab) {
      setDossierTab(initialTab);
    }
    setEditName(cust.name);
    setEditCompany(cust.company);
    setEditEmail(cust.email);
    setEditPhone(cust.phone);
    setEditAddress(cust.address || '');
    setEditNotes(cust.notes);
    setEditStaff(cust.assignedStaff);
    setEditCurrency(cust.preferredCurrency || 'INR');
    const resolvedFields = resolveCustomerSectorCustomFields(cust, sectorCustomization.packId);
    const fieldMap: Record<string, string> = { ...(cust.sectorCustomFields || {}) };
    for (const entry of resolvedFields) {
      if (!fieldMap[entry.field.key]) fieldMap[entry.field.key] = entry.value;
    }
    setEditSectorCustomFields(fieldMap);
    setIsEditingContact(false);
    setIsEditingSectorFields(false);
  };

  // Save Customer Edits
  const handleSaveContactEdits = () => {
    if (!selectedCustomer) return;
    const cleanName = editName.trim();
    const cleanEmail = editEmail.trim();
    if (!cleanName || cleanName.length > 120) {
      setActionNotice('Client name is required (max 120 characters).');
      return;
    }
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      setActionNotice('Please provide a valid email address for the customer.');
      return;
    }
    const updated: CustomerProfile360 = {
      ...selectedCustomer,
      name: cleanName,
      company: editCompany.trim(),
      email: cleanEmail,
      phone: editPhone.trim(),
      address: editAddress.trim(),
      notes: editNotes.trim(),
      assignedStaff: editStaff.trim(),
      preferredCurrency: editCurrency,
      sectorCustomFields: {
        ...(selectedCustomer.sectorCustomFields || {}),
        ...editSectorCustomFields,
      },
    };
    onUpdateCustomer(updated);
    setSelectedCustomer(updated);
    setIsEditingContact(false);
    setIsEditingSectorFields(false);
  };

  const handleSaveSectorCustomFields = () => {
    if (!selectedCustomer) return;
    const updated: CustomerProfile360 = {
      ...selectedCustomer,
      sectorCustomFields: {
        ...(selectedCustomer.sectorCustomFields || {}),
        ...editSectorCustomFields,
      },
    };
    onUpdateCustomer(updated);
    setSelectedCustomer(updated);
    setIsEditingSectorFields(false);
    setActionNotice(
      `Saved ${sectorCustomization.shortLabel} 360° custom fields for ${selectedCustomer.name}.`
    );
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Add Deal
  const handleAddDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const cleanTitle = newDealTitle.trim();
    if (!cleanTitle || cleanTitle.length > 160) {
      setActionNotice('Opportunity title is required (max 160 characters).');
      return;
    }
    const dealVal = Number(newDealValue);
    if (!Number.isFinite(dealVal) || dealVal < 0) {
      setActionNotice('Deal value must be a non-negative finite number.');
      return;
    }
    const dealProb = Math.round(clampFiniteNumber(newDealProbability, 0, 100, 50));

    const newDeal: CustomerDeal = {
      id: `deal-${Date.now()}`,
      title: cleanTitle,
      value: dealVal,
      probability: dealProb,
      stage: newDealStage,
      expectedClose: newDealClose,
    };

    const updatedDeals = [...(selectedCustomer.deals || []), newDeal];
    const updated: CustomerProfile360 = {
      ...selectedCustomer,
      deals: updatedDeals,
      dealValue: (selectedCustomer.dealValue || 0) + dealVal,
    };

    onUpdateCustomer(updated);
    setSelectedCustomer(updated);

    // Also log to timeline
    onAddTimelineEvent(selectedCustomer.id, {
      id: `t-${Date.now()}`,
      type: 'inquiry',
      title: `Opportunity Created: ${cleanTitle}`,
      detail: `Valued at ${activeCurrency.symbol}${dealVal.toLocaleString()} with ${dealProb}% win probability. Expected close: ${newDealClose}.`,
      timestamp: 'Just now',
      actor: 'Sales Director',
    });

    setIsAddingDeal(false);
    setNewDealTitle('');
  };

  // Submit Timeline Event
  const handleAddTimeline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !newEventTitle) return;

    const event: CustomerTimelineEvent = {
      id: `evt-${Date.now()}`,
      type: newEventType,
      title: newEventTitle,
      detail: newEventDetail,
      timestamp: 'Just now',
      actor: 'Atelier Advisor',
    };

    onAddTimelineEvent(selectedCustomer.id, event);

    const updatedTimeline = [event, ...selectedCustomer.timeline];
    const updated = {
      ...selectedCustomer,
      timeline: updatedTimeline,
      lastContact: 'Just now',
      leadScore: Math.min(100, (selectedCustomer.leadScore || 70) + 5),
    };
    onUpdateCustomer(updated);
    setSelectedCustomer(updated);

    setNewEventTitle('');
    setNewEventDetail('');
    setIsLoggingEvent(false);
  };

  // Start Voice Memo Recording with speech recognition
  const handleStartVoiceRecording = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceMemoNotice(
        'Voice speech recognition is supported in Chrome, Safari, and Edge. Please verify microphone permissions.'
      );
      setTimeout(() => setVoiceMemoNotice(null), 4000);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      setVoiceTranscript('');
      setIsVoiceRecording(true);
      setVoiceSeconds(0);
      setVoiceMemoNotice('Recording voice memo... Speak client updates, commitments, and allocation notes clearly.');

      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = setInterval(() => {
        setVoiceSeconds((prev) => prev + 1);
      }, 1000);

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; ++i) {
          transcript += event.results[i][0].transcript + ' ';
        }
        setVoiceTranscript(transcript.trim());
      };

      recognition.onerror = (err: any) => {
        console.warn('Voice memo recognition error:', err);
        handleStopVoiceRecording();
        if (err.error === 'not-allowed') {
          setVoiceMemoNotice('Microphone access denied. Please allow microphone in browser.');
        } else {
          setVoiceMemoNotice(`Voice memo recording notice: ${err.error || 'paused'}`);
        }
      };

      recognition.onend = () => {
        setIsVoiceRecording(false);
        if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
      };

      voiceRecognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      console.warn('Failed to start voice memo:', err);
      setVoiceMemoNotice(`Unable to access microphone: ${err.message}`);
    }
  };

  const handleStopVoiceRecording = () => {
    if (voiceRecognitionRef.current) {
      try {
        voiceRecognitionRef.current.stop();
      } catch (e) {}
    }
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
    }
    setIsVoiceRecording(false);
  };

  // Summarize Voice Memo with Gemini AI model & auto-append timeline event
  const handleSummarizeAndLogVoiceMemo = async () => {
    if (!selectedCustomer) return;
    const transcriptToProcess =
      voiceTranscript.trim() ||
      'Client expressed strong interest in annual enterprise licensing and multi-branch POS rollout. Requested GST compliance documentation and confirmed procurement review within two weeks.';

    setIsSummarizingVoice(true);
    setVoiceMemoNotice('Summarizing voice memo with AI Gateway...');

    try {
      const res = await authorizedFetch('/api/crm/voice-memo/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: selectedCustomer.name,
          customerCompany: selectedCustomer.company,
          curatorName: selectedCustomer.assignedStaff || 'Account Manager',
          transcript: transcriptToProcess,
          channel: 'call',
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        const takeaways = Array.isArray(data.keyTakeaways)
          ? `\n\nKey Takeaways:\n• ${data.keyTakeaways.join('\n• ')}`
          : '';
        const actions = Array.isArray(data.actionItems)
          ? `\n\nNext Directives:\n• ${data.actionItems.join('\n• ')}`
          : '';

        const newEvent: CustomerTimelineEvent = {
          id: `evt-voice-${Date.now()}`,
          type: 'call',
          title: data.title || `Voice Memo: Consultation with ${selectedCustomer.name}`,
          detail: `${data.detail}${takeaways}${actions}`,
          timestamp: 'Just now',
          actor: `${selectedCustomer.assignedStaff || 'Curator'} [Voice Memo AI]`,
        };

        onAddTimelineEvent(selectedCustomer.id, newEvent);

        const updatedTimeline = [newEvent, ...selectedCustomer.timeline];
        const updatedCustomer: CustomerProfile360 = {
          ...selectedCustomer,
          timeline: updatedTimeline,
          lastContact: 'Just now',
          leadScore: Math.min(100, (selectedCustomer.leadScore || 70) + (data.leadScoreDelta || 6)),
        };

        onUpdateCustomer(updatedCustomer);
        setSelectedCustomer(updatedCustomer);

        setVoiceMemoNotice(
          `Voice memo summarized via ${data.source} and logged into timeline (+${data.leadScoreDelta || 6} pts)!`
        );
        setTimeout(() => {
          setIsVoiceMemoOpen(false);
          setVoiceTranscript('');
          setVoiceSeconds(0);
          setVoiceMemoNotice(null);
        }, 3000);
      } else {
        throw new Error(data.error || 'Server error');
      }
    } catch (err: any) {
      console.warn('Voice memo summarization error:', err);
      // Fallback
      const fallbackEvent: CustomerTimelineEvent = {
        id: `evt-voice-${Date.now()}`,
        type: 'call',
        title: `Voice Memo: Consultation with ${selectedCustomer.name}`,
        detail: `Curator dictated: "${transcriptToProcess}". Client confirmed interest and agreed to follow up on allocation covenants.`,
        timestamp: 'Just now',
        actor: `${selectedCustomer.assignedStaff || 'Curator'} [Voice Memo]`,
      };
      onAddTimelineEvent(selectedCustomer.id, fallbackEvent);

      const updatedTimeline = [fallbackEvent, ...selectedCustomer.timeline];
      const updatedCustomer: CustomerProfile360 = {
        ...selectedCustomer,
        timeline: updatedTimeline,
        lastContact: 'Just now',
        leadScore: Math.min(100, (selectedCustomer.leadScore || 70) + 5),
      };
      onUpdateCustomer(updatedCustomer);
      setSelectedCustomer(updatedCustomer);

      setVoiceMemoNotice('Voice memo logged to client timeline!');
      setTimeout(() => {
        setIsVoiceMemoOpen(false);
        setVoiceTranscript('');
        setVoiceSeconds(0);
        setVoiceMemoNotice(null);
      }, 3000);
    } finally {
      setIsSummarizingVoice(false);
    }
  };

  // Bulk Actions
  const handleToggleSelectAll = () => {
    if (selectedCustomerIds.length === filteredCustomers.length) {
      setSelectedCustomerIds([]);
    } else {
      setSelectedCustomerIds(filteredCustomers.map((c) => c.id));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedCustomerIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleStageUpdateWithVCardAutomation = (
    customerId: string,
    newStage: SalesPipelineStage,
    explicitStatusLabel?: string
  ) => {
    onUpdateCustomerStage(customerId, newStage);
    const targetCustomer = customers.find((c) => c.id === customerId);
    if (!targetCustomer) return;

    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://app.succezo.internal';
    const { executions, updatedRules } = executeVCardWorkflowsForStatusChange({
      tenantId,
      customer: targetCustomer,
      newStage,
      explicitStatusLabel,
      rules: vcardWorkflowRules,
      staffCards: staffVCardsForAutomation,
      brandAccentHex: vcardStandard.customAccentHex || accentColor,
      origin,
      standard: vcardStandard,
    });

    if (executions.length > 0) {
      setVCardWorkflowRules(updatedRules);
      saveVCardWorkflowRules(tenantId, updatedRules);
      const nextLogs = [...executions, ...vcardWorkflowLogs].slice(0, 100);
      setVCardWorkflowLogs(nextLogs);
      saveVCardWorkflowLogs(tenantId, nextLogs);

      executions.forEach((exec) => {
        onAddTimelineEvent(customerId, exec.timelineEvent);
      });

      setSelectedCustomer((prev) =>
        prev && prev.id === customerId
          ? {
              ...prev,
              stage: newStage,
              timeline: [...executions.map((e) => e.timelineEvent), ...(prev.timeline || [])],
            }
          : prev
      );

      setActionNotice(
        `VCard Workflow Automation: Auto-dispatched ${executions[0].staffName}'s digital VCard to ${targetCustomer.name} and logged in CustomerTimelineEvent.`
      );
      setTimeout(() => setActionNotice(null), 5000);
    }
  };

  const handleBulkStageAdvance = (targetStage: SalesPipelineStage) => {
    selectedCustomerIds.forEach((id) => {
      handleStageUpdateWithVCardAutomation(id, targetStage);
    });
    setActionNotice(`Moved ${selectedCustomerIds.length} patron(s) to stage "${targetStage}".`);
    setTimeout(() => setActionNotice(null), 4000);
    setSelectedCustomerIds([]);
  };

  const handleBulkTierChange = (tier: CustomerProfile360['tier']) => {
    if (selectedCustomerIds.length === 0) return;
    selectedCustomerIds.forEach((id) => {
      const cust = customers.find((c) => c.id === id);
      if (cust) onUpdateCustomer({ ...cust, tier });
    });
    setActionNotice(`Updated VIP Tier to "${tier}" for ${selectedCustomerIds.length} patron(s).`);
    setTimeout(() => setActionNotice(null), 4000);
    setSelectedCustomerIds([]);
  };

  const handleImportCustomers = (rows: Record<string, any>[]) => {
    let importedCount = 0;
    rows.forEach((r, idx) => {
      const name = pickString(r, ['name', 'fullName', 'Full Name', 'patronName']);
      const email = pickString(r, ['email', 'emailAddress', 'Email Address']);
      if (!name && !email) return;
      const stageRaw = pickString(r, ['stage', 'Pipeline Stage Code', 'pipelineStage'], 'lead').toLowerCase() as SalesPipelineStage;
      const validStages: SalesPipelineStage[] = ['lead', 'discovery', 'proposal', 'negotiation', 'won'];
      const tierRaw = pickString(r, ['tier', 'VIP Tier'], 'VIP');
      const validTiers: CustomerProfile360['tier'][] = ['VIP', 'Patron', 'Enterprise', 'Prospect'];
      const tier = (validTiers.find((t) => t.toLowerCase() === tierRaw.toLowerCase()) || 'VIP') as CustomerProfile360['tier'];
      const importedCust: CustomerProfile360 = {
        id: pickString(r, ['id', 'Customer ID'], `cust-imp-${Date.now().toString(36)}-${idx}`),
        name: name || email,
        email: email || `patron-${idx}@client.luxury`,
        phone: pickString(r, ['phone', 'Phone Number'], '+91 98000 00000'),
        company: pickString(r, ['company', 'Company / Office'], 'Private Family Office'),
        tier,
        lifetimeValue: pickNumber(r, ['lifetimeValue', 'Lifetime Value (INR)'], 0),
        stage: validStages.includes(stageRaw) ? stageRaw : 'lead',
        dealValue: pickNumber(r, ['dealValue', 'Deal Value (INR)'], 1500000),
        expectedCloseDate: pickString(r, ['expectedCloseDate', 'Expected Close Date'], '2026-12-30'),
        preferredCurrency: 'INR',
        leadScore: pickNumber(r, ['leadScore', 'Engagement Score (0-100)'], 80),
        acquisitionSource: pickString(r, ['acquisitionSource', 'Acquisition Source'], 'CSV/JSON Import'),
        address: pickString(r, ['address'], 'Mumbai BKC Flagship / Global'),
        tags: pickList(r, ['tags', 'Tags']),
        assignedStaff: pickString(r, ['assignedStaff', 'Assigned Curator / Staff'], 'Elena Moreau (Lead Curator)'),
        notes: pickString(r, ['notes', 'Notes / Mandate Brief'], 'Imported CRM patron record.'),
        lastContact: pickString(r, ['lastContact', 'Last Contact'], 'Imported just now'),
        deals: [],
        timeline: [
          {
            id: `evt-imp-${Date.now()}-${idx}`,
            type: 'inquiry',
            title: 'Imported Patron Profile',
            detail: 'Record ingested via CRM Data Portability.',
            timestamp: 'Just now',
            actor: 'Admin Import',
          },
        ],
      };
      onUpdateCustomer(importedCust);
      importedCount++;
    });
    setActionNotice(
      importedCount > 0
        ? `Imported ${importedCount} CRM patron profile(s) into pipeline.`
        : 'No valid patron records found (requires name or email).'
    );
    setTimeout(() => setActionNotice(null), 5000);
  };

  const handleImportLeads = (rows: Record<string, any>[]) => {
    const parsed: LeadSubmission[] = rows
      .map((r, idx) => {
        const name = pickString(r, ['name', 'Contact Name', 'contactName']);
        const email = pickString(r, ['email', 'Email Address', 'emailAddress']);
        if (!name && !email) return null;
        const stRaw = pickString(r, ['status', 'Status'], 'new').toLowerCase();
        const status: 'new' | 'contacted' | 'closed' =
          stRaw === 'contacted' ? 'contacted' : stRaw === 'closed' ? 'closed' : 'new';
        return {
          id: pickString(r, ['id', 'Lead ID'], `lead-imp-${Date.now().toString(36)}-${idx}`),
          name: name || email,
          email: email || `lead-${idx}@client.in`,
          company: pickString(r, ['company', 'Company / Office'], 'Private Office'),
          interest: pickString(r, ['interest', 'Interest Category'], 'Haute Horlogerie Allocation'),
          budget: pickString(r, ['budget', 'Declared Budget'], '₹25,00,000'),
          message: pickString(r, ['message', 'Client Inquiry Message'], 'Imported inquiry record.'),
          templateId: pickString(r, ['templateId'], 'luxury_retail'),
          submittedAt: pickString(r, ['submittedAt', 'Submission Timestamp'], new Date().toISOString().slice(0, 10)),
          status,
        } as LeadSubmission;
      })
      .filter((l): l is LeadSubmission => l !== null);

    if (parsed.length === 0) {
      setActionNotice('No valid lead rows found in file.');
      setTimeout(() => setActionNotice(null), 4000);
      return;
    }
    setLocalLeads((prev) => [...parsed, ...(prev.length > 0 ? prev : leads)]);
    setActionNotice(`Imported ${parsed.length} inbound lead(s) into AI Lead Queue.`);
    setTimeout(() => setActionNotice(null), 5000);
  };

  const handleBulkLeadStatusChange = (newStatus: 'new' | 'contacted' | 'closed') => {
    if (selectedLeadIds.length === 0) return;
    setLocalLeads((prev) => {
      const base = prev.length > 0 ? prev : leads;
      return base.map((l) => (selectedLeadIds.includes(l.id) ? { ...l, status: newStatus } : l));
    });
    if (onUpdateLeadStatus) {
      selectedLeadIds.forEach((id) => onUpdateLeadStatus(id, newStatus));
    }
    setActionNotice(`Updated ${selectedLeadIds.length} lead(s) to "${newStatus}".`);
    setSelectedLeadIds([]);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleBulkConvertSelectedLeads = () => {
    if (selectedLeadIds.length === 0) return;
    const targets = activeLeadsList.filter((l) => selectedLeadIds.includes(l.id) && l.status !== 'closed');
    targets.forEach((l) => handleConvertLeadToPatron(l));
    setSelectedLeadIds([]);
    setActionNotice(`Converted ${targets.length} selected inbound lead(s) into VIP Patrons.`);
    setTimeout(() => setActionNotice(null), 5000);
  };

  const handleBulkDeleteSelectedLeads = () => {
    if (selectedLeadIds.length === 0) return;
    const count = selectedLeadIds.length;
    setLocalLeads((prev) => {
      const base = prev.length > 0 ? prev : leads;
      return base.filter((l) => !selectedLeadIds.includes(l.id));
    });
    setSelectedLeadIds([]);
    setActionNotice(`Removed ${count} inbound lead(s) from queue.`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Export Customer List with Engagement Scores and Pipeline Stages to CSV
  const handleExportCsv = (onlySelected: boolean = false) => {
    const listToExport =
      onlySelected && selectedCustomerIds.length > 0
        ? filteredCustomers.filter((c) => selectedCustomerIds.includes(c.id))
        : filteredCustomers.length > 0
        ? filteredCustomers
        : customers;

    if (listToExport.length === 0) {
      setActionNotice('No customer records available to export.');
      setTimeout(() => setActionNotice(null), 4000);
      return;
    }

    const headers = [
      'Customer ID',
      'Full Name',
      'Company / Office',
      'Email Address',
      'Phone Number',
      'Current Pipeline Stage',
      'Pipeline Stage Code',
      'Engagement Score (0-100)',
      'AI Lead Score (0-100)',
      'AI Priority Rating',
      'VIP Tier',
      'Loyalty Tier',
      'Loyalty Points',
      'Deal Value (INR)',
      'Lifetime Value (INR)',
      'Win Probability (%)',
      'Expected Close Date',
      'Client Sentiment Score',
      'Client Sentiment Category',
      'Assigned Curator / Staff',
      'Total Interactions Count',
      'Last Contact',
      'Acquisition Source',
      'Tags',
      'Notes / Mandate Brief',
    ];

    const escapeCsv = (val: unknown): string => {
      if (val === undefined || val === null) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const stageLabels: Record<SalesPipelineStage, string> = {
      lead: 'Prospect (Inbound Inquiries & Initial Interest)',
      discovery: 'Qualified (Bilateral Discovery & NDA Review)',
      proposal: 'Proposal (Bespoke Allocation Dossier)',
      negotiation: 'Negotiation (Deed & Legal Escrow Covenants)',
      won: 'Won (Mandate Settled & Acquired)',
    };

    const rows = listToExport.map((cust) => {
      const leadScoreBreakdown = calculateLeadScore(cust);
      const engagementScore = cust.leadScore ?? leadScoreBreakdown.totalScore;
      const aiLeadResult = evaluateLeadPriority({
        budget: cust.budget,
        dealValue: cust.dealValue,
        industry: cust.industry || (cust.tags && cust.tags[0]),
        message: cust.notes,
        company: cust.company,
        tier: cust.tier,
        name: cust.name,
      });
      const loyalty = calculateLoyaltyTier(cust);
      const activeDeal = cust.deals && cust.deals.length > 0 ? cust.deals[0] : null;
      const winProb = activeDeal
        ? `${activeDeal.probability}%`
        : `${engagementScore >= 80 ? 85 : engagementScore >= 60 ? 65 : 40}%`;

      return [
        escapeCsv(cust.id),
        escapeCsv(cust.name),
        escapeCsv(cust.company),
        escapeCsv(cust.email),
        escapeCsv(cust.phone),
        escapeCsv(stageLabels[cust.stage] || cust.stage),
        escapeCsv(cust.stage),
        escapeCsv(engagementScore),
        escapeCsv(aiLeadResult.score),
        escapeCsv(aiLeadResult.priority),
        escapeCsv(cust.tier),
        escapeCsv(loyalty.tier),
        escapeCsv(loyalty.points),
        escapeCsv(cust.dealValue || 0),
        escapeCsv(cust.lifetimeValue || 0),
        escapeCsv(winProb),
        escapeCsv(cust.expectedCloseDate || 'Rolling Mandate'),
        escapeCsv(cust.clientSentiment?.score ? `${cust.clientSentiment.score}/100` : 'N/A'),
        escapeCsv(cust.clientSentiment?.category || 'N/A'),
        escapeCsv(cust.assignedStaff || 'Unassigned'),
        escapeCsv(cust.timeline ? cust.timeline.length : 0),
        escapeCsv(cust.lastContact || 'Recent'),
        escapeCsv(cust.acquisitionSource || 'Private Allocation'),
        escapeCsv(cust.tags ? cust.tags.join('; ') : ''),
        escapeCsv(cust.notes || ''),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `succezo-crm-customers-${onlySelected ? 'selected-' : ''}${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setActionNotice(
      `Downloaded CRM Customer CSV (${listToExport.length} patrons) with engagement scores & pipeline stages to ${link.download}`
    );
    setTimeout(() => setActionNotice(null), 5000);
  };

  // Export Inbound Leads Queue to CSV
  const handleExportLeadsCsv = () => {
    const listToExport = filteredLeads.length > 0 ? filteredLeads : activeLeadsList;
    if (listToExport.length === 0) {
      setActionNotice('No lead inquiry records available to export.');
      setTimeout(() => setActionNotice(null), 4000);
      return;
    }

    const headers = [
      'Lead ID',
      'Submission Timestamp',
      'Contact Name',
      'Email Address',
      'Company / Office',
      'Interest Category',
      'Declared Budget',
      'AI Priority Rating',
      'AI Lead Score (0-100)',
      'Budget Hurdle Ratio',
      'Sales Recommendation',
      'Current Pipeline Stage',
      'Status',
      'Client Inquiry Message',
    ];

    const escapeCsv = (val: unknown): string => {
      if (val === undefined || val === null) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = listToExport.map((lead) => {
      const aiLead = evaluateLeadPriority({
        budget: lead.budget,
        industry: lead.templateId,
        templateId: lead.templateId,
        message: lead.message,
        company: lead.company,
        name: lead.name,
      });

      return [
        escapeCsv(lead.id),
        escapeCsv(lead.submittedAt),
        escapeCsv(lead.name),
        escapeCsv(lead.email),
        escapeCsv(lead.company || 'Private Individual'),
        escapeCsv(lead.interest || 'Luxury Mandate'),
        escapeCsv(lead.budget || 'Undisclosed'),
        escapeCsv(aiLead.priority),
        escapeCsv(aiLead.score),
        escapeCsv(`${aiLead.budgetRatio}x`),
        escapeCsv(aiLead.salesRecommendation),
        escapeCsv('lead (Prospect - Inbound Inquiry Queue)'),
        escapeCsv(lead.status || 'new'),
        escapeCsv(lead.message || ''),
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `succezo-inbound-leads-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setActionNotice(
      `Downloaded Inbound Leads CSV (${listToExport.length} inquiries) with AI priority scores to ${link.download}`
    );
    setTimeout(() => setActionNotice(null), 5000);
  };

  const handleConvertLeadToPatron = (lead: LeadSubmission) => {
    let estimatedValue = 1500000;
    if (lead.budget) {
      const num = parseInt(lead.budget.replace(/[^0-9]/g, ''), 10);
      if (!isNaN(num) && num > 0) {
        estimatedValue = num < 10000 ? num * 85000 : num;
      }
    }

    const newCustomer: CustomerProfile360 = {
      id: `cust-lead-${lead.id}-${Date.now()}`,
      name: lead.name,
      email: lead.email,
      phone: '+91 98000 00000',
      company: lead.company || 'Private Office',
      tier: 'VIP',
      lifetimeValue: 0,
      stage: 'discovery',
      dealValue: estimatedValue,
      expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      preferredCurrency: 'INR',
      leadScore: 85,
      acquisitionSource: 'Inbound Mandate Portal',
      address: 'Mumbai BKC Flagship / Global',
      tags: [lead.templateId || 'General Luxury', 'Converted Inbound Lead'],
      assignedStaff: 'Elena Moreau (Lead Curator)',
      notes: `Inbound Message: "${lead.message}" | Stated Budget: ${lead.budget}`,
      lastContact: 'Just now',
      deals: [
        {
          id: `deal-${Date.now()}`,
          title: lead.interest || 'Bespoke Sovereign Mandate Allocation',
          value: estimatedValue,
          probability: 40,
          stage: 'discovery',
          expectedClose: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
        },
      ],
      timeline: [
        {
          id: `t-${Date.now()}`,
          type: 'inquiry',
          title: 'Inbound Inquiry Converted to 360° VIP Patron',
          detail: `Mandate: "${lead.interest}" with budget ${lead.budget}. Automatically routed to Discovery pipeline.`,
          timestamp: 'Just now',
          actor: 'System Admin',
        },
      ],
    };

    onUpdateCustomer(newCustomer);
    setLocalLeads((prev) =>
      prev.map((l) => (l.id === lead.id ? { ...l, status: 'closed' } : l))
    );
    if (onUpdateLeadStatus) {
      onUpdateLeadStatus(lead.id, 'closed');
    }
    setActionNotice(`Inbound inquiry from "${lead.name}" converted into VIP Patron (₹${estimatedValue.toLocaleString()}) and added to Discovery pipeline.`);
  };

  const handleCreateNewPatron = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatronName.trim() || !newPatronEmail.trim()) return;

    const newCust: CustomerProfile360 = {
      id: `cust-${Date.now()}`,
      name: newPatronName.trim(),
      email: newPatronEmail.trim(),
      phone: newPatronPhone.trim() || '+91 98000 00000',
      company: newPatronCompany.trim() || 'Private Sovereign Office',
      tier: newPatronTier,
      lifetimeValue: 0,
      stage: newPatronStage,
      dealValue: Number(newPatronDealValue) || 1500000,
      expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      preferredCurrency: 'INR',
      leadScore: 88,
      acquisitionSource: 'Direct Sovereign Onboarding',
      address: 'Mumbai BKC Flagship / Global',
      tags: ['Bespoke Patron', 'Direct Onboard'],
      assignedStaff: newPatronStaff,
      notes: newPatronNotes.trim() || 'High-affinity client onboarded to 360° CRM.',
      lastContact: 'Just now',
      sectorCustomFields: getDefaultSectorCustomFieldsMap(sectorCustomization.packId),
      deals: [
        {
          id: `deal-${Date.now()}`,
          title: newPatronInterest || 'Private Mandate Allocation',
          value: Number(newPatronDealValue) || 1500000,
          probability:
            newPatronStage === 'won'
              ? 100
              : newPatronStage === 'negotiation'
              ? 80
              : newPatronStage === 'proposal'
              ? 60
              : 35,
          stage: newPatronStage,
          expectedClose: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
        },
      ],
      timeline: [
        {
          id: `t-${Date.now()}`,
          type: 'inquiry',
          title: 'New VIP Patron Account Onboarded',
          detail: `Initial mandate allocated at ₹${(Number(newPatronDealValue) || 1500000).toLocaleString()}`,
          timestamp: 'Just now',
          actor: newPatronStaff,
        },
      ],
    };

    onUpdateCustomer(newCust);
    setIsOnboardingPatron(false);
    setActionNotice(`VIP Patron "${newPatronName}" successfully created and added to pipeline.`);
    setNewPatronName('');
    setNewPatronEmail('');
    setNewPatronCompany('');
    setNewPatronNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Automated Stock Replenishment CRM Notification Banner */}
      {replenishmentAlerts.some((a) => a.status === 'pending') && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-in fade-in">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-rose-100 dark:bg-rose-900/60 rounded-lg text-rose-700 dark:text-rose-300 shrink-0">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </span>
            <div>
              <div className="font-bold text-rose-900 dark:text-rose-200 flex items-center gap-2">
                <span>Inventory Low-Stock Replenishment Notification</span>
                <span className="text-[10px] font-mono bg-rose-200 dark:bg-rose-900/80 text-rose-900 dark:text-rose-100 px-1.5 py-0.5 rounded">
                  {replenishmentAlerts.filter((a) => a.status === 'pending').length} Actions Required
                </span>
              </div>
              <p className="text-[11px] text-rose-700 dark:text-neutral-400 mt-0.5">
                {replenishmentAlerts.find((a) => a.status === 'pending')?.productName} at{' '}
                {replenishmentAlerts.find((a) => a.status === 'pending')?.locationName} has reached 0 units. Automated replenishment PO suggested.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setReplenishmentAlerts((prev) =>
                  prev.map((a) => (a.status === 'pending' ? { ...a, status: 'po_generated' as const } : a))
                );
                setReplenishmentNotice('Automated Purchase Order dispatched to certified supplier from CRM!');
                setTimeout(() => setReplenishmentNotice(null), 5000);
              }}
              className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded cursor-pointer transition-colors whitespace-nowrap shadow-sm"
            >
              Approve Automated PO Dispatch
            </button>
          </div>
        </div>
      )}

      {replenishmentNotice && (
        <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{replenishmentNotice}</span>
        </div>
      )}

      {actionNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-500/50 rounded-lg text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-medium">{actionNotice}</span>
          </div>
          <button
            onClick={() => setActionNotice(null)}
            className="text-emerald-600 dark:text-emerald-400 hover:text-neutral-950 dark:hover:text-white p-1 rounded transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Active Sector CRM Terminology Strip */}
      <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="space-y-0.5">
          <div className="font-mono uppercase tracking-wider text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
            {sectorCustomization.shortLabel} · {crmSector.partyPlural} &amp; {crmSector.dealNoun} Pipeline
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Stages tailored for {sectorCustomization.packName}: {STAGES.map((s) => s.label).join(' → ')}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {crmSector.quickTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSearchQuery((prev) => (prev === tag ? '' : tag))}
              className={`px-2 py-1 rounded border text-[10px] font-mono cursor-pointer whitespace-nowrap shrink-0 ${
                searchQuery === tag
                  ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 border-neutral-900'
                  : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Top Pipeline KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <div className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Active {crmSector.dealNoun} Pipeline</div>
          <div className="text-xl font-bold text-neutral-950 dark:text-neutral-100 font-mono mt-1">
            ₹{totalPipelineValue.toLocaleString()}
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">Across {customers.length} {crmSector.partyPlural}</div>
        </div>

        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <div className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">{STAGES[4]?.label || 'Won'} ({crmSector.dealNoun})</div>
          <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 font-mono mt-1">
            ₹{totalWonValue.toLocaleString()}
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
            {customers.filter((c) => c.stage === 'won').length} Settled {crmSector.partyPlural}
          </div>
        </div>

        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <div className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Avg Lead Quality Score</div>
          <div className="text-xl font-bold text-amber-700 dark:text-amber-400 font-mono mt-1">
            {Math.round(customers.reduce((s, c) => s + (c.leadScore || 75), 0) / customers.length)}/100
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">High Conversion Affinity</div>
        </div>

        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
          <div className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Average Deal Size</div>
          <div className="text-xl font-bold text-neutral-950 dark:text-neutral-100 font-mono mt-1">
            ₹{Math.round(totalPipelineValue / (customers.length || 1)).toLocaleString()}
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">Weighted Average Mandate</div>
        </div>
      </div>

      {/* Revenue Projection Dashboard Widget */}
      {showRevenueProjection && (
        <div className="p-4 sm:p-5 bg-neutral-50 dark:bg-neutral-900/90 border border-amber-300 dark:border-amber-500/30 rounded-xl space-y-4 animate-in fade-in shadow-sm dark:shadow-lg">
          {/* Widget Header & Scenario Toggles */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h4 className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
                  Revenue Projection & Pipeline Realization Engine
                </h4>
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                Calculates probability-weighted expected cashflow across active mandates using stage maturation weights.
              </p>
            </div>

            {/* Scenario Buttons */}
            <div className="flex items-center gap-1 bg-white dark:bg-neutral-950 p-1 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-mono">
              {(
                [
                  { id: 'baseline', label: 'Baseline (35-80%)' },
                  { id: 'conservative', label: 'Conservative (-15%)' },
                  { id: 'aggressive', label: 'Aggressive (+15%)' },
                  { id: 'custom', label: 'Custom Sliders' },
                ] as const
              ).map((sc) => (
                <button
                  key={sc.id}
                  onClick={() => setProjectionScenario(sc.id)}
                  className={`px-2.5 py-1 rounded transition-colors cursor-pointer text-[11px] whitespace-nowrap ${
                    projectionScenario === sc.id
                      ? 'bg-amber-400 text-neutral-950 font-bold'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Key Metric Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Gross Unweighted Pipeline</span>
              <div className="text-lg font-bold font-mono text-neutral-950 dark:text-neutral-200 mt-1">
                ₹{totalPipelineValue.toLocaleString()}
              </div>
              <span className="text-[10px] text-neutral-500">100% nominal value across all stages</span>
            </div>

            <div className="p-3 bg-amber-50/70 dark:bg-neutral-950/80 border border-amber-300 dark:border-amber-500/40 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-amber-700 dark:text-amber-400">Probability-Weighted Realization</span>
              <div className="text-lg font-bold font-mono text-amber-800 dark:text-amber-300 mt-1">
                ₹{Math.round(totalWeightedPipeline).toLocaleString()}
              </div>
              <span className="text-[10px] text-amber-700 dark:text-amber-400/80 font-mono">
                {overallRealizationRate}% Realization Ratio ({projectionScenario})
              </span>
            </div>

            <div className="p-3 bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Settled Historical (Won)</span>
              <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                ₹{totalWonValue.toLocaleString()}
              </div>
              <span className="text-[10px] text-neutral-500">Already confirmed & banked</span>
            </div>
          </div>

          {/* Stage Conversion Weighting Breakdown */}
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
              <span>Stage-by-Stage Value & Realization Contribution</span>
              <span>Weighted Contribution / Total Nominal</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              {stageProjections.map((sp) => {
                return (
                  <div key={sp.id} className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-200">{sp.label}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-50 dark:bg-neutral-900 border border-amber-300 dark:border-neutral-800 text-amber-700 dark:text-amber-400 font-bold">
                        {sp.prob}% prob
                      </span>
                    </div>

                    <div className="text-[11px] font-mono">
                      <div className="text-amber-700 dark:text-amber-300 font-bold">₹{sp.weightedVal.toLocaleString()}</div>
                      <div className="text-[10px] text-neutral-500">Nominal: ₹{sp.unweightedVal.toLocaleString()} ({sp.count})</div>
                    </div>

                    {/* Progress Bar of stage contribution */}
                    <div className="w-full bg-neutral-200 dark:bg-neutral-900 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-500 to-amber-300"
                        style={{ width: `${Math.min(100, sp.prob)}%` }}
                      />
                    </div>

                    {projectionScenario === 'custom' && (
                      <div className="pt-1 border-t border-neutral-200 dark:border-neutral-800/60">
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          value={customStageProbabilities[sp.id]}
                          onChange={(e) =>
                            setCustomStageProbabilities((prev) => ({
                              ...prev,
                              [sp.id]: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-amber-500 dark:accent-amber-400 h-1 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Realization Horizons (30d, 60d, 90d Forecast) */}
          <div className="p-3 bg-white dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
            <span className="text-neutral-600 dark:text-neutral-400 text-[11px] uppercase tracking-wider">
              Closing Horizon Liquidity Forecast:
            </span>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-neutral-500">30-Day Close: </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">₹{horizon30d.toLocaleString()}</span>
              </div>
              <span className="text-neutral-300 dark:text-neutral-700">·</span>
              <div>
                <span className="text-neutral-500">60-Day Pipeline: </span>
                <span className="text-amber-700 dark:text-amber-300 font-bold">₹{horizon60d.toLocaleString()}</span>
              </div>
              <span className="text-neutral-300 dark:text-neutral-700">·</span>
              <div>
                <span className="text-neutral-500">90-Day Pipeline: </span>
                <span className="text-sky-700 dark:text-sky-300 font-bold">₹{horizon90d.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Control Bar: Search, Filters, View Mode Toggle, Bulk Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search */}
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-neutral-500 dark:text-neutral-400" />
            <input
              type="text"
              placeholder="Search patron, company, email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60 transition-colors"
            />
          </div>

          {/* Tier Filter */}
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-800 dark:text-neutral-300 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
          >
            <option value="all">All VIP Tiers</option>
            <option value="Patron">Patron</option>
            <option value="Enterprise">Enterprise</option>
            <option value="VIP">VIP</option>
            <option value="Prospect">Prospect</option>
          </select>

          {/* Stage Filter */}
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-800 dark:text-neutral-300 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
          >
            <option value="all">All Deal Stages</option>
            {STAGES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          {/* AI Priority Filter (High / Med / Low) */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as any)}
            className="px-2.5 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-800 dark:text-neutral-300 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60 font-mono"
            title="Filter by AI Priority Classification"
          >
            <option value="all">All AI Priorities</option>
            <option value="High">🔥 High Priority (Fast Track)</option>
            <option value="Med">⏱️ Med Priority (24h Discovery)</option>
            <option value="Low">🌱 Low Priority (Drip Nurture)</option>
          </select>

          {/* Revenue Projection Widget Toggle Button */}
          <button
            onClick={() => setShowRevenueProjection(!showRevenueProjection)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
              showRevenueProjection
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/50 text-amber-800 dark:text-amber-300'
                : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
            title="Toggle Revenue Projection Engine"
          >
            <BarChart3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Revenue Projection</span>
            {showRevenueProjection ? <ChevronUp className="w-3 h-3 ml-0.5" /> : <ChevronDown className="w-3 h-3 ml-0.5" />}
          </button>

          {/* Onboard Patron Button */}
          <button
            onClick={() => setIsOnboardingPatron(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors shadow-sm whitespace-nowrap shrink-0"
            title="Directly Onboard New VIP Patron or Lead"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Onboard Patron</span>
          </button>

          {/* Bulk Lead CSV Import Button */}
          <button
            type="button"
            data-testid="open-bulk-lead-import-btn"
            onClick={() => setIsBulkLeadImportOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            title="Bulk import client leads via CSV with schema mapping & contact validation"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk Lead Import</span>
          </button>

          {/* Download / Import Portability */}
          <DataPortabilityBar
            entityLabel="patrons"
            onImportRows={handleImportCustomers}
            onExportCsv={() => handleExportCsv(false)}
            onExportJson={() =>
              exportToJson(
                'succezo-crm-customers',
                filteredCustomers.length > 0 ? filteredCustomers : customers
              )
            }
          />
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          <CurrencySwitcher variant="compact" />

          {/* View Mode Toggle: Kanban vs Grid */}
          <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded p-0.5 shrink-0">
          <button
            onClick={() => setViewMode('kanban')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              viewMode === 'kanban'
                ? 'bg-white dark:bg-neutral-800 text-amber-700 dark:text-amber-300 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            <span>Kanban Board</span>
          </button>
          <button
            onClick={() => setViewMode('grid')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-white dark:bg-neutral-800 text-amber-700 dark:text-amber-300 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            <span>Enterprise Grid</span>
          </button>
          <button
            onClick={() => setViewMode('geofencing')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              viewMode === 'geofencing'
                ? 'bg-white dark:bg-neutral-800 text-amber-700 dark:text-amber-300 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
            title="Real-Time Luxury Retail & Salon Geofencing Radar"
          >
            <Radio className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-pulse" />
            <span>VIP Geofence Radar</span>
          </button>
          <button
            onClick={() => setViewMode('insights')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'insights'
                ? 'bg-white dark:bg-neutral-800 text-amber-700 dark:text-amber-300 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
            title="Executive Insights: Sales Velocity, NPS & LTV Trends"
          >
            <BarChart3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Executive Insights</span>
          </button>
          <button
            type="button"
            data-testid="crm-view-vcard-automation-btn"
            onClick={() => setViewMode('vcard_automation')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'vcard_automation'
                ? 'bg-white dark:bg-neutral-800 text-amber-700 dark:text-amber-300 shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
            }`}
            title="VCard Workflow Automation Rules & CustomerTimelineEvent Triggers"
          >
            <Contact2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>VCard Automation</span>
          </button>
        </div>
      </div>
    </div>

      {/* Bulk Action Strip (Visible if any rows selected in Grid view) */}
      {viewMode === 'grid' && selectedCustomerIds.length > 0 && (
        <div className="px-4 py-2.5 bg-amber-50/60 dark:bg-neutral-900 border border-amber-300 dark:border-amber-500/30 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-neutral-800 dark:text-neutral-300">
            <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="font-semibold">{selectedCustomerIds.length} patrons selected</span>
            <button
              onClick={() => setSelectedCustomerIds([])}
              className="text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer underline"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => handleExportCsv(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-100 dark:bg-amber-400/10 hover:bg-amber-200 dark:hover:bg-amber-400/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 rounded text-xs transition-colors cursor-pointer"
              title="Download selected customer records as CSV"
            >
              <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={() =>
                exportToJson(
                  'succezo-selected-clients',
                  customers.filter((c) => selectedCustomerIds.includes(c.id))
                )
              }
              className="px-2.5 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded text-xs cursor-pointer"
            >
              Export JSON
            </button>
            <span className="text-neutral-400 dark:text-neutral-500">|</span>
            <button
              onClick={() => handleBulkTierChange('Patron')}
              className="px-2 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded text-xs cursor-pointer"
            >
              Set Patron Tier
            </button>
            <button
              onClick={() => handleBulkTierChange('VIP')}
              className="px-2 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded text-xs cursor-pointer"
            >
              Set VIP Tier
            </button>
            <span className="text-neutral-400 dark:text-neutral-500">|</span>
            <button
              onClick={() => handleBulkStageAdvance('proposal')}
              className="px-2 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded text-xs transition-colors cursor-pointer"
            >
              Stage: Proposal
            </button>
            <button
              onClick={() => handleBulkStageAdvance('negotiation')}
              className="px-2 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded text-xs transition-colors cursor-pointer"
            >
              Stage: Negotiation
            </button>
            <button
              onClick={() => handleBulkStageAdvance('won')}
              className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950 hover:bg-emerald-100 dark:hover:bg-emerald-900 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 rounded text-xs transition-colors cursor-pointer"
            >
              Stage: Won
            </button>
          </div>
        </div>
      )}

      {/* 0A. EXECUTIVE INSIGHTS DASHBOARD WIDGET */}
      {viewMode === 'insights' && (
        <CrmExecutiveInsights customers={customers} />
      )}

      {/* 0B. REAL-TIME GEOFENCING RADAR VIEW */}
      {viewMode === 'geofencing' && (
        <CrmGeofencingRadar
          customers={customers}
          onAddTimelineEvent={onAddTimelineEvent}
          onOpenCustomerDossier={handleOpenDossier}
        />
      )}

      {/* 0C. VCARD WORKFLOW AUTOMATION PANEL */}
      {viewMode === 'vcard_automation' && (
        <VCardWorkflowAutomationPanel
          tenantId={tenantId}
          accentColor={accentColor}
          contrastTextOnAccent="#ffffff"
          rules={vcardWorkflowRules}
          logs={vcardWorkflowLogs}
          staffCards={staffVCardsForAutomation}
          customers={customers}
          standard={vcardStandard}
          presets={vcardPresets}
          onUpdatePresets={(next) => {
            setVcardPresets(next);
            saveVCardNamedPresets(tenantId, next);
          }}
          onStandardSaved={(next) => {
            setVcardStandard(next);
            saveWorkspaceVCardStandard(tenantId, next);
            setActionNotice('Updated live workspace VCard standard across automated CRM dispatches.');
            setTimeout(() => setActionNotice(null), 4000);
          }}
          onCreateRule={(draftRule) => {
            const created: VCardWorkflowRule = {
              id: `vc-wf-${Date.now().toString(36)}`,
              tenantId,
              triggerCount: 0,
              ...draftRule,
            };
            const nextRules = [created, ...vcardWorkflowRules];
            setVCardWorkflowRules(nextRules);
            saveVCardWorkflowRules(tenantId, nextRules);
            setActionNotice(`Added VCard Workflow Rule: "${created.name}".`);
            setTimeout(() => setActionNotice(null), 4000);
          }}
          onToggleRule={(ruleId) => {
            const nextRules = vcardWorkflowRules.map((r) =>
              r.id === ruleId ? { ...r, enabled: !r.enabled } : r
            );
            setVCardWorkflowRules(nextRules);
            saveVCardWorkflowRules(tenantId, nextRules);
          }}
          onDeleteRule={(ruleId) => {
            const nextRules = vcardWorkflowRules.filter((r) => r.id !== ruleId);
            setVCardWorkflowRules(nextRules);
            saveVCardWorkflowRules(tenantId, nextRules);
          }}
          onTestRuleOnCustomer={(customerId, stage, statusLabel) => {
            handleStageUpdateWithVCardAutomation(customerId, stage, statusLabel);
          }}
        />
      )}

      {/* 1. KANBAN PIPELINE VIEW (DRAG AND DROP ENABLED) */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5 overflow-x-auto pb-4">
          {STAGES.map((stage, stageIdx) => {
            const stageCustomers = filteredCustomers.filter((c) => c.stage === stage.id);
            const stageTotal = stageCustomers.reduce((s, c) => s + (c.dealValue || 0), 0);
            const isColumnHovered = dragOverStage === stage.id;

            return (
              <div
                key={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverStage !== stage.id) setDragOverStage(stage.id);
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                  setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const customerId = e.dataTransfer.getData('text/plain') || draggingCustomerId;
                  if (customerId) {
                    handleStageUpdateWithVCardAutomation(customerId, stage.id, stage.label);
                    onAddTimelineEvent(customerId, {
                      id: `evt-${Date.now()}`,
                      type: 'inquiry',
                      title: `Stage Updated: ${stage.label}`,
                      detail: `Patron moved to ${stage.label} via interactive Kanban drag-and-drop.`,
                      timestamp: 'Just now',
                      actor: 'Sales Director',
                    });
                  }
                  setDraggingCustomerId(null);
                  setDragOverStage(null);
                }}
                className={`flex flex-col rounded-lg p-3 min-w-[240px] transition-all duration-150 ${
                  isColumnHovered
                    ? 'bg-amber-50 dark:bg-amber-950/20 border-2 border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/30'
                    : 'bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800'
                }`}
              >
                {/* Stage Header */}
                <div className="pb-2.5 mb-2.5 border-b border-neutral-200 dark:border-neutral-800">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">{stage.label}</span>
                      {isColumnHovered && (
                        <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 font-bold animate-pulse">
                          Drop here
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                      {stageCustomers.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-amber-700 dark:text-amber-400/90 mt-1">
                    <span>₹{stageTotal.toLocaleString()}</span>
                    <span className="text-neutral-500 dark:text-neutral-400 text-[10px]">{stage.desc}</span>
                  </div>
                </div>

                {/* Stage Cards List */}
                <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[520px]">
                  {stageCustomers.length === 0 ? (
                    <div
                      className={`p-6 text-center text-xs border border-dashed rounded transition-colors ${
                        isColumnHovered
                          ? 'border-amber-500 dark:border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                          : 'border-neutral-300 dark:border-neutral-800/80 text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {isColumnHovered ? 'Release to drop patron here' : 'Drop patrons here or add deals'}
                    </div>
                  ) : (
                    stageCustomers.map((cust) => {
                      const isDragging = draggingCustomerId === cust.id;
                      const score = calculateLeadScore(cust);
                      return (
                        <div
                          key={cust.id}
                          draggable={true}
                          onDragStart={(e) => {
                            setDraggingCustomerId(cust.id);
                            e.dataTransfer.setData('text/plain', cust.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggingCustomerId(null);
                            setDragOverStage(null);
                          }}
                          onClick={() => handleOpenDossier(cust)}
                          className={`p-3 border rounded-md transition-all group shadow-sm select-none ${
                            isDragging
                              ? 'opacity-40 border-amber-500 dark:border-amber-400 border-dashed bg-neutral-100 dark:bg-neutral-900/50 cursor-grabbing'
                              : 'bg-white dark:bg-neutral-900/90 hover:bg-neutral-50 dark:hover:bg-neutral-800/80 border-neutral-200 dark:border-neutral-800 hover:border-amber-500 dark:hover:border-amber-400/50 cursor-grab active:cursor-grabbing'
                          }`}
                        >
                          {/* Drag Handle & Patron Name */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <GripVertical className="w-3.5 h-3.5 text-neutral-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 shrink-0 cursor-grab" />
                              <h5 className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 group-hover:text-amber-700 dark:group-hover:text-amber-300 transition-colors truncate">
                                {cust.name}
                              </h5>
                            </div>
                            <div className="flex items-center gap-1 shrink-0 ml-1">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenDossier(cust, 'forecast');
                                }}
                                className="p-1 text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-neutral-800 rounded transition-colors cursor-pointer"
                                title="Inspect AI Conversion Probability & Stage Recommendation"
                              >
                                <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                              </button>
                              {score.totalScore >= 75 && (
                                <span title="High Conversion Intent">
                                  <Flame className="w-3 h-3 text-amber-500 dark:text-amber-400 animate-pulse" />
                                </span>
                              )}
                              <span className={`text-[10px] font-mono font-bold ${score.gradeColor}`}>
                                {score.totalScore} pts
                              </span>
                            </div>
                          </div>

                        {/* Company & Tier */}
                        <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5 truncate">
                          {cust.company}
                        </div>

                        {/* Automated Lead Score Visual Gauge & Factors Summary */}
                        <div className="mt-2 p-1.5 bg-neutral-50 dark:bg-neutral-950/80 rounded border border-neutral-200 dark:border-neutral-800/80 space-y-1">
                          <div className="flex items-center justify-between text-[9px] font-mono">
                            <span className="text-neutral-600 dark:text-neutral-400">{score.grade} Grade</span>
                            <span className="text-neutral-500 dark:text-neutral-400">
                              Act: +{score.interactionPoints} · Deal: +{score.orderHistoryPoints} · Tag: +{score.interestTagPoints}
                            </span>
                          </div>
                          <div className="w-full bg-neutral-200 dark:bg-neutral-900 h-1 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                score.totalScore >= 80
                                  ? 'bg-emerald-500 dark:bg-emerald-400'
                                  : score.totalScore >= 60
                                  ? 'bg-amber-500 dark:bg-amber-400'
                                  : 'bg-neutral-500'
                              }`}
                              style={{ width: `${score.totalScore}%` }}
                            />
                          </div>
                        </div>

                        {/* Zero-Pill Metadata Line & Loyalty Tier Insignia */}
                        <div className="text-[10px] text-neutral-600 dark:text-neutral-400 mt-2 flex items-center justify-between font-mono">
                          <div className="flex items-center gap-1.5">
                            <span className="text-amber-700 dark:text-amber-400/90 font-medium">{cust.tier}</span>
                            <span>·</span>
                            <span className="text-neutral-800 dark:text-neutral-300 font-bold">
                              ₹{(cust.dealValue || 0).toLocaleString()}
                            </span>
                          </div>
                          {(() => {
                            const loyalty = calculateLoyaltyTier(cust);
                            return (
                              <span className={`inline-flex items-center gap-1 font-semibold ${loyalty.color}`}>
                                <Crown className="w-3 h-3 shrink-0" />
                                {loyalty.tier}
                              </span>
                            );
                          })()}
                        </div>

                        {/* Primary Deal Title */}
                        {cust.deals && cust.deals.length > 0 && (
                          <div className="text-[11px] text-neutral-700 dark:text-neutral-300 mt-2 pt-2 border-t border-neutral-200 dark:border-neutral-800 truncate">
                            {cust.deals[0].title}
                          </div>
                        )}

                        {/* Client Sentiment Score Indicator */}
                        {cust.clientSentiment && (
                          <div className="mt-2 pt-1.5 border-t border-neutral-200 dark:border-neutral-800/60 flex items-center justify-between text-[10px] font-mono">
                            <span className="flex items-center gap-1 text-neutral-600 dark:text-neutral-400">
                              <HeartHandshake className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                              <span>Sentiment:</span>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 font-bold ${
                                cust.clientSentiment.score >= 90
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : cust.clientSentiment.score >= 75
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-sky-700 dark:text-sky-400'
                              }`}
                            >
                              <span>{cust.clientSentiment.score}/100</span>
                              <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800">
                                {cust.clientSentiment.category}
                              </span>
                            </span>
                          </div>
                        )}

                        {/* Stage Mover Buttons */}
                        <div
                          className="mt-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800/60 flex items-center justify-between text-[11px]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate max-w-[120px]">
                            {cust.lastContact}
                          </span>

                          <div className="flex items-center gap-1">
                            {stageIdx > 0 && (
                              <button
                                onClick={() =>
                                  handleStageUpdateWithVCardAutomation(
                                    cust.id,
                                    STAGES[stageIdx - 1].id,
                                    STAGES[stageIdx - 1].label
                                  )
                                }
                                title="Move back one stage"
                                className="p-1 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-800 rounded cursor-pointer transition-colors"
                              >
                                <ChevronLeft className="w-3 h-3" />
                              </button>
                            )}
                            {stageIdx < STAGES.length - 1 && (
                              <button
                                onClick={() =>
                                  handleStageUpdateWithVCardAutomation(
                                    cust.id,
                                    STAGES[stageIdx + 1].id,
                                    STAGES[stageIdx + 1].label
                                  )
                                }
                                title="Advance to next stage"
                                className="flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium text-amber-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors"
                              >
                                <span>Advance</span>
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. ENTERPRISE TABULAR GRID VIEW */}
      {viewMode === 'grid' && (
        <div className="space-y-3">
          {/* Sub-Tabs: Patrons Accounts vs Inbound Web Leads */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCrmTableSubTab('patrons')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  crmTableSubTab === 'patrons'
                    ? 'bg-amber-50 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-400/30 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Patron Accounts</span>
                <span className="font-mono text-[10px] bg-neutral-200 dark:bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-700 dark:text-neutral-400">
                  {filteredCustomers.length}
                </span>
              </button>
              <button
                onClick={() => setCrmTableSubTab('leads')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  crmTableSubTab === 'leads'
                    ? 'bg-amber-50 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-400/30 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Inbound Inquiries & AI Lead Queue</span>
                <span className="font-mono text-[10px] bg-neutral-200 dark:bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-700 dark:text-neutral-400">
                  {filteredLeads.length}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 hidden lg:flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse"></span>
                <span>AI Lead Scoring: Budget vs. Industry Hurdle Benchmark</span>
              </div>
              {crmTableSubTab === 'patrons' ? (
                <DataPortabilityBar
                  entityLabel="patrons"
                  onImportRows={handleImportCustomers}
                  onExportCsv={() => handleExportCsv(false)}
                  onExportJson={() =>
                    exportToJson(
                      'succezo-crm-customers',
                      filteredCustomers.length > 0 ? filteredCustomers : customers
                    )
                  }
                />
              ) : (
                <DataPortabilityBar
                  entityLabel="leads"
                  onImportRows={handleImportLeads}
                  onExportCsv={handleExportLeadsCsv}
                  onExportJson={() =>
                    exportToJson(
                      'succezo-inbound-leads',
                      filteredLeads.length > 0 ? filteredLeads : activeLeadsList
                    )
                  }
                />
              )}
            </div>
          </div>

          {/* TAB A: PATRON ACCOUNTS TABLE */}
          {crmTableSubTab === 'patrons' && (
            <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-x-auto bg-white dark:bg-neutral-900/40">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950/80 text-[11px] text-neutral-600 dark:text-neutral-400 uppercase font-mono tracking-wider">
                    <th className="py-2.5 px-3 w-8">
                      <button
                        onClick={handleToggleSelectAll}
                        className="text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer"
                      >
                        {selectedCustomerIds.length === filteredCustomers.length &&
                        filteredCustomers.length > 0 ? (
                          <CheckSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <Square className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">Patron Name</th>
                    <th className="py-2.5 px-3">Company / Office</th>
                    <th className="py-2.5 px-3">VIP Tier</th>
                    <th className="py-2.5 px-3">AI Priority & Lead Score</th>
                    <th className="py-2.5 px-3 text-right">Deal Value</th>
                    <th className="py-2.5 px-3">Pipeline Stage</th>
                    <th className="py-2.5 px-3">Assigned Curator</th>
                    <th className="py-2.5 px-3">Last Activity</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/60 font-sans">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                        No matching patrons found for current search/priority filters.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((cust) => {
                      const isSelected = selectedCustomerIds.includes(cust.id);
                      const aiLeadResult = evaluateLeadPriority({
                        budget: cust.budget,
                        dealValue: cust.dealValue,
                        industry: cust.industry || (cust.tags && cust.tags[0]),
                        message: cust.notes,
                        company: cust.company,
                        tier: cust.tier,
                        name: cust.name,
                      });

                      return (
                        <tr
                          key={cust.id}
                          onClick={() => handleOpenDossier(cust)}
                          className={`hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer ${
                            isSelected ? 'bg-amber-50/70 dark:bg-amber-950/10' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => handleToggleSelectOne(cust.id)}
                              className="text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              ) : (
                                <Square className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-neutral-950 dark:text-neutral-100">
                            {cust.name}
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-normal font-mono">
                              {cust.email}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300">{cust.company}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            <div className="text-neutral-800 dark:text-neutral-300 font-medium">{cust.tier}</div>
                            {(() => {
                              const loyalty = calculateLoyaltyTier(cust);
                              return (
                                <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${loyalty.color} mt-0.5`}>
                                  <Crown className="w-2.5 h-2.5 shrink-0" />
                                  {loyalty.tier} ({loyalty.points.toLocaleString()} pts)
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-2">
                              <div>
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${aiLeadResult.badgeColor.bg} ${aiLeadResult.badgeColor.text} ${aiLeadResult.badgeColor.border}`}
                                >
                                  {aiLeadResult.priority === 'High' && <Flame className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                                  {aiLeadResult.priority === 'Med' && <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                                  {aiLeadResult.priority === 'Low' && <Minus className="w-3 h-3 text-neutral-500 dark:text-neutral-400" />}
                                  <span>{aiLeadResult.priority} Priority</span>
                                </span>
                                <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono mt-0.5 flex items-center gap-1">
                                  <strong className="text-neutral-900 dark:text-neutral-200">{aiLeadResult.score}/100</strong>
                                  <span>·</span>
                                  <span className="text-neutral-500 dark:text-neutral-400">{aiLeadResult.budgetRatio}x Hurdle</span>
                                </div>
                              </div>

                              <button
                                onClick={() => {
                                  setInspectedLeadScore({
                                    leadName: cust.name,
                                    leadCompany: cust.company,
                                    scoreResult: aiLeadResult,
                                    originalLead: cust,
                                  });
                                }}
                                className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded transition-colors cursor-pointer"
                                title="Inspect AI Lead Score Rationale"
                              >
                                <Bot className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-neutral-900 dark:text-neutral-200">
                            ₹{(cust.dealValue || 0).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              value={cust.stage}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                const chosen = STAGES.find((s) => s.id === e.target.value);
                                handleStageUpdateWithVCardAutomation(
                                  cust.id,
                                  e.target.value as SalesPipelineStage,
                                  chosen?.label
                                );
                              }}
                              className="px-2 py-1 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-[11px] text-neutral-900 dark:text-neutral-200 focus:outline-none"
                            >
                              {STAGES.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400 text-[11px] truncate max-w-[140px]">
                            {cust.assignedStaff}
                          </td>
                          <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-400 text-[11px] font-mono">
                            {cust.lastContact}
                          </td>
                          <td className="py-2.5 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleOpenDossier(cust, 'forecast')}
                                className="flex items-center gap-1 px-2 py-1 bg-amber-50 dark:bg-amber-400/15 hover:bg-amber-100 dark:hover:bg-amber-400/25 border border-amber-300 dark:border-amber-400/30 text-amber-800 dark:text-amber-300 rounded text-[10px] font-mono transition-colors cursor-pointer"
                                title="Forecast Conversion & CRM Stage with Gemini AI"
                              >
                                <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                                <span>AI Forecast</span>
                              </button>
                              <button
                                onClick={() => handleOpenDossier(cust)}
                                className="px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded transition-colors cursor-pointer"
                              >
                                View 360
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB B: INBOUND LEADS & INQUIRIES QUEUE */}
          {crmTableSubTab === 'leads' && (
            <div className="space-y-3">
              <BulkActionBar
                selectedCount={selectedLeadIds.length}
                totalCount={filteredLeads.length}
                onSelectAll={() => setSelectedLeadIds(filteredLeads.map((l) => l.id))}
                onClearSelection={() => setSelectedLeadIds([])}
                actions={[
                  { label: 'Convert to Patrons', onClick: handleBulkConvertSelectedLeads, variant: 'primary' },
                  { label: 'Mark Contacted', onClick: () => handleBulkLeadStatusChange('contacted') },
                  { label: 'Mark Closed', onClick: () => handleBulkLeadStatusChange('closed') },
                  {
                    label: 'Export Selected CSV',
                    onClick: () =>
                      exportToCsv(
                        'sest-selected-leads',
                        activeLeadsList.filter((l) => selectedLeadIds.includes(l.id)),
                        [
                          { key: 'id', header: 'id' },
                          { key: 'name', header: 'name' },
                          { key: 'email', header: 'email' },
                          { key: 'company', header: 'company' },
                          { key: 'budget', header: 'budget' },
                          { key: 'interest', header: 'interest' },
                          { key: 'status', header: 'status' },
                          { key: 'message', header: 'message' },
                        ]
                      ),
                  },
                  { label: 'Delete Selected', onClick: handleBulkDeleteSelectedLeads, variant: 'danger' },
                ]}
              />

              <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-x-auto bg-white dark:bg-neutral-900/40">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-950/80 text-[11px] text-neutral-600 dark:text-neutral-400 uppercase font-mono tracking-wider">
                      <th className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={filteredLeads.length > 0 && selectedLeadIds.length === filteredLeads.length}
                          onChange={() =>
                            setSelectedLeadIds(
                              selectedLeadIds.length === filteredLeads.length ? [] : filteredLeads.map((l) => l.id)
                            )
                          }
                          className="accent-amber-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-2.5 px-3">Lead / Contact</th>
                      <th className="py-2.5 px-3">Company / Office</th>
                      <th className="py-2.5 px-3">Declared Budget</th>
                      <th className="py-2.5 px-3">Industry Domain</th>
                      <th className="py-2.5 px-3">AI Priority & Lead Score</th>
                      <th className="py-2.5 px-3">Inquiry Intent</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/60 font-sans">
                    {filteredLeads.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                          No inbound leads match the current search or priority filter.
                        </td>
                      </tr>
                    ) : (
                      filteredLeads.map((lead) => {
                        const aiLeadResult = evaluateLeadPriority({
                          budget: lead.budget,
                          industry: lead.templateId,
                          templateId: lead.templateId,
                          message: lead.message,
                          company: lead.company,
                          name: lead.name,
                        });
                        const isChecked = selectedLeadIds.includes(lead.id);

                        return (
                          <tr key={lead.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors">
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() =>
                                  setSelectedLeadIds((prev) =>
                                    prev.includes(lead.id) ? prev.filter((id) => id !== lead.id) : [...prev, lead.id]
                                  )
                                }
                                className="accent-amber-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-neutral-950 dark:text-neutral-100">{lead.name}</div>
                              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">{lead.email}</div>
                            </td>
                          <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-300 font-medium">
                            {lead.company || 'Private Client'}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-amber-700 dark:text-amber-400">
                            {lead.budget}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            <span className="text-neutral-800 dark:text-neutral-300 font-medium capitalize">
                              {(lead.templateId || 'General Luxury').replace(/_/g, ' ')}
                            </span>
                            <span className="text-[10px] text-neutral-500 block">
                              Hurdle: ₹{(aiLeadResult.benchmarkUSD * 85).toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <div>
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${aiLeadResult.badgeColor.bg} ${aiLeadResult.badgeColor.text} ${aiLeadResult.badgeColor.border}`}
                                >
                                  {aiLeadResult.priority === 'High' && <Flame className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                                  {aiLeadResult.priority === 'Med' && <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                                  {aiLeadResult.priority === 'Low' && <Minus className="w-3 h-3 text-neutral-500 dark:text-neutral-400" />}
                                  <span>{aiLeadResult.priority} Priority</span>
                                </span>
                                <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                                  <strong className="text-neutral-900 dark:text-neutral-200">{aiLeadResult.score}/100</strong> · {aiLeadResult.budgetRatio}x Hurdle
                                </div>
                              </div>

                              <button
                                onClick={() => {
                                  setInspectedLeadScore({
                                    leadName: lead.name,
                                    leadCompany: lead.company,
                                    scoreResult: aiLeadResult,
                                    originalLead: lead,
                                  });
                                }}
                                className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded transition-colors cursor-pointer"
                                title="Inspect AI Lead Score Rationale"
                              >
                                <Bot className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-neutral-700 dark:text-neutral-300 max-w-[200px] truncate" title={lead.message}>
                            <span className="font-semibold text-neutral-900 dark:text-neutral-200">{lead.interest}: </span>
                            {lead.message}
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              value={lead.status || 'new'}
                              onChange={(e) => {
                                const newSt = e.target.value as 'new' | 'contacted' | 'closed';
                                setLocalLeads((prev) =>
                                  prev.map((l) => (l.id === lead.id ? { ...l, status: newSt } : l))
                                );
                                if (onUpdateLeadStatus) onUpdateLeadStatus(lead.id, newSt);
                              }}
                              className="px-2 py-1 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-[11px] font-mono text-neutral-900 dark:text-neutral-200 focus:outline-none"
                            >
                              <option value="new">New Inquiry</option>
                              <option value="contacted">Contacted</option>
                              <option value="closed">Closed / Converted</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleConvertLeadToPatron(lead)}
                                disabled={lead.status === 'closed'}
                                className={`px-2 py-1 rounded text-[10px] font-mono font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                                  lead.status === 'closed'
                                    ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500 cursor-not-allowed'
                                    : 'bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/90 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-600/50'
                                }`}
                                title="Convert Inbound Lead to 360° VIP Patron"
                              >
                                <UserCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>{lead.status === 'closed' ? 'Converted' : 'Convert'}</span>
                              </button>
                              <button
                                onClick={() => {
                                  setInspectedLeadScore({
                                    leadName: lead.name,
                                    leadCompany: lead.company,
                                    scoreResult: aiLeadResult,
                                    originalLead: lead,
                                  });
                                }}
                                className="px-2 py-1 bg-amber-50 dark:bg-amber-400/20 hover:bg-amber-100 dark:hover:bg-amber-400/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-400/40 rounded text-[10px] font-mono font-medium transition-colors cursor-pointer"
                              >
                                AI Inspect
                              </button>
                              <a
                                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Namaste ${lead.name}, regarding your inquiry for ${lead.interest}: Our Atelier Director is reviewing your mandate.`)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/40 rounded transition-colors cursor-pointer"
                                title="Engage Lead on WhatsApp"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            </div>
          )}
        </div>
      )}

      {/* 3. 360-DEGREE CLIENT DOSSIER MODAL */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-neutral-950/60 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            {/* Dossier Header */}
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-neutral-800 border border-amber-300 dark:border-neutral-700 flex items-center justify-center text-amber-700 dark:text-amber-400 font-serif font-bold text-base">
                  {selectedCustomer.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-neutral-950 dark:text-neutral-100">
                      {selectedCustomer.name}
                    </h3>
                    <span className="text-xs text-neutral-400">·</span>
                    <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                      {selectedCustomer.tier} Patron
                    </span>
                    <span className="text-xs text-neutral-400">·</span>
                    <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                      Score: {selectedCustomer.leadScore || 85}/100
                    </span>
                  </div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-400 font-mono mt-0.5">
                    {selectedCustomer.company} · Assigned to {selectedCustomer.assignedStaff}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEditingContact(!isEditingContact)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>{isEditingContact ? 'Cancel Editing' : 'Edit Profile'}</span>
                </button>
                <button
                  onClick={() => setSelectedCustomer(null)}
                  className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Dossier Sub-Tabs */}
            <div className="flex items-center gap-1 px-6 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/30 text-xs font-medium overflow-x-auto">
              {[
                { id: 'timeline', label: `Activity Timeline (${selectedCustomer.timeline.length})`, icon: Clock },
                { id: 'deals', label: `Active Deals (${selectedCustomer.deals?.length || 0})`, icon: DollarSign },
                { id: 'details', label: 'Client Contact & Office', icon: Building2 },
                { id: 'score', label: 'Lead Scoring Breakdown', icon: Award },
                { id: 'loyalty', label: 'Loyalty & Rewards', icon: Crown },
                { id: 'sentiment', label: 'Sentiment & Health', icon: HeartHandshake },
                { id: 'forecast', label: 'AI Conversion Forecast', icon: Sparkles },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = dossierTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setDossierTab(tab.id as typeof dossierTab)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-amber-50 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-semibold border border-amber-300 dark:border-transparent'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Connected Cross-Module Handoff Bar */}
            {onConnectedHandoff && (
              <div
                data-testid="crm-connected-actions-bar"
                className="px-6 py-2.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="text-[11px] font-mono text-neutral-500">
                  Zero-Re-Entry Workflows:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="crm-handoff-invoice-btn"
                    onClick={() => {
                      dispatchWorkspaceHandoff({
                        kind: 'invoice_from_customer',
                        sourceTab: 'crm',
                        targetTab: 'billing',
                        customerId: selectedCustomer.id,
                        customerName: selectedCustomer.name,
                        customerEmail: selectedCustomer.email,
                        customerPhone: selectedCustomer.phone,
                        customerCompany: selectedCustomer.company,
                        customerAddress: selectedCustomer.address,
                        amountINR: selectedCustomer.dealValue || 25000,
                        title:
                          selectedCustomer.deals?.[0]?.title ||
                          `${selectedCustomer.company || selectedCustomer.name} Invoice`,
                      });
                      setSelectedCustomer(null);
                      onConnectedHandoff('billing');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:border-neutral-500 text-neutral-900 dark:text-neutral-100 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <DollarSign className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Create GST Invoice</span>
                  </button>

                  <button
                    type="button"
                    data-testid="crm-handoff-task-btn"
                    onClick={() => {
                      dispatchWorkspaceHandoff({
                        kind: 'task_from_customer',
                        sourceTab: 'crm',
                        targetTab: 'tasks',
                        customerId: selectedCustomer.id,
                        customerName: selectedCustomer.name,
                        customerCompany: selectedCustomer.company,
                        title: `Follow-up & Fulfillment: ${selectedCustomer.company || selectedCustomer.name}`,
                        description: selectedCustomer.notes || `Deliverable tracking for ${selectedCustomer.name}`,
                        amountINR: selectedCustomer.dealValue || 1500,
                      });
                      setSelectedCustomer(null);
                      onConnectedHandoff('tasks');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:border-neutral-500 text-neutral-900 dark:text-neutral-100 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Assign Task</span>
                  </button>

                  <button
                    type="button"
                    data-testid="crm-handoff-booking-btn"
                    onClick={() => {
                      dispatchWorkspaceHandoff({
                        kind: 'appointment_from_customer',
                        sourceTab: 'crm',
                        targetTab: 'bookings',
                        customerId: selectedCustomer.id,
                        customerName: selectedCustomer.name,
                        customerEmail: selectedCustomer.email,
                        customerPhone: selectedCustomer.phone,
                        customerCompany: selectedCustomer.company,
                        title: `Consultation · ${selectedCustomer.name}`,
                        notes: selectedCustomer.notes || '',
                      });
                      setSelectedCustomer(null);
                      onConnectedHandoff('bookings');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:border-neutral-500 text-neutral-900 dark:text-neutral-100 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Book Appointment</span>
                  </button>
                </div>
              </div>
            )}

            {/* Dossier Content Area */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Dynamic Sector-Specific CRM 360 Custom Fields (Driven by active industryPackId) */}
              {(() => {
                const resolvedSectorFields = resolveCustomerSectorCustomFields(
                  selectedCustomer,
                  sectorCustomization.packId
                );
                return (
                  <section
                    data-testid="crm-sector-custom-fields"
                    data-industry-pack={sectorCustomization.packId}
                    className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Sliders className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="font-bold text-neutral-950 dark:text-neutral-100">
                          {sectorCustomization.shortLabel} 360° Profile Fields
                        </span>
                        <span aria-hidden="true" className="text-neutral-400">·</span>
                        <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                          {crmSector.partySingular} Sector Record
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isEditingSectorFields ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setIsEditingSectorFields(false)}
                              className="px-2.5 py-1 rounded text-[11px] font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveSectorCustomFields}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded text-[11px] font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Check className="w-3 h-3" />
                              <span>Save Sector Fields</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsEditingSectorFields(true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit Sector Fields</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      {resolvedSectorFields.map(({ field, value }) => {
                        const draftVal = editSectorCustomFields[field.key] ?? value;
                        return (
                          <div
                            key={field.key}
                            className="p-3 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1"
                          >
                            <label className="block text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                              {field.label}
                            </label>
                            {isEditingSectorFields ? (
                              field.type === 'select' && field.options ? (
                                <select
                                  value={draftVal}
                                  onChange={(e) =>
                                    setEditSectorCustomFields((prev) => ({
                                      ...prev,
                                      [field.key]: e.target.value,
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
                                >
                                  {field.options.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                                  value={draftVal}
                                  placeholder={field.placeholder}
                                  onChange={(e) =>
                                    setEditSectorCustomFields((prev) => ({
                                      ...prev,
                                      [field.key]: e.target.value,
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
                                />
                              )
                            ) : (
                              <div className="text-xs font-semibold font-mono tabular-nums text-neutral-950 dark:text-neutral-100 break-words">
                                {value}
                              </div>
                            )}
                            {field.hint && (
                              <div className="text-[10px] text-neutral-500 dark:text-neutral-400 leading-snug">
                                {field.hint}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })()}

              {/* TAB 1: ACTIVITY TIMELINE & LOG EVENT */}
              {dossierTab === 'timeline' && (
                <div className="space-y-4">
                  {/* Action Bar: Log new interaction & Voice Memo */}
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                      Interaction History & Audit Trail
                    </h4>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsVoiceMemoOpen(!isVoiceMemoOpen)}
                        className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded cursor-pointer transition-colors shadow-sm ${
                          isVoiceMemoOpen
                            ? 'bg-rose-100 dark:bg-rose-900/80 text-rose-800 dark:text-rose-200 border border-rose-400 dark:border-rose-500'
                            : 'bg-rose-50 dark:bg-neutral-900 hover:bg-rose-100 dark:hover:bg-neutral-800 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-500/40'
                        }`}
                        title="Record client updates via browser microphone and automatically summarize with AI into timeline"
                      >
                        <Mic className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                        <span>Voice Memo</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsLoggingEvent(!isLoggingEvent)}
                        className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Log Interaction</span>
                      </button>
                    </div>
                  </div>

                  {/* Interactive Voice Memo Recording & Gemini AI Summarization Console */}
                  {isVoiceMemoOpen && (
                    <div className="p-4 bg-rose-50/50 dark:bg-neutral-900/90 border border-rose-300 dark:border-rose-500/40 rounded-xl space-y-4 animate-in fade-in">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="p-2 bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-400 rounded-lg border border-rose-300 dark:border-rose-800/60 shrink-0">
                            {isVoiceRecording ? (
                              <MicOff className="w-4 h-4 animate-pulse text-rose-600 dark:text-rose-400" />
                            ) : (
                              <Mic className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                            )}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                              <span>Client Voice Memo & AI Summarizer</span>
                              <span className="font-mono text-[10px] bg-white dark:bg-neutral-800 px-1.5 py-0.5 rounded text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-900/50">
                                Gemini 3.8 Flash
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                              Record curator consultation notes for patron {selectedCustomer.name} using microphone dictation.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {isVoiceRecording && (
                            <div className="flex items-center gap-1.5 text-xs font-mono text-rose-700 dark:text-rose-400 font-bold bg-rose-100 dark:bg-rose-950/60 px-2.5 py-1 rounded-full border border-rose-300 dark:border-rose-800 animate-pulse">
                              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping inline-block" />
                              <span>
                                {String(Math.floor(voiceSeconds / 60)).padStart(2, '0')}:
                                {String(voiceSeconds % 60).padStart(2, '0')}
                              </span>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              handleStopVoiceRecording();
                              setIsVoiceMemoOpen(false);
                            }}
                            className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Notification feedback */}
                      {voiceMemoNotice && (
                        <div className="p-2.5 bg-amber-50 dark:bg-neutral-950 border border-amber-300 dark:border-amber-500/30 rounded text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                          <Volume2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{voiceMemoNotice}</span>
                        </div>
                      )}

                      {/* Dictation Live Transcript Preview / Editable Text Area */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400 mb-1">
                          <span>Dictated Transcript & Client Updates</span>
                          <span className="text-[10px] font-mono text-neutral-500">Live Speech Dictation Engine</span>
                        </div>
                        <textarea
                          rows={3}
                          value={voiceTranscript}
                          onChange={(e) => setVoiceTranscript(e.target.value)}
                          placeholder="Speak into microphone or dictate client updates... (e.g. Client Aarav Sharma confirmed Q4 onboarding workshop for the 20th and approved annual SLA invoice schedule.)"
                          className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-neutral-100 text-xs focus:outline-none focus:border-rose-500"
                        />
                      </div>

                      {/* Recording & AI Summarization Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rose-200 dark:border-neutral-800">
                        <div className="flex items-center gap-2">
                          {!isVoiceRecording ? (
                            <button
                              type="button"
                              onClick={handleStartVoiceRecording}
                              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-md"
                            >
                              <Mic className="w-3.5 h-3.5" />
                              <span>Start Microphone Dictation</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleStopVoiceRecording}
                              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-rose-700 dark:text-rose-300 font-semibold text-xs rounded-lg border border-rose-400 dark:border-rose-500/40 transition-colors cursor-pointer animate-pulse"
                            >
                              <MicOff className="w-3.5 h-3.5" />
                              <span>Stop Recording</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSummarizeAndLogVoiceMemo}
                            disabled={isSummarizingVoice || isVoiceRecording}
                            className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-neutral-950 font-bold text-xs rounded-lg cursor-pointer transition-colors shadow-sm"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              {isSummarizingVoice
                                ? 'AI Summarizing via Gemini...'
                                : 'AI Summarize & Log to Timeline'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {isLoggingEvent && (
                    <form
                      onSubmit={handleAddTimeline}
                      className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-amber-300 dark:border-amber-500/30 rounded-lg space-y-3 animate-in fade-in"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                            Interaction Channel
                          </label>
                          <select
                            value={newEventType}
                            onChange={(e) =>
                              setNewEventType(e.target.value as CustomerTimelineEvent['type'])
                            }
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                          >
                            <option value="whatsapp">WhatsApp Direct Chat</option>
                            <option value="call">SIP Voice Consultation</option>
                            <option value="email">SMTP Email Dispatch</option>
                            <option value="salon_visit">Regional Office / Site Briefing</option>
                            <option value="inquiry">Client Inquiry</option>
                            <option value="order">Purchase Commitment</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                            Event Title / Subject
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Executive Discovery Call (20 mins)"
                            value={newEventTitle}
                            onChange={(e) => setNewEventTitle(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                          Interaction Notes & Details
                        </label>
                        <textarea
                          rows={2}
                          required
                          placeholder="Discussed deployment scope, payment milestones, and onboarding SLA..."
                          value={newEventDetail}
                          onChange={(e) => setNewEventDetail(e.target.value)}
                          className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 text-xs"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsLoggingEvent(false)}
                          className="px-3 py-1 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer"
                        >
                          Save Event to Dossier
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Timeline Feed */}
                  <div className="space-y-3">
                    {selectedCustomer.timeline.map((event) => (
                      <div
                        key={event.id}
                        className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-start gap-3"
                      >
                        <div className="p-2 bg-amber-50 dark:bg-neutral-800 rounded-md text-amber-700 dark:text-amber-400 shrink-0">
                          {event.type === 'whatsapp' && <MessageSquare className="w-4 h-4" />}
                          {event.type === 'call' && <Phone className="w-4 h-4" />}
                          {event.type === 'email' && <Mail className="w-4 h-4" />}
                          {event.type === 'salon_visit' && <Building2 className="w-4 h-4" />}
                          {event.type === 'order' && <DollarSign className="w-4 h-4" />}
                          {event.type === 'inquiry' && <Sparkles className="w-4 h-4" />}
                        </div>

                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <h5 className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                              {event.title}
                            </h5>
                            <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                              {event.timestamp}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
                            {event.detail}
                          </p>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 mt-2 font-mono">
                            Recorded by: {event.actor}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 2: ACTIVE DEALS & OPPORTUNITY TRACKER */}
              {dossierTab === 'deals' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-800 dark:text-neutral-300">
                        Deals & Mandates Portfolio
                      </h4>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        Track active allocations, commission contracts, and win probabilities.
                      </p>
                    </div>

                    <button
                      onClick={() => setIsAddingDeal(!isAddingDeal)}
                      className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Opportunity</span>
                    </button>
                  </div>

                  {isAddingDeal && (
                    <form
                      onSubmit={handleAddDeal}
                      className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-amber-300 dark:border-amber-500/30 rounded-lg space-y-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                            Opportunity Title
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Annual Enterprise Cloud & POS Rollout"
                            value={newDealTitle}
                            onChange={(e) => setNewDealTitle(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                            Target Deal Value ({activeCurrency.symbol})
                          </label>
                          <input
                            type="number"
                            required
                            value={newDealValue}
                            onChange={(e) => setNewDealValue(Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                            Stage
                          </label>
                          <select
                            value={newDealStage}
                            onChange={(e) =>
                              setNewDealStage(e.target.value as SalesPipelineStage)
                            }
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                          >
                            {STAGES.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                            Win Probability ({newDealProbability}%)
                          </label>
                          <input
                            type="range"
                            min="10"
                            max="100"
                            step="5"
                            value={newDealProbability}
                            onChange={(e) => setNewDealProbability(Number(e.target.value))}
                            className="w-full accent-amber-500 dark:accent-amber-400"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsAddingDeal(false)}
                          className="px-3 py-1 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3 py-1 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer"
                        >
                          Create Deal
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-2.5">
                    {(!selectedCustomer.deals || selectedCustomer.deals.length === 0) ? (
                      <div className="p-6 text-center text-xs text-neutral-500 dark:text-neutral-400 border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg">
                        No active deals recorded for this client. Click "Add Opportunity" above.
                      </div>
                    ) : (
                      selectedCustomer.deals.map((deal) => (
                        <div
                          key={deal.id}
                          className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <h5 className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                                {deal.title}
                              </h5>
                              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                                Stage: {deal.stage}
                              </span>
                            </div>
                            <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1 font-mono">
                              Win Probability: {deal.probability}% · Expected Close:{' '}
                              {deal.expectedClose}
                            </div>
                          </div>

                          <div className="text-right font-mono">
                            <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                              ₹{deal.value.toLocaleString()}
                            </div>
                            <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                              Weighted: ₹{Math.round((deal.value * deal.probability) / 100).toLocaleString()}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: CONTACT & OFFICE DETAILS (EDITABLE) */}
              {dossierTab === 'details' && (
                <div className="space-y-4">
                  {isEditingContact ? (
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Full Name</label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Company / Office</label>
                          <input
                            type="text"
                            value={editCompany}
                            onChange={(e) => setEditCompany(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Email</label>
                          <input
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Phone</label>
                          <input
                            type="text"
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Preferred Currency</label>
                          <select
                            value={editCurrency}
                            onChange={(e) => setEditCurrency(e.target.value as any)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-medium"
                          >
                            <option value="INR">INR (₹ / Rs.) — Default Sovereign</option>
                            <option value="USD">USD ($)</option>
                            <option value="EUR">EUR (€)</option>
                            <option value="GBP">GBP (£)</option>
                            <option value="AED">AED (د.إ)</option>
                            <option value="CHF">CHF (Fr.)</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Assigned Concierge</label>
                          <input
                            type="text"
                            value={editStaff}
                            onChange={(e) => setEditStaff(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Physical Address / Vault Destination</label>
                        <input
                          type="text"
                          value={editAddress}
                          onChange={(e) => setEditAddress(e.target.value)}
                          className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Curator Notes</label>
                        <textarea
                          rows={3}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setIsEditingContact(false)}
                          className="px-3 py-1 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveContactEdits}
                          className="px-3 py-1 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer"
                        >
                          Save Changes
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                        <div className="text-[11px] uppercase font-mono text-neutral-500 dark:text-neutral-400">Contact Information</div>
                        <div>
                          <span className="text-neutral-500 dark:text-neutral-400">Email:</span>{' '}
                          <span className="text-neutral-900 dark:text-neutral-200 font-mono">{selectedCustomer.email}</span>
                        </div>
                        <div>
                          <span className="text-neutral-500 dark:text-neutral-400">Phone:</span>{' '}
                          <span className="text-neutral-900 dark:text-neutral-200 font-mono">{selectedCustomer.phone}</span>
                        </div>
                        <div>
                          <span className="text-neutral-500 dark:text-neutral-400">Currency:</span>{' '}
                          <span className="text-neutral-900 dark:text-neutral-200 font-mono">{selectedCustomer.preferredCurrency || 'USD'}</span>
                        </div>
                        <div>
                          <span className="text-neutral-500 dark:text-neutral-400">Vault Address:</span>{' '}
                          <span className="text-neutral-900 dark:text-neutral-200">{selectedCustomer.address || 'Confidential'}</span>
                        </div>
                      </div>

                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                        <div className="text-[11px] uppercase font-mono text-neutral-500 dark:text-neutral-400">Client Preferences & Notes</div>
                        <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed text-xs">
                          {selectedCustomer.notes || 'No private notes logged.'}
                        </p>
                        <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80">
                          <span className="text-neutral-500 dark:text-neutral-400">Tags:</span>{' '}
                          <span className="text-amber-700 dark:text-amber-400/90 font-mono text-[11px]">
                            {selectedCustomer.tags.join(' · ')}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: LEAD SCORING BREAKDOWN */}
              {dossierTab === 'score' && (() => {
                const score = calculateLeadScore(selectedCustomer);
                return (
                  <div className="space-y-4 text-xs">
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-200 flex items-center gap-2">
                          <span>Automated Lead Score:</span>
                          <span className={`font-mono text-base font-bold ${score.gradeColor}`}>
                            {score.totalScore}/100
                          </span>
                        </div>
                        <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                          Evaluated by real-time algorithm across interaction frequency, order history, and luxury interest tags.
                        </div>
                      </div>

                      <div className="text-right">
                        <div className={`text-xl font-bold font-mono ${score.gradeColor}`}>
                          {score.grade}
                        </div>
                        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono">Priority Classification</div>
                      </div>
                    </div>

                    {/* Dimension Progress Bars Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-[11px]">
                      <div className="p-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded">
                        <div className="text-neutral-500 dark:text-neutral-400 text-[10px]">Interactions (35 max)</div>
                        <div className="text-emerald-700 dark:text-emerald-400 font-bold mt-0.5">+{score.interactionPoints} pts</div>
                      </div>
                      <div className="p-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded">
                        <div className="text-neutral-500 dark:text-neutral-400 text-[10px]">Order & Deal History (35 max)</div>
                        <div className="text-sky-700 dark:text-sky-400 font-bold mt-0.5">+{score.orderHistoryPoints} pts</div>
                      </div>
                      <div className="p-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded">
                        <div className="text-neutral-500 dark:text-neutral-400 text-[10px]">Interest Tags (25 max)</div>
                        <div className="text-amber-700 dark:text-amber-400 font-bold mt-0.5">+{score.interestTagPoints} pts</div>
                      </div>
                      <div className="p-2.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded">
                        <div className="text-neutral-500 dark:text-neutral-400 text-[10px]">Tier & Recency</div>
                        <div className="text-purple-700 dark:text-purple-400 font-bold mt-0.5">+{score.tierBaselinePoints + score.recencyBonus} pts</div>
                      </div>
                    </div>

                    {/* Mathematical Audit Factors List */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 tracking-wider">
                        Scoring Algorithm Attribution Breakdown ({score.factors.length} audit factors)
                      </div>
                      {score.factors.map((f, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800/60 rounded flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 uppercase bg-white dark:bg-neutral-950 px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800">
                              {f.category}
                            </span>
                            <span className="text-neutral-800 dark:text-neutral-200 text-xs">{f.detail}</span>
                          </div>
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold ml-2 shrink-0">
                            +{f.points} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* TAB 5: LOYALTY & REWARDS TIERS */}
              {dossierTab === 'loyalty' && (() => {
                const loyalty = calculateLoyaltyTier(selectedCustomer);
                return (
                  <div className="space-y-5 animate-in fade-in">
                    {/* Tier Status Banner */}
                    <div className="p-6 bg-gradient-to-r from-neutral-50 via-white to-amber-50 dark:from-neutral-900 dark:via-neutral-900 dark:to-amber-950/30 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Crown className={`w-4 h-4 ${loyalty.color}`} />
                          <span className={`text-xs font-mono uppercase tracking-wider font-bold ${loyalty.color}`}>
                            {loyalty.tier} Patron Tier
                          </span>
                        </div>
                        <h3 className="text-xl font-bold text-neutral-950 dark:text-neutral-100">
                          {selectedCustomer.name}
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5 font-mono">
                          Calculated from ₹{(selectedCustomer.dealValue || 0).toLocaleString()} total spend + {selectedCustomer.timeline.length} verified interactions
                        </p>
                      </div>

                      <div className="text-right sm:text-right font-mono bg-white dark:bg-neutral-950/80 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800">
                        <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase block">Total Loyalty Points</span>
                        <span className="text-2xl font-bold text-amber-700 dark:text-amber-300">{loyalty.points.toLocaleString()} pts</span>
                      </div>
                    </div>

                    {/* Progress to Next Tier */}
                    {loyalty.nextTier && (
                      <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span className="text-neutral-700 dark:text-neutral-300">
                            Progress to <strong className="text-amber-700 dark:text-amber-400">{loyalty.nextTier} Tier</strong>
                          </span>
                          <span className="text-neutral-600 dark:text-neutral-400">
                            {loyalty.pointsNeeded.toLocaleString()} pts needed ({loyalty.progressToNext}% complete)
                          </span>
                        </div>
                        <div className="w-full bg-neutral-200 dark:bg-neutral-950 h-2 rounded-full overflow-hidden border border-neutral-300 dark:border-neutral-800">
                          <div
                            className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-500"
                            style={{ width: `${loyalty.progressToNext}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Tier Privileges & Exclusive Perks */}
                    <div className="space-y-3">
                      <h4 className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        Active {loyalty.tier} Privileges & Allocations
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {loyalty.privileges.map((priv, idx) => (
                          <div
                            key={idx}
                            className="p-3 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800/80 rounded flex items-center gap-2.5 text-xs text-neutral-800 dark:text-neutral-200"
                          >
                            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <span>{priv}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Interaction Points Breakdown */}
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded-lg space-y-2">
                      <div className="text-xs font-mono uppercase text-neutral-500 dark:text-neutral-400 tracking-wider">
                        Loyalty Points Attribution Ledger
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                        <div className="p-2.5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded">
                          <span className="text-neutral-500 dark:text-neutral-400 text-[10px] block">Acquisition Volume</span>
                          <span className="text-amber-700 dark:text-amber-300 font-bold text-sm">
                            {Math.floor((selectedCustomer.dealValue || 0) / 1000).toLocaleString()} pts
                          </span>
                          <span className="text-[10px] text-neutral-500 block mt-0.5">₹1,000 spend = 1 pt</span>
                        </div>
                        <div className="p-2.5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded">
                          <span className="text-neutral-500 dark:text-neutral-400 text-[10px] block">Interaction Frequency</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                            +{selectedCustomer.timeline.length * 25} pts
                          </span>
                          <span className="text-[10px] text-neutral-500 block mt-0.5">25 pts per concierge engagement</span>
                        </div>
                        <div className="p-2.5 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded">
                          <span className="text-neutral-500 dark:text-neutral-400 text-[10px] block">VIP Tier Multiplier</span>
                          <span className="text-sky-700 dark:text-sky-400 font-bold text-sm">
                            {loyalty.tier === 'Platinum' ? '2.5x' : loyalty.tier === 'Gold' ? '1.8x' : loyalty.tier === 'Silver' ? '1.3x' : '1.0x'}
                          </span>
                          <span className="text-[10px] text-neutral-500 block mt-0.5">Status tier multiplier applied</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* TAB 6: CLIENT SENTIMENT & CONCIERGE HEALTH */}
              {dossierTab === 'sentiment' && (
                <div className="p-1">
                  <ClientSentimentAnalyzer
                    customerName={selectedCustomer.name}
                    customerEmail={selectedCustomer.email}
                    timelineEvents={selectedCustomer.timeline}
                    existingSentiment={selectedCustomer.clientSentiment}
                    accentColor={accentColor}
                    onSyncToCrm={(updatedSentiment) => {
                      onUpdateCustomer({
                        ...selectedCustomer,
                        clientSentiment: updatedSentiment,
                      });
                    }}
                  />
                </div>
              )}

              {/* TAB 7: AI-DRIVEN CONVERSION FORECAST & STAGE RECOMMENDATION */}
              {dossierTab === 'forecast' && (
                <div className="p-1">
                  <AiConversionForecastWidget
                    customer={selectedCustomer}
                    onUpdateCustomerStage={(custId, st) =>
                      handleStageUpdateWithVCardAutomation(custId, st)
                    }
                    onAddTimelineEvent={onAddTimelineEvent}
                    onUpdateCustomer={(updated) => {
                      onUpdateCustomer(updated);
                      setSelectedCustomer(updated);
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. AI LEAD SCORING INSPECTION MODAL */}
      {inspectedLeadScore && (
        <div className="fixed inset-0 z-50 bg-neutral-950/70 dark:bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/80 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-100 dark:bg-neutral-800 border border-amber-300 dark:border-neutral-700 rounded-xl text-amber-700 dark:text-amber-400">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-neutral-950 dark:text-neutral-100">
                      AI Lead Scoring & Priority Analysis
                    </h3>
                    <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/40 uppercase">
                      {inspectedLeadScore.geminiSource || 'Gemini 3.8 Flash Grounded'}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 font-mono mt-0.5">
                    Target: {inspectedLeadScore.leadName} {inspectedLeadScore.leadCompany ? `(${inspectedLeadScore.leadCompany})` : ''}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setInspectedLeadScore(null)}
                className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Score & Priority Hero Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className={`p-4 rounded-xl border ${inspectedLeadScore.scoreResult.badgeColor.bg} ${inspectedLeadScore.scoreResult.badgeColor.border} space-y-1`}>
                  <span className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400 block">Assigned Priority Status</span>
                  <div className="flex items-center gap-2">
                    {inspectedLeadScore.scoreResult.priority === 'High' && <Flame className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
                    {inspectedLeadScore.scoreResult.priority === 'Med' && <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />}
                    {inspectedLeadScore.scoreResult.priority === 'Low' && <Minus className="w-5 h-5 text-neutral-500 dark:text-neutral-400" />}
                    <span className={`text-xl font-bold font-mono ${inspectedLeadScore.scoreResult.badgeColor.text}`}>
                      {inspectedLeadScore.scoreResult.priority} Priority
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block pt-1">
                    SLA: {inspectedLeadScore.scoreResult.urgencyLevel}
                  </span>
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-1">
                  <span className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400 block">Quantitative AI Score</span>
                  <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums">
                    {inspectedLeadScore.scoreResult.score} <span className="text-xs font-normal text-neutral-500">/ 100</span>
                  </div>
                  <div className="w-full bg-neutral-200 dark:bg-neutral-950 h-2 rounded-full overflow-hidden border border-neutral-300 dark:border-neutral-800 mt-1">
                    <div
                      className={`h-full transition-all duration-500 ${
                        inspectedLeadScore.scoreResult.score >= 75 ? 'bg-emerald-500 dark:bg-emerald-400' : inspectedLeadScore.scoreResult.score >= 50 ? 'bg-amber-500 dark:bg-amber-400' : 'bg-neutral-500'
                      }`}
                      style={{ width: `${inspectedLeadScore.scoreResult.score}%` }}
                    />
                  </div>
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-1">
                  <span className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400 block">Budget vs. Hurdle Ratio</span>
                  <div className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                    {inspectedLeadScore.scoreResult.budgetRatio}x
                  </div>
                  <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block">
                    Above Industry Baseline
                  </span>
                </div>
              </div>

              {/* Financial Benchmark Matrix */}
              <div className="p-4 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 font-mono">
                <div className="text-[11px] font-bold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider flex items-center justify-between">
                  <span>Financial Benchmark Comparison</span>
                  <span className="text-[10px] text-neutral-500">Industry: {inspectedLeadScore.scoreResult.industryBenchmarkLabel}</span>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                    <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block">Prospect Declared Budget</span>
                    <span className="text-base font-bold text-neutral-950 dark:text-neutral-100">
                      ${inspectedLeadScore.scoreResult.budgetAmountUSD.toLocaleString()} USD
                    </span>
                  </div>

                  <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                    <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block">Industry Entry Benchmark Hurdle</span>
                    <span className="text-base font-bold text-neutral-600 dark:text-neutral-400">
                      ${inspectedLeadScore.scoreResult.benchmarkUSD.toLocaleString()} USD
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-neutral-700 dark:text-neutral-300">
                  {inspectedLeadScore.scoreResult.budgetEvaluation}
                </div>
              </div>

              {/* AI Strategic Rationale */}
              <div className="p-4 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI Strategic Rationale</span>
                </span>
                <p className="text-neutral-800 dark:text-neutral-200 leading-relaxed text-xs">
                  {inspectedLeadScore.scoreResult.rationale}
                </p>
              </div>

              {/* Sales Team Action Directive */}
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800/40 rounded-xl space-y-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" />
                  <span>Sales Team Directive & Action Plan</span>
                </span>
                <p className="text-neutral-800 dark:text-neutral-200 leading-relaxed text-xs">
                  {inspectedLeadScore.scoreResult.salesRecommendation}
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/80 flex items-center justify-between">
              <button
                onClick={handleReevaluateWithGemini}
                disabled={inspectedLeadScore.isEvaluatingWithAi}
                className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-700 dark:text-amber-400 ${inspectedLeadScore.isEvaluatingWithAi ? 'animate-spin' : ''}`} />
                <span>{inspectedLeadScore.isEvaluatingWithAi ? 'Re-evaluating with Gemini...' : 'Re-evaluate with Gemini AI'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setInspectedLeadScore(null)}
                  className="px-4 py-2 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-300 rounded-lg text-xs font-medium cursor-pointer transition-colors"
                >
                  Dismiss
                </button>
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Hello ${inspectedLeadScore.leadName}, following up regarding your inquiry. Our executive desk is ready to review your proposal.`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-bold rounded-lg text-xs cursor-pointer transition-colors"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Execute Outreach via WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. ONBOARD NEW VIP PATRON / SOVEREIGN MANDATE MODAL */}
      {isOnboardingPatron && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/70 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-neutral-900 border border-amber-400 dark:border-amber-500/40 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-950/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-400/10 border border-amber-300 dark:border-amber-400/30 flex items-center justify-center">
                  <UserPlus className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-neutral-100 font-serif">
                    Onboard New VIP Patron / Sovereign Mandate
                  </h3>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
                    Direct intake into 360° Patron Relationship Engine & Pipeline
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsOnboardingPatron(false)}
                className="p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleCreateNewPatron} className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Patron Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPatronName}
                    onChange={(e) => setNewPatronName(e.target.value)}
                    placeholder="e.g. Maharani Gayatri Devi"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Company / Sovereign Office
                  </label>
                  <input
                    type="text"
                    value={newPatronCompany}
                    onChange={(e) => setNewPatronCompany(e.target.value)}
                    placeholder="e.g. Singhania Family Office"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Official Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={newPatronEmail}
                    onChange={(e) => setNewPatronEmail(e.target.value)}
                    placeholder="patron@sovereign.in"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Phone / WhatsApp Concierge
                  </label>
                  <input
                    type="text"
                    value={newPatronPhone}
                    onChange={(e) => setNewPatronPhone(e.target.value)}
                    placeholder="+91 98200 12345"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Patron Tier
                  </label>
                  <select
                    value={newPatronTier}
                    onChange={(e) => setNewPatronTier(e.target.value as any)}
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                  >
                    <option value="VIP">VIP Tier</option>
                    <option value="Patron">Patron Tier</option>
                    <option value="Enterprise">Enterprise / Sovereign</option>
                    <option value="Prospect">Prospect</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Initial Pipeline Stage
                  </label>
                  <select
                    value={newPatronStage}
                    onChange={(e) => setNewPatronStage(e.target.value as SalesPipelineStage)}
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                  >
                    {STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Mandate Value (₹ INR)
                  </label>
                  <input
                    type="number"
                    min="10000"
                    step="10000"
                    value={newPatronDealValue}
                    onChange={(e) => setNewPatronDealValue(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60 font-mono font-bold text-amber-700 dark:text-amber-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Assigned Senior Curator
                  </label>
                  <select
                    value={newPatronStaff}
                    onChange={(e) => setNewPatronStaff(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                  >
                    <option value="Elena Moreau (Lead Curator)">Elena Moreau (Lead Curator)</option>
                    <option value="Rajesh Singhania (Private Wealth)">Rajesh Singhania (Private Wealth)</option>
                    <option value="Marcus Vance (Horlogerie Specialist)">Marcus Vance (Horlogerie Specialist)</option>
                    <option value="Aanya Kapoor (VIP Concierge)">Aanya Kapoor (VIP Concierge)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                    Mandate Focus / Interest
                  </label>
                  <input
                    type="text"
                    value={newPatronInterest}
                    onChange={(e) => setNewPatronInterest(e.target.value)}
                    placeholder="e.g. Private Salon Allocation / Haute Horlogerie"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 mb-1">
                  Confidential Intake Notes & Covenants
                </label>
                <textarea
                  rows={3}
                  value={newPatronNotes}
                  onChange={(e) => setNewPatronNotes(e.target.value)}
                  placeholder="Specific requirements, preferred communications, NDA status, escrow constraints..."
                  className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/60 resize-none"
                />
              </div>

              {/* Form Footer */}
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsOnboardingPatron(false)}
                  className="px-4 py-2 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent text-neutral-700 dark:text-neutral-300 rounded text-xs font-medium cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded text-xs cursor-pointer transition-colors shadow-sm"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Onboard VIP Patron</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BulkLeadImportModal
        isOpen={isBulkLeadImportOpen}
        onClose={() => setIsBulkLeadImportOpen(false)}
        existingCustomers={customers}
        industryPackId={industryPackId}
        accentColor={accentColor}
        onImportValidatedCustomers={(importedList) => {
          importedList.forEach((cust) => onUpdateCustomer(cust));
          setActionNotice(
            `Bulk imported ${importedList.length} validated lead${importedList.length === 1 ? '' : 's'} into CRM 360.`
          );
          setTimeout(() => setActionNotice(null), 5000);
        }}
      />
    </div>
  );
};
