import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  X,
  Send,
  Sparkles,
  Bot,
  User,
  Wand2,
  Check,
  RefreshCw,
  Copy,
} from 'lucide-react';
import { SiteTemplateConfig } from '../types';

interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

interface AiConciergeModalProps {
  currentConfig: SiteTemplateConfig;
  onApplyHeadline?: (headline: string, subheadline: string) => void;
}

export const AiConciergeModal: React.FC<AiConciergeModalProps> = ({
  currentConfig,
  onApplyHeadline,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init-1',
      role: 'model',
      text: `Greetings. I am the SEST Luxury Brand Concierge & Copy Architect. I am currently attuned to your active template: **${currentConfig.name}**. How may I refine your brand narrative, draft bespoke headlines, or assist with client inquiries today?`,
      timestamp: 'Just now',
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [persona, setPersona] = useState<'concierge' | 'copywriter' | 'strategist'>('concierge');
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userText = input.trim();
    const newMsg: Message = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const updatedList = [...messages, newMsg];
    setMessages(updatedList);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedList.map((m) => ({ role: m.role, text: m.text })),
          templateContext: `${currentConfig.name} (${currentConfig.industryLabel}) - Brand: ${currentConfig.branding.brandName}. Tagline: ${currentConfig.branding.tagline}. Headline: ${currentConfig.hero.headline}`,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate response.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          text: `Apologies, I encountered an issue: ${err.message || 'Unable to connect to the intelligence service.'}`,
          timestamp: 'Error',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // Quick prompt buttons
  const sendQuickPrompt = (promptText: string) => {
    setInput(promptText);
  };

  return (
    <>
      {/* Floating Trigger Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 px-4 py-3 bg-white/95 dark:bg-neutral-900/95 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-950 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700/80 rounded-full shadow-2xl transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer backdrop-blur-md"
        title="Open Gemini Luxury AI Concierge"
      >
        <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-pulse" />
        <span className="text-xs font-semibold tracking-wide">AI Concierge</span>
      </button>

      {/* Chat Drawer / Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-end p-0 sm:p-6 bg-black/50 dark:bg-black/60 backdrop-blur-xs">
          <div className="w-full sm:w-[480px] h-[85vh] sm:h-[650px] bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 sm:rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
            {/* Header */}
            <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/90 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 flex items-center justify-center">
                  <Bot className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <div className="text-xs font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-1.5">
                    <span>SEST Brand Concierge</span>
                    <span className="text-[10px] font-mono font-normal text-amber-800 dark:text-amber-400/90 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.2 rounded border border-amber-300 dark:border-amber-800/40">
                      Gemini 3.8
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                    Bespoke copywriting & architectural advisory
                  </div>
                </div>
              </div>

              <button
                onClick={() => setIsOpen(false)}
                className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Action Chips */}
            <div className="px-4 py-2 bg-neutral-100/70 dark:bg-neutral-950/80 border-b border-neutral-200 dark:border-neutral-800/60 flex items-center gap-2 overflow-x-auto text-[11px]">
              <span className="text-neutral-600 dark:text-neutral-500 font-mono shrink-0">Knowledge & Prompts:</span>
              <button
                onClick={() =>
                  sendQuickPrompt(
                    'What are our standard dispatch timelines, SLA warranty terms, and insured logistics options?'
                  )
                }
                className="px-2 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 text-amber-800 dark:text-amber-300 rounded whitespace-nowrap cursor-pointer transition-colors font-medium"
              >
                SLA & Dispatch Policy
              </button>
              <button
                onClick={() =>
                  sendQuickPrompt(
                    'Where are our regional offices located and how do customers book consultations?'
                  )
                }
                className="px-2 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 text-neutral-800 dark:text-neutral-300 rounded whitespace-nowrap cursor-pointer transition-colors"
              >
                Offices & Bookings
              </button>
              <button
                onClick={() =>
                  sendQuickPrompt(
                    'Explain GST invoicing, UPI/NEFT bank wire settlement, and enterprise escrow billing.'
                  )
                }
                className="px-2 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 text-neutral-800 dark:text-neutral-300 rounded whitespace-nowrap cursor-pointer transition-colors"
              >
                Billing & Settlement
              </button>
              <button
                onClick={() =>
                  sendQuickPrompt(
                    `Draft 3 alternative luxury headlines for the ${currentConfig.industryLabel} template with an authoritative tone.`
                  )
                }
                className="px-2 py-1 bg-white dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 text-neutral-800 dark:text-neutral-300 rounded whitespace-nowrap cursor-pointer transition-colors"
              >
                Draft 3 Headlines
              </button>
            </div>

            {/* Scrollable Conversation Thread */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 text-xs bg-white dark:bg-transparent">
              {messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <div
                    key={m.id}
                    className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-6 h-6 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center shrink-0 mt-0.5">
                        <Bot className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-xl p-3.5 leading-relaxed ${
                        isUser
                          ? 'bg-neutral-900 dark:bg-neutral-800 text-white rounded-br-none border border-neutral-800 dark:border-neutral-700/60'
                          : 'bg-neutral-100 dark:bg-neutral-900/90 text-neutral-900 dark:text-neutral-200 rounded-bl-none border border-neutral-200 dark:border-neutral-800/80 shadow-sm'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.text}</div>
                      <div
                        className={`text-[10px] mt-1.5 font-mono ${
                          isUser ? 'text-neutral-300 dark:text-neutral-400 text-right' : 'text-neutral-500'
                        }`}
                      >
                        {m.timestamp}
                      </div>
                    </div>
                    {isUser && (
                      <div className="w-6 h-6 rounded-full bg-neutral-900 dark:bg-neutral-800 border border-neutral-800 dark:border-neutral-700 flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-3.5 h-3.5 text-white dark:text-neutral-300" />
                      </div>
                    )}
                  </div>
                );
              })}

              {isLoading && (
                <div className="flex gap-3 justify-start">
                  <div className="w-6 h-6 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center shrink-0">
                    <Bot className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="bg-neutral-100 dark:bg-neutral-900/90 rounded-xl p-3 text-neutral-600 dark:text-neutral-400 flex items-center gap-2 border border-neutral-200 dark:border-neutral-800">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600 dark:text-amber-400" />
                    <span>Architecting response...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Input Bar */}
            <form onSubmit={handleSend} className="p-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/95">
              <div className="flex items-center gap-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg p-1.5 focus-within:border-neutral-500 dark:focus-within:border-neutral-600 transition-colors">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask for copy suggestions, headlines, or brand direction..."
                  className="w-full px-3 py-1.5 bg-transparent text-xs text-neutral-950 dark:text-neutral-100 placeholder-neutral-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="p-2 text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:hover:bg-amber-400 rounded-md cursor-pointer transition-colors shrink-0"
                  title="Send Message"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
