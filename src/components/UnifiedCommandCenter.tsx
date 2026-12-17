import React, { useState, useEffect, useRef } from 'react';
import { Search, Command, ArrowRight, User, ShoppingBag, Calendar, CheckSquare, Users, FileText, Sparkles, X } from 'lucide-react';
import { GlobalSearchResultItem } from '../types';
import { luxuryFeedback } from '../utils/hapticsAndAudio';

interface UnifiedCommandCenterProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (module: string) => void;
  accentColor?: string;
}

const STATIC_ENTITIES: GlobalSearchResultItem[] = [
  // Quick Actions
  {
    category: 'Invoices',
    id: 'act-invoice',
    title: 'New GST Tax Invoice / Quotation',
    subtitle: 'Generate A4 Luxury Tax Invoice or 80mm Thermal Receipt',
    route: 'billing',
    action: 'open_billing',
    badge: 'Billing',
  },
  {
    category: 'Appointments',
    id: 'act-appointment',
    title: 'Schedule Private Salon Appointment',
    subtitle: 'Book private client viewing slot with staff allocation & Google Meet',
    route: 'appointments',
    action: 'open_appointments',
    badge: 'Bookings',
  },
  {
    category: 'Products',
    id: 'act-pos',
    title: 'Open POS Inventory & Barcode Scanner',
    subtitle: 'Rapid barcode simulation, multi-vault counts, and instant counter checkout',
    route: 'pos',
    action: 'open_pos',
    badge: 'POS',
  },
  {
    category: 'Staff',
    id: 'act-payroll',
    title: 'Run Indian Statutory Payroll & Pay Slip',
    subtitle: 'Compute monthly EPF (12%), ESI, Professional Tax, and TDS',
    route: 'hrms',
    action: 'open_hrms',
    badge: 'HRMS',
  },
  {
    category: 'Tasks',
    id: 'act-task',
    title: 'Create Agile Work Order / Task',
    subtitle: 'Assign task, set due date, and log billable hours in INR',
    route: 'tasks',
    action: 'open_tasks',
    badge: 'Tasks',
  },
  {
    category: 'Support',
    id: 'act-support',
    title: 'Customer Support Desk & Voice Dictation',
    subtitle: 'Ticket triage, SLA deadlines, and voice-to-text dictation notes',
    route: 'support',
    action: 'open_support',
    badge: 'Support',
  },
  {
    category: 'Integrations',
    id: 'act-integrations',
    title: 'Integrations Hub & Webhooks',
    subtitle: 'Razorpay, Cashfree, WhatsApp Cloud API, Blue Dart, Delhivery, Biometrics',
    route: 'integrations',
    action: 'open_integrations',
    badge: 'Gateways',
  },
  {
    category: 'Analytics',
    id: 'act-analytics',
    title: 'Performance & Revenue Analytics',
    subtitle: 'Lead conversion funnel, product sales trends, and traffic metrics',
    route: 'performance_analytics',
    action: 'open_analytics',
    badge: 'BI',
  },
  {
    category: 'Suppliers',
    id: 'act-suppliers',
    title: 'Supplier Directory & Procurement Hub',
    subtitle: 'Manage artisan ateliers, contracts, GSTINs, and purchase orders',
    route: 'suppliers',
    action: 'open_suppliers',
    badge: 'Vendors',
  },
  {
    category: 'Communication',
    id: 'act-whatsapp',
    title: 'WhatsApp Catalog & Business CRM',
    subtitle: 'Meta Cloud API, interactive HSM templates, and direct client outreach',
    route: 'whatsapp',
    action: 'open_whatsapp',
    badge: 'WhatsApp',
  },
  {
    category: 'AI Assistant',
    id: 'act-ai-copy',
    title: 'AI Copy Assistant (Gemini 3.8 Flash)',
    subtitle: 'Bespoke marketing copy, tone calibration, and luxury descriptors',
    route: 'ai_copy',
    action: 'open_ai_copy',
    badge: 'AI',
  },
  {
    category: 'Templates',
    id: 'act-templates',
    title: 'Template Library & Visual Studio',
    subtitle: 'Switch between 4 luxury industry templates or clone customized presets',
    route: 'templates',
    action: 'open_templates',
    badge: 'CMS',
  },
  {
    category: 'SEO',
    id: 'act-seo',
    title: 'SEO Analytics & Schema.org Graph',
    subtitle: 'Audit meta tags, JSON-LD structured data, and XML sitemaps',
    route: 'seo',
    action: 'open_seo',
    badge: 'SEO',
  },
  {
    category: 'Storefront',
    id: 'act-storefront',
    title: 'Luxury Storefront & Catalog',
    subtitle: 'Browse collections, view stock reserves, and acquire allocations',
    route: 'storefront',
    action: 'open_storefront',
    badge: 'Catalog',
  },
  {
    category: 'Showcase',
    id: 'act-3d',
    title: '3D Virtual Showcase Stage',
    subtitle: 'Interactive Three.js PBR stage with customizable precious metal finishes',
    route: '3d',
    action: 'open_3d',
    badge: '3D',
  },
  {
    category: 'Portal',
    id: 'act-portal',
    title: 'Client Patron Portal & Rewards',
    subtitle: 'Private acquisition archive, provenance deeds, and loyalty tiers',
    route: 'portal',
    action: 'open_portal',
    badge: 'Patron',
  },
  {
    category: 'Leads',
    id: 'act-leads',
    title: 'Inbound Inquiries & AI Lead Scoring',
    subtitle: 'Review customer inquiries, budget hurdles, and export CSV logs',
    route: 'leads',
    action: 'open_leads',
    badge: 'Leads',
  },
  {
    category: 'Deployment',
    id: 'act-deploy',
    title: 'Production Deployment & Cloud Hosting Suite',
    subtitle: 'One-click guides for cPanel, shared hosting, Docker, Render, Vercel, and PM2',
    route: 'deploy',
    action: 'open_deployment_guide',
    badge: 'Deploy',
  },
  {
    category: 'Growth Studio',
    id: 'act-growth-studio',
    title: 'Growth Studio (Google Business Profile & Review AI)',
    subtitle: 'Manage GBP locations, review tracking table & Hybrid AI auto-replies',
    route: 'growth_studio',
    action: 'open_growth_studio',
    badge: 'GBP & AI',
  },
  {
    category: 'Growth Studio',
    id: 'act-social-suite',
    title: 'Omnichannel Social Suite (FB · IG · X · LI · YT)',
    subtitle: 'Connect accounts, post-scheduling calendar & keyword DM automation',
    route: 'social_suite',
    action: 'open_social_suite',
    badge: 'Social',
  },
  {
    category: 'Templates',
    id: 'act-qr-collateral',
    title: 'QR Collateral Studio (SVG / High-Res PNG Print Cards)',
    subtitle: 'Generate customizable QR codes for catalog pieces or confidential inquiry pages',
    route: 'qr_collateral',
    action: 'open_qr_collateral',
    badge: 'QR Studio',
  },
  {
    category: 'Analytics',
    id: 'act-academy-lms',
    title: 'Academy LMS (Learning Paths, Drive, YouTube & Gamification)',
    subtitle: 'Adaptive onboarding, protected video playback, watch-time scoring & billing gates',
    route: 'lms',
    action: 'open_lms',
    badge: 'LMS',
  },
  {
    category: 'Integrations',
    id: 'act-workspace-suite',
    title: 'Google Workspace & Gemini AI Suite Configurator',
    subtitle: 'All-in-one setup for Gmail, Drive Picker, Docs/Sheets/Slides, YouTube, Calendar & Tasks',
    route: 'workspace_suite',
    action: 'open_workspace_suite',
    badge: 'Workspace',
  },

  // Customers
  {
    category: 'Customers',
    id: 'cust-aarav',
    title: 'Aarav Sharma',
    subtitle: 'Enterprise Client • aarav@meridian-ops.in • ₹48.5L LTV',
    route: 'crm',
    action: 'view_customer',
  },
  {
    category: 'Customers',
    id: 'cust-priya',
    title: 'Priya Subramanian',
    subtitle: 'Growth Partner • priya@southern-retail.in • ₹24.2L LTV',
    route: 'crm',
    action: 'view_customer',
  },
  {
    category: 'Customers',
    id: 'cust-singhania',
    title: 'Rohit Singhania',
    subtitle: 'Enterprise Account • rohit@singhania-capital.in • ₹92.0L LTV',
    route: 'crm',
    action: 'view_customer',
  },

  // Products
  {
    category: 'Products',
    id: 'prod-core',
    title: 'Succezo Business OS — Enterprise ERP Suite',
    subtitle: 'SKU-SAAS-001 • ₹1,45,000 • In Stock (Immediate Cloud/Self-Host)',
    route: 'pos',
    action: 'view_product',
  },
  {
    category: 'Products',
    id: 'prod-pos',
    title: 'Succezo Retail POS & Thermal Kit',
    subtitle: 'SKU-POS-002 • ₹28,500 • 14 Units Available',
    route: 'pos',
    action: 'view_product',
  },
  {
    category: 'Products',
    id: 'prod-edge',
    title: 'On-Premise Edge Gateway Node',
    subtitle: 'SKU-INFRA-003 • ₹1,85,000 • Self-Host Hardware Pack',
    route: 'pos',
    action: 'view_product',
  },

  // Tasks
  {
    category: 'Tasks',
    id: 'task-gst',
    title: 'Verify Q4 GSTR-1 & Ledger Reconciliation',
    subtitle: 'Assigned to Aditya Roy • Priority: Urgent • 6.5h logged',
    route: 'tasks',
    action: 'view_task',
  },

  // Staff
  {
    category: 'Staff',
    id: 'emp-aditya',
    title: 'Aditya Vardhan Roy',
    subtitle: 'Head of Engineering & Platform Ops • SUZ-EMP-101',
    route: 'hrms',
    action: 'view_employee',
  },
  {
    category: 'Staff',
    id: 'emp-kavita',
    title: 'Kavita Sharma',
    subtitle: 'Director of Customer Success • SUZ-EMP-102',
    route: 'hrms',
    action: 'view_employee',
  },
];

