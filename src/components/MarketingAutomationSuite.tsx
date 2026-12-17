import React, { useState } from 'react';
import DOMPurify from 'dompurify';
import { authorizedFetch } from '../utils/apiClient';
import {
  Calendar as CalendarIcon,
  CalendarDays,
  Send,
  Sparkles,
  MessageSquare,
  Mail,
  Phone,
  PhoneCall,
  Clock,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Plus,
  RefreshCw,
  QrCode,
  Ticket,
  Play,
  Layers,
  Settings2,
  Users,
  ChevronRight,
  ChevronLeft,
  Zap,
  Share2,
  Camera as Instagram,
  BriefcaseBusiness as Linkedin,
  AtSign as Twitter,
  Trash2,
  Edit3,
  Eye,
  Filter,
  X,
  ExternalLink,
  Globe,
  LayoutTemplate,
  Code,
  Smartphone,
  Monitor,
  Wand2,
  FilePlus,
  PlayCircle,
  TrendingUp,
  BarChart3,
} from 'lucide-react';
import {
  MarketingCampaign,
  DripWorkflowRule,
  VipAllocationCode,
  MarketingIntegrationConfig,
  CustomerProfile360,
  SocialPostItem,
  EmailCampaignTemplate,
} from '../types';
import { DEFAULT_EMAIL_TEMPLATES } from '../data/defaultEmailTemplates';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import {
  exportToCsv,
  exportToJson,
  pickBoolean,
  pickList,
  pickNumber,
  pickString,
} from '../utils/dataPortability';

interface MarketingAutomationSuiteProps {
  campaigns: MarketingCampaign[];
  onAddCampaign: (campaign: MarketingCampaign) => void;
  onUpdateCampaign?: (campaign: MarketingCampaign) => void;
  onDeleteCampaign?: (campaignId: string) => void;
  dripRules: DripWorkflowRule[];
  onUpdateDripRule: (ruleId: string, active: boolean) => void;
  vipCodes: VipAllocationCode[];
  onAddVipCode: (code: VipAllocationCode) => void;
  marketingConfig: MarketingIntegrationConfig;
  onUpdateMarketingConfig: (cfg: MarketingIntegrationConfig) => void;
  customers: CustomerProfile360[];
  socialPosts?: SocialPostItem[];
  onAddSocialPost?: (post: SocialPostItem) => void;
  onUpdateSocialPost?: (post: SocialPostItem) => void;
  onDeleteSocialPost?: (postId: string) => void;
  emailTemplates?: EmailCampaignTemplate[];
  onSaveEmailTemplate?: (template: EmailCampaignTemplate) => void;
  onDeleteEmailTemplate?: (templateId: string) => void;
}

// Unified Scheduled Marketing Event representation for the calendar
export interface CalendarMarketingEvent {
  id: string;
  sourceType: 'campaign' | 'social';
  title: string;
  channelType: 'email' | 'social' | 'omnichannel';
  channels: string[];
  date: string; // 'YYYY-MM-DD'
  time?: string; // 'HH:mm'
  status: 'scheduled' | 'dispatched' | 'published' | 'draft';
  targetAudience?: string;
  subject?: string;
  body: string;
  mediaUrl?: string;
  rawCampaign?: MarketingCampaign;
  rawSocialPost?: SocialPostItem;
}

const LUXURY_IMAGE_PRESETS = [
  {
    name: 'Horology Caliber',
    url: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Aegean Architecture',
    url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Sovereign Compute Enclave',
    url: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80',
  },
  {
    name: 'Geneva Salon Vault',
    url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80',
  },
];

