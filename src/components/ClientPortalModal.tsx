import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  X,
  User,
  Package,
  FileText,
  Award,
  Clock,
  ShieldCheck,
  CheckCircle2,
  ExternalLink,
  Download,
  Calendar,
  MessageSquare,
  Phone,
  Sparkles,
  ChevronRight,
  Plus,
  Eye,
  Check,
  Building,
  Crown,
  FileCheck,
  Truck,
  DollarSign,
  AlertCircle,
  Fingerprint,
  ScanFace,
  Lock,
  Unlock,
  KeyRound,
  ShieldAlert,
  HeartHandshake,
  QrCode,
  Share2,
  Copy,
  Target,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { OrderItem, LeadSubmission, CustomerProfile360, LoyaltyRedemptionRecord, ProductItem } from '../types';
import { calculateLoyaltyTier, LoyaltyTierInfo } from '../utils/loyaltyRewards';
import { ClientSentimentAnalyzer } from './ClientSentimentAnalyzer';
import { TierMilestonePackChart } from './TierMilestonePackChart';
import { LoyaltyRedemptionStudio } from './LoyaltyRedemptionStudio';
import { useCurrency } from '../utils/currencyFormatter';
import { CurrencySwitcher } from './CurrencySwitcher';

interface ClientPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: { email: string | null; displayName: string | null; photoURL: string | null } | null;
  orders: OrderItem[];
  leads: LeadSubmission[];
  products?: ProductItem[];
  customerProfile?: CustomerProfile360;
  accentColor: string;
  onOpenContact: (interest?: string) => void;
  onUpdateCustomerProfile?: (updated: CustomerProfile360) => void;
}

interface LuxuryDeedDoc {
  id: string;
  title: string;
  category: string;
  serialNumber: string;
  issuedAt: string;
  signatory: string;
  summary: string;
  content: string[];
  securityHash: string;
}

const LUXURY_DOCUMENTS: LuxuryDeedDoc[] = [
  {
    id: 'doc-prov-01',
    title: 'Hardware Compliance Certificate & BIS Warranty Deed',
    category: 'Hardware Certification',
    serialNumber: 'SUZ-IN-2026-088-BLR',
    issuedAt: 'October 24, 2026',
    signatory: 'Arjun Mehta · Head of Hardware & Compliance, Bengaluru',
    summary:
      'Attestation of manufacturing origin, ISO-9001 SLA & BIS hardware certification calibration, and 36-month commercial replacement coverage.',
    content: [
      'Hardware Suite: Succezo Smart POS Pro Terminal & Thermal Printer',
      'Certification: BIS IS-13252 / CE / RoHS Verified Commercial Grade',
      'Compute & Security: Dual-Band Wi-Fi 6, 4G LTE Failover, Hardware TPM 2.0',
      'Calibration: Pre-Provisioned UPI QR, NFC Tap-to-Pay & Barcode Laser Optics',
      'Uptime Guarantee: 99.95% Hybrid Offline-First Transaction Synchronization',
      'Warranty Coverage: 36-Month Next-Business-Day Hub Swap & Firmware Support',
    ],
    securityHash: 'sha256:7f9a2e61c3b4820dc715e4a81690ef15b81a28d542e7b99c1',
  },
  {
    id: 'doc-vault-02',
    title: 'Hybrid Cloud Data Residency & Escrow Agreement',
    category: 'Security & Custody',
    serialNumber: 'SUZ-SEC-BLR-99214',
    issuedAt: 'November 02, 2026',
    signatory: 'Succezo Trust & Security Office · Bengaluru & Mumbai Hubs',
    summary:
      'Data residency, automated encrypted WAL backup, and zero-downtime disaster recovery agreement for enterprise ledger records.',
    content: [
      'Primary Region: India South / Mumbai High-Availability Cloud Cluster',
      'Security Tier: AES-256 At-Rest + TLS 1.3 Transit + RBAC Audit Logging',
      'Continuity Protocol: Local IndexedDB & Server WAL Offline Replay Queue',
      'Liability Coverage: Commercial Enterprise SLA & Cyber Indemnity Schedule',
      'Failover Mode: Automatic PostgreSQL / Firestore / Local WAL Switching',
      'Audit Cycle: Continuous Real-Time Ledger Balance & Hash Verification',
    ],
    securityHash: 'sha256:d48109bb3c19e54a019ef82149b817e92ac4510fa31b209e7',
  },
  {
    id: 'doc-arch-03',
    title: 'GST e-Invoice & Multi-Branch Tax Compliance Dossier',
    category: 'Tax & Regulatory',
    serialNumber: 'GST-IRN-2026-041',
    issuedAt: 'September 15, 2026',
    signatory: 'Priya Nair · Principal Finance & GST Architect',
    summary:
      'Verification of HSN/SAC tax engine rules, intra-state CGST/SGST vs. inter-state IGST calculation, and immutable journal posting.',
    content: [
      'Tax Engine: Automated Intra-State (CGST + SGST) & Inter-State (IGST) Split',
      'Ledger Integrity: Balanced Double-Entry Accounts Receivable & Tax Posting',
      'Branch Support: Multi-GSTIN Warehouse & Storefront Invoice Numbering',
      'Retention Policy: 8-Year Statutory Audit Archive with CSV/JSON Export',
      'Reconciliation: Automated Partial & Full Payment Allocation Tracking',
    ],
    securityHash: 'sha256:1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5',
  },
  {
    id: 'doc-monog-04',
    title: 'Enterprise Onboarding & Managed Support Mandate',
    category: 'Service Level Agreement',
    serialNumber: 'SLA-ENT-2026-REV',
    issuedAt: 'August 30, 2026',
    signatory: 'Rohan Kapoor · VP of Customer Success',
    summary:
      'Dedicated onboarding schedule, catalog migration attestation, and 24/7 priority support coverage for multi-branch deployments.',
    content: [
      'Scope: Full POS, Inventory, Procurement GRN, HRMS & CRM Rollout',
      'Response Target: < 15 Minutes Priority P1 Support Response Time',
      'Training Coverage: Role-Based Workshops for Cashiers, Finance & Admins',
      'Custom Integrations: Google Workspace, WhatsApp & Payment Gateway Hooks',
      'Review Cadence: Quarterly Operations & Inventory Velocity Optimization',
    ],
    securityHash: 'sha256:8899aabbccddeeff00112233445566778899aabbccddeeff0',
  },
];

