export type IndustryTemplateId =
  | 'saas'
  | 'realestate'
  | 'agency'
  | 'couture'
  | 'horology'
  | 'aviation'
  | 'fineart'
  | 'hospitality'
  | 'superyacht'
  | (string & {});


export type ModelType = 'chronometer' | 'pavilion' | 'monolith' | 'prism';

export type MaterialFinish = 'gold' | 'titanium' | 'onyx' | 'crystal';

export type LightingPreset = 'studio' | 'midnight' | 'champagne';

export type UserRole = 'superadmin' | 'admin' | 'agency' | 'staff' | 'client';

export interface UserRoleProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  agencyName?: string;
  assignedStaffId?: string;
  createdAt: string;
}

export interface BrandColorScheme {
  secondaryColor?: string;
  backgroundColor?: string;
  surfaceColor?: string;
  textColor?: string;
  mutedTextColor?: string;
  borderColor?: string;
  buttonTextColor?: string;
}

export interface HeaderNavLink {
  id: string;
  label: string;
  href: string;
}

export interface BrandSocialLinks {
  instagramHandle?: string;
  instagramUrl?: string;
  whatsappNumber?: string;
  whatsappLabel?: string;
  linkedinUrl?: string;
  linkedinLabel?: string;
  twitterHandle?: string;
  twitterUrl?: string;
  websiteUrl?: string;
}

export type SupportDraftTone =
  | 'empathetic'
  | 'professional'
  | 'technical'
  | 'concise'
  | 'formal';

export type DesignFontFamily =
  | 'plus-jakarta'
  | 'outfit'
  | 'bricolage'
  | 'manrope'
  | 'archivo'
  | 'playfair'
  | 'cormorant'
  | 'cinzel'
  | 'dm-sans'
  | 'mono';

export type HeadingLevelKey = 'h1' | 'h2' | 'h3' | 'h4' | 'h5';
export type FontColorPatternMode = 'solid_1' | 'solid_2' | 'solid_3' | 'gradient_1_2' | 'gradient_1_2_3';

export interface HeadingLevelStyle {
  fontFamily: DesignFontFamily;
  weight: 400 | 500 | 600 | 700 | 800;
  scale: number; // multiplier e.g. 0.85 to 1.35
  letterSpacing: 'tighter' | 'tight' | 'normal' | 'wide' | 'wider';
  colorMode: FontColorPatternMode;
}

export type ButtonStyleVariant = 'solid' | 'tactile_3d' | 'glass' | 'outline' | 'gradient';
export type ButtonHoverEffect = 'none' | 'lift' | 'spring_bounce' | 'pop_3d';
export type NavShellPlacement = 'top' | 'left' | 'right' | 'top_left' | 'top_right';
export type NavShellPattern = 'solid' | 'glass' | 'dots' | 'grid' | 'mesh';

export interface DesignSystemConfig {
  applyScope: 'whole_app' | 'landing_only';
  bodyFont: DesignFontFamily;
  headings: Record<HeadingLevelKey, HeadingLevelStyle>;
  fontColors: {
    color1: string;
    color2: string;
    color3: string;
    presetId: string;
  };
  button: {
    radiusPx: number;
    styleVariant: ButtonStyleVariant;
    hoverEffect: ButtonHoverEffect;
    bounceIntensity: number; // 0 to 2
  };
  navigation: {
    placement: NavShellPlacement;
    pattern: NavShellPattern;
    surfaceColor: string;
    accentHighlight: string;
    compactRail: boolean;
  };
  spatial3d: {
    enableTilt: boolean;
    tiltDepthDeg: number; // 2 to 10
    cardRadiusPx: number;
    cardElevation: 'flat' | 'soft_3d' | 'elevated_glass';
    density: 'compact' | 'balanced' | 'airy';
  };
}

export interface BrandingConfig {
  brandName: string;
  tagline: string;
  fontFamily: 'serif' | 'cormorant' | 'cinzel' | 'sans';
  bodyFontFamily?: 'dm-sans' | 'jakarta' | 'mono';
  accentColor: string;
  accentName: string;
  themeMode: 'dark' | 'light';
  logoUrl?: string;
  logoAssetId?: string;
  logoAlt?: string;
  logoHeightPx?: number;
  logoShape?: 'none' | 'rounded' | 'square' | 'circle';
  showBrandTextWithLogo?: boolean;
  faviconUrl?: string;
  cornerRadius?: 'sharp' | 'subtle' | 'rounded' | 'pill';
  colorScheme?: BrandColorScheme;
  headerNavLinks?: HeaderNavLink[];
  footerDescription?: string;
  footerLocations?: string;
  footerCopyright?: string;
  footerBadgeText?: string;
  socialLinks?: BrandSocialLinks;
  designSystem?: DesignSystemConfig;
}

export interface HeroConfig {
  eyebrow: string;
  headline: string;
  subheadline: string;
  primaryCtaText: string;
  primaryCtaAction: string;
  secondaryCtaText: string;
  heroImageUrl?: string;
  heroImageAssetId?: string;
  heroImageSrcSet?: string;
  heroImageFocalPoint?: { x: number; y: number };
  heroImageAlt?: string;
  heroImageCaption?: string;
  stats: {
    value: string;
    label: string;
    context: string;
  }[];
}

export interface CapabilityItem {
  id: string;
  number: string;
  title: string;
  description: string;
  outcome: string;
  span: 'single' | 'double';
  badgeCategory: string;
}

export interface CaseStudyItem {
  id: string;
  client: string;
  projectTitle: string;
  year: string;
  metric: string;
  metricLabel: string;
  summary: string;
  deliverable: string;
}

export interface PricingTierItem {
  id: string;
  name: string;
  tagline: string;
  price: string;
  billingPeriod: string;
  highlighted: boolean;
  features: string[];
  ctaText: string;
}

export interface TestimonialItem {
  id: string;
  quote: string;
  author: string;
  role: string;
  company: string;
  metricHighlight: string;
}

export interface SectionVisibility {
  id: string;
  name: string;
  enabled: boolean;
  customization?: LandingBlockCustomization;
}

export interface LeadSubmission {
  id: string;
  name: string;
  email: string;
  company?: string;
  interest: string;
  budget: string;
  message: string;
  submittedAt: string;
  templateId: IndustryTemplateId;
  assignedStaffId?: string;
  status?: 'new' | 'contacted' | 'closed';
  aiScore?: {
    priority: 'High' | 'Med' | 'Low';
    score: number;
    budgetRatio?: number;
    budgetEvaluation?: string;
    rationale?: string;
    salesRecommendation?: string;
    urgencyLevel?: string;
  };
}

export interface SiteTemplateConfig {
  id: IndustryTemplateId;
  name: string;
  industryLabel: string;
  description: string;
  branding: BrandingConfig;
  modelType: ModelType;
  defaultFinish: MaterialFinish;
  hero: HeroConfig;
  capabilitiesTitle: string;
  capabilitiesSubtitle: string;
  capabilities: CapabilityItem[];
  caseStudiesTitle: string;
  caseStudiesSubtitle: string;
  caseStudies: CaseStudyItem[];
  pricingTitle: string;
  pricingSubtitle: string;
  pricingTiers: PricingTierItem[];
  testimonialsTitle: string;
  testimonialsSubtitle: string;
  testimonials: TestimonialItem[];
  contactTitle: string;
  contactSubtitle: string;
  seo?: {
    title?: string;
    description?: string;
    canonicalUrl?: string;
    keywords?: string;
    robots?: string;
    ogImageUrl?: string;
  };
  sectionStyles?: Record<string, LandingBlockCustomization>;
}

// E-Commerce Models
export interface ProductItem {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  formattedPrice: string;
  category: 'saas_cluster' | 'real_estate' | 'design_edition' | 'horology' | 'retail_sku' | 'service_package' | 'course_seat' | 'wholesale_lot' | (string & {});
  modality: 'boutique' | 'catalog' | 'private_allocation';
  stock: number;
  sku: string;
  attributes: Record<string, string>;
  description: string;
  leadTime: string;
  imageType: ModelType;
  featured?: boolean;
  editionLimit?: number;
}

export interface CartItem {
  product: ProductItem;
  quantity: number;
}