export const MarketingAutomationSuite: React.FC<MarketingAutomationSuiteProps> = ({
  campaigns,
  onAddCampaign,
  onUpdateCampaign,
  onDeleteCampaign,
  dripRules,
  onUpdateDripRule,
  vipCodes,
  onAddVipCode,
  marketingConfig,
  onUpdateMarketingConfig,
  customers,
  socialPosts = [],
  onAddSocialPost,
  onUpdateSocialPost,
  onDeleteSocialPost,
  emailTemplates,
  onSaveEmailTemplate,
  onDeleteEmailTemplate,
}) => {
  const [activeTab, setActiveTab] = useState<'calendar' | 'campaigns' | 'templates' | 'drips' | 'vip' | 'config' | 'smart_schedule' | 'sentiment'>('calendar');

  // AI Sentiment & Daily Engagement Trend Analysis State
  const [sentimentChannelFilter, setSentimentChannelFilter] = useState<'all' | 'instagram' | 'linkedin' | 'x' | 'wechat' | 'forums'>('all');
  const [isLoadingSentimentReport, setIsLoadingSentimentReport] = useState<boolean>(false);
  const [sentimentReport, setSentimentReport] = useState<{
    reportDate: string;
    perceptionIndex: number;
    netPromoterScore: number;
    sentimentBreakdown: { positive: number; neutral: number; critical: number };
    executiveSummary: string;
    viralMoments: Array<{ platform: string; headline: string; reach: string; sentiment: 'Positive' | 'Neutral' | 'Inquiry'; insight: string }>;
    emergingTopics: Array<{ topic: string; growth: string; affinity: string }>;
    strategicDirectives: string[];
  }>({
    reportDate: '2026-11-07',
    perceptionIndex: 94.2,
    netPromoterScore: 81,
    sentimentBreakdown: { positive: 89.4, neutral: 8.6, critical: 2.0 },
    executiveSummary: 'Succezo Business OS shows strong adoption across Indian SMB, retail, and advisory operators. Users highlight automated GST ledger synchronization, localized bilingual workflows, and Hybrid AI assistance.',
    viralMoments: [
      {
        platform: 'LinkedIn',
        headline: 'Zero-Spreadsheets Transition: How Multi-Branch Distributors Automate GST & Inventory',
        reach: '42.1K Views',
        sentiment: 'Positive',
        insight: 'Shared by regional finance controllers across Bengaluru, Chennai, and Mumbai.',
      },
      {
        platform: 'Instagram',
        headline: 'POS + WhatsApp Cloud Invoice Automation in Under 10 Seconds',
        reach: '118.4K Views',
        sentiment: 'Positive',
        insight: 'High save rate from retail founders evaluating unified billing + CRM.',
      },
      {
        platform: 'Community Forums',
        headline: 'Hybrid Ollama + Gemini AI Cost Control Comparison for Mid-Market ERPs',
        reach: '14.2K Readers',
        sentiment: 'Inquiry',
        insight: 'Operators inquiring about local-first Ollama deployment and Docker self-hosting.',
      },
    ],
    emergingTopics: [
      { topic: 'Automated GSTR-1 & ITC Ledger Sync', growth: '+44%', affinity: 'Finance & Compliance' },
      { topic: 'Tamil + English Bilingual POS Operations', growth: '+31%', affinity: 'Regional Retail' },
      { topic: 'Self-Hosted Postgres + Ollama Privacy Mode', growth: '+26%', affinity: 'IT & Security' },
    ],
    strategicDirectives: [
      'Publish onboarding walkthroughs for Self-Hosted Docker + Postgres deployment.',
      'Highlight GST place-of-supply and HSN compliance templates in outbound campaigns.',
      'Expand bilingual Tamil & English onboarding playbooks for regional retail teams.',
    ],
  });

  // Calendar View State: Year & Month
  const [currentYear, setCurrentYear] = useState<number>(2026);
  const [currentMonth, setCurrentMonth] = useState<number>(10); // 0-indexed: 10 = November
  const [calendarChannelFilter, setCalendarChannelFilter] = useState<'all' | 'email' | 'social' | 'omnichannel'>('all');
  const [calendarStatusFilter, setCalendarStatusFilter] = useState<'all' | 'scheduled' | 'dispatched'>('all');

  // Templates Management State
  const [templatesList, setTemplatesList] = useState<EmailCampaignTemplate[]>(
    emailTemplates || DEFAULT_EMAIL_TEMPLATES
  );
  const [templateFilterCategory, setTemplateFilterCategory] = useState<string>('all');
  const [editingTemplate, setEditingTemplate] = useState<EmailCampaignTemplate | null>(null);
  const [isCreatingTemplate, setIsCreatingTemplate] = useState(false);
  const [templateEditorName, setTemplateEditorName] = useState('');
  const [templateEditorCategory, setTemplateEditorCategory] = useState<EmailCampaignTemplate['category']>('invitation');
  const [templateEditorSubject, setTemplateEditorSubject] = useState('');
  const [templateEditorPreviewText, setTemplateEditorPreviewText] = useState('');
  const [templateEditorHtml, setTemplateEditorHtml] = useState('');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedPreviewPatronId, setSelectedPreviewPatronId] = useState<string>(customers[0]?.id || 'cust-1');
  const [isRefiningAiTemplate, setIsRefiningAiTemplate] = useState(false);

  // Schedule Modal / Composer State
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleEventType, setScheduleEventType] = useState<'email' | 'social'>('email');
  const [schedDate, setSchedDate] = useState('2026-11-16');
  const [schedTime, setSchedTime] = useState('14:30');
  const [schedTitle, setSchedTitle] = useState('');
  const [schedSubject, setSchedSubject] = useState('');
  const [schedAudience, setSchedAudience] = useState('Sovereign Patrons & High-Value Collectors');
  const [schedChannels, setSchedChannels] = useState<('smtp' | 'whatsapp' | 'sms' | 'voice')[]>(['smtp', 'whatsapp']);
  const [schedSocialPlatforms, setSchedSocialPlatforms] = useState<('instagram' | 'linkedin' | 'twitter' | 'whatsapp')[]>([
    'instagram',
    'linkedin',
  ]);
  const [schedMediaUrl, setSchedMediaUrl] = useState(LUXURY_IMAGE_PRESETS[0].url);
  const [schedBody, setSchedBody] = useState(
    'Succezo Business OS: Your Q4 operations & GST readiness review workspace is live. Reserve an onboarding walkthrough slot with your account advisor.'
  );

  // AI Pitch Generator State
  const [isGeneratingAiPitch, setIsGeneratingAiPitch] = useState(false);
  const [aiProductInterest, setAiProductInterest] = useState('Succezo Business OS Annual Suite');
  const [aiClientPersona, setAiClientPersona] = useState('Multi-Branch Retail & Distribution Owner');

  // Quick Dispatch State & Notifications
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Inspector Drawer State
  const [inspectedEvent, setInspectedEvent] = useState<CalendarMarketingEvent | null>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleDateInput, setRescheduleDateInput] = useState('');

  // Instant Campaign Dispatch Form State (for Campaign Studio Tab)
  const [instantTitle, setInstantTitle] = useState('');
  const [instantChannels, setInstantChannels] = useState<('whatsapp' | 'sms' | 'smtp' | 'voice')[]>(['whatsapp']);
  const [instantAudience, setInstantAudience] = useState('Active Business Clients & Trial Workspaces');
  const [instantBody, setInstantBody] = useState(
    'Hello {{client_name}}, your Succezo Business OS portal update and monthly billing summary are ready.'
  );

  // VIP Code Form State
  const [isCreatingVip, setIsCreatingVip] = useState(false);
  const [vipCodeInput, setVipCodeInput] = useState('SUCCEZO-VIP-2026');
  const [vipRecipient, setVipRecipient] = useState('Ananya Deshmukh');
  const [vipDiscount, setVipDiscount] = useState<number>(10);
  const [vipTier, setVipTier] = useState<'Sovereign' | 'Patron' | 'Collector'>('Sovereign');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Multi-select & Data Portability states
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([]);
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<string[]>([]);
  const [selectedBehavioralDripIds, setSelectedBehavioralDripIds] = useState<string[]>([]);
  const [selectedStageRuleIds, setSelectedStageRuleIds] = useState<string[]>([]);
  const [selectedVipCodeIds, setSelectedVipCodeIds] = useState<string[]>([]);

  const handleImportTemplates = (rows: Record<string, any>[]) => {
    const parsed: EmailCampaignTemplate[] = rows
      .map((r, i) => {
        const name = pickString(r, ['name', 'title', 'templateName']);
        const subject = pickString(r, ['subject', 'headline']);
        if (!name && !subject) return null;
        const catRaw = pickString(r, ['category'], 'invitation').toLowerCase();
        const validCats: EmailCampaignTemplate['category'][] = [
          'invitation',
          'escrow',
          'monograph',
          'announcement',
        ];
        const category = (validCats.includes(catRaw as any) ? catRaw : 'invitation') as EmailCampaignTemplate['category'];
        const tmpl: EmailCampaignTemplate = {
          id: pickString(r, ['id'], `tmpl-imp-${Date.now().toString(36)}-${i}`),
          name: name || `Imported Template ${i + 1}`,
          category,
          subject: subject || name || 'Succezo Business OS Dispatch',
          previewText: pickString(r, ['previewText'], 'Confidential Patron Brief'),
          htmlContent: pickString(r, ['htmlContent', 'html', 'body'], '<p>Dear {{client_name}},</p>'),
          variables: pickList(r, ['variables']).length > 0 ? pickList(r, ['variables']) : ['client_name', 'vip_tier'],
          updatedAt: pickString(r, ['updatedAt'], new Date().toISOString().slice(0, 10)),
          author: pickString(r, ['author'], 'Curatorial Desk'),
        };
        if (onSaveEmailTemplate) onSaveEmailTemplate(tmpl);
        return tmpl;
      })
      .filter((t): t is EmailCampaignTemplate => t !== null);

    if (parsed.length === 0) {
      setActionNotice('No valid email templates found in imported file.');
      return;
    }
    setTemplatesList((prev) => [...parsed, ...prev]);
    setActionNotice(`Imported ${parsed.length} HTML email template(s).`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleBulkDeleteTemplates = () => {
    if (selectedTemplateIds.length === 0) return;
    const count = selectedTemplateIds.length;
    if (onDeleteEmailTemplate) {
      selectedTemplateIds.forEach((id) => onDeleteEmailTemplate(id));
    }
    setTemplatesList((prev) => prev.filter((t) => !selectedTemplateIds.includes(t.id)));
    setSelectedTemplateIds([]);
    setActionNotice(`Deleted ${count} email template(s).`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleImportCampaigns = (rows: Record<string, any>[]) => {
    let added = 0;
    rows.forEach((r, i) => {
      const title = pickString(r, ['title', 'campaign', 'name']);
      const bodyText = pickString(r, ['bodyText', 'body', 'content', 'message']);
      if (!title && !bodyText) return;
      const channelsRaw = pickList(r, ['channels']).filter((c) =>
        ['whatsapp', 'sms', 'smtp', 'voice'].includes(c.toLowerCase())
      ) as ('whatsapp' | 'sms' | 'smtp' | 'voice')[];
      const statusRaw = pickString(r, ['status'], 'scheduled');
      const status: MarketingCampaign['status'] =
        statusRaw === 'dispatched' || statusRaw === 'draft' ? statusRaw : 'scheduled';
      onAddCampaign({
        id: pickString(r, ['id'], `cmp-imp-${Date.now().toString(36)}-${i}`),
        title: title || `Imported Broadcast ${i + 1}`,
        channels: channelsRaw.length > 0 ? channelsRaw : ['smtp', 'whatsapp'],
        targetAudience: pickString(r, ['targetAudience', 'audience'], 'Sovereign Patrons'),
        bodyText: bodyText || title,
        status,
        scheduledDate: pickString(r, ['scheduledDate', 'date'], new Date().toISOString().slice(0, 10)),
        createdAt: pickString(r, ['createdAt'], new Date().toISOString().slice(0, 10)),
        metrics: {
          sent: pickNumber(r, ['sent'], 0),
          delivered: pickNumber(r, ['delivered'], 0),
          opened: pickNumber(r, ['opened'], 0),
          converted: pickNumber(r, ['converted'], 0),
        },
      });
      added++;
    });
    setActionNotice(added > 0 ? `Imported ${added} marketing campaign(s).` : 'No valid campaigns found in file.');
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleBulkDispatchCampaigns = () => {
    if (selectedCampaignIds.length === 0 || !onUpdateCampaign) return;
    let count = 0;
    campaigns.forEach((c) => {
      if (selectedCampaignIds.includes(c.id)) {
        onUpdateCampaign({ ...c, status: 'dispatched', dispatchedAt: new Date().toISOString().slice(0, 10) });
        count++;
      }
    });
    setSelectedCampaignIds([]);
    setActionNotice(`Dispatched ${count} campaign(s) across configured channels.`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleBulkDeleteCampaigns = () => {
    if (selectedCampaignIds.length === 0 || !onDeleteCampaign) return;
    const cnt = selectedCampaignIds.length;
    selectedCampaignIds.forEach((id) => onDeleteCampaign(id));
    setSelectedCampaignIds([]);
    setActionNotice(`Deleted ${cnt} campaign(s).`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleImportBehavioralDrips = (rows: Record<string, any>[]) => {
    const parsed: BehavioralDripItem[] = rows
      .map((r, i) => {
        const title = pickString(r, ['title', 'name', 'sequence']);
        if (!title) return null;
        return {
          id: pickString(r, ['id'], `bdrip-imp-${Date.now().toString(36)}-${i}`),
          title,
          triggerType: (['product_view', 'blog_read', 'wishlist_save', 'stage_change'].includes(
            pickString(r, ['triggerType'])
          )
            ? pickString(r, ['triggerType'])
            : 'product_view') as BehavioralDripItem['triggerType'],
          targetEntityTitle: pickString(r, ['targetEntityTitle', 'target'], 'Succezo POS Pro & GST Billing Suite'),
          thresholdCount: pickNumber(r, ['thresholdCount'], 2),
          active: pickBoolean(r, ['active', 'enabled'], true),
          enrolledCount: pickNumber(r, ['enrolledCount'], 0),
          steps: Array.isArray(r.steps) && r.steps.length > 0
            ? r.steps
            : [
                {
                  stepNumber: 1,
                  delayHours: 1,
                  channel: 'email',
                  subject: pickString(r, ['subject'], `Private Briefing: ${title}`),
                  body: pickString(r, ['body'], 'Dear {{client_name}}, please find enclosed our bespoke dossier.'),
                },
              ],
        } as BehavioralDripItem;
      })
      .filter((d): d is BehavioralDripItem => d !== null);

    if (parsed.length === 0) {
      setActionNotice('No valid drip sequences found in imported file.');
      return;
    }
    setBehavioralDrips((prev) => [...parsed, ...prev]);
    setActionNotice(`Imported ${parsed.length} behavioral drip sequence(s).`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const handleImportVipCodes = (rows: Record<string, any>[]) => {
    let added = 0;
    rows.forEach((r, i) => {
      const code = pickString(r, ['code', 'vipCode']);
      if (!code) return;
      onAddVipCode({
        id: pickString(r, ['id'], `vip-imp-${Date.now().toString(36)}-${i}`),
        code: code.toUpperCase(),
        recipientName: pickString(r, ['recipientName', 'recipient', 'patron'], 'Private Patron'),
        allocationTier: pickString(r, ['allocationTier', 'tier'], 'Sovereign') as VipAllocationCode['allocationTier'],
        discountPercentage: pickNumber(r, ['discountPercentage', 'discount'], 10),
        maxUses: pickNumber(r, ['maxUses'], 1),
        usedCount: pickNumber(r, ['usedCount'], 0),
        expiresAt: pickString(r, ['expiresAt', 'expiry'], '2027-03-31'),
        active: pickBoolean(r, ['active', 'enabled'], true),
      });
      added++;
    });
    setActionNotice(added > 0 ? `Imported ${added} VIP allocation pass code(s).` : 'No valid VIP codes found in file.');
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Variable Tokens List
  interface BehavioralDripItem {
    id: string;
    title: string;
    triggerType: 'product_view' | 'blog_read' | 'wishlist_save' | 'stage_change';
    targetEntityTitle: string;
    thresholdCount: number;
    active: boolean;
    enrolledCount: number;
    steps: Array<{
      stepNumber: number;
      delayHours: number;
      channel: 'email' | 'whatsapp' | 'sms';
      subject: string;
      body: string;
    }>;
  }

  const [dripMode, setDripMode] = useState<'behavioral' | 'stage'>('behavioral');
  const [behavioralDrips, setBehavioralDrips] = useState<BehavioralDripItem[]>([
    {
      id: 'bdrip-1',
      title: 'POS Pro & GST Billing Suite High-Intent Buyer Sequence',
      triggerType: 'product_view',
      targetEntityTitle: 'Succezo POS Pro & GST Billing Suite',
      thresholdCount: 2,
      active: true,
      enrolledCount: 38,
      steps: [
        {
          stepNumber: 1,
          delayHours: 1,
          channel: 'email',
          subject: 'Technical Solution Brief: Multi-Branch POS Pro & e-Invoice Sync',
          body: 'Dear {{client_name}},\n\nOur solutions team in Bengaluru noted your evaluation of the Succezo POS Pro & GST Billing Suite. We have enclosed the hardware compatibility sheet and GST e-Invoicing rollout checklist for your review.',
        },
        {
          stepNumber: 2,
          delayHours: 24,
          channel: 'whatsapp',
          subject: 'Guided Workspace Walkthrough & Sandbox Provisioning',
          body: 'Hello {{client_name}}. Would you like to schedule a 20-minute live walkthrough of the multi-warehouse POS and automated ledger workflow with our Bengaluru or Mumbai team?',
        },
        {
          stepNumber: 3,
          delayHours: 72,
          channel: 'email',
          subject: 'Priority Enterprise Onboarding Slot Reservation',
          body: 'Dear {{client_name}},\n\nYour enterprise onboarding slot for {{company}} is ready for confirmation. As a {{vip_tier}} account, priority migration support is active for the next 48 hours.',
        },
      ],
    },
    {
      id: 'bdrip-2',
      title: 'Automated GST Compliance & Ledger Playbook Drip',
      triggerType: 'blog_read',
      targetEntityTitle: 'Scaling Multi-Branch Retail & GST Reconciliation',
      thresholdCount: 1,
      active: true,
      enrolledCount: 64,
      steps: [
        {
          stepNumber: 1,
          delayHours: 2,
          channel: 'email',
          subject: 'Finance Ops Guide: Automated CGST/SGST & IGST Ledger Posting',
          body: 'Dear {{client_name}},\n\nThank you for reading our operations brief. We have included an interactive checklist for real-time HSN/SAC tax reconciliation across branches.',
        },
        {
          stepNumber: 2,
          delayHours: 48,
          channel: 'email',
          subject: 'Regional Operators Roundtable Invitation',
          body: 'Dear {{client_name}},\n\nJoin our Finance & Ops engineering team for a live Q&A on hybrid offline-resilient POS and cloud ledger replication.',
        },
      ],
    },
    {
      id: 'bdrip-3',
      title: 'Enterprise Hybrid Cloud & Logistics Suite Follow-Up',
      triggerType: 'product_view',
      targetEntityTitle: 'Succezo Enterprise Hybrid Edge Node',
      thresholdCount: 2,
      active: true,
      enrolledCount: 19,
      steps: [
        {
          stepNumber: 1,
          delayHours: 1,
          channel: 'email',
          subject: 'Deployment Architecture & SLA Brief: Hybrid Cloud Edge',
          body: 'Dear {{client_name}},\n\nFollowing your review of the Enterprise Hybrid Edge Node, our architecture team prepared a summary covering PostgreSQL replication, local WAL failover, and RBAC audit trails.',
        },
        {
          stepNumber: 2,
          delayHours: 36,
          channel: 'whatsapp',
          subject: 'Dedicated Solutions Architect Consultation',
          body: 'Hello {{client_name}}. Our deployment team is available this week if you would like a tailored sizing estimate for your branches.',
        },
      ],
    },
  ]);

  // Drip Builder Modal / Form State
  const [isBuildingDrip, setIsBuildingDrip] = useState(false);
  const [newDripTitle, setNewDripTitle] = useState('');
  const [newDripTriggerType, setNewDripTriggerType] = useState<BehavioralDripItem['triggerType']>('product_view');
  const [newDripTargetEntity, setNewDripTargetEntity] = useState('Succezo POS Pro & GST Billing Suite');
  const [newDripThreshold, setNewDripThreshold] = useState<number>(2);
  const [newDripSteps, setNewDripSteps] = useState<BehavioralDripItem['steps']>([
    {
      stepNumber: 1,
      delayHours: 1,
      channel: 'email',
      subject: 'Solution Follow-up from Succezo Operations',
      body: 'Dear {{client_name}},\n\nWe noticed your interest in {{product_interest}}. Our solutions team has prepared a tailored implementation brief for your organization.',
    },
    {
      stepNumber: 2,
      delayHours: 24,
      channel: 'whatsapp',
      subject: 'Solutions Team Follow-up',
      body: 'Hello {{client_name}}. Would you like to book a live product demo with our regional hub?',
    },
  ]);

  // Simulation State
  const [simulatingDripId, setSimulatingDripId] = useState<string | null>(null);
  const [simResultsLog, setSimResultsLog] = useState<string[]>([]);
  const SUPPORTED_TOKENS = [
    { token: '{{client_name}}', label: 'Contact Full Name', sample: 'Aarav Sharma' },
    { token: '{{company}}', label: 'Company / Organization', sample: 'Sharma Retail & Logistics Pvt Ltd' },
    { token: '{{vip_tier}}', label: 'Account Tier', sample: 'Enterprise' },
    { token: '{{exclusive_pass}}', label: 'Promo / Access Code', sample: 'SUZ-ENT-2026' },
    { token: '{{deal_value}}', label: 'Committed Value', sample: '1,85,000' },
    { token: '{{product_interest}}', label: 'Product / Plan', sample: 'Succezo POS Pro Bundle' },
    { token: '{{concierge_name}}', label: 'Account Manager', sample: 'Arjun Mehta (Solutions Lead)' },
  ];

  // Token interpolation helper
  const interpolateTokens = (text: string, patron: CustomerProfile360 | null) => {
    if (!patron) return text;
    return text
      .replace(/{{client_name}}/g, patron.name)
      .replace(/{{company}}/g, patron.company)
      .replace(/{{vip_tier}}/g, patron.tier)
      .replace(/{{exclusive_pass}}/g, `SUZ-${patron.tier.toUpperCase()}-${patron.name.split(' ')[0].toUpperCase()}-2026`)
      .replace(/{{deal_value}}/g, (patron.dealValue || 185000).toLocaleString())
      .replace(/{{product_interest}}/g, patron.deals?.[0]?.title || 'Succezo POS Pro Bundle')
      .replace(/{{concierge_name}}/g, patron.assignedStaff || 'Arjun Mehta (Solutions Lead)');
  };

  const selectedPreviewPatron = customers.find((c) => c.id === selectedPreviewPatronId) || customers[0] || null;

  // -------------------------------------------------------------
  // CALENDAR AGGREGATION ENGINE
  // -------------------------------------------------------------
  const allEvents: CalendarMarketingEvent[] = [
    // 1. Email & Omnichannel Campaigns
    ...campaigns.map((c) => {
      const isEmailOnly = c.channels.length === 1 && c.channels[0] === 'smtp';
      const isOmni = c.channels.length > 1;
      const datePart = (c.scheduledDate || c.dispatchedAt || c.createdAt || '2026-11-01').split(' ')[0];
      const timePart = (c.scheduledDate || c.dispatchedAt || '').split(' ')[1] || '10:00';

      return {
        id: c.id,
        sourceType: 'campaign' as const,
        title: c.title,
        channelType: isEmailOnly ? ('email' as const) : isOmni ? ('omnichannel' as const) : ('email' as const),
        channels: c.channels,
        date: datePart,
        time: timePart,
        status: (c.status || 'scheduled') as CalendarMarketingEvent['status'],
        targetAudience: c.targetAudience,
        subject: c.subject,
        body: c.bodyText,
        rawCampaign: c,
      };
    }),
    // 2. Social Media Posts
    ...socialPosts.map((s) => {
      const datePart = (s.scheduledDate || '2026-11-01').split(' ')[0];
      const timePart = (s.scheduledDate || '').split(' ')[1] || '14:00';

      return {
        id: s.id,
        sourceType: 'social' as const,
        title: s.title,
        channelType: 'social' as const,
        channels: s.platforms,
        date: datePart,
        time: timePart,
        status: (s.status === 'published' ? 'published' : 'scheduled') as CalendarMarketingEvent['status'],
        targetAudience: s.platforms.map((p) => p.toUpperCase()).join(', '),
        body: s.content,
        mediaUrl: s.mediaUrl,
        rawSocialPost: s,
      };
    }),
  ];

  // Filter events according to active filters
  const filteredEvents = allEvents.filter((ev) => {
    if (calendarChannelFilter !== 'all' && ev.channelType !== calendarChannelFilter) {
      return false;
    }
    if (calendarStatusFilter === 'scheduled' && ev.status !== 'scheduled') {
      return false;
    }
    if (calendarStatusFilter === 'dispatched' && (ev.status === 'scheduled' || ev.status === 'draft')) {
      return false;
    }
    return true;
  });

  // Calculate Calendar Month Days
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay(); // 0 is Sunday
  const startDayOffset = (firstDayOfWeek + 6) % 7;
  const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate();

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleJumpToToday = () => {
    setCurrentYear(2026);
    setCurrentMonth(10); // November 2026
  };

  // Open Scheduler pre-filled with a specific day
  const handleOpenScheduleForDate = (dayNum: number) => {
    const monthStr = String(currentMonth + 1).padStart(2, '0');
    const dayStr = String(dayNum).padStart(2, '0');
    setSchedDate(`${currentYear}-${monthStr}-${dayStr}`);
    setIsScheduleModalOpen(true);
  };

  // Open Template in Editor
  const handleOpenTemplateEditor = (template: EmailCampaignTemplate) => {
    setEditingTemplate(template);
    setIsCreatingTemplate(false);
    setTemplateEditorName(template.name);
    setTemplateEditorCategory(template.category);
    setTemplateEditorSubject(template.subject);
    setTemplateEditorPreviewText(template.previewText || '');
    setTemplateEditorHtml(template.htmlContent);
  };

  // Create New Template
  const handleCreateNewTemplate = () => {
    setEditingTemplate(null);
    setIsCreatingTemplate(true);
    setTemplateEditorName('Bespoke Atelier Luxury Announcement');
    setTemplateEditorCategory('invitation');
    setTemplateEditorSubject('Succezo Business OS — Confidential Briefing for {{client_name}}');
    setTemplateEditorPreviewText('Exclusive private viewing dossier.');
    setTemplateEditorHtml(DEFAULT_EMAIL_TEMPLATES[0].htmlContent);
  };

  // Insert token at cursor in template editor HTML
  const handleInsertToken = (token: string) => {
    setTemplateEditorHtml((prev) => prev + ` ${token} `);
  };

  // Insert HTML snippet
  const handleInsertSnippet = (snippetType: 'gold_btn' | 'specs_grid' | 'vault_box' | 'footer') => {
    let snippet = '';
    switch (snippetType) {
      case 'gold_btn':
        snippet = `\n<div style="text-align: center; margin: 28px 0;">\n  <a href="https://succezo.app/portal" style="background-color: #d4af37; color: #0a0a0a; text-decoration: none; font-size: 13px; font-weight: 600; padding: 12px 28px; border-radius: 4px; display: inline-block;">Confirm Action</a>\n</div>\n`;
        break;
      case 'specs_grid':
        snippet = `\n<table width="100%" cellpadding="0" cellspacing="0" style="margin: 20px 0;">\n  <tr>\n    <td style="padding: 8px; background: #171717; border: 1px solid #262626; border-radius: 4px;">\n      <span style="font-size: 10px; color: #737373; font-family: monospace;">MATERIAL</span>\n      <div style="font-size: 13px; color: #ffffff; font-weight: 600;">Solid Platinum 950</div>\n    </td>\n    <td style="padding: 8px; background: #171717; border: 1px solid #262626; border-radius: 4px; margin-left: 8px;">\n      <span style="font-size: 10px; color: #737373; font-family: monospace;">ALLOCATION</span>\n      <div style="font-size: 13px; color: #d4af37; font-weight: 600;">Numbered 1 of 6</div>\n    </td>\n  </tr>\n</table>\n`;
        break;
      case 'vault_box':
        snippet = `\n<div style="background: #171614; border: 1px solid #332d1e; border-left: 3px solid #d4af37; padding: 16px; border-radius: 4px; margin: 20px 0; font-family: monospace; font-size: 12px;">\n  <div style="color: #d4af37; font-size: 10px; text-transform: uppercase;">CRYPTOGRAPHIC VAULT SEAL</div>\n  <div style="color: #ffffff; font-size: 14px; font-weight: 700; margin-top: 4px;">{{exclusive_pass}}</div>\n  <div style="color: #737373; font-size: 11px; margin-top: 4px;">Insured Brink’s Escort · Custody Mandate</div>\n</div>\n`;
        break;
      case 'footer':
        snippet = `\n<div style="padding: 24px 0; border-top: 1px solid #1f1f1f; text-align: center; font-size: 10px; font-family: monospace; color: #525252;">\n  SUCCEZO BUSINESS OS · BENGALURU & MUMBAI HUBS · ENTERPRISE COMMUNICATIONS\n</div>\n`;
        break;
    }
    setTemplateEditorHtml((prev) => prev + snippet);
  };

  // Generate AI Sentiment Analysis & Daily Engagement Trend Report
  const handleGenerateDailySentimentReport = async () => {
    setIsLoadingSentimentReport(true);
    try {
      const res = await authorizedFetch('/api/marketing/sentiment-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName: 'Succezo Business OS',
          channelFilter: sentimentChannelFilter,
          timeframe: '24h',
        }),
      });
      const data = await res.json();
      if (data && data.success) {
        setSentimentReport({
          reportDate: data.reportDate || new Date().toISOString().split('T')[0],
          perceptionIndex: data.perceptionIndex || 96.5,
          netPromoterScore: data.netPromoterScore || 85,
          sentimentBreakdown: data.sentimentBreakdown || { positive: 90, neutral: 8, critical: 2 },
          executiveSummary: data.executiveSummary || 'Executive intelligence synthesis completed.',
          viralMoments: data.viralMoments || [],
          emergingTopics: data.emergingTopics || [],
          strategicDirectives: data.strategicDirectives || [],
        });
        setActionNotice('Daily AI Sentiment & Engagement Trend Report refreshed via Gemini Intelligence!');
        setTimeout(() => setActionNotice(null), 5000);
      }
    } catch (err) {
      console.error('Sentiment report error:', err);
    } finally {
      setIsLoadingSentimentReport(false);
    }
  };

  // Refine HTML with Gemini AI
  const handleRefineTemplateWithAi = async () => {
    setIsRefiningAiTemplate(true);
    try {
      const res = await authorizedFetch('/api/gemini/marketing-pitch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: '{{client_name}}',
          clientTier: 'Sovereign Wealth Patron',
          productInterest: templateEditorName,
          targetChannel: 'smtp',
          brandTone: 'Refined, authoritative Haute Horlogerie & Sovereign Infrastructure luxury formatting',
        }),
      });
      const data = await res.json();
      if (data?.pitch) {
        // Inject into current template body
        const updatedHtml = templateEditorHtml.replace(
          /<p>.*<\/p>/s,
          `<p>${data.pitch}</p>`
        );
        setTemplateEditorHtml(updatedHtml);
        setActionNotice('Template copy elevated with Gemini Luxury AI!');
        setTimeout(() => setActionNotice(null), 4000);
      }
    } catch (err) {
      console.error('AI refinement error:', err);
    } finally {
      setIsRefiningAiTemplate(false);
    }
  };

  // Save Template
  const handleSaveTemplate = () => {
    if (!templateEditorName || !templateEditorHtml) return;

    const templateToSave: EmailCampaignTemplate = {
      id: editingTemplate ? editingTemplate.id : `tmpl-${Date.now()}`,
      name: templateEditorName,
      category: templateEditorCategory,
      subject: templateEditorSubject,
      previewText: templateEditorPreviewText,
      htmlContent: templateEditorHtml,
      variables: SUPPORTED_TOKENS.map((t) => t.token.replace(/[{}]/g, '')),
      updatedAt: new Date().toISOString().split('T')[0],
      author: 'Atelier Creative Director',
    };

    setTemplatesList((prev) => {
      const exists = prev.some((t) => t.id === templateToSave.id);
      return exists
        ? prev.map((t) => (t.id === templateToSave.id ? templateToSave : t))
        : [templateToSave, ...prev];
    });

    if (onSaveEmailTemplate) {
      onSaveEmailTemplate(templateToSave);
    }

    setEditingTemplate(null);
    setIsCreatingTemplate(false);
    setActionNotice(`Email Template '${templateEditorName}' saved successfully!`);
    setTimeout(() => setActionNotice(null), 5000);
  };

  // Clone Template
  const handleCloneTemplate = (tmpl: EmailCampaignTemplate) => {
    const cloned: EmailCampaignTemplate = {
      ...tmpl,
      id: `tmpl-${Date.now()}`,
      name: `${tmpl.name} (Copy)`,
      updatedAt: new Date().toISOString().split('T')[0],
    };
    setTemplatesList([cloned, ...templatesList]);
    setActionNotice(`Template '${tmpl.name}' cloned!`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Delete Template
  const handleDeleteTemplate = (id: string, name: string) => {
    setTemplatesList((prev) => prev.filter((t) => t.id !== id));
    if (onDeleteEmailTemplate) onDeleteEmailTemplate(id);
    setActionNotice(`Template '${name}' deleted.`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Use Template directly in Campaign Scheduler
  const handleUseTemplateInScheduler = (tmpl: EmailCampaignTemplate) => {
    setScheduleEventType('email');
    setSchedTitle(tmpl.name);
    setSchedSubject(tmpl.subject);
    setSchedBody(tmpl.htmlContent);
    setIsScheduleModalOpen(true);
  };

  // Test send template via SMTP relay
  const handleTestSendTemplate = async (tmpl: EmailCampaignTemplate) => {
    setIsSubmitting(true);
    try {
      const recipient = selectedPreviewPatron?.email || 'alexander@wright-holdings.ch';
      const renderedHtml = interpolateTokens(tmpl.htmlContent, selectedPreviewPatron);

      await authorizedFetch('/api/marketing/campaign/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `[TEST] ${tmpl.name}`,
          channels: ['smtp'],
          recipientsCount: 1,
          bodyText: renderedHtml,
        }),
      });

      setActionNotice(`Live test email successfully dispatched via SMTP Relay to ${recipient}!`);
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err) {
      console.error('Test email failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // AI Luxury Pitch Generator for Campaign Scheduler
  const handleGenerateAiPitch = async (targetType: 'email' | 'social') => {
    setIsGeneratingAiPitch(true);
    try {
      const res = await authorizedFetch('/api/gemini/marketing-pitch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: targetType === 'email' ? '{{client_name}}' : 'Succezo Business OS Clients',
          clientTier: aiClientPersona,
          productInterest: aiProductInterest,
          targetChannel: targetType === 'email' ? 'smtp' : schedSocialPlatforms[0] || 'instagram',
          brandTone: 'Refined, authoritative luxury without corporate clichés',
        }),
      });
      const data = await res.json();
      if (data?.pitch) {
        setSchedBody(data.pitch);
      }
    } catch (err) {
      console.error('Failed to generate pitch:', err);
    } finally {
      setIsGeneratingAiPitch(false);
    }
  };

  // Submit Scheduled Event (Email Campaign or Social Post)
  const handleScheduleSubmit = async (dispatchImmediate = false) => {
    if (!schedTitle || !schedBody) return;
    setIsSubmitting(true);

    const scheduledDateTime = `${schedDate} ${schedTime}`;

    try {
      if (scheduleEventType === 'email') {
        const campaignStatus: 'dispatched' | 'scheduled' = dispatchImmediate ? 'dispatched' : 'scheduled';
        const newCampaign: MarketingCampaign = {
          id: `cmp-${Date.now()}`,
          title: schedTitle,
          channels: schedChannels,
          targetAudience: schedAudience,
          subject: schedSubject || schedTitle,
          bodyText: schedBody,
          status: campaignStatus,
          createdAt: new Date().toISOString().split('T')[0],
          scheduledDate: scheduledDateTime,
          dispatchedAt: dispatchImmediate ? scheduledDateTime : undefined,
          metrics: {
            sent: dispatchImmediate ? customers.length : 0,
            delivered: dispatchImmediate ? customers.length : 0,
            opened: 0,
            converted: 0,
          },
        };

        if (dispatchImmediate) {
          await authorizedFetch('/api/marketing/campaign/dispatch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: schedTitle,
              channels: schedChannels,
              recipientsCount: customers.length,
              bodyText: schedBody,
            }),
          });
        }

        onAddCampaign(newCampaign);
        setActionNotice(
          `Automated Email Campaign '${schedTitle}' ${
            dispatchImmediate ? 'dispatched immediately' : `scheduled for ${scheduledDateTime}`
          }!`
        );
      } else {
        const socialStatus: 'published' | 'scheduled' = dispatchImmediate ? 'published' : 'scheduled';
        const newSocialPost: SocialPostItem = {
          id: `soc-${Date.now()}`,
          title: schedTitle,
          platforms: schedSocialPlatforms,
          content: schedBody,
          mediaUrl: schedMediaUrl,
          scheduledDate: scheduledDateTime,
          status: socialStatus,
          engagement: {
            impressions: dispatchImmediate ? 1800 : 0,
            likes: dispatchImmediate ? 140 : 0,
            shares: dispatchImmediate ? 24 : 0,
            comments: dispatchImmediate ? 9 : 0,
          },
          sentiment: 'Luxury Affinity',
        };

        if (dispatchImmediate) {
          await authorizedFetch('/api/social/publish', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ post: newSocialPost }),
          });
        }

        if (onAddSocialPost) {
          onAddSocialPost(newSocialPost);
        }
        setActionNotice(
          `Social Media Post '${schedTitle}' ${
            dispatchImmediate ? 'published immediately' : `scheduled for ${scheduledDateTime}`
          }!`
        );
      }

      setIsScheduleModalOpen(false);
      setSchedTitle('');
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err) {
      console.error('Schedule failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Immediate Test Dispatch for an Inspected Event
  const handleTriggerTestDispatch = async (event: CalendarMarketingEvent) => {
    setIsSubmitting(true);
    try {
      if (event.sourceType === 'campaign' && event.rawCampaign) {
        await authorizedFetch('/api/marketing/campaign/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: event.title,
            channels: event.channels,
            recipientsCount: customers.length,
            bodyText: event.body,
          }),
        });

        const updated: MarketingCampaign = {
          ...event.rawCampaign,
          status: 'dispatched',
          dispatchedAt: 'Just now (Test Dispatch)',
          metrics: {
            sent: customers.length,
            delivered: customers.length,
            opened: Math.floor(customers.length * 0.8),
            converted: Math.floor(customers.length * 0.2),
          },
        };

        if (onUpdateCampaign) {
          onUpdateCampaign(updated);
        }
        setInspectedEvent(null);
        setActionNotice(`Test broadcast '${event.title}' successfully dispatched to ${customers.length} patrons!`);
      } else if (event.sourceType === 'social' && event.rawSocialPost) {
        await authorizedFetch('/api/social/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ post: event.rawSocialPost }),
        });

        const updated: SocialPostItem = {
          ...event.rawSocialPost,
          status: 'published',
          engagement: {
            impressions: 2400,
            likes: 180,
            shares: 34,
            comments: 12,
          },
        };

        if (onUpdateSocialPost) {
          onUpdateSocialPost(updated);
        }
        setInspectedEvent(null);
        setActionNotice(`Social broadcast '${event.title}' published live across ${event.channels.join(', ')}!`);
      }
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err) {
      console.error('Dispatch error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Save Rescheduled Date
  const handleSaveReschedule = (event: CalendarMarketingEvent) => {
    if (!rescheduleDateInput) return;
    if (event.sourceType === 'campaign' && event.rawCampaign && onUpdateCampaign) {
      const updated: MarketingCampaign = {
        ...event.rawCampaign,
        scheduledDate: rescheduleDateInput,
        status: 'scheduled',
      };
      onUpdateCampaign(updated);
    } else if (event.sourceType === 'social' && event.rawSocialPost && onUpdateSocialPost) {
      const updated: SocialPostItem = {
        ...event.rawSocialPost,
        scheduledDate: rescheduleDateInput,
        status: 'scheduled',
      };
      onUpdateSocialPost(updated);
    }
    setIsRescheduling(false);
    setInspectedEvent(null);
    setActionNotice(`Event rescheduled to ${rescheduleDateInput}!`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Cancel / Delete Scheduled Event
  const handleDeleteEvent = (event: CalendarMarketingEvent) => {
    if (event.sourceType === 'campaign' && onDeleteCampaign) {
      onDeleteCampaign(event.id);
    } else if (event.sourceType === 'social' && onDeleteSocialPost) {
      onDeleteSocialPost(event.id);
    }
    setInspectedEvent(null);
    setActionNotice(`Event '${event.title}' removed from marketing schedule.`);
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Instant Campaign Dispatch
  const handleInstantDispatchCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instantTitle || !instantBody) return;
    setIsSubmitting(true);

    try {
      await authorizedFetch('/api/marketing/campaign/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: instantTitle,
          channels: instantChannels,
          recipientsCount: customers.length,
          bodyText: instantBody,
        }),
      });

      const newCmp: MarketingCampaign = {
        id: `cmp-${Date.now()}`,
        title: instantTitle,
        channels: instantChannels,
        targetAudience: instantAudience,
        bodyText: instantBody,
        status: 'dispatched',
        createdAt: new Date().toISOString().split('T')[0],
        dispatchedAt: 'Just now',
        metrics: {
          sent: customers.length,
          delivered: customers.length,
          opened: Math.floor(customers.length * 0.85),
          converted: Math.floor(customers.length * 0.25),
        },
      };

      onAddCampaign(newCmp);
      setActionNotice(
        `Campaign '${instantTitle}' successfully dispatched to ${customers.length} patrons!`
      );
      setTimeout(() => setActionNotice(null), 5000);
      setInstantTitle('');
    } catch (err) {
      console.error('Dispatch failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Create VIP Code
  const handleCreateVipCode = (e: React.FormEvent) => {
    e.preventDefault();
    const newCode: VipAllocationCode = {
      id: `vip-${Date.now()}`,
      code: vipCodeInput.toUpperCase().replace(/\s+/g, '-'),
      recipientName: vipRecipient,
      discountPercentage: vipDiscount,
      allocationTier: vipTier,
      maxUses: 1,
      usedCount: 0,
      expiresAt: '2026-12-31',
      active: true,
    };
    onAddVipCode(newCode);
    setIsCreatingVip(false);
    setVipCodeInput('');
  };

  const handleCopyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeId(id);
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  const scheduledCount = allEvents.filter((e) => e.status === 'scheduled').length;
  const emailScheduledCount = allEvents.filter((e) => e.channelType === 'email' && e.status === 'scheduled').length;
  const socialScheduledCount = allEvents.filter((e) => e.channelType === 'social' && e.status === 'scheduled').length;

  return (
    <div className="space-y-6">
      {/* Sub-Tabs: Calendar View, Campaigns Studio, Email Templates, Drips, VIP, Config */}
      <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
        <div className="flex items-center gap-1 text-xs font-medium overflow-x-auto">
          {[
            { id: 'calendar', label: `Visual Calendar (${allEvents.length})`, icon: CalendarDays },
            { id: 'smart_schedule', label: 'Smart Scheduling', icon: Sparkles },
            { id: 'sentiment', label: 'AI Sentiment Radar', icon: TrendingUp },
            { id: 'templates', label: `Email Templates (${templatesList.length})`, icon: LayoutTemplate },
            { id: 'campaigns', label: `Campaign Studio (${campaigns.length})`, icon: Send },
            { id: 'drips', label: `Drip Workflows (${dripRules.length})`, icon: Zap },
            { id: 'vip', label: `VIP Pass Codes (${vipCodes.length})`, icon: Ticket },
            { id: 'config', label: 'Channel Credentials', icon: Settings2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-neutral-200 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Global Quick Action: Schedule New Campaign / Post */}
        <button
          onClick={() => {
            setSchedDate(`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-15`);
            setIsScheduleModalOpen(true);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors whitespace-nowrap shrink-0 shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Schedule Campaign or Post</span>
        </button>
      </div>

      {actionNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-emerald-700 dark:text-emerald-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ==============================================================
          1. VISUAL CAMPAIGN CALENDAR VIEW TAB
         ============================================================== */}
      {activeTab === 'calendar' && (
        <div className="space-y-4">
          {/* Calendar KPI & Quick Filter Ribbon */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Total Scheduled Queue</span>
              <div className="text-xl font-bold font-mono text-neutral-950 dark:text-neutral-100 mt-1">{scheduledCount} Events</div>
              <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono mt-0.5 block">Pending automated execution</span>
            </div>

            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Automated Email (SMTP)</span>
              <div className="text-xl font-bold font-mono text-sky-700 dark:text-sky-400 mt-1">{emailScheduledCount} Scheduled</div>
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono mt-0.5 block">High-affinity luxury patron dispatches</span>
            </div>

            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Social Media Posts</span>
              <div className="text-xl font-bold font-mono text-pink-700 dark:text-pink-400 mt-1">{socialScheduledCount} Scheduled</div>
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono mt-0.5 block">IG, LinkedIn, Twitter/X & WhatsApp</span>
            </div>

            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Next Upcoming Trigger</span>
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mt-1.5 truncate">
                {allEvents.find((e) => e.status === 'scheduled')?.title || 'No upcoming events'}
              </div>
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono mt-0.5 block">
                {allEvents.find((e) => e.status === 'scheduled')?.date} · {allEvents.find((e) => e.status === 'scheduled')?.time}
              </span>
            </div>
          </div>

          {/* Calendar Navigation & Filter Controls Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            {/* Month & Year Navigation */}
            <div className="flex items-center gap-2">
              <button
                onClick={handlePrevMonth}
                className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent rounded cursor-pointer transition-colors"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 px-2">
                <CalendarIcon className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 tracking-wide">
                  {monthNames[currentMonth]} {currentYear}
                </span>
              </div>

              <button
                onClick={handleNextMonth}
                className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent rounded cursor-pointer transition-colors"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                onClick={handleJumpToToday}
                className="px-2 py-1 text-[11px] font-mono text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent rounded cursor-pointer transition-colors ml-1"
              >
                Today
              </button>
            </div>

            {/* Channel and Status Filter Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Channel Filter */}
              <div className="flex items-center gap-1 bg-white dark:bg-neutral-950 p-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-xs">
                {[
                  { id: 'all', label: 'All Channels' },
                  { id: 'email', label: 'Automated Email' },
                  { id: 'social', label: 'Social Media' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setCalendarChannelFilter(f.id as any)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      calendarChannelFilter === f.id
                        ? 'bg-neutral-200 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-semibold shadow-sm'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 bg-white dark:bg-neutral-950 p-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-xs">
                {[
                  { id: 'all', label: 'All Status' },
                  { id: 'scheduled', label: 'Scheduled' },
                  { id: 'dispatched', label: 'Executed' },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setCalendarStatusFilter(s.id as any)}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      calendarStatusFilter === s.id
                        ? 'bg-neutral-200 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-semibold shadow-sm'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 7-Day Weekday Header */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-mono text-neutral-500 dark:text-neutral-400 uppercase py-1 border-b border-neutral-200 dark:border-neutral-800">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <div key={day} className="py-1 font-semibold tracking-wider">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Monthly Matrix Grid */}
          <div className="grid grid-cols-7 gap-1.5 min-h-[560px]">
            {Array.from({ length: startDayOffset }).map((_, idx) => {
              const dayNum = prevMonthDays - startDayOffset + idx + 1;
              return (
                <div
                  key={`prev-${idx}`}
                  className="p-2 bg-neutral-100/60 dark:bg-neutral-950/20 border border-neutral-200/70 dark:border-neutral-900/40 rounded-md text-neutral-400 dark:text-neutral-700 min-h-[105px] select-none"
                >
                  <span className="text-[11px] font-mono">{dayNum}</span>
                </div>
              );
            })}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const monthStr = String(currentMonth + 1).padStart(2, '0');
              const dayStr = String(dayNum).padStart(2, '0');
              const dateString = `${currentYear}-${monthStr}-${dayStr}`;
              const isToday = currentYear === 2026 && currentMonth === 10 && dayNum === 7;
              const dayEvents = filteredEvents.filter((ev) => ev.date === dateString);

              return (
                <div
                  key={`curr-${dayNum}`}
                  className={`group relative p-2 rounded-md border transition-all flex flex-col justify-between min-h-[115px] ${
                    isToday
                      ? 'bg-amber-50/70 dark:bg-neutral-900/90 border-amber-500 dark:border-amber-500/60 ring-1 ring-amber-400/30 shadow-md'
                      : 'bg-white dark:bg-neutral-900/40 border-neutral-200 dark:border-neutral-800/80 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1">
                      <span
                        className={`text-xs font-mono font-bold ${
                          isToday ? 'text-amber-800 dark:text-amber-300' : 'text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {dayNum}
                      </span>
                      {isToday && (
                        <span className="text-[9px] font-mono text-amber-700 dark:text-amber-400 uppercase tracking-tight">
                          Today
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => handleOpenScheduleForDate(dayNum)}
                      title={`Schedule event for ${dateString}`}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-neutral-500 dark:text-neutral-400 hover:text-amber-700 dark:hover:text-amber-300 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-opacity cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[90px] pr-0.5">
                    {dayEvents.map((ev) => {
                      const isEmail = ev.channelType === 'email';
                      const isDispatched = ev.status === 'dispatched' || ev.status === 'published';

                      return (
                        <div
                          key={ev.id}
                          onClick={() => {
                            setInspectedEvent(ev);
                            setRescheduleDateInput(ev.date + ' ' + (ev.time || '12:00'));
                            setIsRescheduling(false);
                          }}
                          className={`p-1.5 rounded border text-[10px] leading-tight cursor-pointer transition-all hover:scale-[1.02] shadow-sm ${
                            isEmail
                              ? isDispatched
                                ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900/60 text-sky-900 dark:text-sky-300 hover:border-sky-500'
                                : 'bg-sky-100 dark:bg-sky-950/70 border-sky-300 dark:border-sky-700/80 text-sky-950 dark:text-sky-200 hover:border-sky-500 dark:hover:border-sky-400 ring-1 ring-sky-400/20'
                              : isDispatched
                              ? 'bg-pink-50 dark:bg-pink-950/40 border-pink-200 dark:border-pink-900/60 text-pink-900 dark:text-pink-300 hover:border-pink-500'
                              : 'bg-pink-100 dark:bg-pink-950/70 border-pink-300 dark:border-pink-700/80 text-pink-950 dark:text-pink-200 hover:border-pink-500 dark:hover:border-pink-400 ring-1 ring-pink-400/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <div className="flex items-center gap-1 font-mono text-[9px] font-semibold uppercase truncate">
                              {isEmail ? (
                                <Mail className="w-2.5 h-2.5 shrink-0 text-sky-700 dark:text-sky-400" />
                              ) : (
                                <Share2 className="w-2.5 h-2.5 shrink-0 text-pink-700 dark:text-pink-400" />
                              )}
                              <span>{isEmail ? 'EMAIL' : 'SOCIAL'}</span>
                            </div>

                            <span className="font-mono text-[9px] text-neutral-600 dark:text-neutral-400 shrink-0">
                              {ev.time || '10:00'}
                            </span>
                          </div>

                          <div className="font-medium text-neutral-950 dark:text-neutral-100 truncate">{ev.title}</div>

                          <div className="flex items-center justify-between text-[9px] font-mono text-neutral-600 dark:text-neutral-400 mt-0.5">
                            <span className="truncate max-w-[80px]">
                              {ev.channels.join('·')}
                            </span>
                            <span
                              className={`font-semibold uppercase ${
                                isDispatched ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {ev.status}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between text-xs text-neutral-600 dark:text-neutral-400 p-3 bg-neutral-50 dark:bg-neutral-900/30 border border-neutral-200 dark:border-neutral-800 rounded-lg font-mono">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500 dark:bg-sky-400"></span>
                <span>Automated Email Campaigns (SMTP Relay)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-pink-500 dark:bg-pink-400"></span>
                <span>Social Media Posts (IG, LinkedIn, X, WhatsApp)</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-amber-700 dark:text-amber-400">● Pending Execution</span>
              <span className="text-emerald-700 dark:text-emerald-400">● Executed / Published</span>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          2. LUXURY EMAIL TEMPLATES STUDIO & LIVE EDITOR TAB
         ============================================================== */}
      {activeTab === 'templates' && (
        <div className="space-y-6">
          {/* Header Action Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>Luxury HTML Email Template Studio</span>
              </h4>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Design, preview, and save reusable HTML luxury email drafts with live patron token interpolation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <DataPortabilityBar
                entityLabel="templates"
                onImportRows={handleImportTemplates}
                onExportCsv={() =>
                  exportToCsv(
                    'sest-email-templates',
                    templatesList,
                    [
                      { key: 'id', header: 'id' },
                      { key: 'name', header: 'name' },
                      { key: 'category', header: 'category' },
                      { key: 'subject', header: 'subject' },
                      { key: 'previewText', header: 'previewText' },
                      { key: 'variables', header: 'variables', accessor: (t) => t.variables.join(';') },
                      { key: 'updatedAt', header: 'updatedAt' },
                    ]
                  )
                }
                onExportJson={() => exportToJson('sest-email-templates', templatesList)}
              />
              <button
                onClick={handleCreateNewTemplate}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create New Template</span>
              </button>
            </div>
          </div>

          {/* Template Grid or Live Editor Split View */}
          {editingTemplate || isCreatingTemplate ? (
            /* ACTIVE TEMPLATE LIVE EDITOR */
            <div className="bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden shadow-2xl">
              {/* Editor Top Bar */}
              <div className="px-6 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/80 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                    <Code className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    <span>{editingTemplate ? `Editing: ${editingTemplate.name}` : 'New Luxury Email Template'}</span>
                  </div>
                  <span className="text-xs text-neutral-400 dark:text-neutral-500">|</span>
                  <div className="flex items-center gap-1 bg-white dark:bg-neutral-950 p-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-xs">
                    <button
                      onClick={() => setPreviewDevice('desktop')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer text-[11px] ${
                        previewDevice === 'desktop' ? 'bg-neutral-200 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-semibold' : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      <Monitor className="w-3 h-3" />
                      <span>Desktop (600px)</span>
                    </button>
                    <button
                      onClick={() => setPreviewDevice('mobile')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer text-[11px] ${
                        previewDevice === 'mobile' ? 'bg-neutral-200 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-semibold' : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      <Smartphone className="w-3 h-3" />
                      <span>Mobile (375px)</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setEditingTemplate(null);
                      setIsCreatingTemplate(false);
                    }}
                    className="px-3 py-1.5 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                  >
                    Close Editor
                  </button>
                  <button
                    onClick={handleSaveTemplate}
                    className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Template</span>
                  </button>
                </div>
              </div>

              {/* Editor Workspace Split Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800">
                {/* Left Pane: Code & Settings */}
                <div className="lg:col-span-6 p-6 space-y-4 overflow-y-auto max-h-[700px] text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Template Name</label>
                      <input
                        type="text"
                        required
                        value={templateEditorName}
                        onChange={(e) => setTemplateEditorName(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Category</label>
                      <select
                        value={templateEditorCategory}
                        onChange={(e) => setTemplateEditorCategory(e.target.value as any)}
                        className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300"
                      >
                        <option value="invitation">Private Salon Invitation</option>
                        <option value="escrow">Escrow & Custody Deed</option>
                        <option value="monograph">Complication Monograph</option>
                        <option value="announcement">Infrastructure Briefing</option>
                        <option value="vip_pass">VIP Access Pass</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Subject Header</label>
                    <input
                      type="text"
                      required
                      value={templateEditorSubject}
                      onChange={(e) => setTemplateEditorSubject(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                    />
                  </div>

                  {/* Token Inserters Bar */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] text-neutral-600 dark:text-neutral-400">Insert Variable Tokens</label>
                      <span className="text-[10px] text-neutral-500 font-mono">Click to inject token</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SUPPORTED_TOKENS.map((t) => (
                        <button
                          key={t.token}
                          type="button"
                          onClick={() => handleInsertToken(t.token)}
                          className="px-2 py-0.5 rounded text-[10px] font-mono bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 hover:border-amber-500 dark:hover:border-amber-400/80 text-amber-800 dark:text-amber-300/90 hover:text-amber-950 dark:hover:text-amber-200 cursor-pointer transition-colors"
                          title={`Insert ${t.label}`}
                        >
                          {t.token}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Ready Snippets Inserters */}
                  <div>
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Luxury HTML Component Snippets</label>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleInsertSnippet('gold_btn')}
                        className="px-2.5 py-1 text-[11px] rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-300 cursor-pointer"
                      >
                        + Gold CTA Button
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertSnippet('specs_grid')}
                        className="px-2.5 py-1 text-[11px] rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-300 cursor-pointer"
                      >
                        + 2-Col Specs Grid
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertSnippet('vault_box')}
                        className="px-2.5 py-1 text-[11px] rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-300 cursor-pointer"
                      >
                        + Sealed Vault Box
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertSnippet('footer')}
                        className="px-2.5 py-1 text-[11px] rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-300 cursor-pointer"
                      >
                        + Encrypted Legal Footer
                      </button>
                    </div>
                  </div>

                  {/* Gemini AI Luxury Copy Elevation */}
                  <div className="p-3 bg-amber-50/70 dark:bg-neutral-950 border border-amber-300 dark:border-neutral-800 rounded-lg flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        <span>Elevate Copy & Typography (Gemini AI)</span>
                      </div>
                      <div className="text-[10px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                        Auto-enhances tone with authoritative luxury and bilateral etiquette.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isRefiningAiTemplate}
                      onClick={handleRefineTemplateWithAi}
                      className="px-3 py-1 text-[11px] font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {isRefiningAiTemplate ? 'Refining...' : 'Enhance with AI'}
                    </button>
                  </div>

                  {/* HTML Source Code Editor */}
                  <div>
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Raw HTML Document</label>
                    <textarea
                      rows={14}
                      value={templateEditorHtml}
                      onChange={(e) => setTemplateEditorHtml(e.target.value)}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300 font-mono text-[11px] leading-relaxed focus:outline-none focus:border-amber-500 dark:focus:border-amber-400/80"
                    />
                  </div>
                </div>

                {/* Right Pane: Live Interactive Preview */}
                <div className="lg:col-span-6 p-6 space-y-4 bg-neutral-100/70 dark:bg-neutral-950/60 overflow-y-auto max-h-[700px]">
                  {/* Patron Simulation Header */}
                  <div className="p-3 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">Simulate Token Preview As:</span>
                      <select
                        value={selectedPreviewPatronId}
                        onChange={(e) => setSelectedPreviewPatronId(e.target.value)}
                        className="px-2.5 py-1 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 text-xs font-medium"
                      >
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.company} · {c.tier})
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      onClick={() => {
                        const current = {
                          id: editingTemplate?.id || 'temp',
                          name: templateEditorName,
                          category: templateEditorCategory,
                          subject: templateEditorSubject,
                          htmlContent: templateEditorHtml,
                          variables: [],
                          updatedAt: '2026-11-07',
                          author: 'Concierge',
                        };
                        handleTestSendTemplate(current);
                      }}
                      disabled={isSubmitting}
                      className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 rounded cursor-pointer transition-colors"
                    >
                      <Send className="w-3 h-3 text-sky-700 dark:text-sky-400" />
                      <span>Send SMTP Test</span>
                    </button>
                  </div>

                  {/* Rendered Email Frame */}
                  <div className="flex justify-center">
                    <div
                      className={`border border-neutral-300 dark:border-neutral-800 rounded-lg overflow-hidden bg-white dark:bg-neutral-900/90 shadow-2xl transition-all duration-300 ${
                        previewDevice === 'desktop' ? 'w-full max-w-[600px]' : 'w-[375px]'
                      }`}
                    >
                      {/* Email Client Header Bar */}
                      <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-neutral-900 dark:text-neutral-200 truncate">
                            {interpolateTokens(templateEditorSubject, selectedPreviewPatron)}
                          </span>
                          <span className="text-[10px] font-mono text-neutral-500">Preview Mode</span>
                        </div>
                        <div className="text-[11px] text-neutral-600 dark:text-neutral-400 flex items-center justify-between">
                          <span>
                            From: <strong className="text-neutral-800 dark:text-neutral-300">concierge@succezo.app</strong>
                          </span>
                          <span>To: {selectedPreviewPatron?.email || 'contact@succezo.app'}</span>
                        </div>
                      </div>

                      {/* Rendered HTML Container (Intentional dark canvas for HTML email template output) */}
                      <div
                        className="p-4 overflow-y-auto max-h-[500px] bg-[#0a0a0a]"
                        dangerouslySetInnerHTML={{
                          __html: DOMPurify.sanitize(
                            interpolateTokens(templateEditorHtml, selectedPreviewPatron),
                            { USE_PROFILES: { html: true } }
                          ),
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* TEMPLATE REPOSITORY CARDS GRID */
            <div className="space-y-4">
              {/* Category Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
                {[
                  { id: 'all', label: 'All Templates' },
                  { id: 'invitation', label: 'Salon Invitations' },
                  { id: 'escrow', label: 'Escrow & Deeds' },
                  { id: 'monograph', label: 'Monographs' },
                  { id: 'announcement', label: 'Infrastructure Specs' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setTemplateFilterCategory(cat.id)}
                    className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      templateFilterCategory === cat.id
                        ? 'bg-neutral-200 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <BulkActionBar
                selectedCount={selectedTemplateIds.length}
                totalCount={templatesList.length}
                onSelectAll={() => setSelectedTemplateIds(templatesList.map((t) => t.id))}
                onClearSelection={() => setSelectedTemplateIds([])}
                actions={[
                  {
                    label: 'Clone Selected',
                    variant: 'primary',
                    onClick: () => {
                      const sel = templatesList.filter((t) => selectedTemplateIds.includes(t.id));
                      sel.forEach((t) => handleCloneTemplate(t));
                      setSelectedTemplateIds([]);
                    },
                  },
                  {
                    label: 'Export Selected JSON',
                    onClick: () =>
                      exportToJson(
                        'sest-selected-templates',
                        templatesList.filter((t) => selectedTemplateIds.includes(t.id))
                      ),
                  },
                  { label: 'Delete Selected', variant: 'danger', onClick: handleBulkDeleteTemplates },
                ]}
              />

              {/* Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {templatesList
                  .filter((t) => templateFilterCategory === 'all' || t.category === templateFilterCategory)
                  .map((tmpl) => (
                    <div
                      key={tmpl.id}
                      className="p-5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selectedTemplateIds.includes(tmpl.id)}
                              onChange={() =>
                                setSelectedTemplateIds((prev) =>
                                  prev.includes(tmpl.id) ? prev.filter((id) => id !== tmpl.id) : [...prev, tmpl.id]
                                )
                              }
                              className="accent-amber-500 cursor-pointer"
                            />
                            <span className="text-[10px] font-mono uppercase text-amber-800 dark:text-amber-400 font-bold bg-amber-100 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/40 px-2 py-0.5 rounded">
                              {tmpl.category}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-neutral-500">
                            Updated: {tmpl.updatedAt}
                          </span>
                        </div>

                        <h5 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">{tmpl.name}</h5>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 line-clamp-2">
                          Subject: {tmpl.subject}
                        </p>

                        {/* Tokens List */}
                        <div className="flex flex-wrap gap-1 mt-3">
                          {tmpl.variables.map((v) => (
                            <span
                              key={v}
                              className="text-[10px] font-mono bg-white dark:bg-neutral-950 px-1.5 py-0.5 rounded text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-800"
                            >
                              &#123;&#123;{v}&#125;&#125;
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Card Action Controls */}
                      <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenTemplateEditor(tmpl)}
                            className="flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent text-neutral-800 dark:text-neutral-200 rounded font-medium cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                            <span>Edit & Preview</span>
                          </button>
                          <button
                            onClick={() => handleCloneTemplate(tmpl)}
                            title="Clone Template"
                            className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent rounded cursor-pointer transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteTemplate(tmpl.id, tmpl.name)}
                            title="Delete Template"
                            className="p-1.5 text-rose-700 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 bg-white dark:bg-neutral-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-neutral-300 dark:border-transparent rounded cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          onClick={() => handleUseTemplateInScheduler(tmpl)}
                          className="flex items-center gap-1.5 px-3 py-1.5 font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors"
                        >
                          <CalendarDays className="w-3.5 h-3.5" />
                          <span>Use in Campaign</span>
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==============================================================
          3. SCHEDULE NEW CAMPAIGN / SOCIAL POST MODAL
         ============================================================== */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-neutral-950/70 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                  Schedule Upcoming Marketing Campaign or Social Post
                </h3>
              </div>
              <button
                onClick={() => setIsScheduleModalOpen(false)}
                className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {/* Type Switcher */}
              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1.5 font-medium uppercase tracking-wide">
                  Select Event Type
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setScheduleEventType('email')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border transition-all cursor-pointer ${
                      scheduleEventType === 'email'
                        ? 'bg-sky-100 dark:bg-sky-950/60 border-sky-500 text-sky-900 dark:text-sky-200 font-semibold ring-1 ring-sky-400/30'
                        : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    <Mail className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                    <span>Automated Email Campaign (SMTP)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleEventType('social')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border transition-all cursor-pointer ${
                      scheduleEventType === 'social'
                        ? 'bg-pink-100 dark:bg-pink-950/60 border-pink-500 text-pink-900 dark:text-pink-200 font-semibold ring-1 ring-pink-400/30'
                        : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    <Share2 className="w-4 h-4 text-pink-700 dark:text-pink-400" />
                    <span>Social Media Post (IG, LI, X)</span>
                  </button>
                </div>
              </div>

              {/* Quick Load From Saved Templates for Email */}
              {scheduleEventType === 'email' && (
                <div className="p-3 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <div className="flex items-center justify-between mb-1 text-[11px]">
                    <span className="text-neutral-800 dark:text-neutral-300 font-medium flex items-center gap-1.5">
                      <LayoutTemplate className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                      <span>Pre-fill from Luxury Template Library</span>
                    </span>
                    <span className="text-neutral-500 font-mono">{templatesList.length} templates available</span>
                  </div>
                  <select
                    onChange={(e) => {
                      const selected = templatesList.find((t) => t.id === e.target.value);
                      if (selected) {
                        setSchedTitle(selected.name);
                        setSchedSubject(selected.subject);
                        setSchedBody(selected.htmlContent);
                      }
                    }}
                    className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 text-xs"
                  >
                    <option value="">-- Choose a Luxury Template to Apply --</option>
                    {templatesList.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.category})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Smart Scheduling Auto-Optimizer Banner */}
              <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-500/30 rounded-lg flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  <div>
                    <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 block">
                      Smart Scheduling Engine
                    </span>
                    <span className="text-[10px] text-neutral-600 dark:text-neutral-400">
                      Optimal luxury patron engagement window: {scheduleEventType === 'email' ? 'Thursday 08:30 CET (+38.4% open rate)' : 'Friday 20:30 CET (+42% engagement)'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (scheduleEventType === 'email') {
                      setSchedDate('2026-11-19'); // Thursday
                      setSchedTime('08:30');
                    } else {
                      setSchedDate('2026-11-20'); // Friday
                      setSchedTime('20:30');
                    }
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  Apply Optimal Slot
                </button>
              </div>

              {/* Date & Time Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Scheduled Execution Date</label>
                  <input
                    type="date"
                    required
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Execution Time (UTC / Atelier)</label>
                  <input
                    type="time"
                    required
                    value={schedTime}
                    onChange={(e) => setSchedTime(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                  {scheduleEventType === 'email' ? 'Campaign Title' : 'Social Post Headline'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    scheduleEventType === 'email'
                      ? 'e.g. Winter Private Vault Allocation Briefing'
                      : 'e.g. Geneva Atelier Hand-Chamfered Titanium Caliber Unveiling'
                  }
                  value={schedTitle}
                  onChange={(e) => setSchedTitle(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                />
              </div>

              {scheduleEventType === 'email' ? (
                <>
                  <div>
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Email Subject Header</label>
                    <input
                      type="text"
                      placeholder="e.g. Confidential Atelier Dossier: The Celestial Tourbillon"
                      value={schedSubject}
                      onChange={(e) => setSchedSubject(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Target Client Segment</label>
                    <select
                      value={schedAudience}
                      onChange={(e) => setSchedAudience(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300"
                    >
                      <option value="Sovereign Patrons & High-Value Collectors">Sovereign Patrons & High-Value Collectors ({customers.length} patrons)</option>
                      <option value="Enterprise CIOs & Hedge Fund Mandates">Enterprise CIOs & Hedge Fund Mandates</option>
                      <option value="Geneva & Mumbai Salon Qualified VIPs">Geneva & Mumbai Salon Qualified VIPs</option>
                      <option value="All Active Inbound Mandates">All Active Inbound Mandates</option>
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Broadcast Social Platforms</label>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { id: 'instagram', label: 'Instagram', icon: Instagram },
                        { id: 'linkedin', label: 'LinkedIn', icon: Linkedin },
                        { id: 'twitter', label: 'X (Twitter)', icon: Twitter },
                        { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
                      ].map((p) => {
                        const Icon = p.icon;
                        const isSelected = schedSocialPlatforms.includes(p.id as any);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSchedSocialPlatforms((prev) =>
                                prev.includes(p.id as any)
                                  ? prev.length > 1
                                    ? prev.filter((x) => x !== p.id)
                                    : prev
                                  : [...prev, p.id as any]
                              );
                            }}
                            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border transition-colors cursor-pointer text-xs ${
                              isSelected
                                ? 'bg-pink-100 dark:bg-pink-400/10 border-pink-400/80 text-pink-800 dark:text-pink-300 font-semibold'
                                : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{p.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Attached Media Asset URL</label>
                    <input
                      type="url"
                      value={schedMediaUrl}
                      onChange={(e) => setSchedMediaUrl(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] mb-2"
                    />

                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      <span className="text-[10px] text-neutral-500 dark:text-neutral-400 shrink-0">Presets:</span>
                      {LUXURY_IMAGE_PRESETS.map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => setSchedMediaUrl(preset.url)}
                          className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer whitespace-nowrap transition-colors ${
                            schedMediaUrl === preset.url
                              ? 'bg-pink-100 dark:bg-pink-950 border-pink-400 dark:border-pink-700 text-pink-800 dark:text-pink-300 font-semibold'
                              : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                          }`}
                        >
                          {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="p-3 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-md space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1 font-medium">
                    <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    <span>Gemini AI Luxury Pitch & Copy Generator</span>
                  </span>
                  <button
                    type="button"
                    disabled={isGeneratingAiPitch}
                    onClick={() => handleGenerateAiPitch(scheduleEventType)}
                    className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${isGeneratingAiPitch ? 'animate-spin' : ''}`} />
                    <span>{isGeneratingAiPitch ? 'Refining...' : 'Generate Pitch'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <select
                    value={aiProductInterest}
                    onChange={(e) => setAiProductInterest(e.target.value)}
                    className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300"
                  >
                    <option value="Celestial Tourbillon No. 01">Celestial Tourbillon Caliber</option>
                    <option value="Sovereign Compute Cluster Blade">Sovereign Cloud Cluster</option>
                    <option value="Big Sur Architectural Sanctuary">Big Sur Glass Sanctuary</option>
                    <option value="Tokyo Ginza Spatial Monograph">Tokyo Ginza Monograph</option>
                  </select>

                  <select
                    value={aiClientPersona}
                    onChange={(e) => setAiClientPersona(e.target.value)}
                    className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300"
                  >
                    <option value="Sovereign Wealth Patron">Sovereign Wealth Patron</option>
                    <option value="Quantitative Hedge Fund CIO">Enterprise CIO</option>
                    <option value="Private Art Collector">Private Art Collector</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                  <label>
                    {scheduleEventType === 'email' ? 'Email Broadcast Body / HTML' : 'Social Post Caption & Content'}
                  </label>
                  {scheduleEventType === 'email' && (
                    <span className="font-mono text-neutral-500 dark:text-neutral-400">Tokens: &#123;&#123;client_name&#125;&#125;</span>
                  )}
                </div>
                <textarea
                  rows={4}
                  required
                  value={schedBody}
                  onChange={(e) => setSchedBody(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 text-xs leading-relaxed"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60">
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(false)}
                className="px-4 py-2 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSubmitting || !schedTitle || !schedBody}
                  onClick={() => handleScheduleSubmit(true)}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 rounded transition-colors cursor-pointer disabled:opacity-50"
                >
                  Send Immediately
                </button>

                <button
                  type="button"
                  disabled={isSubmitting || !schedTitle || !schedBody}
                  onClick={() => handleScheduleSubmit(false)}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors disabled:opacity-50 shadow-sm"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Schedule Event for {schedDate}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          4. INSPECTOR MODAL: VIEW, RESCHEDULE OR TEST DISPATCH
         ============================================================== */}
      {inspectedEvent && (
        <div className="fixed inset-0 z-50 bg-neutral-950/70 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60">
              <div className="flex items-center gap-2">
                {inspectedEvent.channelType === 'email' ? (
                  <Mail className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                ) : (
                  <Share2 className="w-4 h-4 text-pink-700 dark:text-pink-400" />
                )}
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">{inspectedEvent.title}</h3>
              </div>
              <button
                onClick={() => setInspectedEvent(null)}
                className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg font-mono">
                <div>
                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block">TYPE</span>
                  <span className="text-neutral-900 dark:text-neutral-200 font-semibold uppercase">{inspectedEvent.sourceType}</span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block">CHANNELS</span>
                  <span className="text-amber-700 dark:text-amber-300 font-semibold">{inspectedEvent.channels.join(' · ')}</span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block">STATUS</span>
                  <span
                    className={`font-semibold uppercase ${
                      inspectedEvent.status === 'scheduled' ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {inspectedEvent.status}
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-3 pt-2 border-t border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300">
                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-sans">SCHEDULED EXECUTION</span>
                  <span>{inspectedEvent.date} at {inspectedEvent.time || '10:00'} UTC</span>
                </div>
              </div>

              {inspectedEvent.subject && (
                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Subject Line</label>
                  <div className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-medium">
                    {inspectedEvent.subject}
                  </div>
                </div>
              )}

              {inspectedEvent.mediaUrl && (
                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Attached Media</label>
                  <div className="relative h-36 rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800">
                    <img
                      src={inspectedEvent.mediaUrl}
                      alt="Campaign Media"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Message Content</label>
                <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-200 text-xs leading-relaxed whitespace-pre-wrap">
                  {inspectedEvent.body}
                </div>
              </div>

              {isRescheduling && (
                <div className="p-3.5 bg-amber-50 dark:bg-neutral-900 border border-amber-400 dark:border-amber-500/40 rounded-lg space-y-2 animate-in fade-in">
                  <label className="text-[11px] text-amber-800 dark:text-amber-300 font-medium block">
                    Choose New Scheduled Date & Time
                  </label>
                  <input
                    type="text"
                    value={rescheduleDateInput}
                    onChange={(e) => setRescheduleDateInput(e.target.value)}
                    placeholder="YYYY-MM-DD HH:mm"
                    className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-xs"
                  />
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      onClick={() => setIsRescheduling(false)}
                      className="px-2.5 py-1 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleSaveReschedule(inspectedEvent)}
                      className="px-3 py-1 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer"
                    >
                      Save Reschedule
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900/60">
              <button
                type="button"
                onClick={() => handleDeleteEvent(inspectedEvent)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 border border-rose-300 dark:border-rose-900/60 rounded cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Cancel / Delete</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsRescheduling(!isRescheduling)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 rounded cursor-pointer transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Reschedule</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleTriggerTestDispatch(inspectedEvent)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Transmitting...' : 'Trigger Dispatch Now'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          5. CAMPAIGN STUDIO TAB (INSTANT DISPATCH + PERFORMANCE LOG)
         ============================================================== */}
      {activeTab === 'campaigns' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-800 dark:text-neutral-300 flex items-center gap-2">
                  <Send className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>Instant Omnichannel Campaign Dispatcher</span>
                </h4>
                <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                  Target: {customers.length} Patrons
                </span>
              </div>

              <form onSubmit={handleInstantDispatchCampaign} className="space-y-3 text-xs">
                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Campaign Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Winter Private Vault Allocation Briefing"
                    value={instantTitle}
                    onChange={(e) => setInstantTitle(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Dispatch Channels</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
                      { id: 'smtp', label: 'Email SMTP', icon: Mail },
                      { id: 'sms', label: 'Direct SMS', icon: Phone },
                      { id: 'voice', label: 'SIP Voice', icon: PhoneCall },
                    ].map((ch) => {
                      const Icon = ch.icon;
                      const isSelected = instantChannels.includes(ch.id as any);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setInstantChannels((prev) =>
                              prev.includes(ch.id as any)
                                ? prev.length > 1
                                  ? prev.filter((c) => c !== ch.id)
                                  : prev
                                : [...prev, ch.id as any]
                            );
                          }}
                          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border transition-colors cursor-pointer text-xs ${
                            isSelected
                              ? 'bg-amber-100 dark:bg-amber-400/10 border-amber-500 dark:border-amber-400/80 text-amber-800 dark:text-amber-300 font-semibold'
                              : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{ch.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                    <label>Broadcast Message Body</label>
                    <span className="font-mono text-neutral-500 dark:text-neutral-400">Tokens: &#123;&#123;client_name&#125;&#125;</span>
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={instantBody}
                    onChange={(e) => setInstantBody(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 text-xs leading-relaxed"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Transmitting Multi-Channel...' : 'Dispatch Broadcast Now'}</span>
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-800 dark:text-neutral-300">
                Dispatched Campaigns & Performance Log
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <DataPortabilityBar
                  entityLabel="campaigns"
                  onImportRows={handleImportCampaigns}
                  onExportCsv={() =>
                    exportToCsv(
                      'sest-marketing-campaigns',
                      campaigns,
                      [
                        { key: 'id', header: 'id' },
                        { key: 'title', header: 'title' },
                        { key: 'status', header: 'status' },
                        { key: 'channels', header: 'channels', accessor: (c) => c.channels.join(';') },
                        { key: 'targetAudience', header: 'targetAudience' },
                        { key: 'scheduledDate', header: 'scheduledDate' },
                        { key: 'bodyText', header: 'bodyText' },
                        { key: 'sent', header: 'sent', accessor: (c) => c.metrics.sent },
                        { key: 'delivered', header: 'delivered', accessor: (c) => c.metrics.delivered },
                        { key: 'opened', header: 'opened', accessor: (c) => c.metrics.opened },
                        { key: 'converted', header: 'converted', accessor: (c) => c.metrics.converted },
                      ]
                    )
                  }
                  onExportJson={() => exportToJson('sest-marketing-campaigns', campaigns)}
                />
                <button
                  onClick={() => {
                    setSchedDate(`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-18`);
                    setIsScheduleModalOpen(true);
                  }}
                  className="text-[11px] text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 cursor-pointer flex items-center gap-1 font-medium"
                >
                  <Plus className="w-3 h-3" />
                  <span>Schedule for Calendar</span>
                </button>
              </div>
            </div>

            <BulkActionBar
              selectedCount={selectedCampaignIds.length}
              totalCount={campaigns.length}
              onSelectAll={() => setSelectedCampaignIds(campaigns.map((c) => c.id))}
              onClearSelection={() => setSelectedCampaignIds([])}
              actions={[
                ...(onUpdateCampaign
                  ? [{ label: 'Mark Dispatched', variant: 'primary' as const, onClick: handleBulkDispatchCampaigns }]
                  : []),
                {
                  label: 'Export Selected CSV',
                  onClick: () =>
                    exportToCsv(
                      'sest-selected-campaigns',
                      campaigns.filter((c) => selectedCampaignIds.includes(c.id)),
                      [
                        { key: 'id', header: 'id' },
                        { key: 'title', header: 'title' },
                        { key: 'status', header: 'status' },
                        { key: 'channels', header: 'channels', accessor: (c) => c.channels.join(';') },
                        { key: 'bodyText', header: 'bodyText' },
                      ]
                    ),
                },
                ...(onDeleteCampaign
                  ? [{ label: 'Delete Selected', variant: 'danger' as const, onClick: handleBulkDeleteCampaigns }]
                  : []),
              ]}
            />

            <div className="space-y-3">
              {campaigns.map((cmp) => (
                <div
                  key={cmp.id}
                  className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedCampaignIds.includes(cmp.id)}
                        onChange={() =>
                          setSelectedCampaignIds((prev) =>
                            prev.includes(cmp.id) ? prev.filter((id) => id !== cmp.id) : [...prev, cmp.id]
                          )
                        }
                        className="accent-amber-500 cursor-pointer shrink-0"
                      />
                      <h5 className="text-xs font-semibold text-neutral-900 dark:text-neutral-200 truncate">{cmp.title}</h5>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold uppercase shrink-0">
                      {cmp.status}
                    </span>
                  </div>

                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-2">
                    {cmp.bodyText}
                  </p>

                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800/80 text-center font-mono">
                    <div className="p-1.5 bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-transparent rounded">
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Sent</div>
                      <div className="text-xs font-bold text-neutral-900 dark:text-neutral-200">{cmp.metrics.sent}</div>
                    </div>
                    <div className="p-1.5 bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-transparent rounded">
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Delivered</div>
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{cmp.metrics.delivered}</div>
                    </div>
                    <div className="p-1.5 bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-transparent rounded">
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Opened</div>
                      <div className="text-xs font-bold text-amber-700 dark:text-amber-400">{cmp.metrics.opened}</div>
                    </div>
                    <div className="p-1.5 bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-transparent rounded">
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400">Converted</div>
                      <div className="text-xs font-bold text-purple-700 dark:text-purple-400">{cmp.metrics.converted}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 font-mono pt-1">
                    <span>Channels: {cmp.channels.join(' · ')}</span>
                    <span>Date: {cmp.scheduledDate || cmp.dispatchedAt || cmp.createdAt}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          6. AUTOMATED DRIP CAMPAIGN STUDIO & BUILDER TAB
         ============================================================== */}
      {activeTab === 'drips' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Header Banner */}
          <div className="p-5 bg-gradient-to-r from-neutral-50 via-white to-amber-50 dark:from-neutral-900 dark:via-neutral-900 dark:to-amber-950/30 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
                  Automated Behavioral Drip Campaign Builder
                </span>
              </div>
              <h3 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
                Event-Triggered Luxury Nurture Sequences
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Automatically enrolls ultra-high-net-worth patrons when they interact with specific luxury product pages or read editorial monographs.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsBuildingDrip(!isBuildingDrip)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer transition-colors shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBuildingDrip ? 'Close Builder' : 'Build Automated Sequence'}</span>
              </button>
            </div>
          </div>

          {/* Drip Mode Switcher + Data Portability */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2 text-xs font-mono">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDripMode('behavioral')}
                className={`px-3 py-1.5 rounded cursor-pointer transition-colors ${
                  dripMode === 'behavioral'
                    ? 'bg-amber-100 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-bold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                Behavioral Triggers ({behavioralDrips.length})
              </button>
              <button
                onClick={() => setDripMode('stage')}
                className={`px-3 py-1.5 rounded cursor-pointer transition-colors ${
                  dripMode === 'stage'
                    ? 'bg-amber-100 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 font-bold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                CRM Stage Automations ({dripRules.length})
              </button>
            </div>
            {dripMode === 'behavioral' ? (
              <DataPortabilityBar
                entityLabel="sequences"
                onImportRows={handleImportBehavioralDrips}
                onExportCsv={() =>
                  exportToCsv(
                    'sest-behavioral-drips',
                    behavioralDrips,
                    [
                      { key: 'id', header: 'id' },
                      { key: 'title', header: 'title' },
                      { key: 'triggerType', header: 'triggerType' },
                      { key: 'targetEntityTitle', header: 'targetEntityTitle' },
                      { key: 'active', header: 'active' },
                      { key: 'enrolledCount', header: 'enrolledCount' },
                    ]
                  )
                }
                onExportJson={() => exportToJson('sest-behavioral-drips', behavioralDrips)}
              />
            ) : (
              <DataPortabilityBar
                entityLabel="rules"
                onExportCsv={() =>
                  exportToCsv(
                    'sest-stage-drip-rules',
                    dripRules,
                    [
                      { key: 'id', header: 'id' },
                      { key: 'triggerStage', header: 'triggerStage' },
                      { key: 'templateName', header: 'templateName' },
                      { key: 'actionChannel', header: 'actionChannel' },
                      { key: 'delayHours', header: 'delayHours' },
                      { key: 'active', header: 'active' },
                    ]
                  )
                }
                onExportJson={() => exportToJson('sest-stage-drip-rules', dripRules)}
              />
            )}
          </div>

          {/* SIMULATION RESULTS LOG (If user ran a test event) */}
          {simResultsLog.length > 0 && (
            <div className="p-4 bg-emerald-50/60 dark:bg-neutral-950 border border-emerald-200 dark:border-emerald-800/80 rounded-xl space-y-2 animate-in fade-in font-mono text-xs">
              <div className="flex items-center justify-between border-b border-emerald-200 dark:border-neutral-800 pb-2">
                <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Live Behavioral Trigger Simulation Telemetry
                </span>
                <button
                  onClick={() => setSimResultsLog([])}
                  className="text-neutral-600 dark:text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-300 text-[10px] cursor-pointer"
                >
                  Clear Log
                </button>
              </div>
              <div className="space-y-1 text-neutral-800 dark:text-neutral-300 text-[11px]">
                {simResultsLog.map((log, lIdx) => (
                  <div key={lIdx} className="flex items-start gap-2">
                    <span className="text-amber-600 dark:text-amber-400">›</span>
                    <span>{log}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* NEW DRIP SEQUENCE BUILDER MODAL / FORM */}
          {isBuildingDrip && (
            <div className="p-5 bg-white dark:bg-neutral-900 border border-amber-400 dark:border-amber-500/40 rounded-xl space-y-4 shadow-xl dark:shadow-2xl animate-in fade-in">
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Configure Behavioral Drip Campaign Sequence</span>
                </h4>
                <button
                  onClick={() => setIsBuildingDrip(false)}
                  className="text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                <div>
                  <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Sequence Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Master Tourbillon Private Allocation Sequence"
                    value={newDripTitle}
                    onChange={(e) => setNewDripTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Trigger Event Type *</label>
                  <select
                    value={newDripTriggerType}
                    onChange={(e) => setNewDripTriggerType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  >
                    <option value="product_view">Product Page Interaction (2+ views)</option>
                    <option value="blog_read">Editorial Monograph / Blog Read</option>
                    <option value="wishlist_save">Added to Bespoke Vault Wishlist</option>
                  </select>
                </div>

                <div>
                  <label className="text-neutral-600 dark:text-neutral-400 block mb-1">Target Product / Article</label>
                  <input
                    type="text"
                    value={newDripTargetEntity}
                    onChange={(e) => setNewDripTargetEntity(e.target.value)}
                    placeholder="e.g. Succezo POS Pro & GST Billing Suite"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Dynamic Steps Editor */}
              <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <h5 className="text-xs font-mono uppercase text-neutral-700 dark:text-neutral-300 font-bold">
                    Multi-Step Automated Email & WhatsApp Funnel
                  </h5>
                  <button
                    onClick={() =>
                      setNewDripSteps([
                        ...newDripSteps,
                        {
                          stepNumber: newDripSteps.length + 1,
                          delayHours: 48,
                          channel: 'email',
                          subject: `Step ${newDripSteps.length + 1}: Private Salon RSVP Privilege`,
                          body: 'Dear {{client_name}},\n\nOur Geneva atelier would be honored to host you for a private preview.',
                        },
                      ])
                    }
                    className="text-[11px] font-mono text-amber-700 dark:text-amber-400 hover:text-amber-600 dark:hover:text-amber-300 cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Funnel Step
                  </button>
                </div>

                <div className="space-y-3">
                  {newDripSteps.map((step, sIdx) => (
                    <div key={sIdx} className="p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-amber-700 dark:text-amber-300 font-bold">Step {step.stepNumber}</span>
                        <div className="flex items-center gap-3 font-mono text-[11px] text-neutral-700 dark:text-neutral-300">
                          <span>
                            Delay:{' '}
                            <input
                              type="number"
                              min="0"
                              value={step.delayHours}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setNewDripSteps(newDripSteps.map((s, idx) => (idx === sIdx ? { ...s, delayHours: val } : s)));
                              }}
                              className="w-12 px-1 py-0.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-center text-neutral-900 dark:text-neutral-200"
                            />
                            h
                          </span>
                          <select
                            value={step.channel}
                            onChange={(e) => {
                              const val = e.target.value as any;
                              setNewDripSteps(newDripSteps.map((s, idx) => (idx === sIdx ? { ...s, channel: val } : s)));
                            }}
                            className="px-2 py-0.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-800 dark:text-neutral-300"
                          >
                            <option value="email">Email HTML</option>
                            <option value="whatsapp">WhatsApp Concierge</option>
                            <option value="sms">VIP SMS</option>
                          </select>
                          {newDripSteps.length > 1 && (
                            <button
                              onClick={() => setNewDripSteps(newDripSteps.filter((_, idx) => idx !== sIdx))}
                              className="text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <input
                        type="text"
                        placeholder="Email Subject Line (supports {{client_name}} tokens)..."
                        value={step.subject}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewDripSteps(newDripSteps.map((s, idx) => (idx === sIdx ? { ...s, subject: val } : s)));
                        }}
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200"
                      />

                      <textarea
                        rows={2}
                        placeholder="Step copy body..."
                        value={step.body}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewDripSteps(newDripSteps.map((s, idx) => (idx === sIdx ? { ...s, body: val } : s)));
                        }}
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-800 dark:text-neutral-300 font-mono leading-relaxed"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setIsBuildingDrip(false)}
                  className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-xs rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (!newDripTitle.trim()) return;
                    const created: BehavioralDripItem = {
                      id: `bdrip-${Date.now()}`,
                      title: newDripTitle,
                      triggerType: newDripTriggerType,
                      targetEntityTitle: newDripTargetEntity,
                      thresholdCount: newDripThreshold,
                      active: true,
                      enrolledCount: 0,
                      steps: newDripSteps,
                    };
                    setBehavioralDrips([created, ...behavioralDrips]);
                    setIsBuildingDrip(false);
                    setActionNotice(`Behavioral Drip Sequence '${newDripTitle}' activated!`);
                    setTimeout(() => setActionNotice(null), 5000);
                  }}
                  className="px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded cursor-pointer shadow-md"
                >
                  Activate Behavioral Drip
                </button>
              </div>
            </div>
          )}

          {/* VIEW MODE 1: BEHAVIORAL TRIGGERS */}
          {dripMode === 'behavioral' && (
            <div className="space-y-4">
              <BulkActionBar
                selectedCount={selectedBehavioralDripIds.length}
                totalCount={behavioralDrips.length}
                onSelectAll={() => setSelectedBehavioralDripIds(behavioralDrips.map((d) => d.id))}
                onClearSelection={() => setSelectedBehavioralDripIds([])}
                actions={[
                  {
                    label: 'Activate Selected',
                    variant: 'primary',
                    onClick: () => {
                      setBehavioralDrips((prev) =>
                        prev.map((d) => (selectedBehavioralDripIds.includes(d.id) ? { ...d, active: true } : d))
                      );
                      setActionNotice(`Activated ${selectedBehavioralDripIds.length} sequence(s).`);
                      setSelectedBehavioralDripIds([]);
                      setTimeout(() => setActionNotice(null), 4000);
                    },
                  },
                  {
                    label: 'Pause Selected',
                    onClick: () => {
                      setBehavioralDrips((prev) =>
                        prev.map((d) => (selectedBehavioralDripIds.includes(d.id) ? { ...d, active: false } : d))
                      );
                      setActionNotice(`Paused ${selectedBehavioralDripIds.length} sequence(s).`);
                      setSelectedBehavioralDripIds([]);
                      setTimeout(() => setActionNotice(null), 4000);
                    },
                  },
                  {
                    label: 'Delete Selected',
                    variant: 'danger',
                    onClick: () => {
                      const cnt = selectedBehavioralDripIds.length;
                      setBehavioralDrips((prev) => prev.filter((d) => !selectedBehavioralDripIds.includes(d.id)));
                      setSelectedBehavioralDripIds([]);
                      setActionNotice(`Deleted ${cnt} behavioral drip sequence(s).`);
                      setTimeout(() => setActionNotice(null), 4000);
                    },
                  },
                ]}
              />
              <div className="grid grid-cols-1 gap-4">
                {behavioralDrips.map((drip) => (
                  <div
                    key={drip.id}
                    className="p-5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedBehavioralDripIds.includes(drip.id)}
                          onChange={() =>
                            setSelectedBehavioralDripIds((prev) =>
                              prev.includes(drip.id) ? prev.filter((id) => id !== drip.id) : [...prev, drip.id]
                            )
                          }
                          className="mt-1 accent-amber-500 cursor-pointer shrink-0"
                        />
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                              {drip.triggerType === 'product_view'
                                ? '⚡ Product Page Views (2+)'
                                : drip.triggerType === 'blog_read'
                                ? '📖 Monograph Editorial Read'
                                : '💎 Wishlist Saved'}
                            </span>
                            <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400">
                              Target: <strong className="text-neutral-900 dark:text-neutral-200">{drip.targetEntityTitle}</strong>
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">{drip.title}</h4>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            // Run simulation
                            const simPatron = customers[0] || { name: 'Beatrix Vontobel', email: 'b.vontobel@zurich-wealth.ch', tier: 'Sovereign' };
                            setSimResultsLog([
                              `[${new Date().toLocaleTimeString()}] Interaction Detected: ${simPatron.name} viewed "${drip.targetEntityTitle}" (Frequency: 2 views).`,
                              `[${new Date().toLocaleTimeString()}] Trigger Satisfied: Enrolling ${simPatron.name} into "${drip.title}".`,
                              `[${new Date().toLocaleTimeString()}] Dispatching Step 1 (${drip.steps[0]?.channel.toUpperCase()}): "${interpolateTokens(drip.steps[0]?.subject || '', simPatron as any)}"`,
                              `[${new Date().toLocaleTimeString()}] Step 2 Scheduled in ${drip.steps[1]?.delayHours || 24} hours: "${interpolateTokens(drip.steps[1]?.subject || '', simPatron as any)}"`,
                              `[${new Date().toLocaleTimeString()}] CRM Timeline Event Logged & Concierge Notified.`,
                            ]);
                            setActionNotice(`Trigger simulation successfully fired for ${simPatron.name}!`);
                            setTimeout(() => setActionNotice(null), 5000);
                          }}
                          className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 text-amber-700 dark:text-amber-300 text-xs font-mono rounded cursor-pointer transition-colors flex items-center gap-1.5"
                        >
                          <Play className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          <span>Simulate Interaction</span>
                        </button>

                        <button
                          onClick={() =>
                            setBehavioralDrips(
                              behavioralDrips.map((d) => (d.id === drip.id ? { ...d, active: !d.active } : d))
                            )
                          }
                          className={`px-2.5 py-1 text-[10px] font-mono rounded cursor-pointer font-bold ${
                            drip.active
                              ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                              : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-500'
                          }`}
                        >
                          {drip.active ? 'ACTIVE' : 'PAUSED'}
                        </button>
                      </div>
                    </div>

                    {/* Step Pipeline Visualization */}
                    <div className="space-y-2">
                      <span className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">
                        Automated Step Journey ({drip.steps.length} Sequential Touchpoints):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {drip.steps.map((st, idx) => (
                          <div key={idx} className="p-3 bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1.5 text-xs">
                            <div className="flex items-center justify-between font-mono text-[10px]">
                              <span className="text-amber-700 dark:text-amber-400 font-bold">Step {st.stepNumber}</span>
                              <span className="text-neutral-600 dark:text-neutral-400">Delay: {st.delayHours}h</span>
                              <span className="text-sky-700 dark:text-sky-400 uppercase">{st.channel}</span>
                            </div>
                            <div className="font-semibold text-neutral-900 dark:text-neutral-200 line-clamp-1">{st.subject}</div>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono line-clamp-2 leading-relaxed">
                              {st.body}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VIEW MODE 2: CRM STAGE-CHANGE RULES */}
          {dripMode === 'stage' && (
            <div className="space-y-3">
              <BulkActionBar
                selectedCount={selectedStageRuleIds.length}
                totalCount={dripRules.length}
                onSelectAll={() => setSelectedStageRuleIds(dripRules.map((r) => r.id))}
                onClearSelection={() => setSelectedStageRuleIds([])}
                actions={[
                  {
                    label: 'Activate Selected',
                    variant: 'primary',
                    onClick: () => {
                      selectedStageRuleIds.forEach((id) => onUpdateDripRule(id, true));
                      setActionNotice(`Activated ${selectedStageRuleIds.length} CRM stage rule(s).`);
                      setSelectedStageRuleIds([]);
                      setTimeout(() => setActionNotice(null), 4000);
                    },
                  },
                  {
                    label: 'Pause Selected',
                    onClick: () => {
                      selectedStageRuleIds.forEach((id) => onUpdateDripRule(id, false));
                      setActionNotice(`Paused ${selectedStageRuleIds.length} CRM stage rule(s).`);
                      setSelectedStageRuleIds([]);
                      setTimeout(() => setActionNotice(null), 4000);
                    },
                  },
                ]}
              />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {dripRules.map((rule) => (
                  <div
                    key={rule.id}
                    className={`p-4 rounded-lg border transition-all ${
                      rule.active
                        ? 'bg-neutral-50 dark:bg-neutral-900/60 border-neutral-200 dark:border-neutral-800'
                        : 'bg-neutral-100/60 dark:bg-neutral-950/40 border-neutral-200 dark:border-neutral-900 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedStageRuleIds.includes(rule.id)}
                          onChange={() =>
                            setSelectedStageRuleIds((prev) =>
                              prev.includes(rule.id) ? prev.filter((id) => id !== rule.id) : [...prev, rule.id]
                            )
                          }
                          className="accent-amber-500 cursor-pointer"
                        />
                        <span className="text-xs font-mono uppercase text-amber-700 dark:text-amber-400 font-bold">
                          Stage: {rule.triggerStage}
                        </span>
                      </label>
                    <button
                      onClick={() => onUpdateDripRule(rule.id, !rule.active)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-colors ${
                        rule.active
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                          : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {rule.active ? 'ACTIVE' : 'PAUSED'}
                    </button>
                  </div>

                  <h5 className="text-xs font-semibold text-neutral-900 dark:text-neutral-200 mb-1">{rule.templateName}</h5>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">{rule.description}</p>

                  <div className="mt-3 pt-2.5 border-t border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
                    <span>Channel: {rule.actionChannel}</span>
                    <span>Delay: {rule.delayHours}h post-stage</span>
                  </div>
                </div>
              ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==============================================================
          7. VIP CODES & PROMO ENGINE TAB
         ============================================================== */}
      {activeTab === 'vip' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-800 dark:text-neutral-300">
                VIP Allocation Codes & Pass Engine
              </h4>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Issue private patron access tokens with tracked allocations and automated expiry.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <DataPortabilityBar
                entityLabel="VIP codes"
                onImportRows={handleImportVipCodes}
                onExportCsv={() =>
                  exportToCsv(
                    'sest-vip-codes',
                    vipCodes,
                    [
                      { key: 'id', header: 'id' },
                      { key: 'code', header: 'code' },
                      { key: 'recipientName', header: 'recipientName' },
                      { key: 'allocationTier', header: 'allocationTier' },
                      { key: 'discountPercentage', header: 'discountPercentage' },
                      { key: 'usedCount', header: 'usedCount' },
                      { key: 'maxUses', header: 'maxUses' },
                      { key: 'expiresAt', header: 'expiresAt' },
                    ]
                  )
                }
                onExportJson={() => exportToJson('sest-vip-codes', vipCodes)}
              />
              <button
                onClick={() => setIsCreatingVip(!isCreatingVip)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Generate VIP Code</span>
              </button>
            </div>
          </div>

          <BulkActionBar
            selectedCount={selectedVipCodeIds.length}
            totalCount={vipCodes.length}
            onSelectAll={() => setSelectedVipCodeIds(vipCodes.map((v) => v.id))}
            onClearSelection={() => setSelectedVipCodeIds([])}
            actions={[
              {
                label: 'Export Selected CSV',
                variant: 'primary',
                onClick: () =>
                  exportToCsv(
                    'sest-selected-vip-codes',
                    vipCodes.filter((v) => selectedVipCodeIds.includes(v.id)),
                    [
                      { key: 'code', header: 'code' },
                      { key: 'recipientName', header: 'recipientName' },
                      { key: 'allocationTier', header: 'allocationTier' },
                      { key: 'discountPercentage', header: 'discountPercentage' },
                      { key: 'expiresAt', header: 'expiresAt' },
                    ]
                  ),
              },
              {
                label: 'Export Selected JSON',
                onClick: () =>
                  exportToJson(
                    'sest-selected-vip-codes',
                    vipCodes.filter((v) => selectedVipCodeIds.includes(v.id))
                  ),
              },
            ]}
          />

          {isCreatingVip && (
            <form
              onSubmit={handleCreateVipCode}
              className="p-4 bg-white dark:bg-neutral-900 border border-amber-400 dark:border-amber-500/30 rounded-lg space-y-3 text-xs shadow-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Code Text</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SEST-GENEVA-VIP"
                    value={vipCodeInput}
                    onChange={(e) => setVipCodeInput(e.target.value)}
                    className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Recipient Patron</label>
                  <input
                    type="text"
                    required
                    placeholder="Patron Name"
                    value={vipRecipient}
                    onChange={(e) => setVipRecipient(e.target.value)}
                    className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Privilege Tier</label>
                  <select
                    value={vipTier}
                    onChange={(e) => setVipTier(e.target.value as any)}
                    className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                  >
                    <option value="Sovereign">Sovereign (Highest)</option>
                    <option value="Patron">Patron</option>
                    <option value="Collector">Collector</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">
                    Allocation Discount (%)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={vipDiscount}
                    onChange={(e) => setVipDiscount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreatingVip(false)}
                  className="px-3 py-1 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer"
                >
                  Mint VIP Code
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {vipCodes.map((code) => (
              <div
                key={code.id}
                className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedVipCodeIds.includes(code.id)}
                      onChange={() =>
                        setSelectedVipCodeIds((prev) =>
                          prev.includes(code.id) ? prev.filter((id) => id !== code.id) : [...prev, code.id]
                        )
                      }
                      className="accent-amber-500 cursor-pointer"
                    />
                    <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-300 tracking-wider">
                      {code.code}
                    </span>
                  </label>
                  <button
                    onClick={() => handleCopyCode(code.code, code.id)}
                    className="flex items-center gap-1 text-[11px] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer"
                  >
                    {copiedCodeId === code.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCodeId === code.id ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="text-xs text-neutral-700 dark:text-neutral-300">
                  Assigned to <span className="font-semibold text-neutral-950 dark:text-neutral-100">{code.recipientName}</span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400 font-mono pt-2 border-t border-neutral-200 dark:border-neutral-800/80">
                  <span>Tier: {code.allocationTier}</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">{code.discountPercentage}% Off</span>
                </div>
                <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">
                  Used: {code.usedCount}/{code.maxUses} · Expires: {code.expiresAt}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==============================================================
          8. CHANNEL CREDENTIALS TAB
         ============================================================== */}
      {activeTab === 'config' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
            <h5 className="font-semibold text-neutral-900 dark:text-neutral-200 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>WhatsApp Cloud API</span>
            </h5>
            <div>
              <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Business Phone Number</label>
              <input
                type="text"
                value={marketingConfig.whatsapp.businessNumber}
                onChange={(e) =>
                  onUpdateMarketingConfig({
                    ...marketingConfig,
                    whatsapp: { ...marketingConfig.whatsapp, businessNumber: e.target.value },
                  })
                }
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Template Namespace</label>
              <input
                type="text"
                value={marketingConfig.whatsapp.templateNamespace}
                onChange={(e) =>
                  onUpdateMarketingConfig({
                    ...marketingConfig,
                    whatsapp: { ...marketingConfig.whatsapp, templateNamespace: e.target.value },
                  })
                }
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
              />
            </div>
          </div>

          <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
            <h5 className="font-semibold text-neutral-900 dark:text-neutral-200 flex items-center gap-2">
              <Mail className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>SMTP Luxury Relay</span>
            </h5>
            <div>
              <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">SMTP Host</label>
              <input
                type="text"
                value={marketingConfig.smtp.host}
                onChange={(e) =>
                  onUpdateMarketingConfig({
                    ...marketingConfig,
                    smtp: { ...marketingConfig.smtp, host: e.target.value },
                  })
                }
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Sender Email</label>
              <input
                type="text"
                value={marketingConfig.smtp.senderEmail}
                onChange={(e) =>
                  onUpdateMarketingConfig({
                    ...marketingConfig,
                    smtp: { ...marketingConfig.smtp, senderEmail: e.target.value },
                  })
                }
                className="w-full px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono"
              />
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
          7. SMART SCHEDULING & PATRON ENGAGEMENT ANALYTICS TAB
         ============================================================== */}
      {activeTab === 'smart_schedule' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Header Banner */}
          <div className="p-6 bg-gradient-to-r from-neutral-50 via-white to-amber-50 dark:from-neutral-900 dark:via-neutral-900 dark:to-amber-950/30 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
                  Smart Scheduling & Predictive Engagement Engine
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-neutral-950 dark:text-neutral-100">
                Optimal Luxury Dispatch Windows
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
                Trained on patron engagement telemetry across Geneva (CET), London (GMT), New York (EST), Dubai (GST), and Singapore (SGT) to maximize private salon RSVP rates and high-value acquisitions.
              </p>
            </div>

            <button
              onClick={() => {
                setScheduleEventType('email');
                setSchedDate('2026-11-19');
                setSchedTime('08:30');
                setSchedTitle('Sovereign Horology Winter Allocation Preview');
                setIsScheduleModalOpen(true);
              }}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer transition-colors shrink-0 shadow-md"
            >
              <CalendarDays className="w-4 h-4" />
              <span>Schedule Next Optimal Slot</span>
            </button>
          </div>

          {/* KPI Analytics Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Peak Email Open Window</span>
              <div className="text-lg font-bold font-mono text-sky-700 dark:text-sky-400 mt-1">Thursday 08:30 CET</div>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono mt-0.5 block">+38.4% open rate lift</span>
            </div>

            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Peak Social Viewing</span>
              <div className="text-lg font-bold font-mono text-pink-700 dark:text-pink-400 mt-1">Friday 20:30 CET</div>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono mt-0.5 block">+42.1% engagement & saves</span>
            </div>

            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">VIP WhatsApp Responsiveness</span>
              <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">Sunday 18:00 CET</div>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono mt-0.5 block">92.1% read in &lt;15 mins</span>
            </div>

            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Timezone Synchronizer</span>
              <div className="text-lg font-bold font-mono text-amber-700 dark:text-amber-400 mt-1">CET / EST / GST</div>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono mt-0.5 block">Global patron alignment</span>
            </div>
          </div>

          {/* 7-Day Patron Engagement Heatmap */}
          <div className="p-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-900 dark:text-neutral-200 font-bold">
                  7-Day Patron Activity Heatmap Matrix
                </h4>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Visual intensity represents verified clicks, inquiries, and salon bookings across the week.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-neutral-600 dark:text-neutral-400">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-neutral-200 dark:bg-neutral-800"></span> Low
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-200 dark:bg-amber-900/60"></span> Medium
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 dark:bg-amber-500"></span> High
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 dark:bg-amber-300"></span> Peak Optimal
                </span>
              </div>
            </div>

            {/* Heatmap Grid */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="text-neutral-600 dark:text-neutral-500 text-[10px] border-b border-neutral-200 dark:border-neutral-800">
                    <th className="py-2 px-3">Day of Week</th>
                    <th className="py-2 px-2 text-center">08:00 - 10:00 (Executive Brief)</th>
                    <th className="py-2 px-2 text-center">12:00 - 14:00 (Salon Lunch)</th>
                    <th className="py-2 px-2 text-center">15:00 - 17:00 (Atelier Work)</th>
                    <th className="py-2 px-2 text-center">18:00 - 20:00 (Aperitivo)</th>
                    <th className="py-2 px-2 text-center">20:30 - 23:00 (Vernissage)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/60 text-[11px]">
                  {[
                    { day: 'Monday', slots: [65, 45, 50, 60, 40], highlight: 'Mid morning opening' },
                    { day: 'Tuesday', slots: [78, 60, 55, 70, 65], highlight: 'Private banking review' },
                    { day: 'Wednesday', slots: [82, 65, 58, 75, 72], highlight: 'Executive insight peak' },
                    { day: 'Thursday', slots: [96, 75, 68, 88, 92], highlight: 'PEAK EMAIL DISPATCH (08:30)', isTop: true },
                    { day: 'Friday', slots: [70, 80, 85, 90, 98], highlight: 'PEAK SOCIAL & LEISURE (20:30)', isTop: true },
                    { day: 'Saturday', slots: [50, 72, 70, 82, 85], highlight: 'Private weekend viewing' },
                    { day: 'Sunday', slots: [40, 60, 75, 94, 70], highlight: 'PEAK WHATSAPP READS (18:00)', isTop: true },
                  ].map((row) => (
                    <tr key={row.day} className={`hover:bg-neutral-100/70 dark:hover:bg-neutral-800/30 transition-colors ${row.isTop ? 'bg-amber-50/70 dark:bg-amber-950/10' : ''}`}>
                      <td className="py-2.5 px-3 font-semibold text-neutral-900 dark:text-neutral-200">
                        {row.day}
                        {row.isTop && <span className="ml-1 text-[9px] text-amber-700 dark:text-amber-400 font-normal">★ Priority</span>}
                      </td>
                      {row.slots.map((score, sIdx) => {
                        const bgClass =
                          score >= 90
                            ? 'bg-amber-400 text-neutral-950 font-bold shadow-sm'
                            : score >= 80
                            ? 'bg-amber-200 dark:bg-amber-600/70 text-amber-950 dark:text-amber-100 font-semibold'
                            : score >= 65
                            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                            : 'bg-neutral-100 dark:bg-neutral-900/80 text-neutral-700 dark:text-neutral-400';
                        return (
                          <td key={sIdx} className="p-1 text-center">
                            <div className={`py-1.5 px-2 rounded ${bgClass} transition-transform hover:scale-105 cursor-pointer`}>
                              {score}%
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recommended AI Pre-Configured Schedule Slots */}
          <div className="space-y-3">
            <h4 className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Recommended Content Slots Ready for 1-Click Dispatch
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {[
                {
                  id: 'slot-email-thu',
                  title: 'Private VIP Email Briefing (SMTP)',
                  timing: 'Thursday at 08:30 CET (14:30 EST)',
                  expectedLift: '+38.4% open rate vs standard blasts',
                  type: 'email' as const,
                  date: '2026-11-19',
                  time: '08:30',
                  defaultTitle: 'Confidential Atelier Docket: Celestial Tourbillon Allocation',
                  icon: Mail,
                  color: 'text-sky-600 dark:text-sky-400',
                },
                {
                  id: 'slot-social-fri',
                  title: 'Instagram & LinkedIn Masterwork Showcase',
                  timing: 'Friday at 20:30 CET (15:30 EST)',
                  expectedLift: '+42.1% social saves and direct concierge inquiries',
                  type: 'social' as const,
                  date: '2026-11-20',
                  time: '20:30',
                  defaultTitle: 'Geneva Atelier Hand-Chamfered Titanium Caliber Unveiling',
                  icon: Share2,
                  color: 'text-pink-600 dark:text-pink-400',
                },
                {
                  id: 'slot-vip-sun',
                  title: 'Sunday Enterprise Briefing Dispatch (WhatsApp)',
                  timing: 'Sunday at 18:00 IST (12:30 UTC)',
                  expectedLift: '92.1% read rate within 15 minutes of delivery',
                  type: 'email' as const,
                  date: '2026-11-22',
                  time: '18:00',
                  defaultTitle: 'Succezo Bengaluru & Mumbai Hubs: Q4 Product Walkthrough Passes',
                  icon: MessageSquare,
                  color: 'text-emerald-600 dark:text-emerald-400',
                },
                {
                  id: 'slot-exec-wed',
                  title: 'Operations Leadership Brief (LinkedIn)',
                  timing: 'Wednesday at 09:30 IST (04:00 UTC)',
                  expectedLift: '+64% engagement from retail & finance decision-makers',
                  type: 'social' as const,
                  date: '2026-11-18',
                  time: '09:30',
                  defaultTitle: 'The Architecture of Offline-First Multi-Branch ERP & GST Billing',
                  icon: Linkedin,
                  color: 'text-blue-600 dark:text-blue-400',
                },
              ].map((rec) => {
                const Icon = rec.icon;
                return (
                  <div
                    key={rec.id}
                    className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Icon className={`w-4 h-4 ${rec.color}`} />
                          <h5 className="font-semibold text-neutral-950 dark:text-neutral-100">{rec.title}</h5>
                        </div>
                        <span className="text-[10px] font-mono text-amber-800 dark:text-amber-400 font-bold bg-amber-50 dark:bg-neutral-950 px-2 py-0.5 rounded border border-amber-200 dark:border-neutral-800 shrink-0">
                          {rec.timing}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1.5 font-mono">{rec.expectedLift}</p>
                    </div>

                    <button
                      onClick={() => {
                        setScheduleEventType(rec.type);
                        setSchedDate(rec.date);
                        setSchedTime(rec.time);
                        setSchedTitle(rec.defaultTitle);
                        setIsScheduleModalOpen(true);
                      }}
                      className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 font-medium rounded-lg cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Configure Campaign in this Slot</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* AI Sentiment Analysis & Daily Engagement Trend Report View */}
      {activeTab === 'sentiment' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Executive Header Banner */}
          <div className="p-6 bg-gradient-to-r from-neutral-50 via-white to-amber-50 dark:from-neutral-900 dark:via-neutral-900 dark:to-amber-950/30 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
                  AI-Driven Social Sentiment & Market Intelligence
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-neutral-950 dark:text-neutral-100">
                Collector Perception & Engagement Radar
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
                Continuously analyzes global luxury brand mentions across Instagram, LinkedIn, X, WeChat, and private collector enclaves (PuristSPro, WatchUSeek Haute Horlogerie, Robb Report Private Salons).
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleGenerateDailySentimentReport}
                disabled={isLoadingSentimentReport}
                className="flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-lg cursor-pointer transition-colors shadow-md"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingSentimentReport ? 'animate-spin' : ''}`} />
                <span>{isLoadingSentimentReport ? 'Analyzing Global Telemetry...' : 'Refresh Daily AI Report'}</span>
              </button>
            </div>
          </div>

          {/* Key Executive Sentiment KPI Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Brand Perception Index</span>
                <span className="text-[10px] text-amber-700 dark:text-amber-400 font-mono">0 - 100</span>
              </div>
              <div className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-300 mt-1">
                {sentimentReport.perceptionIndex} / 100
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium mt-1">
                ★ Sovereign Class (Top 0.1% Globally)
              </div>
            </div>

            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Net Promoter Score (NPS)</span>
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono">+100 Max</span>
              </div>
              <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                +{sentimentReport.netPromoterScore}
              </div>
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-medium mt-1">
                94% Collector Retention & Referrals
              </div>
            </div>

            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Sentiment Velocity</span>
                <span className="text-[10px] text-sky-700 dark:text-sky-400 font-mono">24h delta</span>
              </div>
              <div className="text-2xl font-bold font-mono text-sky-700 dark:text-sky-400 mt-1">
                +4.2%
              </div>
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-medium mt-1">
                Elevated by Geneva Tourbillon Release
              </div>
            </div>

            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Audited Reach</span>
                <span className="text-[10px] text-neutral-500 font-mono">5 Channels</span>
              </div>
              <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 mt-1">
                328.5K
              </div>
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-medium mt-1">
                High-Net-Worth Verified Impressions
              </div>
            </div>
          </div>

          {/* Sentiment Distribution Bar */}
          <div className="p-4 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-neutral-900 dark:text-neutral-200">Global Sentiment Polarity Distribution</span>
              <div className="flex items-center gap-4 text-[11px] font-mono">
                <span className="text-emerald-700 dark:text-emerald-400">Positive: {sentimentReport.sentimentBreakdown.positive}%</span>
                <span className="text-neutral-600 dark:text-neutral-400">Neutral/Inquiry: {sentimentReport.sentimentBreakdown.neutral}%</span>
                <span className="text-rose-700 dark:text-rose-400">Critical: {sentimentReport.sentimentBreakdown.critical}%</span>
              </div>
            </div>
            <div className="w-full h-3 bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden flex">
              <div style={{ width: `${sentimentReport.sentimentBreakdown.positive}%` }} className="bg-emerald-500 h-full"></div>
              <div style={{ width: `${sentimentReport.sentimentBreakdown.neutral}%` }} className="bg-neutral-500 h-full"></div>
              <div style={{ width: `${sentimentReport.sentimentBreakdown.critical}%` }} className="bg-rose-500 h-full"></div>
            </div>
          </div>

          {/* Daily Executive AI Intelligence Report */}
          <div className="p-5 bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h4 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 uppercase tracking-wide font-mono">
                  Daily Executive Intelligence Briefing · {sentimentReport.reportDate}
                </h4>
              </div>
              <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400">Model: Gemini 3.8 Flash Pro</span>
            </div>

            <div className="p-3.5 bg-white dark:bg-neutral-950/80 border border-neutral-200 dark:border-neutral-800/80 rounded-lg text-neutral-800 dark:text-neutral-300 text-xs leading-relaxed">
              <p className="font-medium text-amber-800 dark:text-amber-200/90 mb-1">Haute Strategic Synthesis:</p>
              {sentimentReport.executiveSummary}
            </div>

            {/* Viral Moments & Emerging Topics Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Viral Moments */}
              <div className="space-y-2">
                <h5 className="text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 font-bold">
                  Top Verified Brand Mentions & Viral Moments
                </h5>
                <div className="space-y-2">
                  {sentimentReport.viralMoments.map((moment, idx) => (
                    <div key={idx} className="p-3 bg-white dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 font-semibold">{moment.platform}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400">{moment.reach}</span>
                          <span className={`text-[10px] font-mono ${moment.sentiment === 'Positive' ? 'text-emerald-700 dark:text-emerald-400' : 'text-sky-700 dark:text-sky-400'}`}>
                            {moment.sentiment}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs font-medium text-neutral-950 dark:text-neutral-100">{moment.headline}</div>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-normal">{moment.insight}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Emerging Topics & Strategic Directives */}
              <div className="space-y-3">
                <div>
                  <h5 className="text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 font-bold mb-2">
                    Emerging Collector Discussions & Growth Velocity
                  </h5>
                  <div className="space-y-2">
                    {sentimentReport.emergingTopics.map((topic, idx) => (
                      <div key={idx} className="p-2.5 bg-white dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between">
                        <div>
                          <div className="text-xs font-medium text-neutral-900 dark:text-neutral-200">{topic.topic}</div>
                          <div className="text-[10px] text-neutral-600 dark:text-neutral-500 font-mono">{topic.affinity}</div>
                        </div>
                        <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-100 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-900/50">
                          {topic.growth}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <h5 className="text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 font-bold mb-2">
                    Actionable Strategic Directives
                  </h5>
                  <div className="space-y-1.5">
                    {sentimentReport.strategicDirectives.map((directive, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs text-neutral-800 dark:text-neutral-300 p-2 bg-white dark:bg-neutral-950/40 border border-neutral-200 dark:border-neutral-800/60 rounded">
                        <ChevronRight className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>{directive}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Real-time Multi-Platform Mention Feed Filter */}
          <div className="p-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-900 dark:text-neutral-200 font-bold">
                  Live Global Brand Mentions Stream
                </h4>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Real-time sentiment categorization filtered across private and public channels.
                </p>
              </div>

              {/* Channel filter */}
              <div className="flex items-center gap-1 overflow-x-auto text-xs">
                {[
                  { id: 'all', label: 'All Channels' },
                  { id: 'instagram', label: 'Instagram' },
                  { id: 'linkedin', label: 'LinkedIn' },
                  { id: 'x', label: 'X (Twitter)' },
                  { id: 'wechat', label: 'WeChat VIP' },
                  { id: 'forums', label: 'Horology Forums' },
                ].map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => setSentimentChannelFilter(ch.id as typeof sentimentChannelFilter)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer transition-colors whitespace-nowrap ${
                      sentimentChannelFilter === ch.id
                        ? 'bg-amber-400 text-neutral-950 font-bold'
                        : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mentions Stream List */}
            <div className="space-y-2.5">
              {[
                {
                  channel: 'instagram',
                  author: '@retailops_india · Verified Partner',
                  time: '18m ago',
                  reach: '94.2K Followers',
                  sentiment: 'Positive',
                  text: 'Rolling out Succezo POS Pro across 14 outlets cut our GST filing reconciliation time by 70%. Instant offline billing sync is rock solid.',
                  tags: ['#SuccezoOS', '#RetailTech', '#GSTAutomation'],
                },
                {
                  channel: 'linkedin',
                  author: 'Vikram Deshmukh · Finance Controller, Mumbai',
                  time: '1h ago',
                  reach: '22.8K Executives',
                  sentiment: 'Positive',
                  text: 'Impressive session today at the Bengaluru Ops Summit on hybrid PostgreSQL + local WAL resilience. Succezo Business OS keeps branch ledgers balanced even through ISP outages.',
                  tags: ['ERPArchitecture', 'FinanceOps', 'HybridCloud'],
                },
                {
                  channel: 'forums',
                  author: 'RetailBuilders_BLR · Operations Member',
                  time: '3h ago',
                  reach: '14.1K Forum Views',
                  sentiment: 'Inquiry',
                  text: 'Can anyone confirm if the POS Pro Hardware Bundle includes dual thermal receipt & barcode label printing out of the box?',
                  tags: ['POSHardware', 'ImplementationInquiry'],
                },
                {
                  channel: 'x',
                  author: '@saas_india_watch · Market Intelligence',
                  time: '5h ago',
                  reach: '112K Views',
                  sentiment: 'Positive',
                  text: 'Strong Q4 enterprise adoption for Succezo Business OS (+18% YoY branch expansion among multi-city distributors).',
                  tags: ['BusinessOS', 'SaaSIndia'],
                },
                {
                  channel: 'wechat',
                  author: 'Succezo Mumbai Hub · Partner Circle',
                  time: '7h ago',
                  reach: '1,200 Enterprise Partners',
                  sentiment: 'Positive',
                  text: 'Partner engineering briefing and live POS Pro onboarding clinic fully subscribed for Thursday afternoon. 28 confirmed team leads.',
                  tags: ['PartnerBriefing', 'MumbaiHub'],
                },
              ]
                .filter((item) => sentimentChannelFilter === 'all' || item.channel === sentimentChannelFilter)
                .map((m, idx) => (
                  <div key={idx} className="p-3.5 bg-white dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1.5 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-neutral-950 dark:text-neutral-200">{m.author}</span>
                        <span className="text-[10px] text-neutral-600 dark:text-neutral-500 font-mono">· {m.time}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">{m.reach}</span>
                        <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-900/60">
                          {m.sentiment}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed italic">
                      "{m.text}"
                    </p>
                    <div className="flex items-center gap-2 text-[10px] font-mono text-amber-700 dark:text-amber-400/80 pt-1">
                      {m.tags.map((t, tIdx) => (
                        <span key={tIdx}>{t}</span>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