export const UnifiedCommandCenter: React.FC<UnifiedCommandCenterProps> = ({
  isOpen,
  onClose,
  onNavigate,
  accentColor = '#d4af37',
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(0);
    }
  }, [isOpen]);

  // Global keyboard shortcut listener for Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) {
          onClose();
        } else {
          // Trigger open via custom event if closed
          window.dispatchEvent(new CustomEvent('sest:open_command_center'));
        }
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filtered = query.trim()
    ? STATIC_ENTITIES.filter(
        (item) =>
          item.title.toLowerCase().includes(query.toLowerCase()) ||
          item.subtitle.toLowerCase().includes(query.toLowerCase()) ||
          item.category.toLowerCase().includes(query.toLowerCase())
      )
    : STATIC_ENTITIES;

  const handleSelect = (item: GlobalSearchResultItem) => {
    luxuryFeedback.feedback('chime', 'success');
    onNavigate(item.route);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      luxuryFeedback.feedback('tap', 'light');
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      luxuryFeedback.feedback('tap', 'light');
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % Math.max(1, filtered.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        handleSelect(filtered[selectedIndex]);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-black/60 dark:bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]">
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50">
          <Search className="w-5 h-5 text-neutral-500 dark:text-neutral-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a patron, product SKU, task, invoice, staff code, or action..."
            className="w-full bg-transparent text-sm text-neutral-950 dark:text-neutral-100 placeholder-neutral-500 focus:outline-none"
          />
          <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono text-neutral-600 dark:text-neutral-400 bg-neutral-200 dark:bg-neutral-800 px-2 py-1 rounded">
            <span>ESC</span>
            <span>to close</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-2 divide-y divide-neutral-200/70 dark:divide-neutral-900/60">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-neutral-600 dark:text-neutral-500 font-mono">
              No matching records found for "{query}".
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between p-3 rounded-xl transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-sm'
                      : 'text-neutral-800 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-neutral-900/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        item.category === 'Customers'
                          ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400'
                          : item.category === 'Products'
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                          : item.category === 'Tasks'
                          ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
                          : item.category === 'Appointments'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                          : item.category === 'Staff'
                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                          : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {item.category === 'Customers' && <User className="w-4 h-4" />}
                      {item.category === 'Products' && <ShoppingBag className="w-4 h-4" />}
                      {item.category === 'Tasks' && <CheckSquare className="w-4 h-4" />}
                      {item.category === 'Appointments' && <Calendar className="w-4 h-4" />}
                      {item.category === 'Staff' && <Users className="w-4 h-4" />}
                      {item.category === 'Invoices' && <FileText className="w-4 h-4" />}
                    </div>

                    <div className="truncate">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-neutral-950 dark:text-neutral-100">{item.title}</span>
                        {item.badge && (
                          <span
                            className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase tracking-wider"
                            style={{ backgroundColor: `${accentColor}25`, color: accentColor }}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate mt-0.5">{item.subtitle}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-3">
                    <span className="text-[10px] font-mono text-neutral-500 uppercase tracking-wider">
                      {item.category}
                    </span>
                    <ArrowRight
                      className={`w-3.5 h-3.5 text-neutral-500 transition-transform ${
                        isSelected ? 'translate-x-0.5 text-amber-600 dark:text-amber-400' : ''
                      }`}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Info */}
        <div className="px-4 py-2 bg-neutral-50 dark:bg-neutral-900/70 border-t border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
          <div className="flex items-center gap-3">
            <span>↑↓ to navigate</span>
            <span>↵ to select</span>
          </div>
          <span className="text-amber-700 dark:text-amber-400/80 font-semibold">Business OS Master Hub</span>
        </div>
      </div>
    </div>
  );
};