export interface OrderItem {
  id: string;
  orderNumber: string;
  clientEmail: string;
  clientName: string;
  items: {
    productId: string;
    title: string;
    quantity: number;
    price: number;
    formattedPrice: string;
  }[];
  total: number;
  formattedTotal: string;
  status: 'pending' | 'paid' | 'processing' | 'shipped' | 'fulfilled' | 'cancelled' | 'refunded';
  paymentMethod: 'wire' | 'card' | 'allocation_escrow' | 'crypto' | 'razorpay' | 'cashfree' | 'payu' | 'upi_qr';
  shippingAddress?: string;
  shippingPincode?: string;
  trackingNumber?: string;
  carrier?: string;
  awbNumber?: string;
  createdAt: string;
  assignedStaffId?: string;
  agencyAttribution?: string;
}

// Editorial Blog & Monograph CMS
export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: string;
  author: string;
  authorRole: string;
  publishedAt: string;
  readTime: string;
  coverGraphic: ModelType;
  featured?: boolean;
}

// Brand Media Gallery Showcase
export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  caption: string;
  provenance: string;
  spec: string;
  type: ModelType;
}

// 360° CRM Customer Record & Sales Pipeline
export type SalesPipelineStage = 'lead' | 'discovery' | 'proposal' | 'negotiation' | 'won';

export interface CustomerTimelineEvent {
  id: string;
  type: 'inquiry' | 'order' | 'call' | 'whatsapp' | 'email' | 'salon_visit';
  title: string;
  detail: string;
  timestamp: string;
  actor: string;
}

export interface CustomerDeal {
  id: string;
  title: string;
  value: number;
  probability: number;
  stage: SalesPipelineStage;
  expectedClose: string;
}

export interface CustomerProfile360 {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  tier: 'VIP' | 'Patron' | 'Enterprise' | 'Prospect';
  lifetimeValue: number;
  stage: SalesPipelineStage;
  tags: string[];
  timeline: CustomerTimelineEvent[];
  assignedStaff: string;
  notes: string;
  lastContact: string;
  leadScore?: number;
  dealValue?: number;
  expectedCloseDate?: string;
  preferredCurrency?: 'USD' | 'INR' | 'CHF' | 'EUR';
  acquisitionSource?: string;
  address?: string;
  deals?: CustomerDeal[];
  clientSentiment?: {
    score: number; // 0 - 100
    category: 'Delighted' | 'Positive' | 'Neutral' | 'At Risk' | 'Critical';
    trend: 'improving' | 'stable' | 'declining';
    confidence: number;
    lastAnalyzed: string;
    summary: string;
    keyThemes: string[];
    urgencyLevel: 'Low' | 'Medium' | 'High' | 'Escalate';
    emotionalDimensions?: {
      trustAndAssurance: number;
      responseVelocitySatisfaction: number;
      brandPrestigeAffinity: number;
      allocationPatience: number;
    };
    recommendedConciergeAction?: string;
  };
  budget?: string;
  industry?: string;
  aiLeadScore?: {
    priority: 'High' | 'Med' | 'Low';
    score: number;
    budgetRatio?: number;
    budgetEvaluation?: string;
    rationale?: string;
    salesRecommendation?: string;
    urgencyLevel?: string;
    evaluatedAt?: string;
  };
  conversionForecast?: {
    conversionProbability: number;
    recommendedStage: SalesPipelineStage;
    stageUpgradeRecommended: boolean;
    stageRationale: string;
    velocityPrediction: string;
    conversionDrivers: string[];
    riskFactors: string[];
    recommendedNextActions: string[];
    confidenceScore: number;
    source?: string;
    forecastedAt: string;
  };
  loyaltyRedemptions?: LoyaltyRedemptionRecord[];
  sectorCustomFields?: Record<string, string>;
}

export interface LoyaltyRedemptionRecord {
  id: string;
  rewardId: string;
  category: 'discount_voucher' | 'early_access_token';
  title: string;
  benefitLabel: string;
  pointsCost: number;
  code: string;
  discountPercentage?: number;
  targetProductId?: string;
  targetProductTitle?: string;
  redeemedAt: string;
  expiresAt: string;
  status: 'active' | 'applied' | 'expired';
}

// Marketing Automation & Campaign Studio
export interface MarketingCampaign {
  id: string;
  title: string;
  channels: ('whatsapp' | 'sms' | 'smtp' | 'voice')[];
  targetAudience: string;
  subject?: string;
  bodyText: string;
  status: 'draft' | 'scheduled' | 'dispatched';
  createdAt: string;
  scheduledDate?: string;
  dispatchedAt?: string;
  metrics: {
    sent: number;
    delivered: number;
    opened: number;
    converted: number;
  };
}

// Reusable Luxury HTML Email Template
export interface EmailCampaignTemplate {
  id: string;
  name: string;
  category: 'invitation' | 'escrow' | 'monograph' | 'announcement' | 'vip_pass';
  subject: string;
  previewText?: string;
  htmlContent: string;
  variables: string[];
  thumbnailUrl?: string;
  updatedAt: string;
  author: string;
}

// Deterministic CRM Lead Scoring Breakdown
export interface LeadScoreBreakdown {
  totalScore: number;
  grade: 'Sovereign' | 'Priority' | 'Qualified' | 'Nurture';
  gradeColor: string;
  interactionPoints: number;
  orderHistoryPoints: number;
  interestTagPoints: number;
  tierBaselinePoints: number;
  recencyBonus: number;
  factors: {
    category: string;
    points: number;
    detail: string;
  }[];
}

// Automated Stage-Change Drip Workflows
export interface DripWorkflowRule {
  id: string;
  triggerStage: SalesPipelineStage;
  actionChannel: 'whatsapp' | 'smtp' | 'sms' | 'voice';
  templateName: string;
  delayHours: number;
  active: boolean;
  description: string;
}

// Dynamic VIP Allocation Passes & Codes
export interface VipAllocationCode {
  id: string;
  code: string;
  recipientName: string;
  discountPercentage: number;
  allocationTier: 'Sovereign' | 'Patron' | 'Collector';
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
}

// Social Media Management & Content Calendar
export interface SocialPostItem {
  id: string;
  title: string;
  platforms: ('instagram' | 'linkedin' | 'twitter' | 'whatsapp')[];
  content: string;
  mediaUrl?: string;
  scheduledDate: string;
  status: 'draft' | 'scheduled' | 'published';
  engagement?: {
    impressions: number;
    likes: number;
    shares: number;
    comments: number;
  };
  sentiment?: 'Luxury Affinity' | 'High Interest' | 'Informational';
}

// WhatsApp Interactive Messaging Types
export interface WhatsAppTemplate {
  id: string;
  trigger?: 'order_confirmed' | 'in_transit' | 'salon_pass' | 'custom' | string;
  title: string;
  content: string;
  name?: string;
  body?: string;
  category?: string;
  variables?: string[];
}

export interface WhatsAppConfig {
  businessNumber: string;
  apiKey: string;
  webhookSecret: string;
  templateNamespace: string;
  status: 'connected' | 'idle';
  webhookVerified: boolean;
  autoDispatchOnOrder: boolean;
  templates: WhatsAppTemplate[];
}

// Multi-Gateway Payment Configuration Types (Stripe, Wire Escrow, Crypto)
// Indian Payment Gateway Hub Configuration (Razorpay, Cashfree, PayU, and UPI QR)
export interface IndianGatewaysConfig {
  razorpay: {
    enabled: boolean;
    keyId: string;
    keySecret: string;
    webhookSecret: string;
    testMode: boolean;
    upiIntentEnabled: boolean;
  };
  cashfree: {
    enabled: boolean;
    appId: string;
    secretKey: string;
    environment: 'TEST' | 'PROD';
  };
  payu: {
    enabled: boolean;
    merchantKey: string;
    salt: string;
    testMode: boolean;
  };
  upiQr: {
    enabled: boolean;
    vpa: string;
    merchantName: string;
    mcc: string;
  };
}

export interface PaymentGatewaysConfig {
  stripe: {
    enabled: boolean;
    publishableKey: string;
    secretKey: string;
    webhookSecret: string;
    currency: string;
    testMode: boolean;
  };
  wire: {
    enabled: boolean;
    bankName: string;
    iban: string;
    swiftBic: string;
    escrowPartner: string;
    accountHolder: string;
    instructions: string;
  };
  crypto: {
    enabled: boolean;
    walletAddress: string;
    network: string; // 'Ethereum (ERC-20)' | 'Polygon' | 'Tron (TRC-20)'
    acceptedTokens: string[]; // ['USDT', 'USDC', 'ETH']
    requiredConfirmations: number;
  };
  indianGateways: IndianGatewaysConfig;
  mode: 'live' | 'test';
}

// Indian Multi-Carrier Logistics Configuration & Consignment Types
export type IndianCarrierId = 'bluedart' | 'delhivery' | 'shiprocket' | 'dtdc' | 'brinks_india';