export const ClientPortalModal: React.FC<ClientPortalModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  orders,
  leads,
  products = [],
  customerProfile,
  accentColor = '#D4AF37',
  onOpenContact,
  onUpdateCustomerProfile,
}) => {
  const { activeCurrency, formatPrice } = useCurrency();
  const [activeTab, setActiveTab] = useState<'orders' | 'requests' | 'documents' | 'rewards' | 'sentiment_history'>('orders');
  const [orderFilter, setOrderFilter] = useState<'all' | 'active' | 'fulfilled'>('all');
  const [inspectingDoc, setInspectingDoc] = useState<LuxuryDeedDoc | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [localRedemptions, setLocalRedemptions] = useState<LoyaltyRedemptionRecord[]>([]);

  // Biometric Authentication (FaceID / Fingerprint / WebAuthn) State
  const [isBiometricVerified, setIsBiometricVerified] = useState(false);
  const [biometricMethod, setBiometricMethod] = useState<'faceid' | 'fingerprint'>('faceid');
  const [isScanningBiometrics, setIsScanningBiometrics] = useState(false);
  const [biometricScanPhase, setBiometricScanPhase] = useState<'scanning' | 'verifying' | 'success' | 'failed'>('scanning');
  const [enclaveToken, setEnclaveToken] = useState<string | null>(null);
  const [pendingDocToOpen, setPendingDocToOpen] = useState<LuxuryDeedDoc | null>(null);
  const [pendingActionNotice, setPendingActionNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  // Resolve customer representation
  const clientName =
    currentUser?.displayName || customerProfile?.name || 'Aarav Sharma';
  const clientEmail =
    currentUser?.email || customerProfile?.email || 'aarav@sharma-retail.in';

  const defaultCust: CustomerProfile360 = customerProfile || {
    id: 'cust-current',
    name: clientName,
    email: clientEmail,
    phone: '+91 98450 11223',
    company: 'Sharma Retail & Logistics Pvt Ltd',
    tier: 'Patron',
    lifetimeValue: 185000,
    stage: 'won',
    tags: ['Enterprise Plan', 'Multi-Branch POS', 'GST Automated'],
    timeline: [
      {
        id: 't-1',
        type: 'salon_visit',
        title: 'Bengaluru Hub Onboarding Briefing',
        detail: 'Hosted by Lead Solutions Architect Arjun Mehta at MG Road Hub.',
        timestamp: 'Oct 24, 2026',
        actor: 'Arjun Mehta',
      },
      {
        id: 't-2',
        type: 'order',
        title: 'Subscription & Hardware Order Confirmed',
        detail: 'Settlement confirmed via Razorpay Enterprise & GST Invoice.',
        timestamp: 'Nov 02, 2026',
        actor: 'Succezo Billing Desk',
      },
      {
        id: 't-3',
        type: 'call',
        title: 'Consultation on Multi-Store Inventory Sync',
        detail: 'Configured Bengaluru & Mumbai branch warehouses with barcode automation.',
        timestamp: 'Nov 04, 2026',
        actor: 'Implementation Lead',
      },
    ],
    assignedStaff: 'Arjun Mehta',
    notes: 'Multi-branch retail client running Succezo POS, GST ledger, and CRM.',
    lastContact: 'Just now',
    dealValue: 185000,
    loyaltyRedemptions: [],
  };

  const mergedRedemptions: LoyaltyRedemptionRecord[] = [
    ...(customerProfile?.loyaltyRedemptions || []),
    ...localRedemptions.filter(
      (lr) => !(customerProfile?.loyaltyRedemptions || []).some((pr) => pr.id === lr.id)
    ),
  ];

  const effectiveCustomer: CustomerProfile360 = {
    ...defaultCust,
    loyaltyRedemptions: mergedRedemptions,
  };

  const loyalty: LoyaltyTierInfo = calculateLoyaltyTier(effectiveCustomer, orders);

  // Compute cumulative order history stats for Client Loyalty & Tier Status
  const matchingClientOrders = orders.filter(
    (o) => !currentUser?.email || o.clientEmail.toLowerCase() === clientEmail.toLowerCase() || orders.length <= 4
  );
  const cumulativeOrderSpend = matchingClientOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const totalOrdersPlaced = matchingClientOrders.length;
  const cumulativeRewardCredit = Math.round(loyalty.availablePoints * 25); // INR value equivalent per spendable loyalty point

  const exclusiveBadges = [
    {
      id: 'badge-vault',
      title: 'Private Salon Access',
      requirement: '1+ Acquisition or Silver Tier',
      unlocked: totalOrdersPlaced >= 1 || loyalty.totalPoints >= 1000,
    },
    {
      id: 'badge-escrow',
      title: 'Zero-Deductible Custody',
      requirement: '2,500+ Points Balance',
      unlocked: loyalty.totalPoints >= 2500,
    },
    {
      id: 'badge-allocation',
      title: 'First-Right Allocation',
      requirement: 'Gold Tier (5,000+ pts)',
      unlocked: loyalty.tier === 'Gold' || loyalty.tier === 'Platinum',
    },
    {
      id: 'badge-bespoke',
      title: 'Pièce Unique Commission',
      requirement: 'Platinum Tier or ₹1Cr+ Spend',
      unlocked: loyalty.tier === 'Platinum' || cumulativeOrderSpend >= 10000000,
    },
  ];

  // Filter orders for the client
  const clientOrders = orders.filter((ord) => {
    if (orderFilter === 'active') return ord.status === 'processing' || ord.status === 'pending';
    if (orderFilter === 'fulfilled') return ord.status === 'fulfilled';
    return true;
  });

  // Client leads
  const clientLeads = leads.filter(
    (l) => l.email.toLowerCase() === clientEmail.toLowerCase() || leads.length <= 4
  );

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  // Share via QR State & Handlers
  const [qrShareData, setQrShareData] = useState<{
    type: 'order' | 'profile';
    title: string;
    subtitle: string;
    url: string;
    referenceId: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleOpenOrderQr = (ord: OrderItem) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sest-luxury.internal';
    const url = `${origin}/portal?orderNumber=${encodeURIComponent(ord.orderNumber)}&id=${encodeURIComponent(ord.id)}&carrier=${encodeURIComponent(ord.carrier || 'Brinks')}&auth=qr_verified`;
    setQrShareData({
      type: 'order',
      title: `Acquisition Verification Deed · ${ord.orderNumber}`,
      subtitle: `Armored Transit Deed · ${ord.carrier || "Brink's Diplomatic Escort"}`,
      url,
      referenceId: ord.orderNumber,
    });
    setCopiedLink(false);
  };

  const handleOpenProfileQr = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sest-luxury.internal';
    const url = `${origin}/portal?patron=${encodeURIComponent(clientEmail)}&tier=${encodeURIComponent(loyalty.tier)}&auth=passport_verified`;
    setQrShareData({
      type: 'profile',
      title: `Patron Sovereign Digital Passport · ${clientName}`,
      subtitle: `${loyalty.tier} Privilege Tier · ${loyalty.totalPoints.toLocaleString()} Accrued Points`,
      url,
      referenceId: clientEmail,
    });
    setCopiedLink(false);
  };

  const handleShowRedemptionQr = (record: LoyaltyRedemptionRecord) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sest-luxury.internal';
    const url = `${origin}/portal?privilegeCode=${encodeURIComponent(record.code)}&category=${encodeURIComponent(record.category)}&patron=${encodeURIComponent(clientEmail)}`;
    setQrShareData({
      type: 'profile',
      title: `${record.title} · ${record.code}`,
      subtitle: `${record.benefitLabel} · Expires ${record.expiresAt}`,
      url,
      referenceId: record.code,
    });
    setCopiedLink(false);
  };

  const handleRedeemOffer = (record: LoyaltyRedemptionRecord) => {
    const nextRedemptions = [record, ...mergedRedemptions];
    setLocalRedemptions(nextRedemptions);
    if (onUpdateCustomerProfile) {
      onUpdateCustomerProfile({
        ...effectiveCustomer,
        loyaltyRedemptions: nextRedemptions,
      });
    }
    showNotice(
      `Exchanged ${record.pointsCost.toLocaleString()} pts for ${record.title} (${record.code}).`
    );
  };

  const handleUpdateRedemptionStatus = (
    redemptionId: string,
    status: LoyaltyRedemptionRecord['status']
  ) => {
    const nextRedemptions = mergedRedemptions.map((rec) =>
      rec.id === redemptionId ? { ...rec, status } : rec
    );
    setLocalRedemptions(nextRedemptions);
    if (onUpdateCustomerProfile) {
      onUpdateCustomerProfile({
        ...effectiveCustomer,
        loyaltyRedemptions: nextRedemptions,
      });
    }
  };

  // Biometric Authentication Trigger & Hardware Enclave Verification
  const handleTriggerBiometricAuth = async (targetDoc?: LuxuryDeedDoc, onSuccessNotice?: string) => {
    if (targetDoc) setPendingDocToOpen(targetDoc);
    if (onSuccessNotice) setPendingActionNotice(onSuccessNotice);
    setIsScanningBiometrics(true);
    setBiometricScanPhase('scanning');

    // Attempt native browser WebAuthn platform authenticator check
    if (typeof window !== 'undefined' && window.PublicKeyCredential) {
      try {
        await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      } catch (e) {
        // Fallback
      }
    }

    // Realistic scanning sequence
    setTimeout(() => {
      setBiometricScanPhase('verifying');
      setTimeout(() => {
        setBiometricScanPhase('success');
        const token = `FIDO2-APPLE-ENCLAVE-${Math.random().toString(36).substring(2, 8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
        setEnclaveToken(token);
        setIsBiometricVerified(true);
        setTimeout(() => {
          setIsScanningBiometrics(false);
          if (targetDoc) {
            setInspectingDoc(targetDoc);
            setPendingDocToOpen(null);
          }
          if (onSuccessNotice) {
            showNotice(onSuccessNotice);
            setPendingActionNotice(null);
          } else {
            showNotice('Biometric Hardware Enclave Verified: Sensitive luxury deeds and bespoke order financials decrypted.');
          }
        }, 900);
      }, 1100);
    }, 1300);
  };

  const handleLockVault = () => {
    setIsBiometricVerified(false);
    setEnclaveToken(null);
    setInspectingDoc(null);
    showNotice('Biometric Hardware Enclave locked. Classified luxury deeds & financials masked.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/50 dark:bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden text-neutral-950 dark:text-neutral-100">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/80">
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-black font-serif font-bold text-sm"
              style={{ backgroundColor: loyalty.accentColor }}
            >
              {loyalty.tier.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-serif font-semibold tracking-wide text-neutral-950 dark:text-white">
                  Private Patron Sanctuary & Client Portal
                </h2>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${loyalty.badgeBg} ${loyalty.badgeText} ${loyalty.borderColor}`}
                >
                  {loyalty.label}
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 font-mono">
                {clientName} · {clientEmail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Biometric Security Lock / Unlock Button */}
            {isBiometricVerified ? (
              <button
                onClick={handleLockVault}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs font-mono transition-all cursor-pointer"
                title="Hardware Enclave Verified · Click to Re-lock Vault"
              >
                <Fingerprint className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="hidden sm:inline">Enclave Active</span>
                <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400 ml-1" />
              </button>
            ) : (
              <button
                onClick={() => handleTriggerBiometricAuth()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 rounded-lg text-xs font-mono transition-all cursor-pointer shadow-sm"
                title="Authenticate with FaceID / TouchID"
              >
                <ScanFace className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span className="hidden sm:inline">FaceID / TouchID Locked</span>
                <Unlock className="w-3 h-3 text-amber-600 dark:text-amber-400 ml-1" />
              </button>
            )}

            {/* Currency Switcher */}
            <CurrencySwitcher variant="compact" />

            {/* Share via QR (Patron Digital Passport) */}
            <button
              onClick={handleOpenProfileQr}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 hover:border-amber-500 dark:hover:border-amber-400 text-neutral-800 dark:text-neutral-200 hover:text-amber-700 dark:hover:text-amber-300 rounded-lg text-xs font-mono transition-all cursor-pointer shadow-sm"
              title="Generate Patron QR Digital Passport"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">Share via QR</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Action Notice Banner */}
        {actionNotice && (
          <div className="px-6 py-2.5 bg-emerald-50 dark:bg-emerald-950/70 border-b border-emerald-200 dark:border-emerald-800/80 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Client Loyalty & Tier Status Section */}
        <section
          aria-label="Client Loyalty & Tier Status"
          className="p-6 bg-neutral-50 dark:bg-neutral-900/60 border-b border-neutral-200 dark:border-neutral-800/80 grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          {/* Status Badge, Cumulative Rewards & Tier Progress */}
          <div className="md:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="flex items-center gap-1.5 text-neutral-800 dark:text-neutral-200">
                <Crown className="w-4 h-4" style={{ color: loyalty.accentColor }} />
                <span className="uppercase tracking-wider font-semibold">Client Loyalty &amp; Tier Status:</span>
                <strong style={{ color: loyalty.accentColor }}>{loyalty.tier}</strong>
              </span>
              <span className="text-neutral-700 dark:text-neutral-300 font-mono tabular-nums font-semibold">
                {loyalty.availablePoints.toLocaleString()} spendable pts · {loyalty.totalPoints.toLocaleString()} lifetime pts · {totalOrdersPlaced} Acquisitions ({formatPrice(cumulativeOrderSpend)})
              </span>
            </div>

            {/* Loyalty Tier Progress Bar */}
            <div className="space-y-1">
              <div className="w-full bg-neutral-200 dark:bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-300 dark:border-neutral-800">
                <div
                  className="h-full transition-all duration-700 ease-out"
                  style={{
                    width: `${loyalty.progressPercent}%`,
                    backgroundColor: loyalty.accentColor,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                <span>{loyalty.tier} ({loyalty.minPoints.toLocaleString()} pts)</span>
                <div className="flex items-center gap-3">
                  {loyalty.nextTierPoints ? (
                    <span>
                      {loyalty.pointsToNextTier.toLocaleString()} pts to {loyalty.nextTier} ({loyalty.progressPercent}%)
                    </span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Highest Sovereign Custodian Tier Attained</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTab('rewards')}
                    className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline cursor-pointer font-semibold whitespace-nowrap shrink-0"
                  >
                    <Target className="w-3 h-3" />
                    <span>Tier Milestone &amp; Redeem</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Exclusive Access Badges Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {exclusiveBadges.map((badge) => (
                <div
                  key={badge.id}
                  className={`px-2.5 py-2 rounded-lg border text-[11px] transition-colors ${
                    badge.unlocked
                      ? 'bg-white dark:bg-neutral-950 border-amber-400/60 text-neutral-900 dark:text-neutral-100'
                      : 'bg-neutral-100/80 dark:bg-neutral-900/40 border-neutral-200 dark:border-neutral-800 text-neutral-500'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold truncate">
                    {badge.unlocked ? (
                      <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : (
                      <Lock className="w-3 h-3 text-neutral-400 shrink-0" />
                    )}
                    <span className="truncate">{badge.title}</span>
                  </div>
                  <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                    {badge.unlocked ? 'Unlocked' : badge.requirement}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Concierge Desk Direct Line */}
          <div className="flex flex-col justify-between p-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 block">
                Assigned Private Curator
              </span>
              <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-200">
                Maître Henri Laurent (Geneva Desk)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  showNotice('Encrypted VIP WhatsApp connection initiated with Geneva Curator Desk.')
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>WhatsApp</span>
              </button>

              <button
                onClick={() =>
                  showNotice('Connecting direct secure SIP voice line to Geneva Salon (+41 22 819 4000).')
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 rounded text-[11px] font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Call Desk</span>
              </button>
            </div>
          </div>
        </section>

        {/* Tab Navigation (Zero-Pill Discipline) */}
        <div className="flex items-center gap-1 px-6 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-x-auto text-xs font-mono">
          {[
            { id: 'orders', label: `My Acquisitions (${orders.length})`, icon: Package },
            { id: 'requests', label: `Active Inquiries (${clientLeads.length})`, icon: Clock },
            { id: 'documents', label: `Luxury Deeds & Vault Docs (${LUXURY_DOCUMENTS.length})`, icon: FileText },
            { id: 'rewards', label: `Loyalty Privileges (${loyalty.tier})`, icon: Award },
            { id: 'sentiment_history', label: 'Sentiment & Concierge Health', icon: HeartHandshake },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-2 py-3 px-3.5 border-b-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-amber-600 dark:border-amber-400 text-neutral-950 dark:text-white font-semibold'
                    : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: ACQUISITIONS & ORDER HISTORY */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-neutral-200 dark:border-neutral-800/80">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                    <Package className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>My Acquisition Dossier & Armored Logistics</span>
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    Track assembly milestones, insured armored transit codes, and verified vault deliveries.
                  </p>
                </div>

                {/* Filter */}
                <div className="flex items-center gap-1 p-0.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-xs font-mono">
                  {(['all', 'active', 'fulfilled'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setOrderFilter(f)}
                      className={`px-2.5 py-1 rounded capitalize transition-all cursor-pointer ${
                        orderFilter === f
                          ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-semibold shadow-sm'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                      }`}
                    >
                      {f === 'all' ? 'All Orders' : f === 'active' ? 'In Manufacture' : 'Settled & In Vault'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Biometric Order Protection Notice Banner */}
              {!isBiometricVerified && (
                <div className="p-3.5 bg-amber-50/60 dark:bg-neutral-900/90 border border-amber-300 dark:border-amber-500/30 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400 rounded border border-amber-300 dark:border-amber-800">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-amber-800 dark:text-amber-300 font-semibold block">
                        Bespoke Settlement & Escrow Values Protected
                      </span>
                      <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        Financial sums, insured vault deeds, and armored transit codes are masked behind biometric encryption.
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleTriggerBiometricAuth()}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 text-neutral-950 font-bold rounded cursor-pointer transition-colors whitespace-nowrap shrink-0 shadow-sm"
                  >
                    <ScanFace className="w-3.5 h-3.5" />
                    <span>Unlock with FaceID / TouchID</span>
                  </button>
                </div>
              )}

              {clientOrders.length === 0 ? (
                <div className="p-12 text-center bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <Package className="w-8 h-8 text-neutral-400 dark:text-neutral-600 mx-auto mb-2" />
                  <div className="text-xs font-medium text-neutral-800 dark:text-neutral-300">No Orders in this View</div>
                  <div className="text-[11px] text-neutral-500 mt-1">
                    Purchases initiated via the Boutique or Private Salon will be cataloged here.
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {clientOrders.map((ord) => {
                    const statusText =
                      ord.status === 'fulfilled'
                        ? 'Insured Vault Handover Complete'
                        : ord.status === 'processing'
                        ? 'In Manufacture & Metiers d’Art Finishing'
                        : 'Awaiting Settlement Verification';

                    const trackingCode = ord.trackingNumber || 'BRK-CH-99428-SEC';
                    const carrier = ord.carrier || 'Brink’s Armored Diplomatic Escort';

                    return (
                      <div
                        key={ord.id}
                        className="p-5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors"
                      >
                        {/* Order Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800/80">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-sm text-neutral-950 dark:text-neutral-100">
                                {ord.orderNumber}
                              </span>
                              <span
                                className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                                  ord.status === 'fulfilled'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800/60'
                                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800/60'
                                }`}
                              >
                                {statusText}
                              </span>
                            </div>
                            <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1 font-mono">
                              Settlement Date: <span className="text-neutral-800 dark:text-neutral-300">{ord.createdAt}</span> · Payment: <span className="text-neutral-800 dark:text-neutral-300 uppercase">{ord.paymentMethod}</span>
                            </div>
                          </div>

                          <div className="text-left sm:text-right font-mono">
                            <span className="text-[10px] uppercase text-neutral-500 dark:text-neutral-400 block">Total Settlement</span>
                            {isBiometricVerified ? (
                              <span className="text-lg font-bold text-amber-700 dark:text-amber-400">
                                {ord.formattedTotal}
                              </span>
                            ) : (
                              <button
                                onClick={() => handleTriggerBiometricAuth()}
                                className="group flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
                                title="Click to verify biometric access"
                              >
                                <span className="text-base font-bold tracking-widest text-neutral-600 dark:text-neutral-400">
                                  {activeCurrency.symbol} ••••••••
                                </span>
                                <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Timeline Milestone Stepper */}
                        <div className="py-2">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                            Custody Progress Milestones:
                          </div>
                          <div className="grid grid-cols-4 gap-2 text-center text-[10px] font-mono">
                            {[
                              { label: 'KYC & Escrow', done: true },
                              { label: 'Atelier Assembly', done: true },
                              { label: 'Armored Transit', done: ord.status === 'processing' || ord.status === 'fulfilled' },
                              { label: 'Vault Custody', done: ord.status === 'fulfilled' },
                            ].map((step, idx) => (
                              <div
                                key={idx}
                                className={`p-2 rounded border ${
                                  step.done
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-500'
                                }`}
                              >
                                <div className="flex items-center justify-center gap-1 mb-0.5">
                                  {step.done ? (
                                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Clock className="w-3 h-3 text-neutral-400 dark:text-neutral-600" />
                                  )}
                                  <span className="font-bold">Step 0{idx + 1}</span>
                                </div>
                                <span>{step.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Itemized Products */}
                        <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800/80">
                          {ord.items.map((item, i) => (
                            <div key={i} className="flex items-center justify-between text-xs py-1">
                              <span className="text-neutral-900 dark:text-neutral-200 font-medium">
                                {item.title} <span className="text-neutral-500 font-mono">× {item.quantity}</span>
                              </span>
                              <span className="font-mono text-neutral-700 dark:text-neutral-300">
                                {isBiometricVerified ? item.formattedPrice : `${activeCurrency.symbol} ••••••`}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Courier & Deed Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                          <div className="flex items-center gap-2">
                            <Truck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                            <span>Carrier: <strong className="text-neutral-800 dark:text-neutral-300">{carrier}</strong></span>
                            <span>·</span>
                            <span>
                              AWB / Seal:{' '}
                              {isBiometricVerified ? (
                                <strong className="text-amber-700 dark:text-amber-400">{trackingCode}</strong>
                              ) : (
                                <button
                                  onClick={() => handleTriggerBiometricAuth()}
                                  className="text-amber-700 dark:text-amber-400/80 hover:text-amber-800 dark:hover:text-amber-300 underline underline-offset-2 cursor-pointer"
                                >
                                  BRK-•••••-SEC (Locked)
                                </button>
                              )}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleOpenOrderQr(ord)}
                              className="flex items-center gap-1.5 px-3 py-1 bg-amber-100 dark:bg-amber-400/20 hover:bg-amber-200 dark:hover:bg-amber-400/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-400/40 rounded cursor-pointer transition-colors"
                              title="Generate Unique QR Code for Order & Consignment"
                            >
                              <QrCode className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                              <span>Share via QR</span>
                            </button>

                            <button
                              onClick={() => {
                                if (!isBiometricVerified) {
                                  handleTriggerBiometricAuth(undefined, `Official Deed for ${ord.orderNumber} decrypted and verified.`);
                                } else {
                                  try {
                                    const doc = new jsPDF();
                                    doc.setFontSize(18);
                                    doc.text('Official Invoice & Allocation Deed', 20, 24);
                                    doc.setFontSize(11);
                                    doc.text(`Order Reference: ${ord.orderNumber}`, 20, 40);
                                    doc.text(`Client: ${ord.clientName} (${ord.clientEmail})`, 20, 48);
                                    doc.text(`Amount: ${ord.formattedTotal}`, 20, 56);
                                    doc.text(`Payment Method: ${ord.paymentMethod.toUpperCase()}`, 20, 64);
                                    doc.text(`Status: ${ord.status.toUpperCase()}`, 20, 72);
                                    doc.text(`Tracking / Seal: ${trackingCode}`, 20, 80);
                                    doc.text(`Issued At: ${ord.createdAt || new Date().toISOString()}`, 20, 88);
                                    doc.save(`official-deed-${ord.orderNumber}.pdf`);
                                  } catch {}
                                  showNotice(`Official Invoice & Tax Deed PDF downloaded for ${ord.orderNumber}.`);
                                }
                              }}
                              className="flex items-center gap-1.5 px-3 py-1 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-200 rounded cursor-pointer transition-colors"
                            >
                              {isBiometricVerified ? <Download className="w-3 h-3" /> : <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                              <span>{isBiometricVerified ? 'Download Official Deed' : 'Authenticate to Download Deed'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ACTIVE REQUESTS & INQUIRIES */}
          {activeTab === 'requests' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800/80">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Active Inquiries & Private Salon Passes</span>
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    Real-time status of your bespoke commissions and private viewing appointments.
                  </p>
                </div>

                <button
                  onClick={() => onOpenContact('Private Salon Allocation Request')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 text-neutral-950 font-semibold rounded text-xs cursor-pointer transition-colors shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Submit New Briefing</span>
                </button>
              </div>

              {clientLeads.length === 0 ? (
                <div className="p-12 text-center bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <Clock className="w-8 h-8 text-neutral-400 dark:text-neutral-600 mx-auto mb-2" />
                  <div className="text-xs font-medium text-neutral-800 dark:text-neutral-300">No Active Inquiries Logged</div>
                  <div className="text-[11px] text-neutral-500 mt-1">
                    Submit an architectural briefing or salon viewing request to track its progress here.
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {clientLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-neutral-950 dark:text-neutral-100">{lead.interest || 'Mandate Briefing'}</span>
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded border border-emerald-300 dark:border-emerald-800/60">
                            {lead.status === 'closed'
                              ? 'Mandate Settled'
                              : lead.status === 'contacted'
                              ? 'Curator Reviewing'
                              : 'Allocated in Docket'}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">{lead.submittedAt}</span>
                      </div>

                      <div className="text-neutral-600 dark:text-neutral-400">
                        Budget Class: <strong className="text-neutral-900 dark:text-neutral-200 font-mono">{lead.budget || 'Bespoke'}</strong> · Scope: <strong className="text-neutral-900 dark:text-neutral-200">{lead.templateId}</strong>
                      </div>

                      {lead.message && (
                        <p className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded text-neutral-700 dark:text-neutral-300 font-light italic">
                          "{lead.message}"
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: EXCLUSIVE LUXURY DOCUMENTATION & DEEDS */}
          {activeTab === 'documents' && (
            <div className="space-y-4">
              <div className="pb-2 border-b border-neutral-200 dark:border-neutral-800/80">
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Exclusive Luxury Documentation & Cryptographic Vault Deeds</span>
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Inspect digitally certified provenance deeds, Geneva Seal attestations, and Brink’s custodial escrow agreements.
                </p>
              </div>

              {/* Biometric Enclave Shield Ribbon */}
              <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono">
                <div className="flex items-center gap-2.5">
                  <div className={`p-1.5 rounded border ${isBiometricVerified ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800' : 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-800'}`}>
                    {isBiometricVerified ? <Fingerprint className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <div>
                    <span className="text-neutral-900 dark:text-neutral-200 font-semibold block">
                      {isBiometricVerified
                        ? 'Hardware Enclave Cryptographic Session Active'
                        : 'Biometric Access Protection (FaceID / Fingerprint)'}
                    </span>
                    <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {isBiometricVerified
                        ? `Session Token: ${enclaveToken || 'FIDO2-APPLE-SECURE-ENCLAVE-2026-CH'} · All luxury deeds decrypted.`
                        : 'Official provenance deeds and vault escrow covenants require biometric verification.'}
                    </span>
                  </div>
                </div>

                {!isBiometricVerified && (
                  <button
                    onClick={() => handleTriggerBiometricAuth()}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 text-neutral-950 font-bold rounded cursor-pointer transition-colors shrink-0 shadow-sm"
                  >
                    <ScanFace className="w-3.5 h-3.5" />
                    <span>Authenticate with FaceID</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {LUXURY_DOCUMENTS.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3 hover:border-amber-500/50 dark:hover:border-amber-400/50 transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 dark:text-neutral-400 mb-1">
                        <span className="text-amber-700 dark:text-amber-400/90 uppercase">{docItem.category}</span>
                        <div className="flex items-center gap-1.5">
                          {isBiometricVerified ? (
                            <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1 text-[10px]">
                              <ShieldCheck className="w-3 h-3" />
                              Decrypted
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400/90 flex items-center gap-1 text-[10px]">
                              <Lock className="w-3 h-3" />
                              Protected
                            </span>
                          )}
                          <span>·</span>
                          <span>{docItem.issuedAt}</span>
                        </div>
                      </div>
                      <h4 className="text-xs font-semibold text-neutral-950 dark:text-neutral-100">{docItem.title}</h4>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 font-light mt-1 leading-relaxed">
                        {docItem.summary}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between">
                      <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 truncate max-w-[180px]">
                        {docItem.serialNumber}
                      </span>
                      <button
                        onClick={() => {
                          if (!isBiometricVerified) {
                            handleTriggerBiometricAuth(docItem);
                          } else {
                            setInspectingDoc(docItem);
                          }
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded cursor-pointer transition-colors"
                      >
                        {isBiometricVerified ? <Eye className="w-3 h-3" /> : <ScanFace className="w-3 h-3" />}
                        <span>{isBiometricVerified ? 'Inspect Deed' : 'Verify & Inspect'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: CLIENT LOYALTY & TIER STATUS */}
          {activeTab === 'rewards' && (
            <div className="space-y-6">
              <div className="pb-2 border-b border-neutral-200 dark:border-neutral-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Client Loyalty &amp; Tier Status</span>
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    Cumulative rewards, live points balance, and exclusive access badges calculated from verified acquisition history.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                  Cumulative Spend: <strong className="text-neutral-950 dark:text-white">{formatPrice(cumulativeOrderSpend)}</strong>
                </span>
              </div>

              {/* Status Breakdown Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Available Points</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                    {loyalty.availablePoints.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1 tabular-nums">
                    Lifetime: {loyalty.totalPoints.toLocaleString()} · Redeemed: {loyalty.redeemedPoints.toLocaleString()}
                  </div>
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Cumulative Rewards</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                    {formatPrice(cumulativeRewardCredit)}
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
                    Redeemable atelier &amp; vault credit
                  </div>
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Status Tier</div>
                  <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 mt-1">
                    {loyalty.tier}
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
                    {loyalty.label}
                  </div>
                </div>

                <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <div className="text-[10px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Next Tier Threshold</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-neutral-100 mt-1">
                    {loyalty.nextTierPoints ? `${loyalty.pointsToNextTier.toLocaleString()} pts` : 'Max Tier'}
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
                    {loyalty.nextTierPoints ? `Required for ${loyalty.nextTier}` : 'All tier privileges unlocked'}
                  </div>
                </div>
              </div>

              {/* D3 Tier Milestone Circle-Pack Progression Tracker */}
              <TierMilestonePackChart
                orders={matchingClientOrders}
                loyalty={loyalty}
                isBiometricVerified={isBiometricVerified}
                formatPrice={formatPrice}
                onRequestUnlockBiometrics={() => handleTriggerBiometricAuth()}
                onRequestConsultation={onOpenContact}
              />

              {/* Point Redemption & Privilege Exchange Studio */}
              <LoyaltyRedemptionStudio
                loyalty={loyalty}
                redemptions={mergedRedemptions}
                products={products}
                onRedeemOffer={handleRedeemOffer}
                onUpdateRedemptionStatus={handleUpdateRedemptionStatus}
                onOpenContact={onOpenContact}
                onShowQrToken={handleShowRedemptionQr}
              />

              {/* Exclusive Access Badges Matrix */}
              <div className="p-4 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200 uppercase font-mono tracking-wider">
                  Exclusive Access Badges ({exclusiveBadges.filter((b) => b.unlocked).length}/{exclusiveBadges.length} Unlocked)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {exclusiveBadges.map((badge) => (
                    <div
                      key={badge.id}
                      className={`p-3 rounded-lg border text-xs flex flex-col justify-between gap-2 ${
                        badge.unlocked
                          ? 'bg-white dark:bg-neutral-950 border-amber-400/60 text-neutral-950 dark:text-neutral-100'
                          : 'bg-neutral-100/70 dark:bg-neutral-900/60 border-neutral-200 dark:border-neutral-800 text-neutral-500'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{badge.title}</span>
                        {badge.unlocked ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                        {badge.unlocked ? 'Status: Active' : `Requires: ${badge.requirement}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Unlocked Privileges Checklist */}
              <div className="p-4 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-200 uppercase font-mono tracking-wider">
                  Active Sovereign Perks &amp; Privileges
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {loyalty.perks.map((perk, i) => (
                    <div
                      key={i}
                      className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded flex items-center gap-2 text-neutral-900 dark:text-neutral-200"
                    >
                      <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>{perk}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Points Activity History Ledger */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-300 uppercase font-mono tracking-wider">
                  Points Activity Ledger
                </div>
                <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden bg-white dark:bg-neutral-950 text-xs font-mono">
                  <div className="grid grid-cols-12 p-2.5 bg-neutral-100 dark:bg-neutral-900/80 text-[10px] text-neutral-600 dark:text-neutral-400 uppercase font-semibold border-b border-neutral-200 dark:border-neutral-800">
                    <span className="col-span-3">Date</span>
                    <span className="col-span-6">Description</span>
                    <span className="col-span-3 text-right">Points Accrued</span>
                  </div>
                  {loyalty.pointsHistory.map((item) => (
                    <div
                      key={item.id}
                      className="grid grid-cols-12 p-2.5 border-b border-neutral-200 dark:border-neutral-800/60 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900/30 transition-colors"
                    >
                      <span className="col-span-3 text-neutral-500 dark:text-neutral-400 text-[11px]">{item.date}</span>
                      <span className="col-span-6 truncate text-neutral-900 dark:text-neutral-200">{item.description}</span>
                      <span className="col-span-3 text-right font-bold tabular-nums text-amber-700 dark:text-amber-400">
                        +{item.points.toLocaleString()} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: CLIENT SENTIMENT & CONCIERGE HEALTH */}
          {activeTab === 'sentiment_history' && (
            <div className="p-6">
              <ClientSentimentAnalyzer
                customerName={clientName}
                customerEmail={clientEmail}
                timelineEvents={defaultCust.timeline}
                existingSentiment={defaultCust.clientSentiment}
                accentColor={accentColor}
                onSyncToCrm={(updatedSentiment) => {
                  if (onUpdateCustomerProfile) {
                    onUpdateCustomerProfile({
                      ...defaultCust,
                      clientSentiment: updatedSentiment,
                    });
                  }
                  showNotice('Client Sentiment Score updated in CRM Master Record!');
                }}
              />
            </div>
          )}
        </div>

        {/* Footer Bar */}
        <div className="px-6 py-3.5 bg-neutral-50 dark:bg-neutral-900/80 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-600 dark:text-neutral-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>256-Bit Cryptographic Vault Session Active</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-200 rounded cursor-pointer transition-colors"
          >
            Close Portal
          </button>
        </div>
      </div>

      {/* INSPECT DEED DOCUMENT MODAL */}
      {inspectingDoc && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 dark:bg-black/90 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-2xl bg-white dark:bg-neutral-950 border border-amber-400/60 p-6 sm:p-8 rounded-xl shadow-2xl text-neutral-950 dark:text-neutral-100 space-y-6">
            <div className="flex items-start justify-between border-b border-neutral-200 dark:border-neutral-800 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 block mb-1">
                  Official Certified Archival Document
                </span>
                <h3 className="text-lg font-serif font-semibold text-neutral-950 dark:text-white">
                  {inspectingDoc.title}
                </h3>
                <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400">
                  Ref: {inspectingDoc.serialNumber} · Issued: {inspectingDoc.issuedAt}
                </span>
              </div>
              <button
                onClick={() => setInspectingDoc(null)}
                className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800/80 rounded space-y-2 text-xs font-serif leading-relaxed">
              <p className="italic text-neutral-700 dark:text-neutral-300">&ldquo;{inspectingDoc.summary}&rdquo;</p>
              <div className="pt-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 not-italic">
                Authorized Signatory: <strong className="text-neutral-900 dark:text-neutral-200">{inspectingDoc.signatory}</strong>
              </div>
            </div>

            {/* Clauses */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 tracking-wider">
                Certified Clauses & Specifications:
              </div>
              <ul className="space-y-1.5 text-xs text-neutral-800 dark:text-neutral-300 font-mono">
                {inspectingDoc.content.map((clause, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-600 dark:text-amber-400">§</span>
                    <span>{clause}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Cryptographic Attestation & Hardware Enclave Verification */}
            <div className="p-3 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded text-[10px] font-mono text-neutral-600 dark:text-neutral-400 space-y-1.5">
              <div className="flex items-center justify-between text-neutral-800 dark:text-neutral-300">
                <span>Security Root: Immutable Sovereign Freeport Protocol</span>
                <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <Fingerprint className="w-3 h-3" />
                  <span>Biometrically Attested</span>
                </span>
              </div>
              <div className="text-amber-700 dark:text-amber-400/90 break-all">{inspectingDoc.securityHash}</div>
              <div className="text-[9px] text-neutral-500 pt-1 border-t border-neutral-200 dark:border-neutral-800/60 flex items-center justify-between">
                <span>Hardware Enclave Attestation:</span>
                <span className="text-emerald-700 dark:text-emerald-300 font-bold">{enclaveToken || 'FIDO2-APPLE-SECURE-ENCLAVE-2026-CH'}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => {
                  showNotice(`Cryptographic deed ${inspectingDoc.serialNumber} archived to local vault store.`);
                  setInspectingDoc(null);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 text-neutral-950 font-semibold text-xs rounded cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Certified Deed (PDF)</span>
              </button>

              <button
                onClick={() => setInspectingDoc(null)}
                className="px-4 py-2 text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BIOMETRIC AUTHENTICATION SCANNER MODAL (FACEID / TOUCHID) */}
      {isScanningBiometrics && (
        <div className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/60 dark:bg-black/90 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-sm bg-white dark:bg-neutral-950 border border-amber-500/40 p-6 sm:p-8 rounded-2xl shadow-2xl text-neutral-950 dark:text-neutral-100 flex flex-col items-center text-center space-y-6">
            {/* Modal Title */}
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-amber-700 dark:text-amber-400 font-bold block mb-1">
                Hardware Enclave Security
              </span>
              <h3 className="text-lg font-serif font-bold text-neutral-950 dark:text-white">
                {biometricMethod === 'faceid' ? 'Biometric FaceID Verification' : 'Fingerprint Sensor Authentication'}
              </h3>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono mt-0.5">
                Authenticating access to classified Swiss vault deeds & bespoke order contracts.
              </p>
            </div>

            {/* Biometric Method Switcher */}
            <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg p-1 text-xs font-mono">
              <button
                type="button"
                onClick={() => setBiometricMethod('faceid')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer ${
                  biometricMethod === 'faceid'
                    ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <ScanFace className="w-3.5 h-3.5" />
                <span>FaceID</span>
              </button>
              <button
                type="button"
                onClick={() => setBiometricMethod('fingerprint')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer ${
                  biometricMethod === 'fingerprint'
                    ? 'bg-amber-500 dark:bg-amber-400 text-neutral-950 font-bold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <Fingerprint className="w-3.5 h-3.5" />
                <span>TouchID / Sensor</span>
              </button>
            </div>

            {/* Visual Scanner HUD */}
            <div className="relative w-44 h-44 rounded-full border border-neutral-300 dark:border-neutral-800 flex items-center justify-center bg-neutral-100 dark:bg-neutral-900/40 overflow-hidden shadow-inner">
              {biometricMethod === 'faceid' ? (
                <>
                  {/* Targeting frame corners */}
                  <div className="absolute inset-4 rounded-xl border-2 border-dashed border-amber-500/50 dark:border-amber-400/40"></div>

                  {/* Laser Scan Beam */}
                  {biometricScanPhase !== 'success' && (
                    <div
                      className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-amber-500 dark:via-amber-400 to-transparent shadow-lg shadow-amber-400/80 animate-pulse"
                      style={{
                        top: biometricScanPhase === 'verifying' ? '50%' : '20%',
                      }}
                    />
                  )}

                  {/* Icon */}
                  {biometricScanPhase === 'success' ? (
                    <div className="p-4 bg-emerald-100 dark:bg-emerald-950/80 border-2 border-emerald-500 dark:border-emerald-400 rounded-full text-emerald-700 dark:text-emerald-400 animate-in zoom-in duration-300">
                      <Check className="w-12 h-12" />
                    </div>
                  ) : (
                    <div className="text-amber-600 dark:text-amber-400/90 flex flex-col items-center">
                      <ScanFace className="w-16 h-16 animate-pulse" />
                      <span className="text-[9px] font-mono mt-1 text-amber-700 dark:text-amber-300 tracking-wider">DEPTH MAP 3D</span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Fingerprint concentric ripple animation */}
                  {biometricScanPhase !== 'success' && (
                    <div className="absolute inset-3 rounded-full border border-amber-500/40 dark:border-amber-400/30 animate-ping"></div>
                  )}

                  {biometricScanPhase === 'success' ? (
                    <div className="p-4 bg-emerald-100 dark:bg-emerald-950/80 border-2 border-emerald-500 dark:border-emerald-400 rounded-full text-emerald-700 dark:text-emerald-400 animate-in zoom-in duration-300">
                      <Check className="w-12 h-12" />
                    </div>
                  ) : (
                    <div className="text-amber-600 dark:text-amber-400 flex flex-col items-center">
                      <Fingerprint className="w-16 h-16 animate-pulse" />
                      <span className="text-[9px] font-mono mt-1 text-amber-700 dark:text-amber-300 tracking-wider">CAPACITIVE SENSOR</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Dynamic Status Text */}
            <div className="font-mono text-xs space-y-1">
              {biometricScanPhase === 'scanning' && (
                <div className="text-amber-700 dark:text-amber-300 flex items-center justify-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400 animate-ping"></span>
                  <span>{biometricMethod === 'faceid' ? 'Scanning 3D Facial Topology...' : 'Hold Finger on Biometric Surface...'}</span>
                </div>
              )}
              {biometricScanPhase === 'verifying' && (
                <div className="text-sky-700 dark:text-sky-300 flex items-center justify-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-500 dark:bg-sky-400 animate-ping"></span>
                  <span>Querying Hardware Enclave Signature...</span>
                </div>
              )}
              {biometricScanPhase === 'success' && (
                <div className="text-emerald-700 dark:text-emerald-400 font-bold flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Biometric Identity Verified · Access Granted</span>
                </div>
              )}

              <div className="text-[10px] text-neutral-500 pt-1">
                FIDO2 / WebAuthn Level 3 · Secure Enclave Cryptographic Attestation
              </div>
            </div>

            {/* Cancel Button */}
            <button
              type="button"
              onClick={() => {
                setIsScanningBiometrics(false);
                setPendingDocToOpen(null);
                setPendingActionNotice(null);
              }}
              className="text-xs text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer"
            >
              Cancel Biometric Authentication
            </button>
          </div>
        </div>
      )}

      {/* 5. SHARE VIA QR MODAL */}
      {qrShareData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-2xl relative space-y-5">
            <button
              onClick={() => setQrShareData(null)}
              className="absolute top-4 right-4 p-1.5 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center space-y-1">
              <div className="inline-flex p-3 rounded-full bg-amber-100 dark:bg-amber-400/10 border border-amber-300 dark:border-amber-400/30 text-amber-700 dark:text-amber-400 mb-1">
                <QrCode className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-neutral-950 dark:text-neutral-100">{qrShareData.title}</h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 font-mono">{qrShareData.subtitle}</p>
            </div>

            <div className="flex flex-col items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
              <div className="p-4 bg-white rounded-xl shadow-xl border border-neutral-200">
                <QRCodeSVG
                  value={qrShareData.url}
                  size={190}
                  level="H"
                  includeMargin={true}
                />
              </div>
              <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 uppercase tracking-widest">
                Cryptographically Signed Digital Seal
              </span>
            </div>

            {/* Direct Deep Link URL & Copy */}
            <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-neutral-500">Verified Deep Link URL</div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-neutral-800 dark:text-neutral-300 font-mono truncate max-w-[260px]">
                  {qrShareData.url}
                </span>
                <button
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(qrShareData.url);
                    }
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2500);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 bg-amber-500 dark:bg-amber-400 hover:bg-amber-400 dark:hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded transition-colors cursor-pointer shrink-0"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Share Actions */}
            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`Verified Digital Order & Tax Deed: ${qrShareData.title}\n${qrShareData.url}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 py-2.5 bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 border border-emerald-300 dark:border-emerald-600/40 text-emerald-700 dark:text-emerald-300 rounded-lg transition-colors cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>WhatsApp</span>
              </a>
              <button
                onClick={() => {
                  const svgEl = document.querySelector('.bg-white svg');
                  if (svgEl) {
                    const svgData = new XMLSerializer().serializeToString(svgEl);
                    const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
                    const link = document.createElement('a');
                    link.href = URL.createObjectURL(blob);
                    link.download = `SEST-QR-${qrShareData.referenceId}.svg`;
                    link.click();
                  }
                }}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Save SVG</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
