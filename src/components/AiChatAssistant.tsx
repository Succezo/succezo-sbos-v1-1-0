import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  X,
  Send,
  Sparkles,
  Bot,
  User,
  ChevronDown,
  RefreshCw,
  BookOpen,
  Volume2,
  VolumeX,
  ArrowUpRight,
  ShieldCheck,
  ClipboardCheck,
  FileCheck2,
  CheckSquare,
  Square,
  Building2,
  ListChecks,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Play,
  Globe,
  Database,
  ShieldAlert,
} from 'lucide-react';
import { SiteTemplateConfig, BusinessKnowledgeDoc } from '../types';
import { IndustryPackId } from '../data/industryPacks';
import {
  buildIndustryContextualPlaybook,
  IndustrySopItem,
} from '../utils/industryContextualAssistant';
import { getIndustryBrandingPresets } from '../utils/industryBrandingPresets';
import { sanitizeExternalUrl } from '../utils/urlSecurity';
import { luxuryFeedback } from '../utils/hapticsAndAudio';
import { authorizedFetch } from '../utils/apiClient';

interface ChatGroundingSource {
  title: string;
  uri: string;
}

interface ChatRagCitation {
  chunkId: string;
  documentTitle: string;
  snippet: string;
  score: number;
  engineUsed: string;
}

interface ChatPendingApproval {
  id: string;
  capabilityId: string;
  riskTier: string;
  impactSummary: string;
  status: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  categoryTag?: string;
  groundingSources?: ChatGroundingSource[];
  groundingUsed?: boolean;
  ragCitations?: ChatRagCitation[];
  pendingApprovals?: ChatPendingApproval[];
}

interface AiChatAssistantProps {
  knowledgeDocs: BusinessKnowledgeDoc[];
  currentConfig: SiteTemplateConfig;
  enabled: boolean;
  industryPackId?: IndustryPackId;
  onOpenComplianceTab?: () => void;
  onOpenContact?: () => void;
}

type AssistantTab = 'chat' | 'sops' | 'checklist';