export interface IndianCarrierInfo {
  id: IndianCarrierId;
  name: string;
  code: string;
  serviceType: string;
  baseRateINR: number;
  perKgRateINR: number;
  estimatedDays: string;
  trackingPrefix: string;
  enabled: boolean;
  apiStatus: 'active' | 'standby';
}

export interface IndianLogisticsConfig {
  originPincode: string;
  originCity: string;
  originState: string;
  originAddress: string;
  gstin: string;
  defaultCarrier: IndianCarrierId;
  insuranceMandatory: boolean;
  carriers: IndianCarrierInfo[];
}

export interface DispatchSlipData {
  awbNumber: string;
  orderNumber: string;
  carrierName: string;
  serviceType: string;
  date: string;
  shipper: {
    name: string;
    address: string;
    pincode: string;
    phone: string;
    gstin: string;
  };
  consignee: {
    name: string;
    address: string;
    pincode: string;
    phone: string;
    email: string;
  };
  items: {
    title: string;
    sku: string;
    quantity: number;
    declaredValue: number;
  }[];
  totalWeightKg: number;
  totalDeclaredValue: number;
  shippingFeeINR: number;
  currency: string;
  securitySealId: string;
  instructions: string;
}

// Omnichannel Marketing, SIP Voice Agent & Payment/Shipment Integrations
export interface MarketingIntegrationConfig {
  microsoftClarityId: string;
  clarityEnabled: boolean;
  smtp: {
    host: string;
    port: number;
    user: string;
    senderEmail: string;
    status: 'connected' | 'idle';
  };
  sms: {
    provider: string;
    senderId: string;
    status: 'active' | 'idle';
    dailySent: number;
  };
  whatsapp: WhatsAppConfig;
  voiceAgent: {
    sipEndpoint: string;
    callerId: string;
    autoRecord: boolean;
    status: 'ready' | 'idle';
    activeCampaign: string;
  };
  paymentGateways: PaymentGatewaysConfig;
  payment: {
    stripeKey: string;
    wireIban: string;
    swiftBic: string;
    escrowPartner: string;
    mode: 'live' | 'test';
  };
  indianLogistics: IndianLogisticsConfig;
  shipment: {
    provider: string;
    accountId: string;
    insuranceCoverage: string;
    armoredCourier: boolean;
  };
  workspace: WorkspaceIntegrationConfig;
}

// Workspace & Social Channels Configuration
export interface WorkspaceIntegrationConfig {
  googleWorkspace: {
    connected: boolean;
    email?: string;
    calendarSync: boolean;
    driveSync: boolean;
    lastSync?: string;
  };
  microsoft365: {
    connected: boolean;
    email?: string;
    outlookCalendarSync: boolean;
    oneDriveSync: boolean;
    lastSync?: string;
  };
  socialChannels: {
    instagram: {
      handle: string;
      connected: boolean;
      catalogSync: boolean;
      postsCount: number;
    };
    whatsappCatalog: {
      businessPhone: string;
      catalogLive: boolean;
      productsCount: number;
    };
    linkedin: {
      pageUrl: string;
      connected: boolean;
      b2bAttestation: boolean;
    };
    twitter: {
      handle: string;
      connected: boolean;
      announcementsActive: boolean;
    };
  };
}

// Business Insights Analytics & Recharts Series Types
export interface SalesTrendDataPoint {
  period: string;
  gmv: number;
  orders: number;
  aov: number;
}

export interface CarrierVolumeDataPoint {
  name: string;
  shipments: number;
  percentage: number;
  color: string;
}

export interface AcquisitionSourceDataPoint {
  channel: string;
  leads: number;
  conversions: number;
  rate: number;
}

export interface CohortLtvDataPoint {
  cohort: string;
  month1: number;
  month3: number;
  month6: number;
  month12: number;
}

export interface BusinessInsightsData {
  timeframe: '7D' | '30D' | '90D' | '1Y' | 'ALL';
  kpis: {
    totalRevenue: number;
    totalOrders: number;
    aov: number;
    activeDispatches: number;
    conversionRate: number;
  };
  salesTrends: SalesTrendDataPoint[];
  carrierVolumes: CarrierVolumeDataPoint[];
  acquisitionSources: AcquisitionSourceDataPoint[];
  cohortLtv: CohortLtvDataPoint[];
}

// Business Knowledge Base Document (for grounding the Gemini Chatbot)
export interface BusinessKnowledgeDoc {
  id: string;
  category: 'company' | 'catalog' | 'salon_policy' | 'technical_specs';
  title: string;
  summary: string;
  content: string;
  keywords: string[];
  updatedAt: string;
}

// Dynamic UI Elements Library Config
export interface ParallaxBannerConfig {
  id: string;
  enabled: boolean;
  eyebrow: string;
  headline: string;
  quote: string;
  author: string;
  authorTitle: string;
  backgroundImageUrl: string;
  backgroundImageSrcSet?: string;
  backgroundImageFocalPoint?: { x: number; y: number };
  speed: number;
  accentBadge: string;
  stats: { value: string; label: string }[];
}

export interface CountdownTimerConfig {
  id: string;
  enabled: boolean;
  badge: string;
  title: string;
  subtitle: string;
  targetDate: string;
  ctaText: string;
  allocationSlotsTotal: number;
  allocationSlotsClaimed: number;
  highlightNote: string;
}

export interface ImageComparisonPreset {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  beforeImage: string;
  afterImage: string;
  beforeImageSrcSet?: string;
  afterImageSrcSet?: string;
  beforeLabel: string;
  afterLabel: string;
  metric: string;
  metricLabel: string;
}

export interface ImageComparisonConfig {
  id: string;
  enabled: boolean;
  activePresetId: string;
  title: string;
  subtitle: string;
  beforeImage: string;
  afterImage: string;
  beforeImageSrcSet?: string;
  afterImageSrcSet?: string;
  beforeImageFocalPoint?: { x: number; y: number };
  afterImageFocalPoint?: { x: number; y: number };
  beforeLabel: string;
  afterLabel: string;
  metric: string;
  metricLabel: string;
  presets: ImageComparisonPreset[];
}

export type CropAspectRatio = 'free' | '1:1' | '4:3' | '16:9' | '3:4';

export interface ResponsiveImageVariant {
  width: number;
  height: number;
  bytes: number;
  dataUrl: string;
}

export interface ImageCompressionSettings {
  quality: number; // 0.1 to 1.0
  maxWidth: number;
  maxHeight: number;
  targetFormat: 'webp' | 'avif' | 'auto';
  generateSrcSet: boolean;
  responsiveWidths: number[];
  defaultAspectRatio: CropAspectRatio;
  enableCropper: boolean;
}

export interface DynamicUiElementsState {
  parallaxBanner: ParallaxBannerConfig;
  countdownTimer: CountdownTimerConfig;
  imageComparison: ImageComparisonConfig;
  imageCompression?: ImageCompressionSettings;
}

// ----------------------------------------------------------------------
// Unified Business OS Types
// ----------------------------------------------------------------------

export type AppointmentStatus = 'scheduled' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';

export interface AppointmentItem {
  id: string;
  tenantId?: string;
  branchId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceTitle: string;
  serviceDurationMinutes: number;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:MM
  assignedStaffId?: string;
  assignedStaffName: string;
  status: AppointmentStatus;
  notes?: string;
  estimatedFeeINR?: number;
  createdAt: string;
  meetingLink?: string;
  meetingProvider?: 'google_meet' | 'teams' | 'in_person';
  calendarEventId?: string;
  syncedCalendars?: ('google' | 'outlook')[];
}

export interface CalendarSyncConfig {
  googleConnected: boolean;
  googleAccountEmail?: string;
  outlookConnected: boolean;
  outlookAccountEmail?: string;
  autoGenerateMeetingLinks: boolean;
  defaultMeetingPlatform: 'google_meet' | 'teams';
  autoBlockSlotsOnCalendar: boolean;
  bufferMinutesBetweenConsultations: number;
  blockedDates: string[]; // YYYY-MM-DD
  blockedTimeSlots: { id: string; day: string; startTime: string; endTime: string; reason: string }[];
  lastSyncedAt?: string;
}

export type TaskPriority = 'Urgent' | 'High' | 'Normal' | 'Low';
export type TaskStatus = 'backlog' | 'in_progress' | 'in_review' | 'done';

export interface ProjectTaskItem {
  id: string;
  title: string;
  description: string;
  assigneeId?: string;
  assigneeName: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  loggedHours: number;
  billable: boolean;
  hourlyRateINR: number;
  projectName?: string;
  dependencyTaskId?: string;
  billedInvoiceNumber?: string;
  createdAt: string;
}

