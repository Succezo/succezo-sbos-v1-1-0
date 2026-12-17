import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  X,
  Send,
  Check,
  CheckCheck,
  ExternalLink,
  ShieldCheck,
  Package,
  Calendar,
  Sparkles,
  Phone,
} from 'lucide-react';
import { WhatsAppConfig, OrderItem } from '../types';

interface WhatsAppConciergeModalProps {
  config: WhatsAppConfig;
  latestOrder?: OrderItem;
  clientName?: string;
}

interface ChatBubble {
  id: string;
  sender: 'client' | 'concierge';
  text: string;
  timestamp: string;
  status: 'sent' | 'delivered' | 'read';
}

export const WhatsAppConciergeModal: React.FC<WhatsAppConciergeModalProps> = ({
  config,
  latestOrder,
  clientName,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatBubble[]>([
    {
      id: 'wa-1',
      sender: 'concierge',
      text: `Namaste${clientName ? ` ${clientName}` : ''}. Welcome to Succezo Business Concierge. How may I assist your order status, Indian carrier dispatch, GST billing, or consultation booking today?`,
      timestamp: '10:00 AM',
      status: 'read',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const handleSendMessage = (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text) return;

    const userBubble: ChatBubble = {
      id: `client-${Date.now()}`,
      sender: 'client',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'read',
    };

    setMessages((prev) => [...prev, userBubble]);
    if (!textToSend) setInputText('');
    setIsTyping(true);

    // Dynamic response simulation based on context & templates
    setTimeout(() => {
      let reply = 'Thank you for your message. Our client support team will review your inquiry with priority.';

      const lower = text.toLowerCase();
      if (lower.includes('track') || lower.includes('order') || lower.includes('status')) {
        if (latestOrder) {
          reply = `Your order ${latestOrder.orderNumber} is currently in state: "${latestOrder.status.toUpperCase()}". Carrier: ${latestOrder.carrier || 'Blue Dart Express'}. Consignment AWB: ${latestOrder.trackingNumber || 'BLD-MUM-88492'}. Destination: ${latestOrder.shippingAddress || 'Central Dispatch Hub'}.`;
        } else {
          reply = 'Your order inquiry has been logged. All Indian dispatches via Blue Dart, Delhivery, and DTDC Air include live OTP delivery verification.';
        }
      } else if (lower.includes('pincode') || lower.includes('mumbai') || lower.includes('delhi') || lower.includes('shipping')) {
        reply = 'We provide insured express dispatch across Tier 1 & 2 Indian pincodes (Mumbai 400xxx, Delhi 110xxx, Bengaluru 560xxx, Hyderabad 500xxx) via Blue Dart Air and Delhivery Surface/Air.';
      } else if (lower.includes('salon') || lower.includes('appointment') || lower.includes('bengaluru') || lower.includes('hub')) {
        reply = 'Your consultation or onboarding briefing can be arranged at our Bengaluru MG Road Hub or Mumbai BKC Atrium. Would you like us to reserve a slot?';
      }

      const botBubble: ChatBubble = {
        id: `concierge-${Date.now()}`,
        sender: 'concierge',
        text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'read',
      };

      setMessages((prev) => [...prev, botBubble]);
      setIsTyping(false);
    }, 900);
  };

  const getDirectWhatsAppUrl = () => {
    const sanitizedNumber = config.businessNumber.replace(/[^0-9]/g, '');
    const defaultText = encodeURIComponent(
      `Hello Succezo Business Support, I am inquiring regarding my order${
        latestOrder ? ` ${latestOrder.orderNumber}` : ''
      }.`
    );
    return `https://wa.me/${sanitizedNumber}?text=${defaultText}`;
  };

  return (
    <>
      {/* Floating Bottom Left WhatsApp Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 left-6 z-40 flex items-center gap-2.5 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full shadow-2xl transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer border border-emerald-400/40"
        title="Chat with WhatsApp Concierge"
      >
        <div className="relative">
          <MessageSquare className="w-4 h-4" />
          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-white animate-pulse" />
        </div>
        <span className="text-xs font-semibold tracking-wide hidden sm:inline">WhatsApp Concierge</span>
      </button>

      {/* WhatsApp Interactive Drawer / Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-start p-0 sm:p-6 bg-black/50 dark:bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full sm:w-[420px] h-[85vh] sm:h-[620px] bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 sm:rounded-2xl flex flex-col shadow-2xl overflow-hidden">
            {/* WhatsApp Header (Luxury Emerald Brand Header) */}
            <div className="p-4 bg-emerald-800 dark:bg-emerald-950 border-b border-emerald-700 dark:border-emerald-900/60 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-9 h-9 rounded-full bg-emerald-900 border border-emerald-600 dark:border-emerald-700/80 flex items-center justify-center text-emerald-200 dark:text-emerald-300 font-bold text-xs">
                    SUZ
                  </div>
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-800 dark:ring-emerald-950" />
                </div>

                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>Succezo Business Concierge</span>
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 dark:text-emerald-400" />
                  </div>
                  <div className="text-[11px] text-emerald-200 dark:text-emerald-300/80 font-mono">
                    {config.businessNumber} · Verified Business
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <a
                  href={getDirectWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 text-emerald-200 hover:text-white rounded hover:bg-emerald-900/50 cursor-pointer"
                  title="Open in WhatsApp Web"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 text-emerald-200 hover:text-white rounded hover:bg-emerald-900/50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Action Chips Bar */}
            <div className="px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800/80 flex items-center gap-1.5 overflow-x-auto text-[11px]">
              <button
                onClick={() => handleSendMessage('Please check status of my latest order')}
                className="px-2.5 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-300 rounded whitespace-nowrap cursor-pointer transition-colors"
              >
                Track Order
              </button>
              <button
                onClick={() => handleSendMessage('What are Indian courier delivery timelines?')}
                className="px-2.5 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-300 rounded whitespace-nowrap cursor-pointer transition-colors"
              >
                India Pincodes
              </button>
              <button
                onClick={() => handleSendMessage('Book Bengaluru Hub onboarding briefing')}
                className="px-2.5 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-300 rounded whitespace-nowrap cursor-pointer transition-colors"
              >
                Bengaluru Hub
              </button>
            </div>

            {/* Chat Thread */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f0f4f1] dark:bg-[#0a100d] text-xs"
              style={{
                backgroundImage: 'radial-gradient(rgba(16, 185, 129, 0.08) 1px, transparent 1px)',
                backgroundSize: '16px 16px',
              }}
            >
              {messages.map((m) => {
                const isMe = m.sender === 'client';
                return (
                  <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-xl p-3 leading-relaxed shadow-sm ${
                        isMe
                          ? 'bg-emerald-700 dark:bg-emerald-800 text-white rounded-br-none'
                          : 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-800 rounded-bl-none'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.text}</div>
                      <div className="text-[10px] mt-1 flex items-center justify-end gap-1 opacity-75 font-mono">
                        <span>{m.timestamp}</span>
                        {isMe && <CheckCheck className="w-3 h-3 text-emerald-200 dark:text-emerald-300" />}
                      </div>
                    </div>
                  </div>
                );
              })}

              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5 text-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-bounce delay-100" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-bounce delay-200" />
                    <span className="ml-1 text-[11px] font-mono">Assistant typing...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Composer Bar */}
            <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Type message or question..."
                  className="flex-1 px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="p-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-lg cursor-pointer transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
