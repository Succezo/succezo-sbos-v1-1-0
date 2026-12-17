import React, { useState, useEffect } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import { SuperAdminModuleControlMatrix } from './SuperAdminModuleControlMatrix';
import {
  X,
  Crown,
  ShieldCheck,
  Briefcase,
  Users,
  User,
  Package,
  TrendingUp,
  FileCheck,
  CheckCircle2,
  Clock,
  Truck,
  AlertCircle,
  ExternalLink,
  Plus,
  Edit2,
  Lock,
  DollarSign,
  Activity,
  Phone,
  PhoneCall,
  MessageSquare,
  Mail,
  FileText,
  Send,
  Check,
  Trash2,
  Search,
  Building2,
  Sparkles,
  Layers,
  Calendar,
  ChevronRight,
  Download,
  Shield,
  Globe,
  CreditCard,
  RefreshCw,
  BookOpen,
  Image as ImageIcon,
  QrCode,
  CheckCheck,
  Share2,
  BarChart3,
  PieChart as PieChartIcon,
  CheckSquare,
  LifeBuoy,
  Cpu,
  MapPin,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  UserRole,
  ProductItem,
  OrderItem,
  LeadSubmission,
  CustomerProfile360,
  CustomerTimelineEvent,
  SalesPipelineStage,
  MarketingIntegrationConfig,
  BusinessKnowledgeDoc,
  BlogPost,
  GalleryItem,
  DispatchSlipData,
  WhatsAppTemplate,
  IndianCarrierId,
  IndianCarrierInfo,
  MarketingCampaign,
  DripWorkflowRule,
  VipAllocationCode,
  SocialPostItem,
} from '../types';
import {
  DEFAULT_CAMPAIGNS,
  DEFAULT_DRIP_RULES,
  DEFAULT_VIP_CODES,
  DEFAULT_SOCIAL_POSTS,
} from '../data/defaultCrm';
import { DispatchSlipModal } from './DispatchSlipModal';
import { BusinessInsightsDashboard } from './BusinessInsightsDashboard';
import { WorkspaceSocialManager } from './WorkspaceSocialManager';
import { CrmPipelineManager } from './CrmPipelineManager';
import { MarketingAutomationSuite } from './MarketingAutomationSuite';
import { SocialMediaManager } from './SocialMediaManager';
import { PosInventoryMaster } from './PosInventoryMaster';
import { RbacDataVisualizationPanel } from './RbacDataVisualizationPanel';
import { AppointmentsBookingsModule } from './AppointmentsBookingsModule';
import { HrmsPayrollModule } from './HrmsPayrollModule';
import { ProjectTaskTracker } from './ProjectTaskTracker';
import { CustomerSupportDesk } from './CustomerSupportDesk';
import { IntegrationHub } from './IntegrationHub';
import { OmnichannelDispatcher } from './OmnichannelDispatcher';
import { GrowthStudio } from './GrowthStudio';
import { OmnichannelSocialSuite } from './OmnichannelSocialSuite';
import { useCurrency } from '../utils/currencyFormatter';
import { CurrencySwitcher } from './CurrencySwitcher';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson, pickBoolean, pickNumber, pickString } from '../utils/dataPortability';

interface RbacPortalModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeRole: UserRole;
  onSwitchRole: (role: UserRole) => void;
  products: ProductItem[];
  onUpdateProductStock: (productId: string, newStock: number) => void;
  orders: OrderItem[];
  onUpdateOrderStatus: (orderId: string, status: OrderItem['status'], tracking?: string, carrier?: string) => void;
  leads: LeadSubmission[];
  currentUserEmail?: string;
  accentColor: string;
  customers: CustomerProfile360[];
  onUpdateCustomerProfile?: (updated: CustomerProfile360) => void;
  onUpdateCustomerStage: (customerId: string, newStage: SalesPipelineStage) => void;
  onAddCustomerTimelineEvent: (customerId: string, event: CustomerTimelineEvent) => void;
  marketingConfig: MarketingIntegrationConfig;
  onUpdateMarketingConfig: (cfg: MarketingIntegrationConfig) => void;
  knowledgeDocs: BusinessKnowledgeDoc[];
  blogPosts: BlogPost[];
  onAddBlogPost: (post: BlogPost) => void;
  onDeleteBlogPost: (id: string) => void;
  galleryItems: GalleryItem[];
  requestedSubTab?: 'growth_studio' | 'social_suite' | null;
  onClearRequestedSubTab?: () => void;
}