export interface EmployeeProfile {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
  department: string;
  email: string;
  phone: string;
  pan: string;
  uan: string;
  bankAccount: string;
  dateOfJoining: string;
  baseSalaryINR: number;
  hraINR: number;
  specialAllowanceINR: number;
  epfApplicable: boolean;
  esiApplicable: boolean;
  stateForPT: string;
  status: 'active' | 'on_leave' | 'resigned';
  daysWorkedCurrentMonth?: number;
}

export interface PayrollCalculationResult {
  employeeCode: string;
  employeeName: string;
  monthYear: string;
  baseSalary: number;
  hra: number;
  specialAllowance: number;
  grossEarnings: number;
  deductions: {
    employeeEpf: number;
    employeeEsi: number;
    professionalTax: number;
    tds: number;
    totalDeductions: number;
  };
  employerContributions: {
    employerEpf: number;
    employerEsi: number;
  };
  netTakeHomeSalary: number;
  currency: string;
  formattedNet: string;
  calculatedAt: string;
}

export type TicketPriority = 'Critical' | 'High' | 'Medium' | 'Low';
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type SupportTicketTopic =
  | 'Billing & GST'
  | 'Logistics & Shipping'
  | 'Technical & Warranty'
  | 'Account & Access'
  | 'Orders & Returns'
  | 'General Inquiry';

export interface TicketMessage {
  id: string;
  sender: 'customer' | 'staff' | 'ai_copilot';
  authorName: string;
  text: string;
  timestamp: string;
}

export interface SupportTicketItem {
  id: string;
  customerId?: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  priority: TicketPriority;
  urgency?: TicketPriority;
  topic?: SupportTicketTopic | string;
  tags?: string[];
  classificationConfidence?: number;
  classificationProvider?: 'gemini' | 'deterministic_fallback';
  status: TicketStatus;
  channel: 'whatsapp' | 'email' | 'portal' | 'phone';
  assignedAgent: string;
  slaDeadline: string;
  slaHours: number;
  createdAt: string;
  messages: TicketMessage[];
}

export type RagFeedbackVote = 'up' | 'down';

export interface RagResponseFeedbackRecord {
  id: string;
  tenantId: string;
  responseId?: string;
  ticketId?: string;
  ticketSubject?: string;
  query: string;
  answerText: string;
  sourceDocumentTitle: string;
  confidenceScore: number;
  vote: RagFeedbackVote;
  comment?: string;
  citations?: Array<{
    chunkId: string;
    documentId: string;
    documentTitle: string;
    score: number;
  }>;
  engineUsed: 'pgvector' | 'sql_fts';
  createdByUid?: string;
  createdByEmail?: string;
  createdAt: string;
}

export interface GlobalSearchResultItem {
  category:
    | 'Customers'
    | 'Products'
    | 'Orders'
    | 'Invoices'
    | 'Appointments'
    | 'Tasks'
    | 'Staff'
    | 'Support'
    | 'Integrations'
    | 'Analytics'
    | 'Suppliers'
    | 'Communication'
    | 'AI Assistant'
    | 'Templates'
    | 'SEO'
    | 'Storefront'
    | 'Showcase'
    | 'Portal'
    | 'Leads'
    | 'Growth Studio'
    | (string & {});
  id: string;
  title: string;
  subtitle: string;
  route: string;
  action: string;
  badge?: string;
}

// ----------------------------------------------------------------------
// Growth Studio: Google Business Profile & Omnichannel Social Automation
// ----------------------------------------------------------------------

export type GbpVerificationStatus = 'verified' | 'pending_pin' | 'postcard_requested' | 'unverified';
export type GbpPostType = 'STANDARD' | 'OFFER' | 'EVENT' | 'ALERT';
export type GbpCtaType = 'BOOK' | 'ORDER' | 'SHOP' | 'LEARN_MORE' | 'SIGN_UP' | 'CALL';

export interface GbpBusinessHourEntry {
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  open: string;
  close: string;
  closed: boolean;
}

export interface GbpServiceItem {
  id: string;
  name: string;
  category: string;
  priceINR: number;
  duration: string;
  description: string;
}

export interface GbpLocalPostItem {
  id: string;
  type: GbpPostType;
  title: string;
  summary: string;
  ctaType: GbpCtaType;
  ctaUrl: string;
  offerCode?: string;
  eventDate?: string;
  status: 'published' | 'scheduled';
  publishedAt: string;
  views: number;
  clicks: number;
}

export interface GbpQaItem {
  id: string;
  question: string;
  askedBy: string;
  askedAt: string;
  answer?: string;
  answeredBy?: string;
  answeredAt?: string;
  upvotes: number;
}

export interface GbpLocationProfile {
  id: string;
  businessName: string;
  storeCode: string;
  primaryCategory: string;
  secondaryCategories: string[];
  verificationStatus: GbpVerificationStatus;
  verificationMethod: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  serviceAreas: string[];
  phone: string;
  website: string;
  description: string;
  attributes: string[];
  hours: GbpBusinessHourEntry[];
  services: GbpServiceItem[];
  posts: GbpLocalPostItem[];
  qna: GbpQaItem[];
  photos: { id: string; label: string; category: 'Exterior' | 'Interior' | 'Team' | 'Product'; gradient: string }[];
  metrics: {
    searchViews: number;
    mapsViews: number;
    websiteClicks: number;
    phoneCalls: number;
    directionRequests: number;
    avgRating: number;
    totalReviews: number;
  };
  completenessScore: number;
  createdAt: string;
  updatedAt: string;
}

export type ReviewReplyStatus = 'pending' | 'queued_approval' | 'auto_replied' | 'manual_replied';
export type ReviewPlatformSource =
  | 'Google Maps'
  | 'Google Search'
  | 'Facebook'
  | 'Trustpilot';

export type AiSentimentTag = 'Positive' | 'Neutral' | 'Negative';

export interface AiReviewSentimentAnalysis {
  tag: AiSentimentTag;
  actionRecommendation: string;
  rationale: string;
  confidence: number;
  analyzedAt: string;
  model: string;
}

export interface GbpReviewItem {
  id: string;
  locationId: string;
  locationName: string;
  platformSource?: ReviewPlatformSource;
  reviewerName: string;
  starRating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  sentiment: 'Positive' | 'Neutral' | 'Critical';
  sentimentScore?: number; // 0 - 100
  aiSentimentAnalysis?: AiReviewSentimentAnalysis;
  escalated?: boolean;
  createdAt: string;
  replyStatus: ReviewReplyStatus;
  matchedRuleId?: string;
  aiDraftReply?: string;
  publishedReply?: string;
  repliedAt?: string;
}

export interface ReviewAutoReplyRule {
  id: string;
  name: string;
  enabled: boolean;
  minStars: 1 | 2 | 3 | 4 | 5;
  maxStars: 1 | 2 | 3 | 4 | 5;
  actionMode: 'auto_publish' | 'approval_queue';
  useGeminiAi: boolean;
  tone: 'Luxury Concierge' | 'Warm Appreciation' | 'Executive Resolution';
  templateText: string;
  triggeredCount: number;
}

export type SocialNetworkId = 'facebook' | 'instagram' | 'twitter' | 'linkedin' | 'youtube';
export type SocialSurface = 'post_comment' | 'reel_comment' | 'youtube_short' | 'direct_message';
export type SocialContentFormat = 'feed_post' | 'reel_short' | 'carousel' | 'story' | 'thread' | 'video';

export interface OmnichannelSocialPost {
  id: string;
  title: string;
  platforms: SocialNetworkId[];
  format: SocialContentFormat;
  caption: string;
  hashtags: string;
  firstCommentCta?: string;
  reelScriptHook?: string;
  youtubeTags?: string;
  youtubePrivacy?: 'public' | 'unlisted' | 'private';
  mediaLabel: string;
  productTagId?: string;
  scheduledDate: string;
  status: 'published' | 'scheduled' | 'draft';
  metrics: {
    impressions: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
  };
  createdAt: string;
}

export interface KeywordAutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  platforms: SocialNetworkId[];
  surfaces: SocialSurface[];
  matchMode: 'contains' | 'exact' | 'regex';
  keywords: string[];
  actionMode: 'auto_send' | 'approval_queue';
  useGeminiAi: boolean;
  tone: 'Executive Luxury' | 'Concierge Helpful' | 'Direct Sales';
  publicReplyTemplate: string;
  dmFollowUpTemplate: string;
  ctaUrl?: string;
  triggeredCount: number;
  lastTriggeredAt?: string;
}

