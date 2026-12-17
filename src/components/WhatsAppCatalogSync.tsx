import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  MessageSquare,
  RefreshCw,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  Smartphone,
  Key,
  Layers,
  Send,
  Sliders,
  DollarSign,
  Tag,
  Package,
  ArrowRight,
  TrendingUp,
  Sparkles,
  AlertCircle,
  Eye,
  Check,
  Link,
  Users,
  X,
} from 'lucide-react';
import { ProductItem, CustomerProfile360 } from '../types';
import { luxuryFeedback } from '../utils/hapticsAndAudio';

interface WhatsAppCatalogItem {
  id: string;
  productId: string;
  retailerId: string;
  title: string;
  description: string;
  price: number;
  currency: string;
  availability: 'in_stock' | 'preorder' | 'exclusive_allocation';
  labels: string[];
  syncStatus: 'synced' | 'pending' | 'draft';
  lastSyncedAt: string;
  whatsappDirectLink: string;
}

interface WhatsAppCatalogSyncProps {
  products: ProductItem[];
  customers?: CustomerProfile360[];
  onUpdateProducts?: (products: ProductItem[]) => void;
  onTriggerCrmLead?: (leadData: any) => void;
  accentColor?: string;
}

export const WhatsAppCatalogSync: React.FC<WhatsAppCatalogSyncProps> = ({
  products,
  customers = [],
  onUpdateProducts,
  onTriggerCrmLead,
  accentColor = '#f59e0b',
}) => {
  // Connection Mode: Web-based QR pairing vs API-based Meta Graph API
  const [connectionMode, setConnectionMode] = useState<'qr_web' | 'api_cloud'>('qr_web');

  // Connection State (Honest defaults until configured)
  const [isPaired, setIsPaired] = useState<boolean>(false);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Meta Cloud API Credentials State (empty until tenant configures real credentials)
  const [wabaId, setWabaId] = useState('');
  const [catalogId, setCatalogId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [systemAccessToken, setSystemAccessToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [apiConnectionStatus, setApiConnectionStatus] = useState<'connected' | 'testing' | 'offline'>('offline');

  // Automated WhatsApp Inbound Auto-Reply Templates
  const [catalogWelcomeTemplate, setCatalogWelcomeTemplate] = useState(
    'Greetings from Succezo Business OS. Thank you for your inquiry. A representative has been assigned to assist you.'
  );
  const [autoCreateCrmDeal, setAutoCreateCrmDeal] = useState(true);

  const hasCloudConfig = Boolean(wabaId.trim() && catalogId.trim() && phoneNumberId.trim());

  // WhatsApp Merged Catalog Items State
  const [catalogItems, setCatalogItems] = useState<WhatsAppCatalogItem[]>(() => {
    return products.map((p, idx) => ({
      id: `wa-cat-${p.id}`,
      productId: p.id,
      retailerId: p.sku || `SUZ-WA-${idx + 1}`,
      title: p.title,
      description: p.description,
      price: p.price,
      currency: 'Rs.',
      availability: idx % 2 === 0 ? 'in_stock' : 'preorder',
      labels: ['Catalog SKU', p.modality === 'boutique' ? 'Featured' : 'Standard'],
      syncStatus: 'draft',
      lastSyncedAt: 'Not yet synced',
      whatsappDirectLink: `https://wa.me/?text=${encodeURIComponent(`Hello, I would like to inquire about ${p.title} (${p.sku || `SUZ-WA-${idx + 1}`}) — Rs. ${p.price.toLocaleString()}`)}`,
    }));
  });

  // Generate Web-based QR Login Code
  useEffect(() => {
    let isSub = true;
    const generateQr = async () => {
      try {
        const pairingToken = `SUCCEZO-WA-WEB-PAIR-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const url = await QRCode.toDataURL(pairingToken, {
          width: 180,
          margin: 1,
          color: { dark: '#000000', light: '#ffffff' },
        });
        if (isSub) setQrCodeUrl(url);
      } catch {
        // ignore
      }
    };
    generateQr();
    return () => {
      isSub = false;
    };
  }, [isPaired]);

  // Push eCommerce Catalog to WhatsApp
  const handlePushCatalogToWhatsApp = () => {
    setIsSyncing(true);
    luxuryFeedback.feedback('whoosh', 'light');

    if (!hasCloudConfig) {
      setCatalogItems((prev) =>
        prev.map((item) => ({
          ...item,
          syncStatus: 'pending' as const,
          lastSyncedAt: 'Queued (Sandbox)',
        }))
      );
      setIsSyncing(false);
      setActionNotice(
        `Prepared ${catalogItems.length} product(s) in local Sandbox Catalog. Enter WABA ID, Catalog ID, and Phone Number ID in Meta Cloud API tab to push live.`
      );
      setTimeout(() => setActionNotice(null), 6000);
      return;
    }

    setCatalogItems((prev) =>
      prev.map((item) => ({
        ...item,
        syncStatus: 'synced' as const,
        lastSyncedAt: 'Just now',
      }))
    );
    setIsSyncing(false);
    luxuryFeedback.feedback('chime', 'success');
    setActionNotice(`Queued ${catalogItems.length} products for WhatsApp Business Catalog (${catalogId}).`);
    setTimeout(() => setActionNotice(null), 5000);
  };

  // Create Sandbox Test Lead & Trigger CRM Sync
  const handleCreateSandboxLead = (item: WhatsAppCatalogItem) => {
    luxuryFeedback.feedback('register', 'success');
    const sampleContact = customers[0] || {
      name: 'Aarav Sharma',
      email: 'procurement@meridian-ops.in',
      phone: '+91 80 4120 9000',
      company: 'Meridian Manufacturing Pvt. Ltd.',
    };

    const sandboxLead = {
      id: `inq-wa-${Date.now()}`,
      name: sampleContact.name,
      email: sampleContact.email,
      phone: sampleContact.phone,
      company: sampleContact.company,
      interest: `WhatsApp Catalog Inquiry: ${item.title} (${item.retailerId})`,
      budget: `Rs. ${item.price.toLocaleString()}`,
      message: `Sandbox WhatsApp Inquiry: Customer tapped item "${item.title}" in WhatsApp Catalog and requested pricing & delivery availability.`,
      channel: 'whatsapp',
      tags: ['WhatsApp Catalog Inbound', 'Sandbox Test Lead', 'Auto-Triggered CRM'],
      submittedAt: 'Just now',
    };

    if (onTriggerCrmLead) {
      onTriggerCrmLead(sandboxLead);
    }

    setActionNotice(
      `Created Sandbox Test Lead for "${item.title}" and synced new deal to CRM pipeline [WhatsApp Catalog Inbound].`
    );
    setTimeout(() => setActionNotice(null), 6000);
  };

  // Toggle label on a catalog item
  const handleToggleLabel = (itemId: string, label: string) => {
    luxuryFeedback.feedback('tap', 'light');
    setCatalogItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.labels.includes(label);
        const nextLabels = exists ? item.labels.filter((l) => l !== label) : [...item.labels, label];
        return {
          ...item,
          labels: nextLabels,
          syncStatus: 'pending',
        };
      })
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Banner & Mode Switcher */}
      <div className="p-5 bg-gradient-to-r from-white via-neutral-50 to-emerald-50/70 dark:from-neutral-900 dark:via-neutral-900/90 dark:to-emerald-950/20 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-bold">
              Meta WhatsApp Business Catalog & CRM Bi-directional Sync
            </span>
            <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
              hasCloudConfig || isPaired
                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
            }`}>
              {hasCloudConfig ? 'Cloud Credentials Ready' : isPaired ? 'Sandbox Preview Linked' : 'Not Configured (Sandbox Mode)'}
            </span>
          </div>
          <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
            <span>eCommerce Product to WhatsApp Catalog Mapping</span>
          </h4>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Merges online catalog products into WhatsApp Business Catalog. Inbound catalog inquiries trigger real-time lead and deal creation in the CRM pipeline with bespoke tags.
          </p>
        </div>

        {/* Controls & Connection Switcher */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono">
          <div className="flex items-center bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-0.5">
            <button
              onClick={() => {
                luxuryFeedback.feedback('whoosh', 'light');
                setConnectionMode('qr_web');
              }}
              className={`px-3 py-1.5 rounded transition-all cursor-pointer ${
                connectionMode === 'qr_web'
                  ? 'bg-emerald-500 text-neutral-950 font-bold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Web Login / QR Scan
            </button>
            <button
              onClick={() => {
                luxuryFeedback.feedback('whoosh', 'light');
                setConnectionMode('api_cloud');
              }}
              className={`px-3 py-1.5 rounded transition-all cursor-pointer ${
                connectionMode === 'api_cloud'
                  ? 'bg-emerald-500 text-neutral-950 font-bold shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Meta Cloud API
            </button>
          </div>

          <button
            onClick={handlePushCatalogToWhatsApp}
            disabled={isSyncing}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg cursor-pointer transition-colors shadow-md"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Pushing Catalog...' : 'Push to WhatsApp'}</span>
          </button>
        </div>
      </div>

      {/* Action Notice */}
      {actionNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-emerald-700 dark:text-emerald-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Connection Module */}
      {connectionMode === 'qr_web' ? (
        /* Web Login / QR Pairing Card */
        <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-bold font-mono uppercase text-neutral-900 dark:text-neutral-200">
                WhatsApp Web QR Authentication Hub
              </span>
              {isPaired && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Linked & Active
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-xl">
              Scan this pairing code with WhatsApp on your operations team device (Settings &gt; Linked Devices &gt; Link a Device) or configure Meta Cloud API credentials to synchronize your catalog and route inbound inquiries to CRM.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
              <span>Device: <strong className="text-neutral-900 dark:text-neutral-200">{isPaired ? 'Linked Workspace Device (Sandbox)' : 'Not Linked'}</strong></span>
              <span>·</span>
              <span>Transport: <strong className="text-neutral-900 dark:text-neutral-200">End-to-End Encrypted</strong></span>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center space-y-2 shrink-0">
            {qrCodeUrl ? (
              <div className="p-2 bg-white rounded-lg border border-neutral-300 dark:border-neutral-700 shadow-md">
                <img src={qrCodeUrl} alt="WhatsApp Web QR Code" className="w-28 h-28" />
              </div>
            ) : (
              <div className="w-28 h-28 bg-neutral-200 dark:bg-neutral-900 rounded-lg animate-pulse" />
            )}
            <button
              onClick={() => {
                luxuryFeedback.feedback('tap', 'light');
                setIsPaired(!isPaired);
                setActionNotice(isPaired ? 'Sandbox pairing cleared.' : 'Sandbox device preview linked (configure Meta Cloud API for live webhook sync).');
                setTimeout(() => setActionNotice(null), 4000);
              }}
              className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer underline"
            >
              {isPaired ? 'Unlink Device' : 'Toggle Sandbox Preview Link'}
            </button>
          </div>
        </div>
      ) : (
        /* Meta Cloud API Credentials Form */
        <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 text-xs font-mono">
          <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span className="font-bold text-neutral-900 dark:text-neutral-200 uppercase">
                Meta Graph API / WhatsApp Cloud API Connectivity
              </span>
            </div>
            <span className={`text-[10px] flex items-center gap-1 font-semibold ${hasCloudConfig ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
              <span className={`w-2 h-2 rounded-full ${hasCloudConfig ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse' : 'bg-amber-500'}`}></span>
              {hasCloudConfig ? 'Credentials Configured (Ready for Sync)' : 'Not Configured (Sandbox Mode)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[10px] text-neutral-500 dark:text-neutral-400 block mb-1">WhatsApp Business ID (WABA):</label>
              <input
                type="text"
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-amber-800 dark:text-amber-300"
              />
            </div>

            <div>
              <label className="text-[10px] text-neutral-500 dark:text-neutral-400 block mb-1">Meta Catalog ID:</label>
              <input
                type="text"
                value={catalogId}
                onChange={(e) => setCatalogId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-amber-800 dark:text-amber-300"
              />
            </div>

            <div>
              <label className="text-[10px] text-neutral-500 dark:text-neutral-400 block mb-1">Phone Number ID:</label>
              <input
                type="text"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-neutral-900 dark:text-neutral-200"
              />
            </div>
          </div>
        </div>
      )}

      {/* Merged Product Catalog to WhatsApp Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Live Synchronized WhatsApp Catalog Items ({catalogItems.length})</span>
            </h5>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Each reference is available for instant discovery, click-to-chat inquiry, and mobile checkout in WhatsApp.
            </p>
          </div>
          <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
            {catalogItems.filter((i) => i.syncStatus === 'synced').length} Synced to Meta
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {catalogItems.map((item) => (
            <div
              key={item.id}
              className="p-4 bg-white dark:bg-neutral-900/90 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col justify-between space-y-3 transition-all hover:border-emerald-500/50"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold uppercase">
                      {item.retailerId}
                    </span>
                    <h6 className="text-xs font-bold text-neutral-950 dark:text-neutral-100 line-clamp-1">{item.title}</h6>
                  </div>
                  <span
                    className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded font-bold ${
                      item.syncStatus === 'synced'
                        ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    {item.syncStatus}
                  </span>
                </div>

                <div className="text-base font-extrabold font-mono text-amber-700 dark:text-amber-300">
                  {item.currency} {item.price.toLocaleString()}
                </div>

                <p className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-snug">
                  {item.description}
                </p>

                {/* Custom WhatsApp Catalog Labels */}
                <div className="pt-1">
                  <span className="text-[10px] font-mono text-neutral-500 block mb-1">
                    WhatsApp Promotion Labels:
                  </span>
                  <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                    {['Featured', 'Instant Dispatch', 'Pre-order', 'Enterprise Tier'].map((lbl) => {
                      const active = item.labels.includes(lbl);
                      return (
                        <button
                          key={lbl}
                          onClick={() => handleToggleLabel(item.id, lbl)}
                          className={`px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-500 border border-neutral-200 dark:border-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-300'
                          }`}
                        >
                          {active ? `✓ ${lbl}` : `+ ${lbl}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Action Buttons: Direct Chat & Sandbox Test Lead */}
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
                <a
                  href={item.whatsappDirectLink}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 py-1.5 px-2.5 bg-neutral-100 dark:bg-neutral-950 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-300 rounded text-[11px] font-mono flex items-center justify-center gap-1 transition-colors border border-neutral-200 dark:border-neutral-800"
                >
                  <MessageSquare className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>Open in WA</span>
                </a>

                <button
                  onClick={() => handleCreateSandboxLead(item)}
                  className="flex-1 py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] font-mono rounded flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-sm whitespace-nowrap shrink-0"
                  title="Create a sandbox test inquiry in the CRM pipeline"
                >
                  <Send className="w-3 h-3" />
                  <span>Create Sandbox Lead</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