export const AiChatAssistant: React.FC<AiChatAssistantProps> = ({
  knowledgeDocs,
  currentConfig,
  enabled,
  industryPackId = 'solo_consultant',
  onOpenComplianceTab,
  onOpenContact,
}) => {
  const playbook = useMemo(
    () => buildIndustryContextualPlaybook(industryPackId),
    [industryPackId]
  );
  const brandingPreset = useMemo(
    () => getIndustryBrandingPresets(industryPackId),
    [industryPackId]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [assistantTab, setAssistantTab] = useState<AssistantTab>('chat');
  const [showAutoSuggestions, setShowAutoSuggestions] = useState(true);
  const [checkedComplianceIds, setCheckedComplianceIds] = useState<Record<string, boolean>>({});
  const [activeSopId, setActiveSopId] = useState<string>(
    () => playbook.suggestedSops[0]?.id || ''
  );
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [completedSopStepKeys, setCompletedSopStepKeys] = useState<Record<string, boolean>>({});
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const topSop = playbook.suggestedSops[0];
    const topComp = playbook.complianceChecklist[0];
    return [
      {
        id: 'init-welcome',
        role: 'model',
        text: `Welcome to ${currentConfig.branding.brandName}. Active Tenant Profile: ${playbook.sectorName} (${playbook.packId}).\n\nRecommended Regulatory SOP: ${topSop?.title || 'Standard Operations'}\nRecommended Compliance Control: ${topComp?.title || 'GST / Statutory Compliance'} (${topComp?.authority || 'Statutory'})`,
        timestamp: 'Just now',
        categoryTag: `${playbook.shortLabel} Playbook`,
      },
    ];
  });
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const [useAgentRagMode, setUseAgentRagMode] = useState(false);

  const lastPackIdRef = useRef<IndustryPackId>(playbook.packId);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sendHandlerRef = useRef<((customPrompt?: string, forceGrounding?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    const onGroundedRequest = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          prompt?: string;
          enableGrounding?: boolean;
          openDrawer?: boolean;
          preloadedText?: string;
          groundingSources?: ChatGroundingSource[];
        }>
      ).detail;
      if (!detail || !enabled) return;
      if (detail.openDrawer !== false) {
        setIsOpen(true);
      }
      setAssistantTab('chat');
      const groundFlag = detail.enableGrounding ?? true;
      setUseSearchGrounding(groundFlag);

      if (detail.preloadedText) {
        const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setMessages((prev) => [
          ...prev,
          ...(detail.prompt
            ? [
                {
                  id: `u-trend-${Date.now()}`,
                  role: 'user' as const,
                  text: detail.prompt,
                  timestamp: ts,
                },
              ]
            : []),
          {
            id: `m-trend-${Date.now() + 1}`,
            role: 'model' as const,
            text: detail.preloadedText!,
            timestamp: ts,
            categoryTag: `${playbook.shortLabel} Market Watch`,
            groundingSources: detail.groundingSources,
            groundingUsed: Boolean(groundFlag),
          },
        ]);
        return;
      }

      if (detail.prompt && sendHandlerRef.current) {
        void sendHandlerRef.current(detail.prompt, groundFlag);
      }
    };

    window.addEventListener('succezo:ai-ask-grounded', onGroundedRequest);
    return () => window.removeEventListener('succezo:ai-ask-grounded', onGroundedRequest);
  }, [enabled, playbook.shortLabel]);

  useEffect(() => {
    const previousPackId = lastPackIdRef.current;
    const topSop = playbook.suggestedSops[0];
    const topComp = playbook.complianceChecklist[0];

    if (previousPackId === playbook.packId) {
      return;
    }
    lastPackIdRef.current = playbook.packId;
    setShowAutoSuggestions(true);
    setActiveSopId(topSop?.id || '');
    setActiveStepIndex(0);

    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === 'init-welcome') {
        return [
          {
            id: 'init-welcome',
            role: 'model',
            text: `Welcome to ${currentConfig.branding.brandName}. Active Tenant Profile: ${playbook.sectorName} (${playbook.packId}).\n\nRecommended Regulatory SOP: ${topSop?.title || 'Standard Operations'}\nRecommended Compliance Control: ${topComp?.title || 'GST / Statutory Compliance'} (${topComp?.authority || 'Statutory'})`,
            timestamp: 'Just now',
            categoryTag: `${playbook.shortLabel} Playbook`,
          },
        ];
      }

      return [
        ...prev,
        {
          id: `sector-switch-${Date.now()}`,
          role: 'model',
          text: `Switched Tenant Industry Profile to ${playbook.sectorName}. Auto-loaded ${playbook.suggestedSops.length} regulatory SOPs (e.g., "${topSop?.title}") and ${playbook.complianceChecklist.length} compliance checklist controls (e.g., "${topComp?.title}").`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          categoryTag: `${playbook.shortLabel} Playbook`,
        },
      ];
    });
  }, [playbook, currentConfig.branding.brandName]);

  useEffect(() => {
    if (isOpen && assistantTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }
  }, [messages, isOpen, isLoading, assistantTab]);

  if (!enabled) {
    return null;
  }

  const completedChecklistCount = playbook.complianceChecklist.filter(
    (item) => Boolean(checkedComplianceIds[`${playbook.packId}:${item.id}`])
  ).length;

  const activeSop: IndustrySopItem | undefined =
    playbook.suggestedSops.find((s) => s.id === activeSopId) || playbook.suggestedSops[0];
  const activeSopSteps = activeSop?.steps || [];
  const safeStepIndex =
    activeSopSteps.length > 0
      ? Math.min(Math.max(0, activeStepIndex), activeSopSteps.length - 1)
      : 0;
  const currentSopStep = activeSopSteps[safeStepIndex];
  const completedStepsInActiveSop = activeSop
    ? activeSopSteps.filter((st) =>
        Boolean(completedSopStepKeys[`${playbook.packId}:${activeSop.id}:${st.id}`])
      ).length
    : 0;

  const handleLaunchInteractiveSop = (sopId: string) => {
    luxuryFeedback.feedback('tap', 'light');
    setActiveSopId(sopId);
    setActiveStepIndex(0);
    setAssistantTab('sops');
  };

  const toggleSopStepComplete = (sopId: string, stepId: string, forceState?: boolean) => {
    luxuryFeedback.feedback('tap', 'light');
    const key = `${playbook.packId}:${sopId}:${stepId}`;
    setCompletedSopStepKeys((prev) => ({
      ...prev,
      [key]: forceState !== undefined ? forceState : !prev[key],
    }));
  };

  const toggleChecklistItem = (itemId: string) => {
    luxuryFeedback.feedback('tap', 'light');
    const key = `${playbook.packId}:${itemId}`;
    setCheckedComplianceIds((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSendMessage = async (customPrompt?: string, forceSearchGrounding?: boolean) => {
    const textToSend = customPrompt || input.trim();
    if (!textToSend || isLoading) return;

    const effectiveGrounding = forceSearchGrounding ?? useSearchGrounding;

    if (assistantTab !== 'chat') {
      setAssistantTab('chat');
    }

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!customPrompt) setInput('');
    setIsLoading(true);

    if (soundEnabled) {
      luxuryFeedback.feedback('whoosh', 'light');
    }

    try {
      if (useAgentRagMode && !forceSearchGrounding) {
        const agentResp = await authorizedFetch('/api/ai/agent/run', {
          method: 'POST',
          body: JSON.stringify({ prompt: textToSend }),
        });
        const agentData = await agentResp.json();
        if (!agentResp.ok) {
          throw new Error(agentData.error || 'Agent execution failed.');
        }

        const citations: ChatRagCitation[] = Array.isArray(agentData.citations)
          ? agentData.citations
          : [];
        const pendingApprovals: ChatPendingApproval[] = Array.isArray(agentData.pendingApprovals)
          ? agentData.pendingApprovals
          : [];

        setMessages((prev) => [
          ...prev,
          {
            id: `m-agent-${Date.now()}`,
            role: 'model',
            text: agentData.replyText || 'Agent completed.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            categoryTag: `Central Agent · ${agentData.ragEngineUsed === 'pgvector' ? 'pgvector' : 'SQL RAG'}`,
            ragCitations: citations,
            pendingApprovals,
          },
        ]);

        if (soundEnabled) {
          luxuryFeedback.feedback('chime', 'light');
        }
        return;
      }

      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMessage].map((m) => ({
            role: m.role,
            text: m.text,
          })),
          templateContext: `${currentConfig.name} (${currentConfig.branding.brandName})`,
          industryPackId: playbook.packId,
          knowledgeDocs: knowledgeDocs,
          enableSearchGrounding: effectiveGrounding,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to receive concierge response.');
      }

      const lower = (data.text || '').toLowerCase();
      let matchedCategory = effectiveGrounding
        ? `${playbook.shortLabel} Market Watch`
        : `${playbook.shortLabel} Verified`;
      if (lower.includes('sop') || lower.includes('procedure')) {
        matchedCategory = `${playbook.shortLabel} SOPs`;
      } else if (lower.includes('compliance') || lower.includes('checklist') || lower.includes('gst')) {
        matchedCategory = `${playbook.shortLabel} Compliance`;
      } else if (lower.includes('geneva') || lower.includes('paris') || lower.includes('salon')) {
        matchedCategory = 'Regional Offices';
      } else if (lower.includes('warranty') || lower.includes('guarantee')) {
        matchedCategory = 'SLA & Logistics';
      }

      const groundingSources: ChatGroundingSource[] = Array.isArray(data.groundingSources)
        ? data.groundingSources.filter((s: any) => s && typeof s.uri === 'string')
        : [];

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          categoryTag: matchedCategory,
          groundingSources,
          groundingUsed: effectiveGrounding,
        },
      ]);

      if (soundEnabled) {
        luxuryFeedback.feedback('chime', 'light');
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          text: `Apologies, I encountered an issue retrieving verified data: ${err.message || 'Service temporarily paused'}. You may also review the Sector SOPs and Compliance Checklist tabs directly.`,
          timestamp: 'Alert',
          categoryTag: 'Concierge Alert',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };
  sendHandlerRef.current = handleSendMessage;

  const handleClearHistory = () => {
    luxuryFeedback.feedback('tap', 'light');
    const topSop = playbook.suggestedSops[0];
    const topComp = playbook.complianceChecklist[0];
    setShowAutoSuggestions(true);
    setMessages([
      {
        id: `init-${Date.now()}`,
        role: 'model',
        text: `Conversation cleared. Active Tenant Profile: ${playbook.sectorName} (${playbook.packId}).\n\nRecommended Regulatory SOP: ${topSop?.title || 'Standard Operations'}\nRecommended Compliance Control: ${topComp?.title || 'GST / Statutory Compliance'}`,
        timestamp: 'Just now',
        categoryTag: `${playbook.shortLabel} Playbook`,
      },
    ]);
  };

  const workspaceQuickPrompts = [
    {
      label: 'Regional Office Hours',
      prompt: 'What are your regional office locations, support coverage, and operating hours?',
    },
    {
      label: 'Onboarding & SLA Terms',
      prompt: 'How does workspace onboarding, role-based access, and SLA activation work?',
    },
  ];

  return (
    <>
      {/* Floating Action Trigger Button (z-[70] floats above BusinessOS z-50 workspace too) */}
      {!isOpen && (
        <aside
          aria-label="Industry Contextual AI Assistant"
          className="fixed bottom-6 right-6 z-[70] flex items-center gap-3 animate-fade-in"
        >
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-white/95 dark:bg-neutral-950/90 border border-neutral-200 dark:border-neutral-800 rounded-md text-[11px] font-mono text-neutral-700 dark:text-neutral-300 backdrop-blur-md shadow-xl">
            <span
              className="w-2 h-2 rounded-sm shrink-0"
              style={{ backgroundColor: brandingPreset.colorScheme.primary }}
            />
            <span>{playbook.shortLabel} · SOPs &amp; Compliance Ready</span>
          </div>

          <button
            onClick={() => {
              luxuryFeedback.feedback('tap', 'light');
              setIsOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-3 bg-white/95 dark:bg-neutral-900/95 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-950 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700/80 rounded-xl shadow-2xl transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer backdrop-blur-md whitespace-nowrap"
            title={`Open ${playbook.sectorName} Industry Contextual AI Assistant`}
            aria-label="Open Industry Contextual AI Assistant"
          >
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="text-xs font-semibold tracking-wide font-sans">
              AI · {playbook.shortLabel}
            </span>
          </button>
        </aside>
      )}

      {/* Expanded Floating Chat Assistant Card */}
      {isOpen && (
        <section
          aria-label="Industry Contextual AI Concierge Window"
          className="fixed bottom-6 right-6 z-[70] w-[94vw] sm:w-[460px] h-[680px] max-h-[88vh] bg-white dark:bg-neutral-950/98 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden backdrop-blur-xl animate-fade-in"
        >
          {/* Header Bar */}
          <div className="px-4 py-3.5 bg-neutral-50 dark:bg-neutral-900/90 border-b border-neutral-200 dark:border-neutral-800/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-8 h-8 rounded-lg bg-white dark:bg-neutral-950 border flex items-center justify-center shrink-0 shadow-sm"
                style={{
                  borderColor: `${brandingPreset.colorScheme.primary}55`,
                  color: brandingPreset.colorScheme.primary,
                }}
              >
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 tracking-tight truncate">
                  Industry Contextual AI Assistant
                </h3>
                <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono mt-0.5 flex items-center gap-1.5 truncate">
                  <Building2 className="w-3 h-3 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span className="truncate">
                    {playbook.sectorName} · {playbook.customerTermPlural}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 text-neutral-600 dark:text-neutral-400 shrink-0">
              <button
                onClick={() => setSoundEnabled((prev) => !prev)}
                className="p-1.5 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
                title={soundEnabled ? 'Mute Audio Feedback' : 'Enable Audio Feedback'}
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-600" />
                )}
              </button>

              <button
                onClick={handleClearHistory}
                className="p-1.5 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
                title="Reset Conversation"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => {
                  luxuryFeedback.feedback('tap', 'light');
                  setIsOpen(false);
                }}
                className="p-1.5 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
                title="Minimize Assistant"
                aria-label="Minimize AI Assistant"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  luxuryFeedback.feedback('tap', 'light');
                  setIsOpen(false);
                }}
                className="p-1.5 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 rounded-md transition-colors cursor-pointer"
                title="Close Assistant"
                aria-label="Close AI Assistant"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Mode Tabs: AI Chat | Sector SOPs | Compliance Checklist */}
          <div className="px-3 py-2 bg-neutral-100/80 dark:bg-neutral-900/70 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAssistantTab('chat')}
              className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                assistantTab === 'chat'
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 dark:border-neutral-100'
                  : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900'
              }`}
            >
              <Bot className="w-3.5 h-3.5 shrink-0" />
              <span>AI Chat</span>
            </button>

            <button
              type="button"
              onClick={() => setAssistantTab('sops')}
              className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                assistantTab === 'sops'
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 dark:border-neutral-100'
                  : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span>SOPs ({playbook.suggestedSops.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setAssistantTab('checklist')}
              className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                assistantTab === 'checklist'
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 dark:border-neutral-100'
                  : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                Compliance ({completedChecklistCount}/{playbook.complianceChecklist.length})
              </span>
            </button>
          </div>

          {assistantTab === 'chat' && (
            <>
              {/* Auto-Suggested Regulatory SOPs & Compliance Checklists Card (driven by TenantProfile.industryPack) */}
              {showAutoSuggestions && (
                <div
                  data-testid="auto-suggested-industry-guidance"
                  className="px-3.5 py-2.5 bg-neutral-50 dark:bg-neutral-900/75 border-b border-neutral-200 dark:border-neutral-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                      Auto-Suggested for {playbook.sectorName}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {onOpenComplianceTab && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsOpen(false);
                            onOpenComplianceTab();
                          }}
                          className="text-[10px] font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Open Compliance Tab
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowAutoSuggestions(false)}
                        className="text-[10px] text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer whitespace-nowrap"
                      >
                        Hide
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                    {playbook.suggestedSops.slice(0, 1).map((sop) => (
                      <div
                        key={sop.id}
                        className="p-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-neutral-950 dark:text-neutral-100 truncate">
                            SOP: {sop.title}
                          </div>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                            {sop.frequency} · {sop.ownerRole}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid="launch-interactive-sop-guide"
                            onClick={() => handleLaunchInteractiveSop(sop.id)}
                            className="px-2 py-1 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[10px] font-semibold text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                          >
                            <Play className="w-2.5 h-2.5" />
                            <span>Step Guide</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleSendMessage(
                                `Provide step-by-step operational SOP guidance for "${sop.title}" in ${playbook.sectorName}.`
                              )
                            }
                            className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-[10px] font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Ask SOP
                          </button>
                        </div>
                      </div>
                    ))}

                    {playbook.complianceChecklist.slice(0, 1).map((rule) => (
                      <div
                        key={rule.id}
                        className="p-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-neutral-950 dark:text-neutral-100 truncate">
                            Compliance: {rule.title}
                          </div>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                            {rule.authority} · {rule.cadence}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleSendMessage(
                              `Explain the statutory checklist steps and audit evidence for "${rule.title}" (${rule.authority}) in ${playbook.sectorName}.`
                            )
                          }
                          className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-[10px] font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Verify Rule
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Knowledge Base Topic Grounding Strip */}
              <div className="px-4 py-2 bg-neutral-50 dark:bg-neutral-900/40 border-b border-neutral-200 dark:border-neutral-800/60 overflow-x-auto flex items-center gap-1.5 text-[10px] font-mono scrollbar-none">
                <span className="text-neutral-600 dark:text-neutral-400 text-[10px] mr-1 shrink-0 flex items-center gap-1">
                  <BookOpen className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span>Docs:</span>
                </span>
                {!showAutoSuggestions && (
                  <button
                    type="button"
                    onClick={() => setShowAutoSuggestions(true)}
                    className="shrink-0 px-2 py-0.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 rounded cursor-pointer whitespace-nowrap"
                  >
                    Show Suggested SOPs
                  </button>
                )}
                {knowledgeDocs.map((doc) => (
                  <button
                    key={doc.id}
                    onClick={() =>
                      handleSendMessage(`Please summarize the policy and details of: ${doc.title}`)
                    }
                    className="shrink-0 px-2 py-0.5 bg-white dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800/80 text-neutral-800 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white rounded transition-colors cursor-pointer truncate max-w-[140px]"
                    title={doc.title}
                  >
                    {doc.title.split(' ').slice(0, 2).join(' ')}
                  </button>
                ))}
              </div>

              {/* Conversation Stream */}
              <div className="flex-1 p-4 overflow-y-auto space-y-4 text-xs font-sans bg-white dark:bg-transparent">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="w-6 h-6 rounded-md bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center shrink-0 mt-0.5 text-amber-600 dark:text-amber-400">
                          <Bot className="w-3.5 h-3.5" />
                        </div>
                      )}

                      <div
                        className={`max-w-[85%] rounded-xl p-3.5 shadow-sm space-y-2 ${
                          isUser
                            ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-neutral-100 border border-neutral-800 dark:border-neutral-700/80 ml-auto'
                            : 'bg-neutral-100 dark:bg-neutral-900/90 text-neutral-900 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-800/90'
                        }`}
                      >
                        {!isUser && msg.categoryTag && (
                          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800/80 pb-1.5 text-[10px] font-mono">
                            <span className="text-amber-700 dark:text-amber-400 font-semibold tracking-wide flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                              <span>{msg.categoryTag}</span>
                            </span>
                            <span className="text-neutral-500">{msg.timestamp}</span>
                          </div>
                        )}

                        <div
                          className={`leading-relaxed whitespace-pre-wrap break-words ${
                            isUser
                              ? 'text-white dark:text-neutral-100'
                              : 'text-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          {msg.text}
                        </div>

                        {!isUser && msg.ragCitations && msg.ragCitations.length > 0 && (
                          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1">
                            <div className="text-[10px] font-mono uppercase text-neutral-500 flex items-center gap-1">
                              <Database className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                              <span>RAG Citations ({msg.ragCitations[0]?.engineUsed || 'rag'})</span>
                            </div>
                            <div className="space-y-1">
                              {msg.ragCitations.slice(0, 3).map((cit) => (
                                <div
                                  key={cit.chunkId}
                                  className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[10px] text-neutral-700 dark:text-neutral-300"
                                >
                                  <span className="font-semibold">{cit.documentTitle}</span>{' '}
                                  <span className="font-mono text-neutral-500 tabular-nums">
                                    ({Math.round(cit.score * 100)}%)
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {!isUser && msg.pendingApprovals && msg.pendingApprovals.length > 0 && (
                          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1.5">
                            {msg.pendingApprovals.map((appr) => (
                              <div
                                key={appr.id}
                                className="p-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 space-y-1.5 text-[10px]"
                              >
                                <div className="flex items-center gap-1 font-semibold text-amber-900 dark:text-amber-300">
                                  <ShieldAlert className="w-3 h-3 shrink-0" />
                                  <span>{appr.impactSummary}</span>
                                </div>
                                <div className="font-mono text-neutral-500">
                                  {appr.capabilityId} · Status: {appr.status}
                                </div>
                                {appr.status === 'pending' && (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const r = await authorizedFetch(
                                          `/api/ai/approvals/${appr.id}/resolve`,
                                          { method: 'POST', body: JSON.stringify({ decision: 'approve' }) }
                                        );
                                        if (r.ok) {
                                          const d = await r.json();
                                          setMessages((prev) =>
                                            prev.map((m) =>
                                              m.id === msg.id
                                                ? {
                                                    ...m,
                                                    pendingApprovals: m.pendingApprovals?.map((p) =>
                                                      p.id === appr.id
                                                        ? { ...p, status: d.approval.status }
                                                        : p
                                                    ),
                                                  }
                                                : m
                                            )
                                          );
                                        }
                                      }}
                                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                                    >
                                      Approve &amp; Execute
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const r = await authorizedFetch(
                                          `/api/ai/approvals/${appr.id}/resolve`,
                                          { method: 'POST', body: JSON.stringify({ decision: 'reject' }) }
                                        );
                                        if (r.ok) {
                                          const d = await r.json();
                                          setMessages((prev) =>
                                            prev.map((m) =>
                                              m.id === msg.id
                                                ? {
                                                    ...m,
                                                    pendingApprovals: m.pendingApprovals?.map((p) =>
                                                      p.id === appr.id
                                                        ? { ...p, status: d.approval.status }
                                                        : p
                                                    ),
                                                  }
                                                : m
                                            )
                                          );
                                        }
                                      }}
                                      className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {!isUser && msg.groundingSources && msg.groundingSources.length > 0 && (
                          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1">
                            <div className="text-[10px] font-mono uppercase text-neutral-500 flex items-center gap-1">
                              <Globe className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>Live Search Sources</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.groundingSources.slice(0, 4).map((src) => {
                                const safeUri = sanitizeExternalUrl(src.uri);
                                if (!safeUri) return null;
                                return (
                                  <a
                                    key={safeUri}
                                    href={safeUri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[10px] text-neutral-700 dark:text-neutral-300 hover:underline max-w-[190px] truncate"
                                    title={src.title}
                                  >
                                    <span className="truncate">{src.title}</span>
                                    <ArrowUpRight className="w-2.5 h-2.5 shrink-0" />
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {isUser && (
                          <div className="text-[9px] font-mono text-neutral-300 dark:text-neutral-400 text-right">
                            {msg.timestamp}
                          </div>
                        )}
                      </div>

                      {isUser && (
                        <div className="w-6 h-6 rounded-md bg-neutral-900 dark:bg-neutral-800 border border-neutral-800 dark:border-neutral-700 flex items-center justify-center shrink-0 mt-0.5 text-white dark:text-neutral-300">
                          <User className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>
                  );
                })}

                {isLoading && (
                  <div className="flex gap-2.5 justify-start">
                    <div className="w-6 h-6 rounded-md bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                    <div className="bg-neutral-100 dark:bg-neutral-900/80 rounded-xl p-3 border border-neutral-200 dark:border-neutral-800 flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                      <RefreshCw className="w-3 h-3 animate-spin text-amber-600 dark:text-amber-400" />
                      <span className="font-mono text-[11px]">
                        Consulting {playbook.shortLabel} SOPs &amp; compliance rules...
                      </span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Contextual Quick Prompts Panel */}
              {!isLoading && (
                <div className="px-3.5 py-2.5 bg-neutral-50 dark:bg-neutral-900/40 border-t border-neutral-200 dark:border-neutral-800/70 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-600 dark:text-neutral-400">
                    <span>{playbook.shortLabel} Suggested SOP &amp; Audit Prompts</span>
                    <span className="text-[9px] text-neutral-500">{playbook.packId}</span>
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                    {playbook.quickPrompts.map((qp, idx) => (
                      <button
                        key={`ctx-${idx}`}
                        type="button"
                        onClick={() => handleSendMessage(qp.prompt)}
                        className="shrink-0 px-2.5 py-1.5 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-md text-[11px] font-medium text-neutral-900 dark:text-neutral-100 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {qp.label}
                      </button>
                    ))}
                    {workspaceQuickPrompts.map((wp, idx) => (
                      <button
                        key={`ws-${idx}`}
                        type="button"
                        onClick={() => handleSendMessage(wp.prompt)}
                        className="shrink-0 px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-950 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-md text-[11px] text-neutral-700 dark:text-neutral-300 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {wp.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {assistantTab === 'sops' && (
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-white dark:bg-transparent">
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                    Interactive SOP Walkthroughs
                  </div>
                  <div className="text-xs font-bold text-neutral-950 dark:text-neutral-100">
                    {playbook.sectorName} ({playbook.orderTermSingular} Ops)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSendMessage(playbook.quickPrompts[0].prompt)}
                  className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  Summarize All SOPs
                </button>
              </div>

              {/* Interactive Step-by-Step SOP Runner */}
              {activeSop && currentSopStep && (
                <section
                  data-testid="ai-interactive-sop-guide"
                  data-industry-pack={playbook.packId}
                  data-active-sop-id={activeSop.id}
                  aria-label="Interactive Step-by-Step SOP Guide"
                  className="p-3.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50/90 dark:bg-neutral-900/80 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono text-amber-700 dark:text-amber-400 font-semibold">
                        <ListChecks className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Step {safeStepIndex + 1} of {activeSopSteps.length}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {completedStepsInActiveSop}/{activeSopSteps.length} Verified
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 mt-0.5 leading-snug">
                        {activeSop.title}
                      </h4>
                    </div>
                    <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 whitespace-nowrap shrink-0 tabular-nums">
                      ~{currentSopStep.estimatedMinutes} min
                    </span>
                  </div>

                  {/* Step Number Selector Strip */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {activeSopSteps.map((step, idx) => {
                      const isDone = Boolean(
                        completedSopStepKeys[`${playbook.packId}:${activeSop.id}:${step.id}`]
                      );
                      const isCurrent = idx === safeStepIndex;
                      return (
                        <button
                          key={step.id}
                          type="button"
                          onClick={() => setActiveStepIndex(idx)}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-semibold border transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                            isCurrent
                              ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 dark:border-neutral-100'
                              : isDone
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800'
                              : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800'
                          }`}
                        >
                          {isDone && <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />}
                          <span>Step {step.stepNumber}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Current Step Card */}
                  <div className="p-3 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-neutral-950 dark:text-neutral-100">
                        {currentSopStep.title}
                      </span>
                      <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 shrink-0">
                        {currentSopStep.ownerRole}
                      </span>
                    </div>

                    <p className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      {currentSopStep.instruction}
                    </p>

                    <button
                      type="button"
                      onClick={() => toggleSopStepComplete(activeSop.id, currentSopStep.id)}
                      className="w-full p-2 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 flex items-start gap-2 text-left cursor-pointer hover:border-neutral-300 dark:hover:border-neutral-700"
                    >
                      {completedSopStepKeys[
                        `${playbook.packId}:${activeSop.id}:${currentSopStep.id}`
                      ] ? (
                        <CheckSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-neutral-400 shrink-0 mt-0.5" />
                      )}
                      <span className="text-[10px] text-neutral-700 dark:text-neutral-300 leading-snug">
                        <strong className="text-neutral-900 dark:text-neutral-100">
                          Verification Gate:
                        </strong>{' '}
                        {currentSopStep.verificationCheck}
                      </span>
                    </button>
                  </div>

                  {/* Navigation & AI Deep-Dive Controls */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveStepIndex((prev) => Math.max(0, prev - 1))}
                        disabled={safeStepIndex === 0}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[10px] font-semibold text-neutral-800 dark:text-neutral-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <ChevronLeft className="w-3 h-3" />
                        <span>Prev</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          toggleSopStepComplete(activeSop.id, currentSopStep.id, true);
                          if (safeStepIndex < activeSopSteps.length - 1) {
                            setActiveStepIndex(safeStepIndex + 1);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-semibold bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950 cursor-pointer whitespace-nowrap"
                      >
                        <span>
                          {safeStepIndex < activeSopSteps.length - 1
                            ? 'Complete & Next'
                            : 'Complete Final Step'}
                        </span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid="ask-ai-about-sop-step"
                      onClick={() =>
                        handleSendMessage(
                          `Guide me step-by-step on "${activeSop.title}" — specifically Step ${currentSopStep.stepNumber} ("${currentSopStep.title}") for ${playbook.sectorName}. Detail how to pass "${currentSopStep.verificationCheck}".`
                        )
                      }
                      className="px-2.5 py-1 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Ask AI About Step
                    </button>
                  </div>
                </section>
              )}

              {playbook.suggestedSops.map((sop) => {
                const isSelected = activeSop?.id === sop.id;
                const sopSteps = sop.steps || [];
                const sopDoneCount = sopSteps.filter((st) =>
                  Boolean(completedSopStepKeys[`${playbook.packId}:${sop.id}:${st.id}`])
                ).length;

                return (
                  <article
                    key={sop.id}
                    className={`p-3.5 rounded-xl border space-y-2 shadow-sm transition-colors ${
                      isSelected
                        ? 'border-neutral-400 dark:border-neutral-600 bg-neutral-50/70 dark:bg-neutral-900/90'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 leading-snug">
                        {sop.title}
                      </h4>
                      <span className="shrink-0 text-[10px] font-mono text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                        {sop.frequency} · {sopDoneCount}/{sopSteps.length}
                      </span>
                    </div>

                    <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                      Owner: <strong className="text-neutral-800 dark:text-neutral-200">{sop.ownerRole}</strong>
                    </div>

                    <p className="text-[11px] leading-relaxed text-neutral-700 dark:text-neutral-300">
                      {sop.stepSummary}
                    </p>

                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium truncate">
                        Check: {sop.verificationHint}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLaunchInteractiveSop(sop.id)}
                          className="shrink-0 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[10px] font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap"
                        >
                          {isSelected ? 'Viewing Steps' : 'Step-by-Step'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleSendMessage(
                              `Expand on the SOP "${sop.title}" for ${playbook.sectorName}. Include exception handling, staff sign-off criteria, and escalation steps.`
                            )
                          }
                          className="shrink-0 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-[10px] font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap"
                        >
                          Ask AI
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {assistantTab === 'checklist' && (
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-white dark:bg-transparent">
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                      Indian Statutory &amp; Sector Compliance
                    </div>
                    <div className="text-xs font-bold text-neutral-950 dark:text-neutral-100 tabular-nums">
                      {completedChecklistCount} / {playbook.complianceChecklist.length} Controls Verified
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSendMessage(playbook.quickPrompts[1].prompt)}
                    className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    AI Compliance Brief
                  </button>
                </div>

                <div className="w-full h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${
                        playbook.complianceChecklist.length > 0
                          ? Math.round(
                              (completedChecklistCount / playbook.complianceChecklist.length) * 100
                            )
                          : 0
                      }%`,
                      backgroundColor: brandingPreset.colorScheme.primary,
                    }}
                  />
                </div>
              </div>

              {playbook.complianceChecklist.map((item) => {
                const isChecked = Boolean(checkedComplianceIds[`${playbook.packId}:${item.id}`]);
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border transition-colors space-y-2 ${
                      isChecked
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/70'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleChecklistItem(item.id)}
                        className="mt-0.5 text-neutral-800 dark:text-neutral-200 cursor-pointer shrink-0"
                        aria-label={`Toggle ${item.title}`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Square className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4
                            className={`text-xs font-bold leading-snug ${
                              isChecked
                                ? 'line-through text-neutral-500 dark:text-neutral-400'
                                : 'text-neutral-950 dark:text-neutral-100'
                            }`}
                          >
                            {item.title}
                          </h4>
                          <span className="shrink-0 text-[10px] font-mono text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                            {item.cadence}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                          {item.authority}
                        </div>
                        <p className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
                          {item.mandatoryRule}
                        </p>
                        <div className="pt-1.5 flex items-center justify-between gap-2">
                          <span className="text-[10px] text-neutral-600 dark:text-neutral-400 truncate">
                            Action: {item.verificationAction}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleSendMessage(
                                `Explain the exact compliance steps and audit evidence needed for "${item.title}" (${item.authority}) in ${playbook.sectorName}.`
                              )
                            }
                            className="shrink-0 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-[10px] font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap"
                          >
                            Verify with AI
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer Route Strip + Live Grounding & Agent RAG Toggles */}
          <div className="px-4 py-1.5 bg-neutral-100 dark:bg-neutral-950 border-t border-neutral-200 dark:border-neutral-800/50 flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-600 dark:text-neutral-500">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                data-testid="ai-chat-grounding-toggle"
                onClick={() => setUseSearchGrounding((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer whitespace-nowrap shrink-0 ${
                  useSearchGrounding
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'border-neutral-300 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <Globe className="w-2.5 h-2.5" />
                <span>Live Grounding: {useSearchGrounding ? 'ON' : 'OFF'}</span>
              </button>
              <button
                type="button"
                data-testid="ai-chat-agent-rag-toggle"
                onClick={() => setUseAgentRagMode((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer whitespace-nowrap shrink-0 ${
                  useAgentRagMode
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold'
                    : 'border-neutral-300 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <Database className="w-2.5 h-2.5" />
                <span>Agent + RAG: {useAgentRagMode ? 'ON' : 'OFF'}</span>
              </button>
            </div>
            {onOpenContact && (
              <button
                onClick={() => {
                  setIsOpen(false);
                  onOpenContact();
                }}
                className="text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-300 flex items-center gap-1 cursor-pointer transition-colors font-semibold whitespace-nowrap shrink-0"
              >
                <span>Request Audit Review</span>
                <ArrowUpRight className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          {/* Input Submission Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="p-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/95"
          >
            <div className="flex items-center gap-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg p-1.5 focus-within:border-neutral-500 dark:focus-within:border-neutral-600 transition-colors">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Ask ${playbook.shortLabel} SOPs, GST rules, or ${playbook.customerTermPlural.toLowerCase()} workflows...`}
                className="w-full px-3 py-1.5 bg-transparent text-xs text-neutral-950 dark:text-neutral-100 placeholder-neutral-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="p-2 text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-30 disabled:hover:bg-amber-400 rounded-md cursor-pointer transition-colors shrink-0 shadow-sm"
                title="Send Message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
};