export interface SocialInboxMessage {
  id: string;
  sender: 'patron' | 'brand_auto' | 'brand_manual';
  authorName: string;
  text: string;
  timestamp: string;
  deliveryChannel: 'public_comment' | 'direct_message';
  matchedKeyword?: string;
}

export interface SocialInboxThread {
  id: string;
  platform: SocialNetworkId;
  surface: SocialSurface;
  patronName: string;
  patronHandle: string;
  sourcePostTitle: string;
  status: 'unread' | 'auto_replied' | 'queued_approval' | 'resolved';
  matchedRuleId?: string;
  matchedRuleName?: string;
  queuedPublicReply?: string;
  queuedDmReply?: string;
  leadCaptured?: boolean;
  messages: SocialInboxMessage[];
  updatedAt: string;
}

export interface GrowthChannelConnection {
  id: SocialNetworkId | 'google_gbp';
  displayName: string;
  handleOrAccount: string;
  connected: boolean;
  connectionMode: 'sandbox' | 'oauth_live' | 'token_configured';
  scopes: string[];
  followerOrLocationLabel: string;
  webhookAutoReplyEnabled: boolean;
  lastSyncAt: string;
  pageOrChannelId?: string;
}

// ----------------------------------------------------------------------
// Succezo Business OS: Multi-Tenant Identity, Solo Mode & Governance
// ----------------------------------------------------------------------

export type BusinessEntityType =
  | 'sole_proprietorship'
  | 'opc'
  | 'llp'
  | 'pvt_ltd'
  | 'partnership'
  | 'freelancer'
  | 'trust_ngo'
  | 'huf'
  | 'corporation'
  | 'other';

export type OperatingMode = 'solo' | 'team';
export type WorkspaceDataMode = 'clean_production' | 'demo_sandbox';

export type TenantIndustryPackId =
  | 'solo_consultant'
  | 'retail_pos'
  | 'services_booking'
  | 'wholesale_distribution'
  | 'manufacturing_lite'
  | 'education_lms'
  | 'horology_luxury'
  | 'fmcg_distribution'
  | 'pharma_medical'
  | 'healthcare_clinic'
  | 'product_service_amc'
  | 'traders_mandi'
  | 'b2b_enterprise'
  | 'b2c_d2c_brand'
  | 'automobile_garage'
  | 'electronics_serial'
  | 'farming_agrotech'
  | 'dairy_cooperative'
  | 'gym_fitness'
  | 'department_store'
  | 'kids_maternity'
  | 'fashion_apparel'
  | 'restaurant_cloud_kitchen'
  | 'education_institution'
  | 'hotel_hospitality'
  | 'logistics_fleet'
  | 'jewellery_bullion'
  | 'construction_realestate'
  | 'salon_wellness'
  | 'textile_handloom'
  | 'optical_diagnostics'
  | 'legal_ca_compliance'
  | 'printing_packaging'
  | 'travel_events'
  | 'solar_ev_energy';

export interface TenantBusinessProfile {
  id: string;
  tenantId: string;
  businessName: string;
  legalName: string;
  entityType: BusinessEntityType;
  industry: string;
  industryPack?: TenantIndustryPackId;
  locale?: string;
  baseCurrency: 'INR' | 'USD' | 'CHF' | 'EUR' | 'GBP' | 'AED';
  countryCode?: string;
  taxRegime?: 'india_gst' | 'global_vat' | 'sales_tax' | 'tax_exempt';
  taxLabel?: string;
  taxIdLabel?: string;
  operatingMode: OperatingMode;
  dataMode: WorkspaceDataMode;
  pan: string;
  gstin: string;
  udyamNumber?: string;
  cinOrLlpin?: string;
  financialYearStartMonth: number; // e.g., 4 for April in India
  invoicePrefix: string;
  nextInvoiceNumber: number;
  bankName: string;
  bankAccountMasked: string;
  ifscCode: string;
  upiVpa: string;
  supportEmail: string;
  supportPhone: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  websiteUrl: string;
  accentColor: string;
  updatedAt: string;
  updatedBy?: string;
}

// ----------------------------------------------------------------------
// Double-Entry Accounting & Bookkeeping Engine
// ----------------------------------------------------------------------

export type LedgerAccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';

export interface LedgerAccount {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  type: LedgerAccountType;
  normalBalance: 'debit' | 'credit';
  isSystem: boolean;
  openingBalanceINR: number;
  description?: string;
  parentAccountId?: string;
  hierarchyDepth?: number;
  costCenter?: string;
}

export interface JournalLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: LedgerAccountType;
  debit: number;
  credit: number;
  memo?: string;
}

export interface JournalEntry {
  id: string;
  tenantId: string;
  entryNumber: string;
  entryDate: string; // YYYY-MM-DD
  description: string;
  referenceType: 'manual' | 'invoice' | 'expense' | 'payroll' | 'bank_recon' | 'reversal';
  referenceId?: string;
  referenceNumber?: string;
  status: 'posted' | 'reversed';
  reversedEntryId?: string;
  reversalOfEntryId?: string;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  gstAmountINR?: number;
  createdBy: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  tenantId: string;
  expenseNumber: string;
  date: string;
  vendorName: string;
  vendorGstin?: string;
  categoryAccountId: string;
  categoryName: string;
  paymentAccountId: string;
  subtotalINR: number;
  gstRatePercent: number;
  gstAmountINR: number;
  totalINR: number;
  itcEligible: boolean;
  billNumber?: string;
  notes?: string;
  receiptRef?: string;
  status: 'recorded' | 'reimbursed' | 'voided';
  journalEntryId?: string;
  createdAt: string;
}

export interface BankStatementTx {
  id: string;
  tenantId: string;
  date: string;
  description: string;
  reference: string;
  amountINR: number;
  direction: 'credit' | 'debit';
  balanceINR?: number;
  matchedStatus: 'unmatched' | 'matched' | 'ignored';
  matchedJournalEntryId?: string;
  matchedEntityLabel?: string;
  importedAt: string;
}

export interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  type: LedgerAccountType;
  debitTotal: number;
  creditTotal: number;
  netBalance: number; // positive = normal balance side
  endingDebit: number;
  endingCredit: number;
}

export interface FinancialStatementsSnapshot {
  trialBalance: TrialBalanceRow[];
  totalTrialDebit: number;
  totalTrialCredit: number;
  isTrialBalanced: boolean;
  incomeTotal: number;
  expenseTotal: number;
  netProfitLoss: number;
  assetsTotal: number;
  liabilitiesTotal: number;
  equityTotal: number; // includes current period net profit/loss
  isBalanceSheetBalanced: boolean;
  cashAndBankBalance: number;
  accountsReceivableBalance: number;
  accountsPayableBalance: number;
  gstPayableNet: number;
}

// ----------------------------------------------------------------------
// Proposals, Quotations, Contracts & Retainers
// ----------------------------------------------------------------------

export type ProposalDocType = 'proposal' | 'quotation' | 'sow' | 'nda' | 'retainer_agreement';
export type ProposalStatus = 'draft' | 'sent' | 'viewed' | 'accepted' | 'signed' | 'declined' | 'expired';
export type AgreementSigningStage = 'draft' | 'drm_locked' | 'management_signed' | 'dual_signed';

export interface AgreementDrmPolicy {
  watermarkEnabled: boolean;
  watermarkText: string;
  disableCopySelection: boolean;
  disablePrintExport: boolean;
  requirePasscode: boolean;
  passcode?: string;
  expiresAt?: string;
  maxViews?: number;
  viewCount: number;
}

export interface AgreementVersionSnapshot {
  version: number;
  title: string;
  scopeSummary: string;
  deliverables: string[];
  clausesText: string;
  subtotalINR: number;
  gstRatePercent: number;
  totalINR: number;
  savedAt: string;
  savedBy: string;
  changeNote: string;
}

export interface AgreementSignatureRecord {
  signerName: string;
  signerEmail: string;
  signerRole: 'management' | 'counterparty';
  signedAt: string;
  ipAddress?: string;
  deviceFingerprint?: string;
  signatureHash: string;
}

export interface AgreementDrmAccessLog {
  id: string;
  viewerLabel: string;
  ipAddress: string;
  viewedAt: string;
  watermarkStamp: string;
  blockedActionAttempt?: 'copy' | 'print' | 'context_menu';
}