export const RbacPortalModal: React.FC<RbacPortalModalProps> = ({
  isOpen,
  onClose,
  activeRole,
  onSwitchRole,
  products,
  onUpdateProductStock,
  orders,
  onUpdateOrderStatus,
  leads,
  currentUserEmail,
  accentColor,
  customers,
  onUpdateCustomerProfile,
  onUpdateCustomerStage,
  onAddCustomerTimelineEvent,
  marketingConfig,
  onUpdateMarketingConfig,
  knowledgeDocs,
  blogPosts,
  onAddBlogPost,
  onDeleteBlogPost,
  galleryItems,
  requestedSubTab,
  onClearRequestedSubTab,
}) => {
  const { activeCurrency, formatPrice } = useCurrency();
  // Staff Workspace Sub-Tab State
  const [staffTab, setStaffTab] = useState<'fulfillment' | 'crm' | 'pipeline' | 'data_viz' | 'appointments' | 'tasks' | 'support'>('fulfillment');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile360 | null>(null);
  const [crmSearchQuery, setCrmSearchQuery] = useState('');
  const [crmTierFilter, setCrmTierFilter] = useState<string>('all');
  const [newTimelineType, setNewTimelineType] = useState<CustomerTimelineEvent['type']>('whatsapp');
  const [newTimelineTitle, setNewTimelineTitle] = useState('');
  const [newTimelineDetail, setNewTimelineDetail] = useState('');

  // Local reactive customer state for in-place 360 updates
  const [localCustomers, setLocalCustomers] = useState<CustomerProfile360[]>(customers);
  const [campaignsList, setCampaignsList] = useState<MarketingCampaign[]>(DEFAULT_CAMPAIGNS);
  const [dripRulesList, setDripRulesList] = useState<DripWorkflowRule[]>(DEFAULT_DRIP_RULES);
  const [vipCodesList, setVipCodesList] = useState<VipAllocationCode[]>(DEFAULT_VIP_CODES);
  const [socialPostsList, setSocialPostsList] = useState<SocialPostItem[]>(DEFAULT_SOCIAL_POSTS);

  // Superadmin Workspace Sub-Tab State
  const [superadminTab, setSuperadminTab] = useState<
    'data_viz' | 'module_governance' | 'growth_studio' | 'social_suite' | 'executive' | 'insights' | 'crm' | 'marketing' | 'social' | 'whatsapp' | 'payments' | 'logistics' | 'workspace' | 'agencies' | 'audits' | 'appointments' | 'hrms' | 'tasks' | 'support' | 'integrations'
  >('data_viz');

  useEffect(() => {
    if (isOpen && (requestedSubTab === 'growth_studio' || requestedSubTab === 'social_suite')) {
      setSuperadminTab(requestedSubTab);
      setAdminTab(requestedSubTab);
      if (onClearRequestedSubTab) onClearRequestedSubTab();
    }
  }, [isOpen, requestedSubTab, onClearRequestedSubTab]);
  const [marketingChannel, setMarketingChannel] = useState<'whatsapp' | 'sms' | 'smtp' | 'voice'>('whatsapp');
  const [dispatchRecipient, setDispatchRecipient] = useState('+91 98200 44000 (Aarav Sharma)');
  const [dispatchTitle, setDispatchTitle] = useState('Order Confirmed & GST Tax Invoice Ready');
  const [dispatchBody, setDispatchBody] = useState('Hello Aarav, your order ORD-7A92E has been confirmed and scheduled for insured dispatch.');
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchLogs, setDispatchLogs] = useState<Array<{
    id: string;
    channel: string;
    recipient: string;
    status: string;
    timestamp: string;
  }>>([
    {
      id: 'DSP-8841-A',
      channel: 'WHATSAPP',
      recipient: '+91 98200 44000 (Aarav Sharma)',
      status: 'DELIVERED',
      timestamp: 'Today at 10:14 AM',
    },
    {
      id: 'DSP-8839-B',
      channel: 'SMS',
      recipient: '+91 80 4120 9000 (Priya Subramanian)',
      status: 'DELIVERED',
      timestamp: 'Today at 09:15 AM',
    },
  ]);

  // Admin Workspace Sub-Tab State
  const [adminTab, setAdminTab] = useState<'data_viz' | 'growth_studio' | 'social_suite' | 'inventory' | 'blog' | 'omnichannel' | 'knowledge' | 'appointments' | 'hrms' | 'tasks' | 'support' | 'integrations'>('data_viz');
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostCategory, setNewPostCategory] = useState('Operations & Product Updates');
  const [newPostExcerpt, setNewPostExcerpt] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostAuthor, setNewPostAuthor] = useState('Meera Nair');
  const [isCreatingPost, setIsCreatingPost] = useState(false);

  // Client Workspace Order Filter State & Dispatch Slip State
  const [clientOrderFilter, setClientOrderFilter] = useState<'all' | 'active' | 'fulfilled'>('all');
  const [certNotice, setCertNotice] = useState<string | null>(null);
  const [simulatedOrderStages, setSimulatedOrderStages] = useState<Record<string, number>>({});
  const [activeDispatchSlip, setActiveDispatchSlip] = useState<DispatchSlipData | null>(null);

  // Indian Logistics Pincode Rate Calculator State
  const [calculatorPincode, setCalculatorPincode] = useState('110001');
  const [calculatorWeight, setCalculatorWeight] = useState(2);
  const [isCalculatingRates, setIsCalculatingRates] = useState(false);
  const [calculatedRates, setCalculatedRates] = useState<any[]>([
    {
      carrierId: 'bluedart',
      name: 'Blue Dart Apex Express',
      transitDays: '1-2 Days',
      baseRate: 650,
      totalINR: 830,
      service: 'Domestic Priority Air Courier with Tamper Sealing',
    },
    {
      carrierId: 'delhivery',
      name: 'Delhivery Surface & Express',
      transitDays: '2-3 Days',
      baseRate: 420,
      totalINR: 560,
      service: 'Express B2C with OTP Handover Verification',
    },
    {
      carrierId: 'shiprocket',
      name: 'Shiprocket Omni Hub',
      transitDays: '2-4 Days',
      baseRate: 380,
      totalINR: 500,
      service: 'Aggregated Smart Courier Routing',
    },
    {
      carrierId: 'brinks_india',
      name: 'Dedicated Priority Insured Escort',
      transitDays: 'Dedicated 24h Escort',
      baseRate: 4500,
      totalINR: 5310,
      service: 'High-Value Insured Logistics with Verified Chain of Custody',
    },
  ]);

  // Editable Admin WhatsApp Settings
  const [waPhone, setWaPhone] = useState(marketingConfig.whatsapp.businessNumber);
  const [waKey, setWaKey] = useState(marketingConfig.whatsapp.apiKey);
  const [waSecret, setWaSecret] = useState(marketingConfig.whatsapp.webhookSecret);
  const [waAutoDispatch, setWaAutoDispatch] = useState(marketingConfig.whatsapp.autoDispatchOnOrder);
  const [waTemplatesList, setWaTemplatesList] = useState<WhatsAppTemplate[]>(marketingConfig.whatsapp.templates);

  // Editable Admin Payment Gateways
  const [stripeEnabled, setStripeEnabled] = useState(marketingConfig.paymentGateways?.stripe.enabled ?? false);
  const [stripeTestMode, setStripeTestMode] = useState(marketingConfig.paymentGateways?.stripe.testMode ?? true);
  const [stripeKey, setStripeKey] = useState(marketingConfig.paymentGateways?.stripe.publishableKey ?? '');
  const [stripeSecret, setStripeSecret] = useState(marketingConfig.paymentGateways?.stripe.secretKey ?? '');
  const [stripeCurrency, setStripeCurrency] = useState(marketingConfig.paymentGateways?.stripe.currency ?? 'INR');

  const [wireBankName, setWireBankName] = useState(marketingConfig.paymentGateways?.wire.bankName ?? 'HDFC Corporate Bank / Configured Settlement Account');
  const [wireIban, setWireIban] = useState(marketingConfig.paymentGateways?.wire.iban ?? '');
  const [wireSwift, setWireSwift] = useState(marketingConfig.paymentGateways?.wire.swiftBic ?? '');
  const [wireEscrow, setWireEscrow] = useState(marketingConfig.paymentGateways?.wire.escrowPartner ?? '');

  const [cryptoEnabled, setCryptoEnabled] = useState(marketingConfig.paymentGateways?.crypto.enabled ?? false);
  const [cryptoWallet, setCryptoWallet] = useState(marketingConfig.paymentGateways?.crypto.walletAddress ?? '');
  const [cryptoNetwork, setCryptoNetwork] = useState(marketingConfig.paymentGateways?.crypto.network ?? 'Ethereum (ERC-20)');

  // Editable Admin Indian Payment Gateways (credentials supplied via env / vault, empty by default)
  const [razorpayEnabled, setRazorpayEnabled] = useState(marketingConfig.paymentGateways?.indianGateways?.razorpay.enabled ?? false);
  const [razorpayKey, setRazorpayKey] = useState(marketingConfig.paymentGateways?.indianGateways?.razorpay.keyId ?? '');
  const [razorpaySecret, setRazorpaySecret] = useState(marketingConfig.paymentGateways?.indianGateways?.razorpay.keySecret ?? '');
  const [cashfreeEnabled, setCashfreeEnabled] = useState(marketingConfig.paymentGateways?.indianGateways?.cashfree.enabled ?? false);
  const [cashfreeAppId, setCashfreeAppId] = useState(marketingConfig.paymentGateways?.indianGateways?.cashfree.appId ?? '');
  const [payuEnabled, setPayuEnabled] = useState(marketingConfig.paymentGateways?.indianGateways?.payu.enabled ?? false);
  const [payuKey, setPayuKey] = useState(marketingConfig.paymentGateways?.indianGateways?.payu.merchantKey ?? '');
  const [upiEnabled, setUpiEnabled] = useState(marketingConfig.paymentGateways?.indianGateways?.upiQr.enabled ?? false);
  const [upiVpa, setUpiVpa] = useState(marketingConfig.paymentGateways?.indianGateways?.upiQr.vpa ?? '');

  // Editable Admin Indian Logistics Hub
  const [originPincode, setOriginPincode] = useState(marketingConfig.indianLogistics?.originPincode ?? '400051');
  const [originGstin, setOriginGstin] = useState(marketingConfig.indianLogistics?.gstin ?? '27AABCU9603R1ZM');
  const [defaultCarrierChoice, setDefaultCarrierChoice] = useState<IndianCarrierId>(marketingConfig.indianLogistics?.defaultCarrier ?? 'bluedart');
  const [carriersMatrix, setCarriersMatrix] = useState(marketingConfig.indianLogistics?.carriers ?? []);

  // Agency Partner State
  const [newAgencyName, setNewAgencyName] = useState('');
  const [agenciesList, setAgenciesList] = useState([
    { id: 'ag-1', name: 'Atelier Montaigne Paris', clients: 8, gmv: '$480,000', commission: '$72,000' },
    { id: 'ag-2', name: 'Kōhaku Spatial Tokyo', clients: 5, gmv: '$310,000', commission: '$46,500' },
    { id: 'ag-3', name: 'Vance Mayfair London', clients: 11, gmv: '$920,000', commission: '$138,000' },
  ]);

  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [selectedBlogIds, setSelectedBlogIds] = useState<string[]>([]);
  const [selectedCarrierIds, setSelectedCarrierIds] = useState<string[]>([]);
  const [selectedAgencyIds, setSelectedAgencyIds] = useState<string[]>([]);

  if (!isOpen) return null;

  const handleConvertSocialLeadToCrm = (leadData: {
    patronName: string;
    patronHandle: string;
    platform: string;
    messageText: string;
    sourcePostTitle: string;
  }) => {
    const newCustId = `cust-soc-${Date.now().toString(36)}`;
    const newCustomer: CustomerProfile360 = {
      id: newCustId,
      name: leadData.patronName,
      email: `${leadData.patronHandle.replace(/[^a-zA-Z0-9._-]/g, '') || 'patron'}@social.sest`,
      phone: '+91 98000 00000',
      company: `${leadData.platform.toUpperCase()} Growth Lead (${leadData.patronHandle})`,
      tier: 'Prospect',
      lifetimeValue: 0,
      stage: 'lead',
      tags: ['Growth Studio Capture', leadData.sourcePostTitle],
      assignedStaff: 'Elena Moreau',
      acquisitionSource: `${leadData.platform.toUpperCase()} Growth Studio`,
      preferredCurrency: 'INR',
      notes: `Captured from ${leadData.platform} (${leadData.patronHandle}) on "${leadData.sourcePostTitle}": "${leadData.messageText}"`,
      lastContact: 'Just now',
      timeline: [
        {
          id: `tl-${Date.now()}`,
          type: 'inquiry',
          title: `Captured ${leadData.platform.toUpperCase()} Growth Lead`,
          detail: leadData.messageText,
          actor: 'Growth Studio',
          timestamp: 'Just now',
        },
      ],
    };
    setLocalCustomers((prev) => [newCustomer, ...prev]);
    if (onUpdateCustomerProfile) {
      onUpdateCustomerProfile(newCustomer);
    }
  };

  const handleAddAgency = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgencyName.trim()) return;
    setAgenciesList((prev) => [
      ...prev,
      {
        id: `ag-${Date.now()}`,
        name: newAgencyName.trim(),
        clients: 0,
        gmv: '$0',
        commission: '$0',
      },
    ]);
    setNewAgencyName('');
  };

  const totalGMV = orders.reduce((sum, o) => sum + o.total, 1850000);

  // Marketing Dispatch Simulation Handler
  const handleTriggerDispatch = async () => {
    setIsDispatching(true);
    try {
      const res = await authorizedFetch('/api/marketing/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: marketingChannel,
          recipient: dispatchRecipient,
          messageTitle: dispatchTitle,
          messageBody: dispatchBody,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDispatchLogs((prev) => [
          {
            id: data.dispatchId || `DSP-${Date.now()}`,
            channel: marketingChannel.toUpperCase(),
            recipient: dispatchRecipient,
            status: 'DELIVERED',
            timestamp: 'Just now',
          },
          ...prev,
        ]);
      }
    } catch (e) {
      setDispatchLogs((prev) => [
        {
          id: `DSP-${Date.now()}`,
          channel: marketingChannel.toUpperCase(),
          recipient: dispatchRecipient,
          status: 'SIMULATED DISPATCH',
          timestamp: 'Just now',
        },
        ...prev,
      ]);
    } finally {
      setIsDispatching(false);
    }
  };

  // Open Luxury Dispatch Slip Modal for an Order
  const handleOpenDispatchSlip = (order: OrderItem, carrierId?: string) => {
    const carrier =
      marketingConfig.indianLogistics?.carriers.find((c) => c.id === carrierId) ||
      marketingConfig.indianLogistics?.carriers[0];
    const slip: DispatchSlipData = {
      awbNumber: order.awbNumber || order.trackingNumber || `BLD-MUM-${Math.floor(100000 + Math.random() * 900000)}`,
      orderNumber: order.orderNumber,
      carrierName: carrier?.name || order.carrier || 'Blue Dart Apex Express',
      serviceType: carrier?.serviceType || 'Priority Domestic Air Express & Vault Handover',
      date: new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }),
      shipper: {
        name: 'Succezo Fulfillment Operations',
        address: originPincode ? `Succezo Dispatch Hub, Pincode ${originPincode}` : 'Succezo Central Fulfillment Hub, Bengaluru',
        pincode: originPincode || '560001',
        phone: '+91 80 4000 0000',
        gstin: originGstin || '',
      },
      consignee: {
        name: order.clientName,
        address: order.shippingAddress || 'Central Private Vault',
        pincode: order.shippingPincode || '400001',
        phone: '+91 98200 44000',
        email: order.clientEmail,
      },
      items: order.items.map((it) => ({
        title: it.title,
        sku: it.productId.toUpperCase(),
        quantity: it.quantity,
        declaredValue: it.price * it.quantity,
      })),
      totalWeightKg: order.items.reduce((w, it) => w + it.quantity * 1.5, 1.5),
      totalDeclaredValue: order.total,
      shippingFeeINR: carrier?.baseRateINR || 650,
      currency: 'USD',
      securitySealId: `SEAL-${Math.random().toString(36).substring(2, 7).toUpperCase()}-MUM`,
      instructions: 'Tamper-Evident Diplomatic Pouch. Verify Seal Integrity Prior to Client Sign-off.',
    };
    setActiveDispatchSlip(slip);
  };

  // Indian Pincode Rate Calculator API Trigger
  const handleCalculatePincodeRates = async () => {
    setIsCalculatingRates(true);
    try {
      const res = await authorizedFetch('/api/logistics/calculate-rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destinationPincode: calculatorPincode,
          weightKg: Number(calculatorWeight) || 1,
        }),
      });
      const data = await res.json();
      if (res.ok && data.rates) {
        setCalculatedRates(data.rates);
        setCertNotice(`Rates calculated for Pincode ${calculatorPincode} (${data.destinationZone})`);
      }
    } catch (e) {
      // Keep fallback
    } finally {
      setIsCalculatingRates(false);
    }
  };

  // Save WhatsApp settings
  const handleSaveWhatsAppSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMarketingConfig({
      ...marketingConfig,
      whatsapp: {
        ...marketingConfig.whatsapp,
        businessNumber: waPhone,
        apiKey: waKey,
        webhookSecret: waSecret,
        autoDispatchOnOrder: waAutoDispatch,
        templates: waTemplatesList,
      },
    });
    setCertNotice('WhatsApp Business Cloud configuration and message templates saved successfully.');
  };

  // Save Payment Gateway settings
  const handleSavePaymentSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMarketingConfig({
      ...marketingConfig,
      paymentGateways: {
        ...marketingConfig.paymentGateways,
        stripe: {
          enabled: stripeEnabled,
          testMode: stripeTestMode,
          publishableKey: stripeKey,
          secretKey: stripeSecret,
          currency: stripeCurrency,
          webhookSecret: marketingConfig.paymentGateways?.stripe.webhookSecret || 'whsec_stripe',
        },
        wire: {
          enabled: true,
          bankName: wireBankName,
          iban: wireIban,
          swiftBic: wireSwift,
          escrowPartner: wireEscrow,
          accountHolder: 'Succezo Business OS Entity',
          instructions: 'Verify bank settlement reference prior to fulfillment.',
        },
        crypto: {
          enabled: cryptoEnabled,
          walletAddress: cryptoWallet,
          network: cryptoNetwork,
          acceptedTokens: ['USDC', 'USDT', 'ETH'],
          requiredConfirmations: 12,
        },
        indianGateways: {
          razorpay: {
            enabled: razorpayEnabled,
            keyId: razorpayKey,
            keySecret: razorpaySecret,
            webhookSecret: marketingConfig.paymentGateways?.indianGateways?.razorpay.webhookSecret || '',
            testMode: stripeTestMode,
            upiIntentEnabled: true,
          },
          cashfree: {
            enabled: cashfreeEnabled,
            appId: cashfreeAppId,
            secretKey: marketingConfig.paymentGateways?.indianGateways?.cashfree.secretKey || '',
            environment: stripeTestMode ? 'TEST' : 'PROD',
          },
          payu: {
            enabled: payuEnabled,
            merchantKey: payuKey,
            salt: marketingConfig.paymentGateways?.indianGateways?.payu.salt || '',
            testMode: stripeTestMode,
          },
          upiQr: {
            enabled: upiEnabled,
            vpa: upiVpa,
            merchantName: 'Succezo Business OS',
            mcc: '5734',
          },
        },
        mode: stripeTestMode ? 'test' : 'live',
      },
    });
    setCertNotice('Payment configurations (Stripe, Wire, Crypto, Razorpay, Cashfree, PayU, and UPI QR) saved.');
  };

  // Save Indian Logistics settings
  const handleSaveLogisticsSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMarketingConfig({
      ...marketingConfig,
      indianLogistics: {
        ...marketingConfig.indianLogistics,
        originPincode,
        gstin: originGstin,
        defaultCarrier: defaultCarrierChoice,
        carriers: carriersMatrix,
      },
    });
    setCertNotice('Indian multi-carrier logistics matrix and warehouse origin parameters saved.');
  };

  // Add Timeline Event Handler
  const handleAddTimeline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !newTimelineTitle.trim()) return;

    const newEvt: CustomerTimelineEvent = {
      id: `evt-${Date.now()}`,
      type: newTimelineType,
      title: newTimelineTitle.trim(),
      detail: newTimelineDetail.trim() || 'Recorded via Staff CRM Console',
      timestamp: 'Just now',
      actor: 'Staff Concierge',
    };

    onAddCustomerTimelineEvent(selectedCustomer.id, newEvt);
    setSelectedCustomer({
      ...selectedCustomer,
      timeline: [newEvt, ...selectedCustomer.timeline],
      lastContact: 'Just now',
    });
    setNewTimelineTitle('');
    setNewTimelineDetail('');
  };

  // Create Blog Monograph Handler
  const handleSaveNewMonograph = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostExcerpt.trim()) return;

    const newPost: BlogPost = {
      id: `blog-${Date.now()}`,
      title: newPostTitle.trim(),
      slug: newPostTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      category: newPostCategory,
      excerpt: newPostExcerpt.trim(),
      content: newPostContent.trim() || newPostExcerpt.trim(),
      author: newPostAuthor.trim(),
      authorRole: 'Senior Curator',
      publishedAt: 'Today',
      readTime: '6 min monograph',
      coverGraphic: 'chronometer',
      featured: true,
    };

    onAddBlogPost(newPost);
    setIsCreatingPost(false);
    setNewPostTitle('');
    setNewPostExcerpt('');
    setNewPostContent('');
  };

  // Download Customer Inquiry Logs / Leads Data to Formatted CSV
  const handleDownloadLeadsCsv = () => {
    if (!leads || leads.length === 0) {
      setCertNotice('No customer inquiry logs available to export.');
      return;
    }

    const headers = [
      'Inquiry ID',
      'Submission Timestamp',
      'Customer Name',
      'Email Address',
      'Company / Office',
      'Interest Category',
      'Declared Budget',
      'AI Priority Rating',
      'AI Lead Score (0-100)',
      'Budget Hurdle Ratio',
      'Sales Recommendation',
      'Assigned Staff ID',
      'Current Status',
      'Client Inquiry Message / Mandate Scope',
    ];

    const escapeCsv = (val: unknown): string => {
      if (val === undefined || val === null) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = leads.map((l) => [
      escapeCsv(l.id),
      escapeCsv(l.submittedAt),
      escapeCsv(l.name),
      escapeCsv(l.email),
      escapeCsv(l.company || 'Private Office'),
      escapeCsv(l.interest || 'Bespoke Mandate'),
      escapeCsv(l.budget || 'Undisclosed'),
      escapeCsv(l.aiScore?.priority || 'Med'),
      escapeCsv(l.aiScore?.score ?? 75),
      escapeCsv(l.aiScore?.budgetRatio ? `${l.aiScore.budgetRatio}x` : '1.0x'),
      escapeCsv(l.aiScore?.salesRecommendation || 'Initiate standard bilateral discovery'),
      escapeCsv(l.assignedStaffId || 'Unassigned'),
      escapeCsv(l.status || 'new'),
      escapeCsv(l.message || ''),
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `succezo-customer-inquiries-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Filtered CRM Customers
  const filteredCustomers = customers.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(crmSearchQuery.toLowerCase()) ||
      c.company.toLowerCase().includes(crmSearchQuery.toLowerCase()) ||
      c.email.toLowerCase().includes(crmSearchQuery.toLowerCase()) ||
      c.tags.some((t) => t.toLowerCase().includes(crmSearchQuery.toLowerCase()));
    const matchesTier = crmTierFilter === 'all' || c.tier.toLowerCase() === crmTierFilter.toLowerCase();
    return matchesSearch && matchesTier;
  });

  // Client Orders: Find orders relevant to the client (or all orders for demonstration)
  const clientOrders = orders.filter((ord) => {
    if (clientOrderFilter === 'active') {
      return ord.status === 'pending' || ord.status === 'processing';
    }
    if (clientOrderFilter === 'fulfilled') {
      return ord.status === 'fulfilled';
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-neutral-950/60 dark:bg-black/85 backdrop-blur-sm overflow-hidden animate-in fade-in duration-200">
      <div className="w-full max-w-6xl h-[92vh] bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Top Header & 5-Tier Role Selector Bar */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/90 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-neutral-100 dark:bg-neutral-800 rounded-lg text-amber-600 dark:text-amber-400 border border-neutral-200 dark:border-transparent">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                <span>SEST Enterprise Governance & RBAC Portal</span>
                <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40 uppercase">
                  Verified Role: {activeRole}
                </span>
              </h2>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                Unified multi-tenant suite for Superadmins, Admins, Agency Partners, Staff, and Clients.
              </span>
            </div>
          </div>

          {/* 5-Tier Role Switcher */}
          <div className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg self-start md:self-auto overflow-x-auto text-xs">
            {[
              { id: 'superadmin', label: 'Superadmin', icon: Crown, color: 'text-amber-600 dark:text-amber-400' },
              { id: 'admin', label: 'Admin', icon: ShieldCheck, color: 'text-blue-600 dark:text-blue-400' },
              { id: 'staff', label: 'Staff / CRM', icon: Users, color: 'text-emerald-600 dark:text-emerald-400' },
              { id: 'agency', label: 'Agency Partner', icon: Briefcase, color: 'text-purple-600 dark:text-purple-400' },
              { id: 'client', label: 'Client / Patron', icon: User, color: 'text-neutral-700 dark:text-neutral-300' },
            ].map((r) => {
              const Icon = r.icon;
              const isActive = activeRole === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => onSwitchRole(r.id as UserRole)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-bold shadow-sm border border-neutral-200 dark:border-transparent'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? r.color : 'text-neutral-500'}`} />
                  <span>{r.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <CurrencySwitcher variant="compact" />
            {(activeRole === 'admin' || activeRole === 'superadmin' || activeRole === 'staff') && (
              <button
                onClick={handleDownloadLeadsCsv}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-neutral-100 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-neutral-800 hover:text-neutral-950 dark:text-neutral-200 dark:hover:text-white border border-neutral-300 dark:border-neutral-700 hover:border-amber-500/50 dark:hover:border-amber-400/50 rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-sm whitespace-nowrap"
                title="Download complete customer inquiry logs and leads data as CSV"
              >
                <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Download Leads CSV ({leads.length})</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Notification Toast */}
        {certNotice && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/50 px-6 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between">
            <span className="font-mono">{certNotice}</span>
            <button onClick={() => setCertNotice(null)} className="text-amber-700 dark:text-amber-400 hover:text-neutral-950 dark:hover:text-white text-[11px] font-semibold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Main Content Workspace */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* ==============================================================
              ROLE 1: CLIENT & PATRON ACCOUNT HUB (MY ORDER HISTORY)
             ============================================================== */}
          {activeRole === 'client' && (
            <div className="space-y-6">
              {/* Patron Welcome Banner */}
              <div className="p-6 bg-gradient-to-r from-neutral-50 via-white to-amber-50/70 dark:from-neutral-900 dark:via-neutral-900 dark:to-amber-950/20 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-400 tracking-wider font-semibold">
                      Patron & Private Client Sanctuary
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">· Tier: Enterprise Client</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-neutral-950 dark:text-neutral-100">
                    Welcome, {currentUserEmail || 'Client Workspace'}
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
                    Review your order history, courier transit status, warranty certificates, and regional support passes.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setCertNotice('Direct WhatsApp connection request queued for your assigned Account Manager.')}
                    className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-neutral-100 dark:bg-neutral-900 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-lg text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Support WhatsApp</span>
                  </button>
                  <button
                    onClick={() => setCertNotice('Support call request logged with Regional Operations Desk (+91 80 4120 9000).')}
                    className="flex items-center gap-1.5 px-3 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-lg text-xs cursor-pointer transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Support Desk</span>
                  </button>
                </div>
              </div>

              {/* SECTION: MY ORDER HISTORY & VAULT LOGISTICS */}
              <div className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800/80">
                  <div>
                    <h4 className="text-base font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                      <Package className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>My Order History & Acquisition Dossier</span>
                    </h4>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                      Itemized purchases, real-time armored logistics, and verified proof-of-custody deeds.
                    </p>
                  </div>

                  {/* Filter Buttons */}
                  <div className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs">
                    {(['all', 'active', 'fulfilled'] as const).map((st) => (
                      <button
                        key={st}
                        onClick={() => setClientOrderFilter(st)}
                        className={`px-3 py-1 rounded capitalize transition-all cursor-pointer ${
                          clientOrderFilter === st
                            ? 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white font-bold shadow-sm'
                            : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                        }`}
                      >
                        {st === 'all' ? 'All Purchases' : st === 'active' ? 'In Transit / Custody' : 'Settled & Delivered'}
                      </button>
                    ))}
                  </div>
                </div>

                {clientOrders.length === 0 ? (
                  <div className="p-12 text-center bg-white dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800/80 rounded-xl space-y-2">
                    <Package className="w-8 h-8 text-neutral-400 dark:text-neutral-600 mx-auto" />
                    <div className="text-xs font-bold text-neutral-800 dark:text-neutral-300">No Acquisitions Found in this View</div>
                    <div className="text-[11px] text-neutral-500">
                      Purchases finalized via the Boutique or Private Salon will be cataloged here.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {clientOrders.map((ord) => {
                      const trackingId = ord.trackingNumber || 'SUZ-TRK-99428';
                      return (
                        <div
                          key={ord.id}
                          className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/90 rounded-xl space-y-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors"
                        >
                          {/* Order Card Header */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-sm text-neutral-950 dark:text-neutral-100">{ord.orderNumber}</span>
                                <span className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40 font-semibold">
                                  {ord.status === 'fulfilled'
                                    ? 'Delivered & Settled'
                                    : ord.status === 'processing'
                                    ? 'Processing & Preparing Dispatch'
                                    : 'Awaiting Confirmation'}
                                </span>
                              </div>
                              <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">
                                Order Date: <span className="text-neutral-800 dark:text-neutral-300">{ord.createdAt}</span> · Payment: <span className="font-mono uppercase text-neutral-900 dark:text-neutral-200 font-semibold">{ord.paymentMethod}</span>
                              </div>
                            </div>

                            <div className="text-left sm:text-right">
                              <span className="text-[10px] font-mono uppercase text-neutral-500 block">Total Amount</span>
                              <span className="text-lg font-bold font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                                {ord.formattedTotal}
                              </span>
                            </div>
                          </div>

                          {/* Visual Order Tracking Timeline */}
                          {(() => {
                            const isCancelled = ord.status === 'cancelled';
                            const derivedStep =
                              ord.status === 'fulfilled'
                                ? 4
                                : ord.status === 'processing'
                                ? ord.trackingNumber ? 3 : 2
                                : 1;
                            const activeStep = simulatedOrderStages[ord.id] ?? derivedStep;

                            const trackingSteps = [
                              {
                                step: 1,
                                title: 'Order Confirmed',
                                description: 'Order & Payment Logged',
                                timestamp: ord.createdAt || 'Verified',
                                icon: CheckCircle2,
                              },
                              {
                                step: 2,
                                title: 'Processing',
                                description: 'Quality Check & Packaging',
                                timestamp: activeStep >= 2 ? 'Regional Hub' : 'Queued',
                                icon: Clock,
                              },
                              {
                                step: 3,
                                title: 'In Transit',
                                description: ord.carrier || 'Blue Dart Priority Air',
                                timestamp: ord.trackingNumber || 'SUZ-TRK-99428',
                                icon: Truck,
                              },
                              {
                                step: 4,
                                title: 'Delivered',
                                description: 'Recipient Handover & Sign-Off',
                                timestamp: activeStep >= 4 ? 'Handover Confirmed' : 'Destination Address',
                                icon: ShieldCheck,
                              },
                            ];

                            if (isCancelled) {
                              return (
                                <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 rounded-lg flex items-center justify-between text-xs">
                                  <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                                    <span>
                                      This order was <strong>Cancelled</strong>. Any captured funds are queued for refund.
                                    </span>
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div className="p-4 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800/80 rounded-xl space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2">
                                    <Activity className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                    <span className="font-mono text-neutral-700 dark:text-neutral-300 uppercase tracking-wider text-[11px]">
                                      Shipment Tracking Timeline
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                                      Active Stage:{' '}
                                      <strong className="text-amber-700 dark:text-amber-400">
                                        {activeStep === 1
                                          ? 'Order Confirmed'
                                          : activeStep === 2
                                          ? 'Processing & Inspection'
                                          : activeStep === 3
                                          ? 'In Transit (Insured Courier)'
                                          : 'Delivered'}
                                      </strong>
                                    </span>
                                    {/* Interactive preview pills */}
                                    <div className="flex items-center gap-1 bg-white dark:bg-neutral-950 px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-[10px] font-mono">
                                      <span className="text-neutral-500 mr-1">Stage:</span>
                                      {[1, 2, 3, 4].map((s) => (
                                        <button
                                          key={s}
                                          onClick={() =>
                                            setSimulatedOrderStages((prev) => ({
                                              ...prev,
                                              [ord.id]: s,
                                            }))
                                          }
                                          className={`px-1.5 py-0.2 rounded transition-colors cursor-pointer ${
                                            activeStep === s
                                              ? 'bg-amber-400 text-neutral-950 font-bold'
                                              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                                          }`}
                                          title={`Simulate Stage ${s}`}
                                        >
                                          {s}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                </div>

                                {/* Stepper Visual Bar */}
                                <div className="relative pt-2 pb-1">
                                  {/* Inactive line */}
                                  <div className="absolute top-5 left-8 right-8 h-0.5 bg-neutral-200 dark:bg-neutral-800 -z-0" />

                                  {/* Progress fill line */}
                                  <div
                                    className="absolute top-5 left-8 h-0.5 bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-500 dark:from-amber-400 dark:via-amber-300 dark:to-emerald-400 transition-all duration-300 -z-0"
                                    style={{
                                      width:
                                        activeStep === 1
                                          ? '0%'
                                          : activeStep === 2
                                          ? '33.3%'
                                          : activeStep === 3
                                          ? '66.6%'
                                          : 'calc(100% - 4rem)',
                                    }}
                                  />

                                  <div className="grid grid-cols-4 gap-2 relative z-10">
                                    {trackingSteps.map((s) => {
                                      const isPassed = activeStep > s.step;
                                      const isCurrent = activeStep === s.step;
                                      const Icon = s.icon;

                                      return (
                                        <div
                                          key={s.step}
                                          onClick={() =>
                                            setSimulatedOrderStages((prev) => ({
                                              ...prev,
                                              [ord.id]: s.step,
                                            }))
                                          }
                                          className="flex flex-col items-center text-center cursor-pointer group"
                                        >
                                          {/* Step Bubble Node */}
                                          <div
                                            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                                              isCurrent
                                                ? 'bg-amber-400 text-neutral-950 ring-4 ring-amber-400/25 shadow-lg shadow-amber-400/10 font-bold'
                                                : isPassed
                                                ? 'bg-emerald-500 text-neutral-950 font-bold'
                                                : 'bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-500 group-hover:border-neutral-500'
                                            }`}
                                          >
                                            <Icon className="w-4 h-4" />
                                          </div>

                                          {/* Step Labels */}
                                          <div className="mt-2 space-y-0.5">
                                            <div
                                              className={`text-xs font-semibold whitespace-nowrap ${
                                                isCurrent
                                                  ? 'text-amber-700 dark:text-amber-300 font-bold'
                                                  : isPassed
                                                  ? 'text-neutral-950 dark:text-neutral-100'
                                                  : 'text-neutral-500'
                                              }`}
                                            >
                                              {s.title}
                                            </div>
                                            <div className="text-[10px] text-neutral-600 dark:text-neutral-400 hidden sm:block leading-tight">
                                              {s.description}
                                            </div>
                                            <div className="text-[9px] font-mono text-neutral-500 mt-0.5">
                                              {s.timestamp}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            );
                          })()}

                          {/* Itemized Purchased Creations */}
                          <div className="space-y-2.5">
                            <span className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400 block">
                              Cataloged Complications & Editions ({ord.items.length})
                            </span>
                            <div className="space-y-2">
                              {ord.items.map((item, idx) => (
                                <div
                                  key={idx}
                                  className="p-3 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800/70 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                  <div>
                                    <div className="font-bold text-neutral-900 dark:text-neutral-200">{item.title}</div>
                                    <div className="text-[10px] font-mono text-neutral-500">
                                      SKU: {item.productId.toUpperCase()} · Vault Deed: CERT-CH-2026-0{idx + 1}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-4 text-right">
                                    <span className="text-neutral-600 dark:text-neutral-400 font-mono">Qty: {item.quantity}</span>
                                    <span className="font-bold font-mono text-neutral-950 dark:text-neutral-100">
                                      {formatPrice(item.price * item.quantity)}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Carrier & Armored Logistics Strip */}
                          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 bg-neutral-200 dark:bg-neutral-800 text-amber-700 dark:text-amber-400 rounded">
                                <Truck className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-2">
                                  <span>{ord.carrier || 'Blue Dart Priority Air'}</span>
                                  <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">Tracking: {trackingId}</span>
                                </div>
                                <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                                  Destination: {ord.shippingAddress || 'MG Road, Bengaluru 560001'} · Transit Insured
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleOpenDispatchSlip(ord, ord.carrier)}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 dark:bg-amber-400/20 dark:hover:bg-amber-400/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-400/40 rounded text-xs font-medium cursor-pointer transition-colors"
                              >
                                <FileText className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                                <span>Consignment Slip (AWB)</span>
                              </button>
                              <button
                                onClick={() =>
                                  setCertNotice(
                                    `Warranty & Tax Statement for ${ord.orderNumber} prepared for download.`
                                  )
                                }
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-200 rounded text-xs font-medium cursor-pointer transition-colors"
                              >
                                <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                                <span>Warranty Deed</span>
                              </button>
                              <button
                                onClick={() =>
                                  setCertNotice(
                                    `Carrier tracking update for ${trackingId}: Shipment cleared regional dispatch hub.`
                                  )
                                }
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-200 rounded text-xs font-medium cursor-pointer transition-colors"
                              >
                                <Activity className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                                <span>Track Transit</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Regional Support & Consultation Passes */}
              <div className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Regional Hub & Priority Support Credentials</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                    <span className="font-mono text-[10px] text-neutral-500">PASS NO. SUZ-BLR-042</span>
                    <div className="font-bold text-neutral-900 dark:text-neutral-200">Bengaluru HQ — MG Road</div>
                    <div className="text-neutral-600 dark:text-neutral-400 text-[11px]">Priority onboarding & executive briefing access</div>
                    <span className="inline-block text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40 font-semibold">
                      Confirmed Active
                    </span>
                  </div>
                  <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                    <span className="font-mono text-[10px] text-neutral-500">PASS NO. SUZ-BOM-019</span>
                    <div className="font-bold text-neutral-900 dark:text-neutral-200">Mumbai Hub — BKC</div>
                    <div className="text-neutral-600 dark:text-neutral-400 text-[11px]">Dedicated enterprise solution engineering desk</div>
                    <span className="inline-block text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40 font-semibold">
                      Confirmed Active
                    </span>
                  </div>
                  <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                    <span className="font-mono text-[10px] text-neutral-500">PASS NO. SUZ-DEL-088</span>
                    <div className="font-bold text-neutral-900 dark:text-neutral-200">New Delhi — Connaught Place</div>
                    <div className="text-neutral-600 dark:text-neutral-400 text-[11px]">Regional logistics & GST compliance advisory</div>
                    <span className="inline-block text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40 font-semibold">
                      Confirmed Active
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              ROLE 2: STAFF & CONCIERGE (CRM 360, PIPELINE & FULFILLMENT)
             ============================================================== */}
          {activeRole === 'staff' && (
            <div className="space-y-6">
              {/* Staff Navigation Tabs */}
              <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3 overflow-x-auto">
                <button
                  onClick={() => setStaffTab('fulfillment')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    staffTab === 'fulfillment'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <Package className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                  <span>Order Fulfillment & Dispatch</span>
                  <span className="ml-1 text-[10px] font-mono bg-neutral-200 dark:bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-700 dark:text-neutral-400">
                    {orders.length}
                  </span>
                </button>
                <button
                  onClick={() => setStaffTab('crm')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    staffTab === 'crm'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <Users className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>360° Customer CRM</span>
                  <span className="ml-1 text-[10px] font-mono bg-neutral-200 dark:bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-700 dark:text-neutral-400">
                    {customers.length}
                  </span>
                </button>
                <button
                  onClick={() => setStaffTab('pipeline')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    staffTab === 'pipeline'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <TrendingUp className="w-4 h-4 text-purple-500 dark:text-purple-400" />
                  <span>Sales Pipeline Kanban</span>
                </button>
                <button
                  onClick={() => setStaffTab('data_viz')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    staffTab === 'data_viz'
                      ? 'bg-neutral-900 text-amber-300 dark:bg-neutral-800 dark:text-amber-300 shadow-sm border border-amber-400/30'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <BarChart3 className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>Data Visualization</span>
                </button>
                <button
                  onClick={() => setStaffTab('appointments')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    staffTab === 'appointments'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <Calendar className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                  <span>Appointments</span>
                </button>
                <button
                  onClick={() => setStaffTab('tasks')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    staffTab === 'tasks'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <CheckSquare className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                  <span>Tasks</span>
                </button>
                <button
                  onClick={() => setStaffTab('support')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    staffTab === 'support'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-800 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  <LifeBuoy className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>Support Desk</span>
                </button>
              </div>

              {/* SUB-VIEW 1: ORDER FULFILLMENT */}
              {staffTab === 'fulfillment' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap justify-between items-center gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="text-neutral-600 dark:text-neutral-400 font-mono">Live Acquisition Registry</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedOrderIds((prev) =>
                            prev.length === orders.length ? [] : orders.map((o) => o.id)
                          )
                        }
                        className="px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono text-[11px] text-neutral-700 dark:text-neutral-300 cursor-pointer hover:border-amber-500"
                      >
                        {selectedOrderIds.length === orders.length && orders.length > 0 ? 'Clear Selection' : `Select All (${orders.length})`}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DataPortabilityBar
                        label="Orders"
                        count={orders.length}
                        onImport={(rows, format) => {
                          let updatedCount = 0;
                          const validStatuses: OrderItem['status'][] = ['pending', 'paid', 'processing', 'shipped', 'fulfilled', 'cancelled', 'refunded'];
                          rows.forEach((r) => {
                            const ordId = pickString(r, ['id', 'orderNumber', 'Order Number', 'Order ID'], '');
                            const match = orders.find((o) => o.id === ordId || o.orderNumber === ordId);
                            const st = pickString(r, ['status', 'Status'], '') as OrderItem['status'];
                            if (match && validStatuses.includes(st)) {
                              onUpdateOrderStatus(
                                match.id,
                                st,
                                pickString(r, ['trackingNumber', 'Tracking'], match.trackingNumber || 'SUZ-TRK-99428'),
                                pickString(r, ['carrier', 'Carrier'], match.carrier || 'Blue Dart Priority Air')
                              );
                              updatedCount += 1;
                            }
                          });
                          setCertNotice(
                            updatedCount > 0
                              ? `Applied ${updatedCount} order status/tracking update(s) from ${format.toUpperCase()}.`
                              : `No matching order IDs or valid statuses found in imported ${format.toUpperCase()}.`
                          );
                        }}
                        onExportCsv={() => {
                          exportToCsv('succezo-orders', orders, [
                            { key: 'id', header: 'Order ID' },
                            { key: 'orderNumber', header: 'Order Number' },
                            { key: 'clientName', header: 'Client Name' },
                            { key: 'clientEmail', header: 'Client Email' },
                            { key: 'total', header: 'Total' },
                            { key: 'formattedTotal', header: 'Formatted Total' },
                            { key: 'status', header: 'Status' },
                            { key: 'paymentMethod', header: 'Payment Method' },
                            { key: 'carrier', header: 'Carrier' },
                            { key: 'trackingNumber', header: 'Tracking Number' },
                            { key: 'createdAt', header: 'Created At' },
                          ]);
                          setCertNotice(`Exported ${orders.length} order(s) to CSV.`);
                        }}
                        onExportJson={() => {
                          exportToJson('succezo-orders', orders);
                          setCertNotice(`Exported ${orders.length} order(s) to JSON.`);
                        }}
                      />
                      <span className="text-neutral-500 font-mono">
                        Logistics Integration: {carriersMatrix.some((c) => c.enabled) ? 'CONFIGURED' : 'NOT CONFIGURED'}
                      </span>
                    </div>
                  </div>

                  <BulkActionBar
                    selectedCount={selectedOrderIds.length}
                    totalCount={orders.length}
                    onClear={() => setSelectedOrderIds([])}
                    actions={[
                      {
                        label: 'Mark Processing',
                        onClick: () => {
                          orders
                            .filter((o) => selectedOrderIds.includes(o.id))
                            .forEach((o) => onUpdateOrderStatus(o.id, 'processing', o.trackingNumber || 'SUZ-TRK-99428', o.carrier || 'Blue Dart Priority Air'));
                          setCertNotice(`Updated ${selectedOrderIds.length} order(s) to processing.`);
                          setSelectedOrderIds([]);
                        },
                      },
                      {
                        label: 'Mark Fulfilled',
                        tone: 'primary',
                        onClick: () => {
                          orders
                            .filter((o) => selectedOrderIds.includes(o.id))
                            .forEach((o) => onUpdateOrderStatus(o.id, 'fulfilled', o.trackingNumber || 'SUZ-TRK-99428', o.carrier || 'Blue Dart Priority Air'));
                          setCertNotice(`Marked ${selectedOrderIds.length} order(s) fulfilled.`);
                          setSelectedOrderIds([]);
                        },
                      },
                      {
                        label: 'Mark Cancelled',
                        tone: 'danger',
                        onClick: () => {
                          orders
                            .filter((o) => selectedOrderIds.includes(o.id))
                            .forEach((o) => onUpdateOrderStatus(o.id, 'cancelled', o.trackingNumber, o.carrier));
                          setCertNotice(`Cancelled ${selectedOrderIds.length} order(s).`);
                          setSelectedOrderIds([]);
                        },
                      },
                      {
                        label: 'Export Selected CSV',
                        onClick: () => {
                          const sel = orders.filter((o) => selectedOrderIds.includes(o.id));
                          exportToCsv('succezo-orders-selected', sel, [
                            { key: 'orderNumber', header: 'Order Number' },
                            { key: 'clientName', header: 'Client Name' },
                            { key: 'clientEmail', header: 'Client Email' },
                            { key: 'total', header: 'Total' },
                            { key: 'status', header: 'Status' },
                            { key: 'carrier', header: 'Carrier' },
                            { key: 'trackingNumber', header: 'Tracking Number' },
                          ]);
                        },
                      },
                    ]}
                  />

                  <div className="space-y-3">
                    {orders.map((ord) => (
                      <div
                        key={ord.id}
                        className={`p-5 bg-neutral-50 dark:bg-neutral-900/60 border rounded-xl text-xs space-y-4 ${
                          selectedOrderIds.includes(ord.id)
                            ? 'border-amber-500 dark:border-amber-400 ring-1 ring-amber-400/40'
                            : 'border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={selectedOrderIds.includes(ord.id)}
                              onChange={() =>
                                setSelectedOrderIds((prev) =>
                                  prev.includes(ord.id) ? prev.filter((x) => x !== ord.id) : [...prev, ord.id]
                                )
                              }
                              aria-label={`Select order ${ord.orderNumber}`}
                              className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                            />
                            <span className="font-bold font-mono text-neutral-950 dark:text-neutral-100 text-sm">{ord.orderNumber}</span>
                            <span className="text-neutral-600 dark:text-neutral-400 font-medium">
                              · {ord.clientName} ({ord.clientEmail})
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-neutral-500">{ord.createdAt}</span>
                        </div>

                        <div className="space-y-1.5">
                          {ord.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between text-neutral-700 dark:text-neutral-300">
                              <span>
                                {it.quantity}x {it.title}
                              </span>
                              <span className="font-mono text-neutral-900 dark:text-neutral-200 font-semibold">
                                ${(it.price * it.quantity).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="flex items-center gap-3 text-neutral-600 dark:text-neutral-400">
                            <span>Method: <strong className="text-neutral-900 dark:text-neutral-200 uppercase font-mono">{ord.paymentMethod}</strong></span>
                            <span>Total: <strong className="text-amber-700 dark:text-amber-400 font-mono">{ord.formattedTotal}</strong></span>
                            <span>Tracking: <strong className="text-neutral-800 dark:text-neutral-300 font-mono">{ord.trackingNumber || 'SUZ-TRK-99428'}</strong></span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => handleOpenDispatchSlip(ord, ord.carrier)}
                              className="flex items-center gap-1.5 px-3 py-1 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded text-[10px] cursor-pointer transition-colors"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Consignment Slip & AWB</span>
                            </button>
                            <span className="text-[11px] text-neutral-600 dark:text-neutral-400">Status:</span>
                            {(['pending', 'processing', 'fulfilled', 'cancelled'] as const).map((st) => (
                              <button
                                key={st}
                                onClick={() => onUpdateOrderStatus(ord.id, st, ord.trackingNumber || 'SUZ-TRK-99428', ord.carrier || 'Blue Dart Priority Air')}
                                className={`px-2.5 py-1 rounded text-[10px] font-mono capitalize cursor-pointer transition-colors ${
                                  ord.status === st
                                    ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950 font-bold'
                                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUB-VIEW 2 & 3: ADVANCED 360° CUSTOMER CRM & SALES PIPELINE (KANBAN + GRID + DOSSIER) */}
              {(staffTab === "crm" || staffTab === "pipeline") && (
                <CrmPipelineManager
                  customers={localCustomers}
                  onUpdateCustomer={(updated) => {
                    setLocalCustomers((prev) => {
                      const exists = prev.some((c) => c.id === updated.id);
                      if (exists) {
                        return prev.map((c) => (c.id === updated.id ? updated : c));
                      }
                      return [updated, ...prev];
                    });
                    if (onUpdateCustomerProfile) {
                      onUpdateCustomerProfile(updated);
                    }
                  }}
                  onUpdateCustomerStage={(customerId, newStage) => {
                    onUpdateCustomerStage(customerId, newStage);
                    setLocalCustomers((prev) =>
                      prev.map((c) => (c.id === customerId ? { ...c, stage: newStage } : c))
                    );
                  }}
                  onAddTimelineEvent={(customerId, event) => {
                    onAddCustomerTimelineEvent(customerId, event);
                    setLocalCustomers((prev) =>
                      prev.map((c) =>
                        c.id === customerId ? { ...c, timeline: [event, ...c.timeline] } : c
                      )
                    );
                  }}
                  accentColor={accentColor}
                  leads={leads}
                />
              )}

              {/* SUB-VIEW 4: RECHARTS DATA VISUALIZATION (LEADS & ORDERS) */}
              {staffTab === 'data_viz' && (
                <RbacDataVisualizationPanel
                  leads={leads}
                  orders={orders}
                  customers={localCustomers}
                  accentColor={accentColor}
                />
              )}

              {/* SUB-VIEW 5: APPOINTMENTS & SALON SESSIONS */}
              {staffTab === 'appointments' && (
                <AppointmentsBookingsModule accentColor={accentColor} />
              )}

              {/* SUB-VIEW 6: TASKS & WORK ORDERS */}
              {staffTab === 'tasks' && (
                <ProjectTaskTracker accentColor={accentColor} />
              )}

              {/* SUB-VIEW 7: CUSTOMER SUPPORT HELPDESK */}
              {staffTab === 'support' && (
                <CustomerSupportDesk accentColor={accentColor} knowledgeDocs={knowledgeDocs} />
              )}
            </div>
          )}

          {/* ==============================================================
              ROLE 3: ADMIN WORKSPACE (CATALOG, CMS & KNOWLEDGE BASE)
             ============================================================== */}
          {activeRole === 'admin' && (
            <div className="space-y-6">
              {/* Admin Navigation Tabs */}
              <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3 overflow-x-auto">
                <button
                  onClick={() => setAdminTab('data_viz')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'data_viz'
                      ? 'bg-amber-50 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 shadow-sm border border-amber-300 dark:border-amber-400/30'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Data Visualization</span>
                </button>
                <button
                  onClick={() => setAdminTab('growth_studio')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'growth_studio'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm border border-amber-400/40'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <MapPin className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>Growth Studio</span>
                </button>
                <button
                  onClick={() => setAdminTab('social_suite')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'social_suite'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm border border-pink-400/40'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Share2 className="w-4 h-4 text-pink-500 dark:text-pink-400" />
                  <span>Omnichannel Social Suite</span>
                </button>
                <button
                  onClick={() => setAdminTab('inventory')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'inventory'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Package className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                  <span>Product Inventory</span>
                  <span className="ml-1 text-[10px] font-mono bg-neutral-200 dark:bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-700 dark:text-neutral-400">
                    {products.length}
                  </span>
                </button>
                <button
                  onClick={() => setAdminTab('blog')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'blog'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <BookOpen className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>Editorial Blog & Gallery CMS</span>
                  <span className="ml-1 text-[10px] font-mono bg-neutral-200 dark:bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-700 dark:text-neutral-400">
                    {blogPosts.length}
                  </span>
                </button>
                <button
                  onClick={() => setAdminTab('omnichannel')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'omnichannel'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Share2 className="w-4 h-4 text-pink-500 dark:text-pink-400" />
                  <span>Omnichannel Dispatcher</span>
                </button>
                <button
                  onClick={() => setAdminTab('knowledge')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'knowledge'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                  <span>Business Knowledge Base</span>
                  <span className="ml-1 text-[10px] font-mono bg-neutral-200 dark:bg-neutral-900 px-1.5 py-0.5 rounded text-neutral-700 dark:text-neutral-400">
                    {knowledgeDocs.length}
                  </span>
                </button>
                <button
                  onClick={() => setAdminTab('appointments')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'appointments'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Calendar className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                  <span>Appointments</span>
                </button>
                <button
                  onClick={() => setAdminTab('hrms')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'hrms'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Users className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                  <span>HRMS & Payroll</span>
                </button>
                <button
                  onClick={() => setAdminTab('tasks')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'tasks'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <CheckSquare className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                  <span>Tasks</span>
                </button>
                <button
                  onClick={() => setAdminTab('support')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'support'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <LifeBuoy className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>Support Desk</span>
                </button>
                <button
                  onClick={() => setAdminTab('integrations')}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    adminTab === 'integrations'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Cpu className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  <span>Integrations Hub</span>
                </button>

                <div className="ml-auto pl-2 shrink-0">
                  <button
                    onClick={handleDownloadLeadsCsv}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-white border border-neutral-300 dark:border-neutral-700 hover:border-amber-500 dark:hover:border-amber-400/50 rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-sm whitespace-nowrap"
                    title="Export customer inquiry logs to CSV"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Download Leads CSV ({leads.length})</span>
                  </button>
                </div>
              </div>

              {/* ADMIN SUB-TAB 0: RECHARTS DATA VISUALIZATION (LEADS & ORDERS) */}
              {adminTab === 'data_viz' && (
                <RbacDataVisualizationPanel
                  leads={leads}
                  orders={orders}
                  customers={customers}
                  accentColor={accentColor}
                />
              )}

              {/* ADMIN SUB-TAB 1: POS & MULTI-LOCATION INVENTORY MASTER */}
              {adminTab === 'inventory' && (
                <PosInventoryMaster
                  products={products}
                  customers={customers}
                />
              )}

              {/* ADMIN SUB-TAB 2: EDITORIAL BLOGPOST & GALLERY CMS */}
              {adminTab === 'blog' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">Editorial Monograph & Gallery CMS</h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        Publish monographic journal articles, curate masterwork gallery artifacts, and assign authors.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DataPortabilityBar
                        label="Monographs"
                        count={blogPosts.length}
                        onImport={(rows, format) => {
                          let added = 0;
                          rows.forEach((r, idx) => {
                            const title = pickString(r, ['title', 'Title', 'headline'], '');
                            const excerpt = pickString(r, ['excerpt', 'Excerpt', 'summary'], '');
                            if (!title) return;
                            const post: BlogPost = {
                              id: pickString(r, ['id', 'ID'], `blog-imp-${Date.now().toString(36)}-${idx}`),
                              title,
                              slug: pickString(r, ['slug', 'Slug'], title.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
                              category: pickString(r, ['category', 'Category'], 'Horological Architecture'),
                              excerpt: excerpt || title,
                              content: pickString(r, ['content', 'Content'], excerpt || title),
                              author: pickString(r, ['author', 'Author'], 'Elena Moreau'),
                              authorRole: pickString(r, ['authorRole', 'Author Role'], 'Senior Curator'),
                              publishedAt: pickString(r, ['publishedAt', 'Date'], 'Today'),
                              readTime: pickString(r, ['readTime', 'Read Time'], '6 min monograph'),
                              coverGraphic: 'chronometer',
                              featured: pickBoolean(r, ['featured', 'Featured'], true),
                            };
                            onAddBlogPost(post);
                            added += 1;
                          });
                          setCertNotice(`Imported ${added} editorial monograph(s) from ${format.toUpperCase()}.`);
                        }}
                        onExportCsv={() => {
                          exportToCsv('succezo-articles', blogPosts, [
                            { key: 'id', header: 'ID' },
                            { key: 'title', header: 'Title' },
                            { key: 'category', header: 'Category' },
                            { key: 'author', header: 'Author' },
                            { key: 'publishedAt', header: 'Published At' },
                            { key: 'readTime', header: 'Read Time' },
                            { key: 'excerpt', header: 'Excerpt' },
                            { key: 'featured', header: 'Featured' },
                          ]);
                          setCertNotice(`Exported ${blogPosts.length} monograph(s) to CSV.`);
                        }}
                        onExportJson={() => {
                          exportToJson('succezo-articles', blogPosts);
                          setCertNotice(`Exported ${blogPosts.length} monograph(s) to JSON.`);
                        }}
                      />
                      <button
                        onClick={() => setAdminTab('omnichannel')}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-pink-50 dark:bg-neutral-900 hover:bg-pink-100 dark:hover:bg-neutral-800 text-pink-700 dark:text-pink-300 border border-pink-300 dark:border-pink-500/30 text-xs font-semibold rounded-md cursor-pointer transition-colors"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Omnichannel Syndication</span>
                      </button>
                      <button
                        onClick={() => setIsCreatingPost(!isCreatingPost)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-md cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Draft New Monograph</span>
                      </button>
                    </div>
                  </div>

                  {/* Create Monograph Form */}
                  {isCreatingPost && (
                    <form onSubmit={handleSaveNewMonograph} className="p-5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-200">Compose Editorial Monograph</h4>
                        <button onClick={() => setIsCreatingPost(false)} type="button" className="text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <input
                          type="text"
                          value={newPostTitle}
                          onChange={(e) => setNewPostTitle(e.target.value)}
                          placeholder="Article / Monograph Title..."
                          className="sm:col-span-2 p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500"
                          required
                        />
                        <select
                          value={newPostCategory}
                          onChange={(e) => setNewPostCategory(e.target.value)}
                          className="p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500"
                        >
                          <option value="Commerce & POS">Commerce &amp; POS</option>
                          <option value="Sovereign Systems">Sovereign Systems</option>
                          <option value="Spatial Aesthetics">Spatial Aesthetics</option>
                          <option value="Material Sciences">Material Sciences</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <input
                          type="text"
                          value={newPostAuthor}
                          onChange={(e) => setNewPostAuthor(e.target.value)}
                          placeholder="Author Name (e.g. Arjun Mehta)..."
                          className="p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500"
                        />
                        <input
                          type="text"
                          value={newPostExcerpt}
                          onChange={(e) => setNewPostExcerpt(e.target.value)}
                          placeholder="Short summary excerpt..."
                          className="p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500"
                          required
                        />
                      </div>

                      <textarea
                        value={newPostContent}
                        onChange={(e) => setNewPostContent(e.target.value)}
                        placeholder="Full monograph essay content..."
                        rows={4}
                        className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500"
                      />

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsCreatingPost(false)}
                          className="px-3 py-1.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-300 text-xs rounded cursor-pointer hover:bg-neutral-300 dark:hover:bg-neutral-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded cursor-pointer"
                        >
                          Publish to Monograph Journal
                        </button>
                      </div>
                    </form>
                  )}

                  <BulkActionBar
                    selectedCount={selectedBlogIds.length}
                    totalCount={blogPosts.length}
                    onClear={() => setSelectedBlogIds([])}
                    actions={[
                      {
                        label: 'Export Selected CSV',
                        onClick: () => {
                          const sel = blogPosts.filter((b) => selectedBlogIds.includes(b.id));
                          exportToCsv('succezo-articles-selected', sel, [
                            { key: 'title', header: 'Title' },
                            { key: 'category', header: 'Category' },
                            { key: 'author', header: 'Author' },
                            { key: 'publishedAt', header: 'Published At' },
                            { key: 'excerpt', header: 'Excerpt' },
                          ]);
                        },
                      },
                      {
                        label: 'Export Selected JSON',
                        onClick: () => {
                          const sel = blogPosts.filter((b) => selectedBlogIds.includes(b.id));
                          exportToJson('succezo-articles-selected', sel);
                        },
                      },
                      {
                        label: 'Delete Selected',
                        tone: 'danger',
                        onClick: () => {
                          selectedBlogIds.forEach((id) => onDeleteBlogPost(id));
                          setCertNotice(`Deleted ${selectedBlogIds.length} monograph(s).`);
                          setSelectedBlogIds([]);
                        },
                      },
                    ]}
                  />

                  {/* Existing Monographs List */}
                  <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden bg-white dark:bg-neutral-950">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 font-mono uppercase text-[10px]">
                        <tr>
                          <th className="p-3 w-8">
                            <input
                              type="checkbox"
                              checked={blogPosts.length > 0 && selectedBlogIds.length === blogPosts.length}
                              onChange={() =>
                                setSelectedBlogIds((prev) =>
                                  prev.length === blogPosts.length ? [] : blogPosts.map((b) => b.id)
                                )
                              }
                              aria-label="Select all monographs"
                              className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                            />
                          </th>
                          <th className="p-3">Title & Excerpt</th>
                          <th className="p-3">Category</th>
                          <th className="p-3">Author</th>
                          <th className="p-3">Date</th>
                          <th className="p-3 text-right">Delete</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {blogPosts.map((post) => (
                          <tr key={post.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                            <td className="p-3">
                              <input
                                type="checkbox"
                                checked={selectedBlogIds.includes(post.id)}
                                onChange={() =>
                                  setSelectedBlogIds((prev) =>
                                    prev.includes(post.id) ? prev.filter((x) => x !== post.id) : [...prev, post.id]
                                  )
                                }
                                aria-label={`Select monograph ${post.title}`}
                                className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                              />
                            </td>
                            <td className="p-3">
                              <div className="font-bold text-neutral-900 dark:text-neutral-200">{post.title}</div>
                              <div className="text-[11px] text-neutral-500 line-clamp-1">{post.excerpt}</div>
                            </td>
                            <td className="p-3 font-mono text-amber-700 dark:text-amber-400/90">{post.category}</td>
                            <td className="p-3 text-neutral-700 dark:text-neutral-300">{post.author}</td>
                            <td className="p-3 font-mono text-neutral-500">{post.publishedAt}</td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => onDeleteBlogPost(post.id)}
                                className="p-1 text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer transition-colors"
                                title="Delete monograph"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ADMIN SUB-TAB 2B: OMNICHANNEL SOCIAL SYNDICATION DISPATCHER */}
              {adminTab === 'omnichannel' && (
                <div className="space-y-4">
                  <OmnichannelDispatcher blogPosts={blogPosts} accentColor={accentColor} />
                </div>
              )}

              {/* ADMIN SUB-TAB 3: BUSINESS KNOWLEDGE BASE BROWSER */}
              {adminTab === 'knowledge' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Business Knowledge Base & AI Chatbot Grounding</span>
                      </h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        These official business documents are injected directly into the Gemini model via <code>server.ts</code> to ensure zero hallucination.
                      </p>
                    </div>
                    <DataPortabilityBar
                      label="Knowledge Docs"
                      count={knowledgeDocs.length}
                      onExportCsv={() => {
                        exportToCsv('succezo-knowledge-base', knowledgeDocs, [
                          { key: 'id', header: 'ID' },
                          { key: 'category', header: 'Category' },
                          { key: 'title', header: 'Title' },
                          { key: 'summary', header: 'Summary' },
                          { key: 'keywords', header: 'Keywords' },
                          { key: 'updatedAt', header: 'Updated At' },
                          { key: 'content', header: 'Content' },
                        ]);
                        setCertNotice(`Exported ${knowledgeDocs.length} knowledge base document(s) to CSV.`);
                      }}
                      onExportJson={() => {
                        exportToJson('succezo-knowledge-base', knowledgeDocs);
                        setCertNotice(`Exported ${knowledgeDocs.length} knowledge base document(s) to JSON.`);
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {knowledgeDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 text-xs"
                      >
                        <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-800">
                          <span className="text-[10px] font-mono uppercase text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-800/40">
                            {doc.category.replace('_', ' ')}
                          </span>
                          <span className="text-[10px] font-mono text-neutral-500">Updated: {doc.updatedAt}</span>
                        </div>

                        <h4 className="font-bold text-neutral-900 dark:text-neutral-200 text-sm">{doc.title}</h4>
                        <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed text-[11px]">{doc.summary}</p>

                        <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/70 rounded text-neutral-800 dark:text-neutral-300 text-[11px] font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                          {doc.content}
                        </div>

                        <div className="flex flex-wrap gap-1 text-[10px] font-mono text-neutral-600 dark:text-neutral-500">
                          {doc.keywords.map((kw, i) => (
                            <span key={i} className="bg-neutral-200 dark:bg-neutral-800/60 px-1.5 py-0.5 rounded">
                              #{kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ADMIN SUB-TAB 4: APPOINTMENTS & BOOKINGS */}
              {adminTab === 'appointments' && (
                <AppointmentsBookingsModule accentColor={accentColor} />
              )}

              {/* ADMIN SUB-TAB 5: HRMS & STATUTORY PAYROLL */}
              {adminTab === 'hrms' && (
                <HrmsPayrollModule accentColor={accentColor} />
              )}

              {/* ADMIN SUB-TAB 6: PROJECTS & TASKS */}
              {adminTab === 'tasks' && (
                <ProjectTaskTracker accentColor={accentColor} />
              )}

              {/* ADMIN SUB-TAB 7: CUSTOMER SUPPORT DESK */}
              {adminTab === 'support' && (
                <CustomerSupportDesk accentColor={accentColor} knowledgeDocs={knowledgeDocs} />
              )}

              {/* ADMIN SUB-TAB 8: INTEGRATIONS HUB */}
              {adminTab === 'integrations' && (
                <IntegrationHub accentColor={accentColor} />
              )}

              {/* ADMIN SUB-TAB 9: GROWTH STUDIO (GBP & REVIEW AI) */}
              {adminTab === 'growth_studio' && (
                <GrowthStudio
                  accentColor={accentColor}
                  products={products}
                  customers={localCustomers}
                  onConvertLeadToCrm={handleConvertSocialLeadToCrm}
                />
              )}

              {/* ADMIN SUB-TAB 10: OMNICHANNEL SOCIAL SUITE */}
              {adminTab === 'social_suite' && (
                <OmnichannelSocialSuite
                  accentColor={accentColor}
                  products={products}
                  onConvertLeadToCrm={handleConvertSocialLeadToCrm}
                />
              )}
            </div>
          )}

          {/* ==============================================================
              ROLE 4: SUPERADMIN (EXECUTIVE & OMNICHANNEL MARKETING HUB)
             ============================================================== */}
          {activeRole === 'superadmin' && (
            <div className="space-y-6">
              {/* Superadmin Sub-Tab Bar */}
              <div className="flex items-center gap-1.5 border-b border-neutral-200 dark:border-neutral-800 pb-3 overflow-x-auto text-xs">
                <button
                  onClick={() => setSuperadminTab('data_viz')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'data_viz'
                      ? 'bg-amber-50 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 shadow-sm border border-amber-300 dark:border-amber-400/30'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Data Visualization</span>
                </button>
                <button
                  type="button"
                  data-testid="rbac-superadmin-module-governance-tab"
                  onClick={() => setSuperadminTab('module_governance')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'module_governance'
                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Module Governance</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('insights')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'insights'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span>Business Insights</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('executive')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'executive'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Crown className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span>Executive Overview</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('crm')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'crm'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span>CRM & Kanban Pipeline</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('payments')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'payments'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span>Payment Gateways</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('logistics')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'logistics'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                  <span>Indian Logistics Hub</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('whatsapp')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'whatsapp'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                  <span>WhatsApp Engine</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('workspace')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'workspace'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                  <span>Workspace & Social</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('marketing')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'marketing'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Send className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
                  <span>Marketing Automation</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('social')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'social'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400" />
                  <span>Social Media Studio</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('growth_studio')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'growth_studio'
                      ? 'bg-amber-50 dark:bg-neutral-800 text-amber-800 dark:text-amber-300 shadow-sm border border-amber-300 dark:border-amber-400/30'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span>Growth Studio</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('social_suite')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'social_suite'
                      ? 'bg-pink-50 dark:bg-neutral-800 text-pink-800 dark:text-pink-300 shadow-sm border border-pink-300 dark:border-pink-400/30'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400" />
                  <span>Omnichannel Social Suite</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('agencies')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'agencies'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                  <span>Agency Partners</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('audits')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'audits'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                  <span>Audits</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('appointments')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'appointments'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                  <span>Appointments</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('hrms')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'hrms'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                  <span>HRMS & Payroll</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('tasks')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'tasks'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                  <span>Projects & Tasks</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('support')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'support'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <LifeBuoy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span>Support Desk</span>
                </button>
                <button
                  onClick={() => setSuperadminTab('integrations')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    superadminTab === 'integrations'
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
                  <span>Integrations Hub</span>
                </button>
              </div>

              {/* ==============================================================
                  SUPERADMIN SUB-TAB: RECHARTS DATA VISUALIZATION (LEADS & ORDERS)
                 ============================================================== */}
              {superadminTab === 'data_viz' && (
                <RbacDataVisualizationPanel
                  leads={leads}
                  orders={orders}
                  customers={localCustomers}
                  accentColor={accentColor}
                />
              )}

              {superadminTab === 'module_governance' && (
                <div data-testid="rbac-module-governance-panel">
                  <SuperAdminModuleControlMatrix accentColor={accentColor} />
                </div>
              )}

              {/* ==============================================================
                  SUPERADMIN SUB-TAB: RECHARTS BUSINESS INSIGHTS DASHBOARD
                 ============================================================== */}
              {superadminTab === 'insights' && (
                <BusinessInsightsDashboard />
              )}

              {/* TAB A: EXECUTIVE OVERVIEW */}
              {superadminTab === 'executive' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl">
                      <span className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Platform GMV</span>
                      <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums mt-1">
                        {formatPrice(totalGMV)}
                      </div>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono mt-1 block">+28% this quarter</span>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl">
                      <span className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Agency Partners</span>
                      <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums mt-1">
                        {agenciesList.length}
                      </div>
                      <span className="text-[10px] text-neutral-500 font-mono mt-1 block">Active licenses</span>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl">
                      <span className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Total Acquisitions</span>
                      <div className="text-2xl font-bold font-mono text-neutral-950 dark:text-neutral-100 tabular-nums mt-1">
                        {orders.length + 14}
                      </div>
                      <span className="text-[10px] text-neutral-500 font-mono mt-1 block">Across 4 industries</span>
                    </div>
                    <div className="p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl">
                      <span className="text-[11px] font-mono uppercase text-neutral-600 dark:text-neutral-400">Audit Invariants</span>
                      <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400 tabular-nums mt-1">
                        100% Passed
                      </div>
                      <span className="text-[10px] text-neutral-500 font-mono mt-1 block">ABAC rules verified</span>
                    </div>
                  </div>
                </div>
              )}

              {/* SUPERADMIN SUB-TAB: CRM & KANBAN SALES PIPELINE */}
              {superadminTab === 'crm' && (
                <CrmPipelineManager
                  customers={localCustomers}
                  onUpdateCustomer={(updated) => {
                    setLocalCustomers((prev) => {
                      const exists = prev.some((c) => c.id === updated.id);
                      if (exists) {
                        return prev.map((c) => (c.id === updated.id ? updated : c));
                      }
                      return [updated, ...prev];
                    });
                    if (onUpdateCustomerProfile) {
                      onUpdateCustomerProfile(updated);
                    }
                  }}
                  onUpdateCustomerStage={(customerId, newStage) => {
                    onUpdateCustomerStage(customerId, newStage);
                    setLocalCustomers((prev) =>
                      prev.map((c) => (c.id === customerId ? { ...c, stage: newStage } : c))
                    );
                  }}
                  onAddTimelineEvent={(customerId, event) => {
                    onAddCustomerTimelineEvent(customerId, event);
                    setLocalCustomers((prev) =>
                      prev.map((c) =>
                        c.id === customerId ? { ...c, timeline: [event, ...c.timeline] } : c
                      )
                    );
                  }}
                  accentColor={accentColor}
                  leads={leads}
                />
              )}

              {/* TAB B: OMNICHANNEL MARKETING & OPERATIONS HUB */}
              {/* SUPERADMIN SUB-TAB: MARKETING AUTOMATION SUITE (CAMPAIGN SCHEDULER & VISUAL CALENDAR) */}
              {superadminTab === 'marketing' && (
                <MarketingAutomationSuite
                  campaigns={campaignsList}
                  onAddCampaign={(cmp) => setCampaignsList([cmp, ...campaignsList])}
                  onUpdateCampaign={(cmp) =>
                    setCampaignsList((prev) => prev.map((c) => (c.id === cmp.id ? cmp : c)))
                  }
                  onDeleteCampaign={(id) =>
                    setCampaignsList((prev) => prev.filter((c) => c.id !== id))
                  }
                  dripRules={dripRulesList}
                  onUpdateDripRule={(ruleId, active) => {
                    setDripRulesList((prev) =>
                      prev.map((r) => (r.id === ruleId ? { ...r, active } : r))
                    );
                  }}
                  vipCodes={vipCodesList}
                  onAddVipCode={(code) => setVipCodesList([code, ...vipCodesList])}
                  marketingConfig={marketingConfig}
                  onUpdateMarketingConfig={onUpdateMarketingConfig}
                  customers={localCustomers}
                  socialPosts={socialPostsList}
                  onAddSocialPost={(p) => setSocialPostsList([p, ...socialPostsList])}
                  onUpdateSocialPost={(p) =>
                    setSocialPostsList((prev) => prev.map((item) => (item.id === p.id ? p : item)))
                  }
                  onDeleteSocialPost={(id) =>
                    setSocialPostsList((prev) => prev.filter((item) => item.id !== id))
                  }
                />
              )}

              {/* SUPERADMIN SUB-TAB: OMNICHANNEL SOCIAL MEDIA STUDIO */}
              {superadminTab === 'social' && (
                <SocialMediaManager
                  posts={socialPostsList}
                  onAddPost={(p) => setSocialPostsList([p, ...socialPostsList])}
                  accentColor={accentColor}
                />
              )}

              {/* ==============================================================
                  SUPERADMIN SUB-TAB: WHATSAPP BUSINESS API & TEMPLATES
                 ============================================================== */}
              {superadminTab === 'whatsapp' && (
                <div className="space-y-6">
                  {/* WhatsApp Business API Header & Credentials Form */}
                  <form onSubmit={handleSaveWhatsAppSettings} className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
                      <div>
                        <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                          <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span>WhatsApp Business Cloud API Configuration</span>
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                          Configure live Meta Graph API credentials, webhook verification, and automated client notifications.
                        </p>
                      </div>
                      <button
                        type="submit"
                        className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-bold text-xs rounded cursor-pointer transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save WhatsApp Settings</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div>
                        <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                          Business Phone Number (E.164)
                        </label>
                        <input
                          type="text"
                          value={waPhone}
                          onChange={(e) => setWaPhone(e.target.value)}
                          placeholder="+91 98200 44000"
                          className="w-full p-2.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-emerald-500"
                        />
                        <span className="text-[10px] text-neutral-500 mt-1 block">Registered on Meta WhatsApp Cloud</span>
                      </div>

                      <div>
                        <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                          Meta Graph Cloud API Token
                        </label>
                        <input
                          type="password"
                          value={waKey}
                          onChange={(e) => setWaKey(e.target.value)}
                          placeholder="EAAG... (WhatsApp Cloud Bearer)"
                          className="w-full p-2.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-emerald-500"
                        />
                        <span className="text-[10px] text-neutral-500 mt-1 block">System User Permanent Token</span>
                      </div>

                      <div>
                        <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                          Webhook Verification Secret
                        </label>
                        <input
                          type="text"
                          value={waSecret}
                          onChange={(e) => setWaSecret(e.target.value)}
                          placeholder="whsec_wa_succezo_webhook"
                          className="w-full p-2.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-emerald-500"
                        />
                        <span className="text-[10px] text-neutral-500 mt-1 block">Callback endpoint secret</span>
                      </div>
                    </div>

                    <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded-lg flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
                        <CheckCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Automated Dispatch on New Acquisition Mandate</span>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={waAutoDispatch}
                          onChange={(e) => setWaAutoDispatch(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-neutral-300 dark:bg-neutral-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                      </label>
                    </div>
                  </form>

                  {/* WhatsApp Interactive Message Template Manager */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Template List & Editor */}
                    <div className="lg:col-span-7 p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                        <div>
                          <h4 className="text-xs font-mono uppercase text-emerald-700 dark:text-emerald-400 tracking-wider">
                            Interactive Template Studio
                          </h4>
                          <span className="text-xs text-neutral-800 dark:text-neutral-300 font-bold block mt-0.5">
                            HSM Pre-approved Transactional & Concierge Templates
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const newT: WhatsAppTemplate = {
                              id: `tpl_${Date.now()}`,
                              title: 'VIP Private Salon Invitation',
                              name: 'VIP Private Salon Invitation',
                              trigger: 'salon_pass',
                              category: 'MARKETING',
                              content: 'Namaste {client_name}, we have reserved private salon viewing for mandate {order_number}. Our master watchmaker awaits your presence in Mumbai.',
                              body: 'Namaste {client_name}, we have reserved private salon viewing for mandate {order_number}. Our master watchmaker awaits your presence in Mumbai.',
                              variables: ['client_name', 'order_number'],
                            };
                            setWaTemplatesList([...waTemplatesList, newT]);
                            setCertNotice('New custom WhatsApp template added to studio.');
                          }}
                          className="flex items-center gap-1 px-3 py-1 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 rounded text-xs font-medium cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Template</span>
                        </button>
                      </div>

                      <div className="space-y-3">
                        {waTemplatesList.map((tpl, idx) => (
                          <div
                            key={tpl.id}
                            className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3 text-xs"
                          >
                            <div className="flex justify-between items-center">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-neutral-900 dark:text-neutral-200">{tpl.title || tpl.name}</span>
                                <span className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/40">
                                  {tpl.category || tpl.trigger || 'TRANSACTIONAL'}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono text-neutral-500">ID: {tpl.id}</span>
                                {waTemplatesList.length > 1 && (
                                  <button
                                    onClick={() => setWaTemplatesList(waTemplatesList.filter((t) => t.id !== tpl.id))}
                                    className="text-neutral-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                    title="Delete template"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Template Textarea */}
                            <div>
                              <label className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block mb-1">Message Body</label>
                              <textarea
                                rows={3}
                                value={tpl.content || tpl.body || ''}
                                onChange={(e) => {
                                  const updated = [...waTemplatesList];
                                  updated[idx] = {
                                    ...tpl,
                                    content: e.target.value,
                                    body: e.target.value,
                                  };
                                  setWaTemplatesList(updated);
                                }}
                                className="w-full p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-xs focus:outline-none focus:border-emerald-500"
                              />
                            </div>

                            {/* Variables Insertion Helper */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span className="text-[10px] font-mono text-neutral-500 mr-1">Insert Tags:</span>
                              {['{client_name}', '{order_number}', '{carrier}', '{tracking_code}', '{amount}'].map(
                                (tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() => {
                                      const updated = [...waTemplatesList];
                                      const newText = (tpl.content || tpl.body || '') + ' ' + tag;
                                      updated[idx] = {
                                        ...tpl,
                                        content: newText,
                                        body: newText,
                                      };
                                      setWaTemplatesList(updated);
                                    }}
                                    className="text-[10px] font-mono bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 px-2 py-0.5 rounded cursor-pointer transition-colors"
                                  >
                                    {tag}
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Live Mobile Client Preview */}
                    <div className="lg:col-span-5 p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col justify-between space-y-4">
                      <div>
                        <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800 text-xs">
                          <span className="font-mono uppercase text-neutral-600 dark:text-neutral-400 text-[11px]">
                            Live WhatsApp UI Preview
                          </span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-mono text-[10px] flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                            Official Meta Partner
                          </span>
                        </div>

                        {/* Phone Frame */}
                        <div className="mt-4 p-4 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-2xl shadow-xl max-w-sm mx-auto space-y-3">
                          {/* Chat Header */}
                          <div className="flex items-center gap-2.5 pb-2 border-b border-neutral-200 dark:border-neutral-800">
                            <div className="w-8 h-8 rounded-full bg-amber-400 text-neutral-950 font-bold flex items-center justify-center text-xs">
                              M
                            </div>
                            <div className="flex-1">
                              <div className="text-xs font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-1">
                                <span>Succezo Business Assistant</span>
                                <CheckCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              </div>
                              <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono">WhatsApp Cloud Preview</div>
                            </div>
                          </div>

                          {/* Message Bubble Preview */}
                          <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 p-3 rounded-xl space-y-2 text-xs text-neutral-800 dark:text-neutral-200">
                            <p className="leading-relaxed">
                              {(waTemplatesList[0]?.content || waTemplatesList[0]?.body || '')
                                .replace('{client_name}', 'Priya Nair')
                                .replace('{order_number}', 'ORD-7A92E')
                                .replace('{carrier}', 'Blue Dart Express')
                                .replace('{tracking_code}', 'BLD-BLR-48201')
                                .replace('{amount}', '₹45,000')}
                            </p>
                            <div className="flex justify-between items-center pt-1 text-[9px] font-mono text-emerald-700 dark:text-emerald-400/80">
                              <span>Succezo Dispatcher</span>
                              <span className="flex items-center gap-1">
                                10:14 AM <CheckCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              </span>
                            </div>
                          </div>

                          {/* Action Button */}
                          <div className="p-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-center text-[11px] font-mono text-amber-700 dark:text-amber-400">
                            View Consignment & Tracking Slip
                          </div>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 text-center">
                        <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 block mb-2">
                          Direct WhatsApp API Webhook Route: <code>/api/marketing/dispatch</code>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setMarketingChannel('whatsapp');
                            setDispatchTitle('WhatsApp Template Dispatch');
                            setDispatchBody(waTemplatesList[0]?.content || waTemplatesList[0]?.body || 'Order verified');
                            handleTriggerDispatch();
                          }}
                          className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-bold text-xs rounded cursor-pointer transition-colors"
                        >
                          Send Test WhatsApp Message via Server API
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ==============================================================
                  SUPERADMIN SUB-TAB: PAYMENT GATEWAYS CONFIGURATION
                 ============================================================== */}
              {superadminTab === 'payments' && (
                <div className="space-y-6">
                  <form onSubmit={handleSavePaymentSettings} className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl">
                      <div>
                        <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <span>Multi-Gateway Payment Infrastructure & Escrow Accounts</span>
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                          Manage live credentials for Stripe Elements, Swiss & Indian wire escrow accounts, and Web3 smart contract settlement.
                        </p>
                      </div>
                      <button
                        type="submit"
                        className="flex items-center gap-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded cursor-pointer transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save All Gateways</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                      {/* GATEWAY 1: STRIPE CARD & DIGITAL WALLETS */}
                      <div className="p-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                        <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-800">
                          <div className="flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                            <span className="font-bold text-neutral-900 dark:text-neutral-200">Stripe Live Gate</span>
                          </div>
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                              stripeTestMode
                                ? 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/40'
                                : 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/40'
                            }`}
                          >
                            {stripeTestMode ? 'Test Mode' : 'Production Live'}
                          </span>
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-neutral-600 dark:text-neutral-400">Gateway Status</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={stripeEnabled}
                                onChange={(e) => setStripeEnabled(e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 rounded-full peer peer-checked:bg-amber-400 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-neutral-950 after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                            </label>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="text-neutral-600 dark:text-neutral-400">Environment</span>
                            <select
                              value={stripeTestMode ? 'test' : 'live'}
                              onChange={(e) => setStripeTestMode(e.target.value === 'test')}
                              className="p-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none"
                            >
                              <option value="live">Live Production</option>
                              <option value="test">Sandbox Test</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">Publishable Key</label>
                            <input
                              type="text"
                              value={stripeKey}
                              onChange={(e) => setStripeKey(e.target.value)}
                              placeholder="pk_live_..."
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                            />
                          </div>

                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">Restricted Secret Key</label>
                            <input
                              type="password"
                              value={stripeSecret}
                              onChange={(e) => setStripeSecret(e.target.value)}
                              placeholder="sk_live_..."
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                            />
                          </div>

                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">Base Settlement Currency</label>
                            <select
                              value={stripeCurrency}
                              onChange={(e) => setStripeCurrency(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none"
                            >
                              <option value="USD">USD ($ - United States Dollar)</option>
                              <option value="EUR">EUR (€ - Eurozone Euro)</option>
                              <option value="CHF">CHF (₣ - Swiss Franc)</option>
                              <option value="INR">INR (₹ - Indian Rupee)</option>
                              <option value="GBP">GBP (£ - British Pound)</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {/* GATEWAY 2: SWISS & HDFC WIRE ESCROW */}
                      <div className="p-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                        <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-800">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                            <span className="font-bold text-neutral-900 dark:text-neutral-200">Wire & Institutional Escrow</span>
                          </div>
                          <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/40">
                            Dual Attestation
                          </span>
                        </div>

                        <div className="space-y-3">
                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">Trustee Banks</label>
                            <input
                              type="text"
                              value={wireBankName}
                              onChange={(e) => setWireBankName(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                            />
                          </div>

                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">International IBAN</label>
                            <input
                              type="text"
                              value={wireIban}
                              onChange={(e) => setWireIban(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                            />
                          </div>

                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">SWIFT / BIC Code</label>
                            <input
                              type="text"
                              value={wireSwift}
                              onChange={(e) => setWireSwift(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                            />
                          </div>

                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">Escrow Custodian Entity</label>
                            <input
                              type="text"
                              value={wireEscrow}
                              onChange={(e) => setWireEscrow(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                            />
                          </div>

                          <div className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">
                            Wire transfers require dual sign-off from Client Concierge & Staff before release.
                          </div>
                        </div>
                      </div>

                      {/* GATEWAY 3: WEB3 CRYPTO ESCROW */}
                      <div className="p-5 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                        <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-800">
                          <div className="flex items-center gap-2">
                            <QrCode className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                            <span className="font-bold text-neutral-900 dark:text-neutral-200">Web3 Crypto Escrow</span>
                          </div>
                          <span className="text-[10px] font-mono text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded border border-purple-300 dark:border-purple-800/40">
                            Multi-Sig 2/3
                          </span>
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-neutral-600 dark:text-neutral-400">Crypto Settlement</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cryptoEnabled}
                                onChange={(e) => setCryptoEnabled(e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 rounded-full peer peer-checked:bg-purple-500 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-neutral-950 after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                            </label>
                          </div>

                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">Escrow Smart Contract / Vault Address</label>
                            <input
                              type="text"
                              value={cryptoWallet}
                              onChange={(e) => setCryptoWallet(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none focus:border-purple-500"
                            />
                          </div>

                          <div>
                            <label className="text-neutral-600 dark:text-neutral-400 text-[11px] block mb-1">Settlement Blockchain Network</label>
                            <select
                              value={cryptoNetwork}
                              onChange={(e) => setCryptoNetwork(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px] focus:outline-none"
                            >
                              <option value="Ethereum (ERC-20)">Ethereum Mainnet (USDC, USDT, ETH)</option>
                              <option value="Arbitrum One">Arbitrum One Layer 2</option>
                              <option value="Polygon POS">Polygon POS</option>
                            </select>
                          </div>

                          <div className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">
                            Auto-verification checks 12 block confirmations prior to initiating courier dispatch.
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SECTION: INDIAN PAYMENT GATEWAYS HUB (RAZORPAY, CASHFREE, PAYU, AND DYNAMIC UPI QR) */}
                    <div className="pt-6 border-t border-neutral-200 dark:border-neutral-800 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span>Indian Payment Gateways & Dynamic UPI QR Hub</span>
                          </h4>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                            Manage live credentials for Razorpay, Cashfree, PayU India, and direct instant scan-to-pay UPI QR codes.
                          </p>
                        </div>
                        <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/40">
                          Multi-Gateway UPI 2.0
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                        {/* 1. RAZORPAY */}
                        <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                          <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-800">
                            <span className="font-bold text-neutral-900 dark:text-neutral-200">Razorpay India</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={razorpayEnabled}
                                onChange={(e) => setRazorpayEnabled(e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 rounded-full peer peer-checked:bg-blue-500 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-neutral-950 after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                            </label>
                          </div>
                          <div>
                            <label className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block mb-1">Key ID</label>
                            <input
                              type="text"
                              value={razorpayKey}
                              onChange={(e) => setRazorpayKey(e.target.value)}
                              className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block mb-1">Key Secret</label>
                            <input
                              type="password"
                              value={razorpaySecret}
                              onChange={(e) => setRazorpaySecret(e.target.value)}
                              className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
                            />
                          </div>
                          <div className="text-[10px] text-neutral-500 font-mono">
                            Supports UPI Intent, RuPay & NetBanking
                          </div>
                        </div>

                        {/* 2. CASHFREE */}
                        <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                          <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-800">
                            <span className="font-bold text-neutral-900 dark:text-neutral-200">Cashfree Payments</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cashfreeEnabled}
                                onChange={(e) => setCashfreeEnabled(e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 rounded-full peer peer-checked:bg-emerald-500 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-neutral-950 after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                            </label>
                          </div>
                          <div>
                            <label className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block mb-1">App ID</label>
                            <input
                              type="text"
                              value={cashfreeAppId}
                              onChange={(e) => setCashfreeAppId(e.target.value)}
                              className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
                            />
                          </div>
                          <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono pt-2">
                            Zero-Drop Checkout & Subscriptions
                          </div>
                        </div>

                        {/* 3. PAYU INDIA */}
                        <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                          <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-800">
                            <span className="font-bold text-neutral-900 dark:text-neutral-200">PayU India</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={payuEnabled}
                                onChange={(e) => setPayuEnabled(e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 rounded-full peer peer-checked:bg-purple-500 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-neutral-950 after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                            </label>
                          </div>
                          <div>
                            <label className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block mb-1">Merchant Key</label>
                            <input
                              type="text"
                              value={payuKey}
                              onChange={(e) => setPayuKey(e.target.value)}
                              className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
                            />
                          </div>
                          <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono pt-2">
                            High-Ticket Enterprise Clearing
                          </div>
                        </div>

                        {/* 4. INSTANT DYNAMIC UPI QR */}
                        <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                          <div className="flex justify-between items-center pb-2 border-b border-neutral-200 dark:border-neutral-800">
                            <span className="font-bold text-neutral-900 dark:text-neutral-200">Dynamic UPI QR</span>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={upiEnabled}
                                onChange={(e) => setUpiEnabled(e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 rounded-full peer peer-checked:bg-amber-400 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white dark:after:bg-neutral-950 after:rounded-full after:h-3 after:w-3 after:transition-all"></div>
                            </label>
                          </div>
                          <div>
                            <label className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 block mb-1">Merchant VPA</label>
                            <input
                              type="text"
                              value={upiVpa}
                              onChange={(e) => setUpiVpa(e.target.value)}
                              className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
                            />
                          </div>
                          <div className="text-[10px] text-neutral-500 font-mono">
                            Scan with GPay, PhonePe, Paytm or BHIM
                          </div>
                        </div>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {/* ==============================================================
                  SUPERADMIN SUB-TAB: INDIAN MULTI-CARRIER LOGISTICS HUB
                 ============================================================== */}
              {superadminTab === 'logistics' && (
                <div className="space-y-6">
                  {/* Logistics Hub Origin Header & Form */}
                  <form onSubmit={handleSaveLogisticsSettings} className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
                      <div>
                        <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                          <Truck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          <span>Indian Multi-Carrier Logistics Hub & Warehouse Console</span>
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                          Manage Blue Dart, Delhivery, Shiprocket, DTDC, and Dedicated Priority Escort courier tariffs, dispatch origin, and GST compliance.
                        </p>
                      </div>
                      <button
                        type="submit"
                        className="flex items-center gap-1.5 px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white dark:text-neutral-950 font-bold text-xs rounded cursor-pointer transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Carrier Configuration</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div>
                        <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                          Hub Origin Pincode (Mumbai)
                        </label>
                        <input
                          type="text"
                          value={originPincode}
                          onChange={(e) => setOriginPincode(e.target.value)}
                          placeholder="400051"
                          className="w-full p-2.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-blue-500"
                        />
                        <span className="text-[10px] text-neutral-500 mt-1 block">Bandra Kurla Complex (BKC) Atrium</span>
                      </div>

                      <div>
                        <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                          Consignment GSTIN Identification
                        </label>
                        <input
                          type="text"
                          value={originGstin}
                          onChange={(e) => setOriginGstin(e.target.value)}
                          placeholder="27AABCU9603R1ZM"
                          className="w-full p-2.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-blue-500"
                        />
                        <span className="text-[10px] text-neutral-500 mt-1 block">Maharashtra State High-Value Manifest</span>
                      </div>

                      <div>
                        <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                          Default Primary Domestic Carrier
                        </label>
                        <select
                          value={defaultCarrierChoice}
                          onChange={(e) => setDefaultCarrierChoice(e.target.value as IndianCarrierId)}
                          className="w-full p-2.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-blue-500"
                        >
                          <option value="bluedart">Blue Dart Apex Express</option>
                          <option value="delhivery">Delhivery Surface & Express</option>
                          <option value="shiprocket">Shiprocket Omni Hub</option>
                          <option value="dtdc">DTDC Air Priority</option>
                          <option value="brinks_india">Dedicated Priority Insured Escort</option>
                        </select>
                        <span className="text-[10px] text-neutral-500 mt-1 block">Auto-assigned for standard checkout</span>
                      </div>
                    </div>
                  </form>

                  {/* Multi-Carrier Matrix Table */}
                  <div className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                      <div>
                        <h4 className="text-xs font-mono uppercase text-blue-700 dark:text-blue-400 tracking-wider">
                          Carrier Fleet & Tariff Schedule
                        </h4>
                        <span className="text-xs text-neutral-800 dark:text-neutral-300 font-bold block mt-0.5">
                          Active Indian logistics partners, base freight rates, and transit assurances
                        </span>
                      </div>
                      <DataPortabilityBar
                        label="Carriers"
                        count={carriersMatrix.length}
                        onImport={(rows, format) => {
                          const updated = [...carriersMatrix];
                          let count = 0;
                          rows.forEach((r) => {
                            const id = pickString(r, ['id', 'ID'], '') as IndianCarrierId;
                            const name = pickString(r, ['name', 'Carrier Partner'], '');
                            if (!id && !name) return;
                            const existingIdx = updated.findIndex((c) => c.id === id || c.name === name);
                            const entry: IndianCarrierInfo = {
                              id: (id || `custom_${Date.now().toString(36)}`) as IndianCarrierId,
                              name: name || id,
                              code: pickString(r, ['code', 'Code'], (id || name || 'CAR').slice(0, 6).toUpperCase()),
                              enabled: pickBoolean(r, ['enabled', 'Enabled'], true),
                              serviceType: pickString(r, ['serviceType', 'Service Level'], 'Express Priority Courier'),
                              estimatedDays: pickString(r, ['estimatedDays', 'Transit Window'], '2-3 Days'),
                              baseRateINR: pickNumber(r, ['baseRateINR', 'Base Tariff (INR)'], 500),
                              perKgRateINR: pickNumber(r, ['perKgRateINR', 'Per Kg Rate (INR)'], 120),
                              trackingPrefix: pickString(r, ['trackingPrefix', 'Tracking Prefix'], 'SEST'),
                              apiStatus: pickString(r, ['apiStatus'], 'active') === 'standby' ? 'standby' : 'active',
                            };
                            if (existingIdx >= 0) {
                              updated[existingIdx] = { ...updated[existingIdx], ...entry };
                            } else {
                              updated.push(entry);
                            }
                            count += 1;
                          });
                          setCarriersMatrix(updated);
                          setCertNotice(`Imported/updated ${count} logistics carrier(s) from ${format.toUpperCase()}.`);
                        }}
                        onExportCsv={() => {
                          exportToCsv('succezo-carriers', carriersMatrix, [
                            { key: 'id', header: 'ID' },
                            { key: 'name', header: 'Carrier Partner' },
                            { key: 'serviceType', header: 'Service Level' },
                            { key: 'estimatedDays', header: 'Transit Window' },
                            { key: 'baseRateINR', header: 'Base Tariff (INR)' },
                            { key: 'perKgRateINR', header: 'Per Kg Rate (INR)' },
                            { key: 'enabled', header: 'Enabled' },
                          ]);
                          setCertNotice(`Exported ${carriersMatrix.length} carrier tariff(s) to CSV.`);
                        }}
                        onExportJson={() => {
                          exportToJson('succezo-carriers', carriersMatrix);
                          setCertNotice(`Exported ${carriersMatrix.length} carrier tariff(s) to JSON.`);
                        }}
                      />
                    </div>

                    <BulkActionBar
                      selectedCount={selectedCarrierIds.length}
                      totalCount={carriersMatrix.length}
                      onClear={() => setSelectedCarrierIds([])}
                      actions={[
                        {
                          label: 'Enable Selected',
                          tone: 'primary',
                          onClick: () => {
                            const idSet = new Set(selectedCarrierIds);
                            setCarriersMatrix((prev) =>
                              prev.map((c) => (idSet.has(c.id) ? { ...c, enabled: true } : c))
                            );
                            setSelectedCarrierIds([]);
                          },
                        },
                        {
                          label: 'Disable Selected',
                          onClick: () => {
                            const idSet = new Set(selectedCarrierIds);
                            setCarriersMatrix((prev) =>
                              prev.map((c) => (idSet.has(c.id) ? { ...c, enabled: false } : c))
                            );
                            setSelectedCarrierIds([]);
                          },
                        },
                        {
                          label: 'Export Selected CSV',
                          onClick: () => {
                            const sel = carriersMatrix.filter((c) => selectedCarrierIds.includes(c.id));
                            exportToCsv('succezo-carriers-selected', sel, [
                              { key: 'id', header: 'ID' },
                              { key: 'name', header: 'Carrier Partner' },
                              { key: 'serviceType', header: 'Service Level' },
                              { key: 'baseRateINR', header: 'Base Tariff (INR)' },
                              { key: 'enabled', header: 'Enabled' },
                            ]);
                          },
                        },
                      ]}
                    />

                    <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden bg-white dark:bg-neutral-950">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 font-mono uppercase text-[10px]">
                          <tr>
                            <th className="p-3 w-8">
                              <input
                                type="checkbox"
                                checked={carriersMatrix.length > 0 && selectedCarrierIds.length === carriersMatrix.length}
                                onChange={() =>
                                  setSelectedCarrierIds((prev) =>
                                    prev.length === carriersMatrix.length ? [] : carriersMatrix.map((c) => c.id)
                                  )
                                }
                                aria-label="Select all carriers"
                                className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                              />
                            </th>
                            <th className="p-3">Carrier Partner</th>
                            <th className="p-3">Service Level</th>
                            <th className="p-3">Transit Window</th>
                            <th className="p-3">Base Tariff (₹)</th>
                            <th className="p-3">Per Kg Rate (₹)</th>
                            <th className="p-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                          {carriersMatrix.map((carrier, idx) => (
                            <tr key={carrier.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                              <td className="p-3">
                                <input
                                  type="checkbox"
                                  checked={selectedCarrierIds.includes(carrier.id)}
                                  onChange={() =>
                                    setSelectedCarrierIds((prev) =>
                                      prev.includes(carrier.id)
                                        ? prev.filter((x) => x !== carrier.id)
                                        : [...prev, carrier.id]
                                    )
                                  }
                                  aria-label={`Select carrier ${carrier.name}`}
                                  className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                                />
                              </td>
                              <td className="p-3 font-semibold text-neutral-900 dark:text-neutral-200">
                                <div>{carrier.name}</div>
                                <div className="text-[10px] font-mono text-neutral-500">ID: {carrier.id}</div>
                              </td>
                              <td className="p-3 text-neutral-700 dark:text-neutral-300">{carrier.serviceType}</td>
                              <td className="p-3 font-mono text-neutral-600 dark:text-neutral-400">{carrier.estimatedDays}</td>
                              <td className="p-3 font-mono text-amber-700 dark:text-amber-400 font-bold tabular-nums">
                                ₹{carrier.baseRateINR.toLocaleString()}
                              </td>
                              <td className="p-3 font-mono text-neutral-700 dark:text-neutral-300 tabular-nums">
                                ₹{carrier.perKgRateINR.toLocaleString()}
                              </td>
                              <td className="p-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...carriersMatrix];
                                    updated[idx] = { ...carrier, enabled: !carrier.enabled };
                                    setCarriersMatrix(updated);
                                  }}
                                  className={`text-[10px] font-mono px-2 py-0.5 rounded border cursor-pointer ${
                                    carrier.enabled
                                      ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800/40'
                                      : 'text-neutral-500 bg-neutral-100 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-800'
                                  }`}
                                >
                                  {carrier.enabled ? 'Enabled' : 'Disabled'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Real-Time Indian Pincode Rate Calculator & AWB Generator */}
                  <div className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                      <div>
                        <h4 className="text-xs font-mono uppercase text-amber-700 dark:text-amber-400 tracking-wider">
                          Live Indian Pincode Rate Engine & AWB Generator
                        </h4>
                        <span className="text-xs text-neutral-800 dark:text-neutral-300 font-bold block mt-0.5">
                          Calculate real-time transit freight and instant dispatch slips across 19,000+ Indian pincodes
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                        Endpoint: <code>POST /api/logistics/calculate-rate</code>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div>
                        <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                          Destination Indian Pincode
                        </label>
                        <input
                          type="text"
                          value={calculatorPincode}
                          onChange={(e) => setCalculatorPincode(e.target.value)}
                          placeholder="e.g. 110001 (Delhi) or 560001 (BLR)"
                          className="w-full p-2.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div>
                        <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                          Consignment Weight (Kg)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          value={calculatorWeight}
                          onChange={(e) => setCalculatorWeight(Number(e.target.value))}
                          className="w-full p-2.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={handleCalculatePincodeRates}
                          disabled={isCalculatingRates}
                          className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                        >
                          {isCalculatingRates ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Activity className="w-3.5 h-3.5" />
                          )}
                          <span>Calculate Carrier Rates</span>
                        </button>
                      </div>
                    </div>

                    {/* Calculated Rates Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
                      {calculatedRates.map((r, i) => (
                        <div
                          key={i}
                          className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 text-xs flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex justify-between items-start">
                              <span className="font-bold text-neutral-950 dark:text-neutral-100">{r.name}</span>
                              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/40">
                                {r.transitDays}
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">{r.service}</p>
                          </div>

                          <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                            <div className="flex justify-between items-center font-mono">
                              <span className="text-neutral-500">Calculated Freight:</span>
                              <span className="text-amber-700 dark:text-amber-400 font-bold text-sm">₹{r.totalINR.toLocaleString()}</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                  const sampleOrder = orders[0] || {
                                  id: 'sample-ord',
                                  orderNumber: `ORD-IN-${Math.floor(10000 + Math.random() * 90000)}`,
                                  clientName: 'Ananya Deshmukh',
                                  clientEmail: 'billing@succezo.example',
                                  items: [
                                    {
                                      productId: 'SKU-SAAS-001',
                                      title: 'Succezo Business OS Annual License',
                                      quantity: 1,
                                      price: 45000,
                                      formattedPrice: formatPrice(45000),
                                    },
                                  ],
                                  total: 45000,
                                  formattedTotal: formatPrice(45000),
                                  status: 'processing',
                                  paymentMethod: 'upi',
                                  shippingAddress: `Bengaluru Business Hub, Pincode ${calculatorPincode}`,
                                  shippingPincode: calculatorPincode,
                                  carrier: r.name,
                                  createdAt: 'Today',
                                };
                                handleOpenDispatchSlip(sampleOrder, r.carrierId);
                              }}
                              className="w-full py-1.5 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded text-[11px] font-semibold cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                            >
                              <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              <span>View Dispatch Slip & AWB</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ==============================================================
                  SUPERADMIN SUB-TAB: WORKSPACE & SOCIAL INTEGRATION
                 ============================================================== */}
              {superadminTab === 'workspace' && (
                <WorkspaceSocialManager
                  config={marketingConfig.workspace}
                  onUpdateConfig={(w) =>
                    onUpdateMarketingConfig({
                      ...marketingConfig,
                      workspace: w,
                    })
                  }
                />
              )}

              {superadminTab === 'agencies' && (
                <div className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">Agency Partner Ecosystem</h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        Manage white-label design studios, revenue sharing, and sub-tenant portals.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <DataPortabilityBar
                        label="Agencies"
                        count={agenciesList.length}
                        onImport={(rows, format) => {
                          const imported = rows
                            .map((r, idx) => {
                              const name = pickString(r, ['name', 'Agency Name', 'studio'], '');
                              if (!name) return null;
                              return {
                                id: pickString(r, ['id', 'ID'], `ag-imp-${Date.now().toString(36)}-${idx}`),
                                name,
                                clients: pickNumber(r, ['clients', 'Sub-Clients'], 0),
                                gmv: pickString(r, ['gmv', 'Generated GMV'], '$0'),
                                commission: pickString(r, ['commission', 'Attributed Commission (15%)'], '$0'),
                              };
                            })
                            .filter((x): x is typeof agenciesList[number] => Boolean(x));
                          if (imported.length === 0) return;
                          setAgenciesList((prev) => [...imported, ...prev]);
                          setCertNotice(`Imported ${imported.length} partner agency record(s) from ${format.toUpperCase()}.`);
                        }}
                        onExportCsv={() => {
                          exportToCsv('succezo-partner-agencies', agenciesList, [
                            { key: 'id', header: 'ID' },
                            { key: 'name', header: 'Agency Name' },
                            { key: 'clients', header: 'Sub-Clients' },
                            { key: 'gmv', header: 'Generated GMV' },
                            { key: 'commission', header: 'Attributed Commission (15%)' },
                          ]);
                          setCertNotice(`Exported ${agenciesList.length} partner agency record(s) to CSV.`);
                        }}
                        onExportJson={() => {
                          exportToJson('succezo-partner-agencies', agenciesList);
                          setCertNotice(`Exported ${agenciesList.length} partner agency record(s) to JSON.`);
                        }}
                      />

                      <form onSubmit={handleAddAgency} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newAgencyName}
                          onChange={(e) => setNewAgencyName(e.target.value)}
                          placeholder="Add partner agency..."
                          className="px-3 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-md text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-amber-500"
                        />
                        <button
                          type="submit"
                          className="flex items-center gap-1 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold text-xs rounded-md cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Register</span>
                        </button>
                      </form>
                    </div>
                  </div>

                  <BulkActionBar
                    selectedCount={selectedAgencyIds.length}
                    totalCount={agenciesList.length}
                    onClear={() => setSelectedAgencyIds([])}
                    actions={[
                      {
                        label: 'Export Selected CSV',
                        onClick: () => {
                          const sel = agenciesList.filter((a) => selectedAgencyIds.includes(a.id));
                          exportToCsv('succezo-agencies-selected', sel, [
                            { key: 'name', header: 'Agency Name' },
                            { key: 'clients', header: 'Sub-Clients' },
                            { key: 'gmv', header: 'Generated GMV' },
                            { key: 'commission', header: 'Attributed Commission (15%)' },
                          ]);
                        },
                      },
                      {
                        label: 'Export Selected JSON',
                        onClick: () => {
                          const sel = agenciesList.filter((a) => selectedAgencyIds.includes(a.id));
                          exportToJson('succezo-agencies-selected', sel);
                        },
                      },
                      {
                        label: 'Remove Selected',
                        tone: 'danger',
                        onClick: () => {
                          const idSet = new Set(selectedAgencyIds);
                          setAgenciesList((prev) => prev.filter((a) => !idSet.has(a.id)));
                          setCertNotice(`Removed ${selectedAgencyIds.length} partner agency record(s).`);
                          setSelectedAgencyIds([]);
                        },
                      },
                    ]}
                  />

                  <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden bg-white dark:bg-neutral-950">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 font-mono uppercase text-[10px]">
                        <tr>
                          <th className="p-3 w-8">
                            <input
                              type="checkbox"
                              checked={agenciesList.length > 0 && selectedAgencyIds.length === agenciesList.length}
                              onChange={() =>
                                setSelectedAgencyIds((prev) =>
                                  prev.length === agenciesList.length ? [] : agenciesList.map((a) => a.id)
                                )
                              }
                              aria-label="Select all agencies"
                              className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                            />
                          </th>
                          <th className="p-3">Agency Name</th>
                          <th className="p-3">Sub-Clients</th>
                          <th className="p-3">Generated GMV</th>
                          <th className="p-3">Attributed Commission (15%)</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800/80">
                        {agenciesList.map((ag) => (
                          <tr key={ag.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50">
                            <td className="p-3">
                              <input
                                type="checkbox"
                                checked={selectedAgencyIds.includes(ag.id)}
                                onChange={() =>
                                  setSelectedAgencyIds((prev) =>
                                    prev.includes(ag.id) ? prev.filter((x) => x !== ag.id) : [...prev, ag.id]
                                  )
                                }
                                aria-label={`Select agency ${ag.name}`}
                                className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                              />
                            </td>
                            <td className="p-3 font-semibold text-neutral-900 dark:text-neutral-200">{ag.name}</td>
                            <td className="p-3 font-mono text-neutral-600 dark:text-neutral-400">{ag.clients} clients</td>
                            <td className="p-3 font-mono text-neutral-700 dark:text-neutral-300 tabular-nums">{ag.gmv}</td>
                            <td className="p-3 font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">{ag.commission}</td>
                            <td className="p-3">
                              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-800/40">
                                Active Partner
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB D: SECURITY & AUDITS */}
              {superadminTab === 'audits' && (
                <div className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Immutable Security & Authorization Audit</span>
                  </h3>
                  <div className="space-y-2 text-xs font-mono">
                    <div className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-700 dark:text-neutral-400 flex items-center justify-between">
                      <span>[AUTH_AUDIT] Superadmin session confirmed via premksp13@gmail.com</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">VERIFIED</span>
                    </div>
                    <div className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-700 dark:text-neutral-400 flex items-center justify-between">
                      <span>[FIRESTORE_RULES] 5-Tier ABAC security rules deployed to peta-reef-rxq1s</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">ACTIVE</span>
                    </div>
                    <div className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-700 dark:text-neutral-400 flex items-center justify-between">
                      <span>[ESCROW_GATE] Hardware HSM attestation and dual-party signing online</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">NOMINAL</span>
                    </div>
                    <div className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-700 dark:text-neutral-400 flex items-center justify-between">
                      <span>[CLARITY_TAG] Tag ms-clarity-sest-99496 recording active sessions</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold">SYNCHRONIZED</span>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB E: APPOINTMENTS & BOOKINGS */}
              {superadminTab === 'appointments' && (
                <AppointmentsBookingsModule accentColor={accentColor} />
              )}

              {/* TAB F: HRMS & STATUTORY PAYROLL */}
              {superadminTab === 'hrms' && (
                <HrmsPayrollModule accentColor={accentColor} />
              )}

              {/* TAB G: PROJECTS & TASKS */}
              {superadminTab === 'tasks' && (
                <ProjectTaskTracker accentColor={accentColor} />
              )}

              {/* TAB H: CUSTOMER SUPPORT DESK */}
              {superadminTab === 'support' && (
                <CustomerSupportDesk accentColor={accentColor} knowledgeDocs={knowledgeDocs} />
              )}

              {/* TAB I: INTEGRATIONS HUB */}
              {superadminTab === 'integrations' && (
                <IntegrationHub accentColor={accentColor} />
              )}

              {/* TAB J: GROWTH STUDIO (GBP & REVIEW AI) */}
              {superadminTab === 'growth_studio' && (
                <GrowthStudio
                  accentColor={accentColor}
                  products={products}
                  customers={localCustomers}
                  onConvertLeadToCrm={handleConvertSocialLeadToCrm}
                />
              )}

              {/* TAB K: OMNICHANNEL SOCIAL SUITE */}
              {superadminTab === 'social_suite' && (
                <OmnichannelSocialSuite
                  accentColor={accentColor}
                  products={products}
                  onConvertLeadToCrm={handleConvertSocialLeadToCrm}
                />
              )}
            </div>
          )}

          {/* ==============================================================
              ROLE 5: AGENCY PARTNER WORKSPACE
             ============================================================== */}
          {activeRole === 'agency' && (
            <div className="space-y-6">
              <div className="p-6 bg-gradient-to-r from-purple-50 to-neutral-50 dark:from-purple-950/30 dark:to-neutral-900 border border-purple-300 dark:border-purple-900/40 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-xs font-mono uppercase text-purple-700 dark:text-purple-400 tracking-wider">
                    Agency Partner Portal
                  </span>
                  <h3 className="text-xl font-bold text-neutral-950 dark:text-neutral-100 mt-1">Atelier Partner Studio</h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                    White-label custom client deployments and revenue sharing analytics.
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-xs text-neutral-600 dark:text-neutral-400 block font-mono">Accrued Commission</span>
                  <span className="text-2xl font-bold font-mono text-purple-700 dark:text-purple-300">$138,000</span>
                </div>
              </div>

              {/* Sub-Client Deployments */}
              <div className="p-6 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100">Client Sites Under Agency Management</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {[
                    { client: 'Maison Kōhaku Tokyo', template: 'Creative Studio', gmv: '$310,000', status: 'Live' },
                    { client: 'Apex Quantitative Cloud', template: 'Enterprise SaaS', gmv: '$750,000', status: 'Live' },
                    { client: 'Villa Belvedere Como', template: 'Luxury Real Estate', gmv: '$420,000', status: 'Live' },
                  ].map((c, i) => (
                    <div key={i} className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-neutral-900 dark:text-neutral-200">{c.client}</span>
                        <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">{c.status}</span>
                      </div>
                      <div className="text-neutral-600 dark:text-neutral-400">Template: {c.template}</div>
                      <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex justify-between font-mono">
                        <span className="text-neutral-500">Volume:</span>
                        <span className="text-neutral-900 dark:text-neutral-200 font-bold">{c.gmv}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Luxury Diplomatic Consignment Packing Slip & AWB Modal */}
      <DispatchSlipModal
        isOpen={!!activeDispatchSlip}
        onClose={() => setActiveDispatchSlip(null)}
        data={activeDispatchSlip}
      />
    </div>
  );
};