export interface ProposalContractItem {
  id: string;
  tenantId: string;
  docNumber: string;
  docType: ProposalDocType;
  title: string;
  version: number;
  clientName: string;
  clientEmail: string;
  clientCompany?: string;
  scopeSummary: string;
  deliverables: string[];
  clausesText?: string;
  subtotalINR: number;
  gstRatePercent: number;
  totalINR: number;
  billingCadence: 'one_time' | 'monthly' | 'quarterly' | 'annual';
  validUntil: string;
  status: ProposalStatus;
  signingStage?: AgreementSigningStage;
  drmPolicy?: AgreementDrmPolicy;
  versionHistory?: AgreementVersionSnapshot[];
  managementSignature?: AgreementSignatureRecord;
  counterpartySignature?: AgreementSignatureRecord;
  drmExecutionSealHash?: string;
  lockedAt?: string;
  parentAgreementId?: string;
  drmAccessLogs?: AgreementDrmAccessLog[];
  sentAt?: string;
  signedAt?: string;
  signerName?: string;
  signatureVerificationHash?: string;
  convertedToTaskId?: string;
  convertedToInvoiceNumber?: string;
  createdAt: string;
  updatedAt: string;
}

// ----------------------------------------------------------------------
// Zero-Trust HRMS Security, Biometrics, Field Tracking & Hierarchy
// ----------------------------------------------------------------------

export interface HrmsSecurityPolicy {
  id: string;
  tenantId: string;
  allowedOfficeCidrs: string[];
  strictIpBlockEnabled: boolean;
  requireWebAuthnForOffice: boolean;
  requireCameraForField: boolean;
  blockMockGpsEnabled: boolean;
  maxVelocityKmh: number;
  geofenceCenterLat: number;
  geofenceCenterLng: number;
  geofenceRadiusMeters: number;
  terminalWebhookEnabled: boolean;
  terminalWebhookSecret: string;
  updatedAt: string;
}

export interface BiometricCredentialRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  credentialType: 'webauthn' | 'face_capture' | 'hardware_terminal';
  credentialId: string;
  deviceLabel: string;
  faceSnapshotDataUrl?: string;
  faceTemplateHash?: string;
  enrolledAt: string;
  lastVerifiedAt?: string;
  status: 'active' | 'revoked';
}

export interface TerminalPunchRecord {
  id: string;
  tenantId: string;
  terminalId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  direction: 'IN' | 'OUT';
  verificationMethod: 'webauthn' | 'camera_face' | 'face_terminal' | 'fingerprint_terminal' | 'rfid_badge' | 'field_checkin';
  confidenceScore: number;
  sourceIp: string;
  ipAllowed: boolean;
  mockGpsDetected: boolean;
  geofenceVerified?: boolean;
  distanceMeters?: number;
  lat?: number;
  lng?: number;
  accuracyMeters?: number;
  status: 'accepted' | 'blocked_ip' | 'blocked_mock_gps' | 'blocked_geofence' | 'blocked_biometric';
  blockReason?: string;
  punchedAt: string;
}

export interface HardwareBiometricWebhookPayload {
  eventId?: string;
  deviceBrand: 'ZKTeco' | 'eSSL' | 'Hikvision' | 'Mantra' | 'Custom';
  terminalId: string;
  secret?: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  direction: 'IN' | 'OUT';
  verificationMethod: 'face_terminal' | 'fingerprint_terminal' | 'rfid_badge' | 'webauthn';
  confidenceScore: number;
  sourceIp?: string;
  lat?: number;
  lng?: number;
  accuracyMeters?: number;
  isMockProvider?: boolean;
  timestampIso?: string;
}

export interface BiometricWebhookReceipt {
  id: string;
  eventId: string;
  deviceBrand: HardwareBiometricWebhookPayload['deviceBrand'];
  terminalId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  direction: 'IN' | 'OUT';
  verificationMethod: HardwareBiometricWebhookPayload['verificationMethod'];
  confidenceScore: number;
  allowed: boolean;
  httpStatus: number;
  withinGeofence?: boolean;
  distanceMeters?: number;
  mockDetected?: boolean;
  verdictLabel: string;
  reason?: string;
  supervisorAlertId?: string;
  receivedAt: string;
}

export type FieldVisitStatus =
  | 'Completed'
  | 'Follow-Up Required'
  | 'Order Booked'
  | 'Escalated'
  | 'Blocked Mock GPS';

export interface FieldVisitRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  clientName: string;
  locationName: string;
  visitStatus: FieldVisitStatus;
  followUpDate?: string;
  followUpNotes: string;
  orderValueINR: number;
  lat: number;
  lng: number;
  accuracyMeters: number;
  altitudeMeters?: number | null;
  speedMps?: number | null;
  isMockProvider: boolean;
  spoofSignals: string[];
  photoWithMetadataDataUrl: string;
  ipAddress: string;
  deviceSignature: string;
  capturedAt: string;
  supervisorReviewedBy?: string;
  supervisorNotes?: string;
  reviewedAt?: string;
}

export interface SupervisorAlertRecord {
  id: string;
  tenantId: string;
  severity: 'critical' | 'high' | 'medium';
  alertType: 'mock_gps_detected' | 'ip_violation' | 'velocity_anomaly' | 'geofence_violation' | 'overdue_followup' | 'biometric_mismatch';
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  title: string;
  detail: string;
  sourceIp?: string;
  lat?: number;
  lng?: number;
  spoofSignals?: string[];
  status: 'open' | 'acknowledged' | 'resolved';
  resolvedBy?: string;
  resolutionNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export type OrgHierarchyTierRole = 'Executive' | 'Supervisor' | 'Manager' | 'Dept Head' | 'Director';

export interface OrgHierarchyNode {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  department: string;
  tierRole: OrgHierarchyTierRole;
  reportsToEmployeeId?: string;
  leaveApprovalLimitDays: number;
  spendApprovalLimitINR: number;
  canOverrideAttendance: boolean;
}

export interface LeavePolicyConfig {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  annualQuotaDays: number;
  accrualPerMonth: number;
  carryForwardMaxDays: number;
  requiresDocAfterDays: number;
  paidLeave: boolean;
  approvalLevelsRequired: 1 | 2 | 3;
}

export interface HolidayCalendarItem {
  id: string;
  tenantId: string;
  date: string; // YYYY-MM-DD
  name: string;
  region: string;
  holidayType: 'national' | 'regional' | 'company';
  optional: boolean;
}

export interface LeaveApprovalStep {
  level: number;
  approverEmployeeId: string;
  approverName: string;
  approverRole: OrgHierarchyTierRole | string;
  status: 'pending' | 'approved' | 'rejected';
  comment?: string;
  actedAt?: string;
}

export interface LeaveRequestRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  region: string;
  leaveTypeCode: string;
  leaveTypeName: string;
  paidLeave: boolean;
  startDate: string;
  endDate: string;
  totalWorkingDays: number;
  holidaysExcluded: string[];
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  currentLevel: number;
  approvalChain: LeaveApprovalStep[];
  createdAt: string;
  updatedAt: string;
}

// ----------------------------------------------------------------------
// Extended ERP: Sales Pipeline, 3-Way Match, Damage/RMA & Aging/Tax
// ----------------------------------------------------------------------

export interface ErpPipelineLineItem {
  sku: string;
  title: string;
  quantity: number;
  unitPriceINR: number;
  gstRatePercent: number;
  lineTotalINR: number;
}

export interface SalesQuoteRecord {
  id: string;
  tenantId: string;
  quoteNumber: string;
  clientName: string;
  clientEmail?: string;
  validUntil: string;
  status: 'draft' | 'sent' | 'accepted' | 'converted';
  items: ErpPipelineLineItem[];
  subtotalINR: number;
  gstAmountINR: number;
  totalINR: number;
  convertedSalesOrderId?: string;
  createdAt: string;
}

export interface SalesOrderRecord {
  id: string;
  tenantId: string;
  orderNumber: string;
  sourceQuoteId?: string;
  clientName: string;
  clientEmail?: string;
  deliveryDate: string;
  status: 'confirmed' | 'dispatched' | 'invoiced';
  items: ErpPipelineLineItem[];
  subtotalINR: number;
  gstAmountINR: number;
  totalINR: number;
  convertedChallanId?: string;
  convertedInvoiceNumber?: string;
  createdAt: string;
}

export interface DeliveryChallanRecord {
  id: string;
  tenantId: string;
  challanNumber: string;
  sourceOrderId: string;
  orderNumber: string;
  clientName: string;
  vehicleNumber?: string;
  transporterName?: string;
  dispatchedAt: string;
  status: 'dispatched' | 'delivered' | 'invoiced';
  items: ErpPipelineLineItem[];
  totalINR: number;
  convertedInvoiceNumber?: string;
}

export interface VendorBillLineComparison {
  sku: string;
  title: string;
  poQty: number;
  grnQty: number;
  billQty: number;
  poUnitCostINR: number;
  billUnitCostINR: number;
  qtyVariance: number;
  priceVarianceINR: number;
  lineStatus: 'matched' | 'qty_variance' | 'price_variance';
}

export interface VendorBillRecord {
  id: string;
  tenantId: string;
  billNumber: string;
  supplierId: string;
  supplierName: string;
  poId: string;
  poNumber: string;
  grnReference?: string;
  billDate: string;
  dueDate: string;
  subtotalINR: number;
  gstInputINR: number;
  tdsSection: 'None' | '194C (1%)' | '194C (2%)' | '194J (10%)' | '194H (5%)';
  tdsAmountINR: number;
  totalBillINR: number;
  netPayableINR: number;
  paidAmountINR: number;
  balancePayableINR: number;
  matchStatus: 'matched' | 'price_variance' | 'qty_variance' | 'pending_match' | 'approved_override';
  varianceINR: number;
  comparisons: VendorBillLineComparison[];
  status: 'open' | 'partial' | 'paid';
  journalEntryId?: string;
  createdAt: string;
}

export type DamageReturnType = 'sales_return_rma' | 'purchase_return_rtv' | 'warehouse_damage';
export type DamageDisposition = 'restock' | 'quarantine' | 'scrap' | 'vendor_return';

export interface DamageReturnRecord {
  id: string;
  tenantId: string;
  noteNumber: string;
  creditNoteNumber?: string;
  returnType: DamageReturnType;
  sku: string;
  title: string;
  quantity: number;
  unitCostINR: number;
  gstRatePercent: number;
  subtotalINR: number;
  gstReversalINR: number;
  totalValueINR: number;
  disposition: DamageDisposition;
  referenceDocNumber?: string;
  sourceOrderId?: string;
  sourceOrderNumber?: string;
  linkedJournalEntryId?: string;
  linkedJournalEntryNumber?: string;
  partyName: string;
  reason: string;
  journalEntryId?: string;
  stockAfterAdjustment?: number;
  createdAt: string;
}

export interface AgingBucketsSummary {
  current: number;
  days_1_30: number;
  days_31_60: number;
  days_61_90: number;
  days_90_plus: number;
  total: number;
  count: number;
}

export interface ArApAgingSnapshot {
  asOfDate: string;
  receivables: AgingBucketsSummary;
  payables: AgingBucketsSummary;
}

export interface TaxComplianceSummary {
  gstr1OutwardTaxableINR: number;
  gstr1OutputCgstINR: number;
  gstr1OutputSgstINR: number;
  gstr1OutputIgstINR: number;
  gstr1TotalOutputGstINR: number;
  gstr3bEligibleItcINR: number;
  gstr3bItcReversalINR: number;
  gstr3bNetItcINR: number;
  netGstPayableINR: number;
  tdsPayableTotalINR: number;
  tdsBySection: Array<{ section: string; amountINR: number; count: number }>;
}

export interface RetainerSchedule {
  id: string;
  tenantId: string;
  contractId?: string;
  title: string;
  clientName: string;
  clientEmail: string;
  amountINR: number;
  gstRatePercent: number;
  frequency: 'monthly' | 'quarterly' | 'annual';
  nextBillingDate: string;
  autoGenerateInvoice: boolean;
  status: 'active' | 'paused' | 'ended';
  renewalReminderDays: number;
  lastBilledAt?: string;
}

// ----------------------------------------------------------------------
// Compliance, Statutory & Renewal Calendar
// ----------------------------------------------------------------------

export type ComplianceCategory =
  | 'gst'
  | 'tds'
  | 'advance_tax'
  | 'roc_mca'
  | 'income_tax'
  | 'license_renewal'
  | 'domain_ssl'
  | 'insurance';

export type CompliancePriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';

export interface ComplianceItem {
  id: string;
  tenantId: string;
  title: string;
  category: ComplianceCategory;
  authority: string;
  applicableEntities: BusinessEntityType[];
  dueDate: string; // YYYY-MM-DD
  frequency: 'monthly' | 'quarterly' | 'annual' | 'one_time';
  status: 'upcoming' | 'in_progress' | 'filed' | 'overdue';
  priority?: CompliancePriorityLevel;
  referenceNumber?: string;
  proofNote?: string;
  estimatedPayableINR?: number;
  completedAt?: string;
  notes?: string;
}

// ----------------------------------------------------------------------
// Solo Founder Cockpit Notes & Telemetry
// ----------------------------------------------------------------------

export interface FounderNoteItem {
  id: string;
  tenantId: string;
  kind: 'priority' | 'decision' | 'meeting_note' | 'weekly_target';
  title: string;
  detail: string;
  status: 'open' | 'done';
  dueDate?: string;
  linkedEntity?: string;
  createdAt: string;
}

export interface IntegrationConnectorHealth {
  id: string;
  category: 'AI Engine' | 'Payments' | 'Messaging' | 'Logistics' | 'Cloud Suites' | 'Hardware' | 'Tax & Compliance';
  name: string;
  description: string;
  status: 'configured_verified' | 'configured_unverified' | 'sandbox_mode' | 'not_configured' | 'error';
  endpoint: string;
  missingEnvVars: string[];
  lastCheckedAt: string;
  latencyMs?: number;
  detail: string;
}

export interface OfflineOutboxItem {
  ownerUid?: string;
  id: string;
  opType: 'upsert' | 'update' | 'delete';
  collectionPath: string;
  docId: string;
  payload?: any;
  tenantId: string;
  idempotencyKey: string;
  sequence?: number;
  createdAt: string;
  retryCount: number;
  status: 'pending' | 'replaying' | 'failed';
  lastError?: string;
}

export interface ConvertedMediaAsset {
  ownerUid?: string;
  id: string;
  tenantId: string;
  purpose: 'logo' | 'favicon' | 'hero' | 'banner' | 'card' | 'product' | 'avatar' | 'library';
  mimeType: 'image/webp' | 'image/avif' | 'image/png';
  originalMimeType?: string;
  formatLabel: string;
  quality?: number;
  width: number;
  height: number;
  originalName: string;
  originalBytes: number;
  convertedBytes: number;
  savedPercent: number;
  dataUrl: string;
  focalPoint?: { x: number; y: number };
  aspectRatio?: CropAspectRatio;
  srcSet?: string;
  variants?: ResponsiveImageVariant[];
  createdAt: string;
}

// ----------------------------------------------------------------------
// Learning Management System (LMS) Domain Types
// ----------------------------------------------------------------------

export type LmsLearnerRole =
  | 'Founder'
  | 'Operator'
  | 'Engineer'
  | 'Creative Director'
  | 'Analyst';

export type LmsSkillLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type LmsPlanTier = 'free' | 'basic' | 'pro';

export type LmsMediaType =
  | 'video'
  | 'drive_slides'
  | 'drive_doc'
  | 'drive_pdf'
  | 'drive_sheet'
  | 'drive_folder';

export interface LmsQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LmsLesson {
  id: string;
  moduleId: string;
  title: string;
  summary: string;
  order: number;
  mediaType: LmsMediaType;
  requiredPlan: LmsPlanTier;
  durationMinutes: number;
  xpReward: number;
  skillTag: string;
  youtubeVideoId?: string;
  youtubePlaylistId?: string;
  driveFileId?: string;
  driveFileName?: string;
  driveMimeType?: string;
  driveResourceType?: 'file' | 'folder';
  driveWebViewLink?: string;
  slidesContent?: { title: string; bullets: string[]; speakerNote: string }[];
  docSections?: { heading: string; body: string }[];
  pdfSummary?: { pages: number; outline: string[]; keyTakeaways: string[] };
  quiz?: {
    id: string;
    passingScore: number;
    questions: LmsQuizQuestion[];
  };
}

export interface LmsMappedDriveResource {
  id: string;
  fileId: string;
  name: string;
  mimeType: string;
  kindLabel: 'Slides / PPT' | 'Docs / DOC' | 'Sheets / XLS' | 'PDF' | 'Folder';
  resourceType: 'file' | 'folder';
  embedUrl: string;
  webViewLink?: string;
  learningPathId: string;
  courseId?: string;
  moduleId?: string;
  requiredPlan: LmsPlanTier;
  mappedAt: string;
  mappedBy?: string;
}

export interface LmsModule {
  id: string;
  courseId: string;
  title: string;
  description: string;
  order: number;
  requiredPlan: LmsPlanTier;
  youtubePlaylistId?: string;
  youtubePlaylistTitle?: string;
  driveFolderTag?: string;
  lessons: LmsLesson[];
}

export interface LmsCourse {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  skillLevel: LmsSkillLevel;
  targetRoles: LmsLearnerRole[];
  requiredPlan: LmsPlanTier;
  oneTimePriceINR: number;
  estimatedHours: number;
  badgeRewardId: string;
  modules: LmsModule[];
}

export interface LmsLearningPath {
  id: string;
  title: string;
  description: string;
  targetRole: LmsLearnerRole;
  skillLevel: LmsSkillLevel;
  goalTag: string;
  courseIds: string[];
  mappedResources?: LmsMappedDriveResource[];
}

export interface LmsLessonProgress {
  lessonId: string;
  courseId: string;
  watchSeconds: number;
  totalSeconds: number;
  completionPercent: number;
  pauseCount: number;
  seekEvents: number;
  maxValidPositionSec: number;
  driveMaterialRead: boolean;
  quizScore?: number;
  quizPassed?: boolean;
  completed: boolean;
  completedAt?: string;
}

export interface LmsBadge {
  id: string;
  title: string;
  description: string;
  xpBonus: number;
  requiredPlan?: LmsPlanTier;
  criteria: string;
}

export interface LmsGamificationState {
  xp: number;
  level: number;
  levelTitle: string;
  streakDays: number;
  longestStreak: number;
  lastActiveDate: string;
  unlockedBadgeIds: string[];
}

export interface LmsBillingInvoice {
  id: string;
  description: string;
  amountINR: number;
  date: string;
  method: string;
  status: 'paid' | 'refunded';
}

export interface LmsBillingState {
  plan: LmsPlanTier;
  status: 'active' | 'expired';
  renewalDate: string;
  unlockedCourseIds: string[];
  invoices: LmsBillingInvoice[];
}

export interface LmsLearnerProfile {
  onboarded: boolean;
  name: string;
  email: string;
  role: LmsLearnerRole;
  skillLevel: LmsSkillLevel;
  goals: string[];
  assignedPathId: string;
  cohort: string;
}

export interface LmsLeaderboardEntry {
  id: string;
  name: string;
  role: LmsLearnerRole;
  cohort: string;
  plan: LmsPlanTier;
  xp: number;
  level: number;
  streakDays: number;
  avgQuizScore: number;
  learningHours: number;
  isCurrentUser?: boolean;
}

// ----------------------------------------------------------------------
// Multi-Industry Vertical Operations & Live Landing Showcase Types
// ----------------------------------------------------------------------

export type VerticalDomainId =
  | 'hospitality'
  | 'pharma_health'
  | 'agro_dairy'
  | 'auto_electronics'
  | 'institution_logistics'
  | 'specialized_india'
  | 'manufacturing_bom'
  | 'real_estate_boq'
  | 'jewellery_bullion'
  | 'salon_studio';

export interface VerticalOperationalRecord {
  id: string;
  tenantId: string;
  domain: VerticalDomainId;
  subType: string;
  referenceCode: string;
  title: string;
  partyName: string;
  status: string;
  amountINR: number;
  taxRatePercent?: number;
  metadata: Record<string, string | number | boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface IndustryLandingPreset {
  eyebrow: string;
  headline: string;
  subheadline: string;
  primaryCtaText: string;
  secondaryCtaText: string;
  stats: Array<{
    value: string;
    label: string;
    context: string;
  }>;
  capabilities: Array<{
    number: string;
    title: string;
    description: string;
    outcome: string;
    badgeCategory: string;
  }>;
}

// ----------------------------------------------------------------------
// Asset & Inventory QR Engine + Field Expense Workflow Types
// ----------------------------------------------------------------------

export type AssetQrItemKind = 'product' | 'asset';
export type AssetOperationalStatus =
  | 'In Stock'
  | 'Deployed'
  | 'In Transit'
  | 'Maintenance'
  | 'Damaged';
export type QrMovementAction =
  | 'stock_in'
  | 'stock_out'
  | 'transfer'
  | 'audit_count'
  | 'status_update';

export interface AssetQrTagRecord {
  id: string;
  tenantId: string;
  kind: AssetQrItemKind;
  productId?: string;
  skuOrCode: string;
  title: string;
  category: string;
  location: string;
  custodian: string;
  status: AssetOperationalStatus;
  quantityOnHand: number;
  qrPayload: string;
  lastScannedAt?: string;
  lastScannedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QrScanMovementLog {
  id: string;
  tenantId: string;
  tagId: string;
  skuOrCode: string;
  title: string;
  kind: AssetQrItemKind;
  action: QrMovementAction;
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  previousStatus: AssetOperationalStatus;
  newStatus: AssetOperationalStatus;
  location: string;
  scannedBy: string;
  notes: string;
  sourceMethod: 'camera_qr' | 'image_qr' | 'manual_payload';
  scannedAt: string;
}

export type FieldExpenseCategory =
  | 'Fuel & Conveyance'
  | 'Client Meals'
  | 'Travel & Lodging'
  | 'Site Consumables'
  | 'Courier & Freight'
  | 'Misc Field Expense';

export type FieldExpenseStatus = 'pending' | 'approved' | 'rejected';

export interface FieldExpenseClaimRecord {
  id: string;
  tenantId: string;
  claimNumber: string;
  employeeId: string;
  employeeName: string;
  fieldVisitId?: string;
  visitClientName: string;
  visitLocationName: string;
  visitDate: string;
  expenseDate: string;
  category: FieldExpenseCategory;
  vendorName: string;
  subtotalINR: number;
  gstRatePercent: number;
  gstAmountINR: number;
  totalINR: number;
  itcEligible: boolean;
  receiptFileName: string;
  receiptDataUrl: string;
  notes: string;
  status: FieldExpenseStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
  expenseRecordId?: string;
  journalEntryId?: string;
  journalEntryNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export type BlockLayoutVariant = 'split' | 'grid' | 'bento' | 'asymmetric' | 'centered';
export type BlockContainerWidth = 'narrow' | 'standard' | 'wide' | 'full';
export type BlockPaddingY = 'compact' | 'balanced' | 'editorial';
export type BlockTextAlign = 'left' | 'center' | 'right';
export type BlockSurfaceStyle = 'flat' | 'elevated' | 'glass' | 'gradient' | 'contrast_band' | 'framed';
export type BlockPatternType = 'none' | 'dots' | 'grid' | 'diagonal' | 'mesh' | 'rings';
export type BlockDividerStyle = 'none' | 'hairline' | 'gradient_fade' | 'angled';
export type BlockCardStyle = 'inherit' | 'flat_hairline' | 'elevated_3d' | 'frosted_glass' | 'editorial_clean';
export type BlockShadowLevel = 'none' | 'subtle' | 'elevated' | 'dramatic';
export type BlockBorderStyle = 'solid' | 'dashed' | 'double' | 'none';
export type BlockHeadingStyle = 'inherit' | 'display_editorial' | 'geometric_bold' | 'mono_technical' | 'serif_classic';
export type BlockEntranceMotion = 'fade_up' | 'slide_left' | 'slide_right' | 'scale_pop' | 'perspective_3d' | 'none';
export type BlockTiltMode = 'inherit' | 'force_on' | 'force_off';

export interface LandingBlockCustomization {
  layoutVariant: BlockLayoutVariant;
  columns: 'auto' | 1 | 2 | 3 | 4;
  containerWidth: BlockContainerWidth;
  paddingY: BlockPaddingY;
  textAlign: BlockTextAlign;
  surfaceStyle: BlockSurfaceStyle;
  pattern: BlockPatternType;
  patternOpacity: number;
  dividerTop: BlockDividerStyle;
  dividerBottom: BlockDividerStyle;
  colors: {
    overrideEnabled: boolean;
    backgroundColor: string;
    surfaceColor: string;
    textColor: string;
    mutedTextColor: string;
    headingColor: string;
    accentColor: string;
    gradientFrom: string;
    gradientTo: string;
    gradientAngleDeg: number;
  };
  cardAndBorder: {
    cardStyle: BlockCardStyle;
    radiusPx: number;
    shadowLevel: BlockShadowLevel;
    borderStyle: BlockBorderStyle;
    borderWidthPx: number;
    glowRing: boolean;
  };
  typography: {
    headingStyleOverride: BlockHeadingStyle;
    headingGradient: boolean;
    headingScale: number;
    kickerOverride: string;
  };
  motion: {
    entrance: BlockEntranceMotion;
    durationMs: number;
    staggerMs: number;
    tiltMode: BlockTiltMode;
    tiltDepthDeg: number;
    scrollPerspectiveIntensity?: number;
  };
  presetId?: string;
}


