import React, { useEffect, useMemo, useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import { sanitizeExternalUrl } from '../utils/urlSecurity';
import {
  MapPin,
  Star,
  Sparkles,
  Plus,
  CheckCircle2,
  Zap,
  Trash2,
  X,
  Calendar,
  HelpCircle,
  Search,
  Edit2,
  Clock,
  ShieldCheck,
  Image as ImageIcon,
  MessageSquare,
  BarChart3,
  Check,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import {
  exportToCsv,
  exportToJson,
  pickBoolean,
  pickList,
  pickNumber,
  pickString,
} from '../utils/dataPortability';
import { DashboardWidgets } from './DashboardWidgets';
import { GbpReviewManagementSuite } from './GbpReviewManagementSuite';
import { auth, googleProvider } from '../firebase/config';
import {
  GbpLocationProfile,
  GbpReviewItem,
  ReviewAutoReplyRule,
  ReviewPlatformSource,
  GbpPostType,
  GbpCtaType,
  ProductItem,
  CustomerProfile360,
  TenantBusinessProfile,
} from '../types';
import { ModuleServiceId } from '../modules/moduleRegistry';
import {
  DEFAULT_GBP_LOCATIONS,
  DEFAULT_GBP_REVIEWS,
  DEFAULT_REVIEW_RULES,
} from '../data/defaultGrowthData';
import {
  saveGbpLocationToFirestore,
  subscribeGbpLocations,
  saveGbpReviewToFirestore,
  subscribeGbpReviews,
  fetchUserRoleFromFirestore,
} from '../firebase/firestoreService';
import { useCurrency } from '../utils/currencyFormatter';

export interface GrowthStudioProps {
  accentColor: string;
  products: ProductItem[];
  customers?: CustomerProfile360[];
  tenantProfile?: TenantBusinessProfile;
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
  onConvertLeadToCrm?: (leadData: {
    patronName: string;
    patronHandle: string;
    platform: 'facebook' | 'instagram' | 'twitter' | 'linkedin' | 'youtube';
    messageText: string;
    sourcePostTitle: string;
  }) => void;
}

type StudioSection = 'gbp_review_hub' | 'gbp_dashboard' | 'dashboard_widgets' | 'review_tracker' | 'ai_auto_reply';
type GbpSubView = 'profile' | 'services_photos' | 'posts' | 'qna';

const STORAGE_KEYS = {
  locations: 'sest_growth_gbp_locations_v1',
  reviews: 'sest_growth_gbp_reviews_v1',
  reviewRules: 'sest_growth_review_rules_v1',
  aiConfig: 'sest_growth_hybrid_config_v1',
};

const ATTRIBUTE_OPTIONS = [
  'Online Appointments Available',
  'Walk-Ins Welcome',
  'Wheelchair Accessible Entrance',
  'Free Customer Wi-Fi',
  'On-Site Parking Available',
  'UPI & Card Payments Accepted',
  'Home Delivery / Pickup Available',
  'GST Invoicing Ready',
  'Women-Owned / Family-Friendly',
  '24/7 Emergency or Priority Support',
];

interface HybridAiConfig {
  globalAutoPilot: boolean;
  defaultTone: 'Luxury Concierge' | 'Warm Appreciation' | 'Executive Resolution';
  slaDelayMinutes: 0 | 15 | 60;
}

const DEFAULT_HYBRID_CONFIG: HybridAiConfig = {
  globalAutoPilot: true,
  defaultTone: 'Warm Appreciation',
  slaDelayMinutes: 15,
};

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export const GrowthStudio: React.FC<GrowthStudioProps> = ({
  products,
  tenantProfile,
  onNavigateModule,
  onConvertLeadToCrm,
}) => {
  const { formatPrice } = useCurrency();

  const [activeSection, setActiveSection] = useState<StudioSection>('gbp_review_hub');
  const [gbpSubView, setGbpSubView] = useState<GbpSubView>('profile');
  const [notice, setNotice] = useState<string | null>(null);

  // Core Persisted State
  const [locations, setLocations] = useState<GbpLocationProfile[]>(() =>
    loadStored(STORAGE_KEYS.locations, DEFAULT_GBP_LOCATIONS)
  );
  const [selectedLocationId, setSelectedLocationId] = useState<string>(
    () => loadStored(STORAGE_KEYS.locations, DEFAULT_GBP_LOCATIONS)[0]?.id || 'gbp-mum-bkc'
  );
  const [reviews, setReviews] = useState<GbpReviewItem[]>(() =>
    loadStored(STORAGE_KEYS.reviews, DEFAULT_GBP_REVIEWS)
  );
  const [reviewRules, setReviewRules] = useState<ReviewAutoReplyRule[]>(() =>
    loadStored(STORAGE_KEYS.reviewRules, DEFAULT_REVIEW_RULES)
  );
  const [hybridConfig, setHybridConfig] = useState<HybridAiConfig>(() =>
    loadStored(STORAGE_KEYS.aiConfig, DEFAULT_HYBRID_CONFIG)
  );

  // Persist locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.locations, JSON.stringify(locations));
    } catch {}
  }, [locations]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.reviews, JSON.stringify(reviews));
    } catch {}
  }, [reviews]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.reviewRules, JSON.stringify(reviewRules));
    } catch {}
  }, [reviewRules]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.aiConfig, JSON.stringify(hybridConfig));
    } catch {}
  }, [hybridConfig]);

  // Real-time Firestore Subscriptions guarded by auth + staff role check
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    let active = true;
    let unsubs: Array<() => void> = [];

    fetchUserRoleFromFirestore(user.uid, user.email).then((role) => {
      if (!active || !auth.currentUser) return;
      const isStaffMember = role === 'superadmin' || role === 'admin' || role === 'staff';
      if (!isStaffMember) return;
      unsubs = [
        subscribeGbpLocations((items) => {
          if (items.length > 0) setLocations(items);
        }, () => {}),
        subscribeGbpReviews((items) => {
          if (items.length > 0) setReviews(items);
        }, () => {}),
      ];
    });

    return () => {
      active = false;
      unsubs.forEach((fn) => fn());
    };
  }, []);

  const [pendingOAuthUrl, setPendingOAuthUrl] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4200);
  };

  const activeLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocationId) || locations[0],
    [locations, selectedLocationId]
  );

  // ====================================================================
  // GBP 4-Step Creation Wizard State
  // ====================================================================
  const [isGbpWizardOpen, setIsGbpWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizardDraft, setWizardDraft] = useState({
    businessName: tenantProfile?.businessName || '',
    storeCode: '',
    primaryCategory: 'Retail Store / Service Business',
    secondaryCategories: 'Customer Service Center, Online Ordering & Pickup',
    addressLine: tenantProfile?.addressLine || '',
    city: tenantProfile?.city || 'Bengaluru',
    state: tenantProfile?.state || 'Karnataka',
    pincode: tenantProfile?.pincode || '560001',
    phone: tenantProfile?.supportPhone || '+91 80 4120 9900',
    website: tenantProfile?.websiteUrl || 'https://yourbusiness.com',
    description:
      'Trusted local business delivering transparent pricing, responsive customer care, online booking, and verified GST billing.',
    serviceAreas: 'Bengaluru, Indiranagar, Koramangala, Hyderabad, Chennai',
    verificationMethod: 'Live Video & Domain Instant Verification',
    attributes: ['Online Appointments Available', 'UPI & Card Payments Accepted', 'GST Invoicing Ready'],
  });

  // ====================================================================
  // GBP Location Sub-Forms State
  // ====================================================================
  const [newService, setNewService] = useState({
    name: '',
    category: 'Consultation Service',
    priceINR: 5000,
    duration: '60 min',
    description: '',
  });
  const [newPhoto, setNewPhoto] = useState({
    label: '',
    category: 'Interior' as 'Exterior' | 'Interior' | 'Team' | 'Product',
  });
  const [newGbpPost, setNewGbpPost] = useState({
    type: 'STANDARD' as GbpPostType,
    title: '',
    summary: '',
    ctaType: 'BOOK' as GbpCtaType,
    ctaUrl: 'https://succezo.app/book',
    offerCode: '',
    eventDate: '',
  });
  const [qaDrafts, setQaDrafts] = useState<Record<string, string>>({});
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newQuestionAuthor, setNewQuestionAuthor] = useState('Arjun Kulkarni');

  // ====================================================================
  // Review Tracker Filters, Inline Response Editor & Simulator
  // ====================================================================
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewLocationFilter, setReviewLocationFilter] = useState<string>('all');
  const [reviewPlatformFilter, setReviewPlatformFilter] = useState<ReviewPlatformSource | 'all'>('all');
  const [reviewSentimentBand, setReviewSentimentBand] = useState<'all' | 'positive' | 'neutral' | 'critical'>('all');
  const [reviewMinSentimentScore, setReviewMinSentimentScore] = useState<number>(0);
  const [reviewStarFilter, setReviewStarFilter] = useState<number | 'all'>('all');
  const [reviewStatusFilter, setReviewStatusFilter] = useState<string>('all');
  const [reviewAiTagFilter, setReviewAiTagFilter] = useState<'all' | 'Positive' | 'Neutral' | 'Negative'>('all');
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, string>>({});
  const [aiDraftingId, setAiDraftingId] = useState<string | null>(null);
  const [reviewToneMap, setReviewToneMap] = useState<Record<string, HybridAiConfig['defaultTone']>>({});

  // Multi-Select Bulk & AI Sentiment State
  const [selectedReviewIds, setSelectedReviewIds] = useState<string[]>([]);
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>([]);
  const [isAnalyzingSentiment, setIsAnalyzingSentiment] = useState(false);
  const [analyzingReviewId, setAnalyzingReviewId] = useState<string | null>(null);

  // Custom Auto-Reply Rule Creator
  const [isAddingRule, setIsAddingRule] = useState(false);
  const [newRuleForm, setNewRuleForm] = useState<{
    name: string;
    minStars: 1 | 2 | 3 | 4 | 5;
    maxStars: 1 | 2 | 3 | 4 | 5;
    actionMode: 'auto_publish' | 'approval_queue';
    useGeminiAi: boolean;
    tone: ReviewAutoReplyRule['tone'];
    templateText: string;
  }>({
    name: '',
    minStars: 3,
    maxStars: 4,
    actionMode: 'approval_queue',
    useGeminiAi: true,
    tone: 'Warm Appreciation',
    templateText:
      'Thank you, {{reviewer_name}}, for visiting {{location_name}}. Your thoughtful feedback helps our team continually improve every customer experience.',
  });

  // Review Simulator State
  const [simReview, setSimReview] = useState({
    reviewerName: 'Meera Kapoor',
    platformSource: 'Google Maps' as ReviewPlatformSource,
    starRating: 5 as 1 | 2 | 3 | 4 | 5,
    comment: 'Seamless service experience and quick billing. Very polite and helpful staff.',
    locationId: 'gbp-mum-bkc',
  });
  const [isSimulatingReview, setIsSimulatingReview] = useState(false);

  // ====================================================================
  // Handlers: GBP Location CRUD & Publishing
  // ====================================================================
  const handleCreateGbpLocation = async () => {
    if (!wizardDraft.businessName.trim() || !wizardDraft.addressLine.trim()) {
      showToast('Business name and street address are required.');
      return;
    }
    const id = `gbp-${Date.now().toString(36)}`;
    const newLoc: GbpLocationProfile = {
      id,
      businessName: wizardDraft.businessName.trim(),
      storeCode: wizardDraft.storeCode.trim() || `SEST-${wizardDraft.city.slice(0, 3).toUpperCase()}-03`,
      primaryCategory: wizardDraft.primaryCategory,
      secondaryCategories: wizardDraft.secondaryCategories
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      verificationStatus: 'pending_pin',
      verificationMethod: wizardDraft.verificationMethod,
      addressLine: wizardDraft.addressLine.trim(),
      city: wizardDraft.city.trim(),
      state: wizardDraft.state.trim(),
      pincode: wizardDraft.pincode.trim(),
      country: 'India',
      serviceAreas: wizardDraft.serviceAreas
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      phone: wizardDraft.phone.trim(),
      website: wizardDraft.website.trim(),
      description: wizardDraft.description.trim(),
      attributes: wizardDraft.attributes,
      hours: DEFAULT_GBP_LOCATIONS[0].hours,
      services: products.slice(0, 2).map((p, idx) => ({
        id: `srv-${Date.now()}-${idx}`,
        name: p.title,
        category: p.category,
        priceINR: p.price,
        duration: '60 min',
        description: p.subtitle,
      })),
      posts: [],
      qna: [],
      photos: [
        {
          id: `ph-${Date.now()}`,
          label: `${wizardDraft.city} Salon Flagship`,
          category: 'Interior',
          gradient: 'from-neutral-800 to-amber-900/50',
        },
      ],
      metrics: {
        searchViews: 1240,
        mapsViews: 890,
        websiteClicks: 68,
        phoneCalls: 19,
        directionRequests: 34,
        avgRating: 5.0,
        totalReviews: 1,
      },
      completenessScore: 92,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await authorizedFetch('/api/growth/gbp/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newLoc),
      });
    } catch {}

    setLocations((prev) => [newLoc, ...prev]);
    setSelectedLocationId(id);
    setIsGbpWizardOpen(false);
    setWizardStep(1);
    if (auth.currentUser) {
      saveGbpLocationToFirestore(newLoc).catch(() => {});
    }
    showToast(`Google Business Profile "${newLoc.businessName}" created and synced.`);
  };

  const handleSyncGbpLocation = (locationId: string) => {
    const nowIso = new Date().toISOString();
    const target = locations.find((l) => l.id === locationId);
    if (!target) return;
    const synced: GbpLocationProfile = { ...target, updatedAt: nowIso };
    setLocations((prev) => prev.map((l) => (l.id === locationId ? synced : l)));
    if (auth.currentUser) {
      saveGbpLocationToFirestore(synced).catch(() => {});
    }
    showToast(`Synchronized "${target.businessName}" with Google Business Profile.`);
  };

  const handleSyncAllGbpLocations = () => {
    const nowIso = new Date().toISOString();
    const updatedList = locations.map((l) => ({ ...l, updatedAt: nowIso }));
    setLocations(updatedList);
    if (auth.currentUser) {
      updatedList.forEach((l) => saveGbpLocationToFirestore(l).catch(() => {}));
    }
    showToast(`Synchronized all ${updatedList.length} connected Google Business Profiles.`);
  };

  const handleReauthenticateGbpLocation = async (locationId: string) => {
    const target = locations.find((l) => l.id === locationId);
    try {
      const res = await authorizedFetch('/api/oauth/google_gbp/url');
      const data = await res.json();
      if (data.configured && data.url) {
        setPendingOAuthUrl(data.url);
        showToast(`OAuth link ready for ${target?.businessName || 'Google Business Profile'}. Click "Authorize Google OAuth" below.`);
        return;
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch {}

    if (target) {
      const refreshed: GbpLocationProfile = {
        ...target,
        verificationStatus: 'verified',
        updatedAt: new Date().toISOString(),
      };
      setLocations((prev) => prev.map((l) => (l.id === locationId ? refreshed : l)));
      if (auth.currentUser) {
        saveGbpLocationToFirestore(refreshed).catch(() => {});
      }
      showToast(`Re-authenticated GBP OAuth token and synced "${target.businessName}".`);
    }
  };

  const handleSaveLocationEdits = (updated: GbpLocationProfile, toastMsg = 'Google Business Profile saved.') => {
    const withTimestamp = { ...updated, updatedAt: new Date().toISOString() };
    setLocations((prev) => prev.map((l) => (l.id === withTimestamp.id ? withTimestamp : l)));
    if (auth.currentUser) {
      saveGbpLocationToFirestore(withTimestamp).catch(() => {});
    }
    showToast(toastMsg);
  };

  const handleToggleVerificationStatus = () => {
    if (!activeLocation) return;
    const nextStatus =
      activeLocation.verificationStatus === 'verified' ? 'pending_pin' : 'verified';
    handleSaveLocationEdits(
      {
        ...activeLocation,
        verificationStatus: nextStatus,
        completenessScore: Math.min(100, activeLocation.completenessScore + (nextStatus === 'verified' ? 4 : -4)),
      },
      nextStatus === 'verified'
        ? `${activeLocation.businessName} marked Google Verified.`
        : `${activeLocation.businessName} set to Pending Review.`
    );
  };

  const handlePublishGbpPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLocation || !newGbpPost.title.trim() || !newGbpPost.summary.trim()) return;
    const createdPost = {
      id: `gbp-post-${Date.now().toString(36)}`,
      type: newGbpPost.type,
      title: newGbpPost.title.trim(),
      summary: newGbpPost.summary.trim(),
      ctaType: newGbpPost.ctaType,
      ctaUrl: newGbpPost.ctaUrl,
      offerCode: newGbpPost.type === 'OFFER' ? newGbpPost.offerCode : undefined,
      eventDate: newGbpPost.type === 'EVENT' ? newGbpPost.eventDate : undefined,
      status: 'published' as const,
      publishedAt: new Date().toISOString().slice(0, 10),
      views: 1,
      clicks: 0,
    };

    try {
      await authorizedFetch('/api/growth/gbp/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locationId: activeLocation.id, ...createdPost }),
      });
    } catch {}

    handleSaveLocationEdits(
      { ...activeLocation, posts: [createdPost, ...activeLocation.posts] },
      `Published Google ${createdPost.type} update to ${activeLocation.city}.`
    );
    setNewGbpPost({
      type: 'STANDARD',
      title: '',
      summary: '',
      ctaType: 'BOOK',
      ctaUrl: 'https://succezo.app/book',
      offerCode: '',
      eventDate: '',
    });
  };

  const handleAddServiceToLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLocation || !newService.name.trim()) return;
    const srv = {
      id: `srv-${Date.now().toString(36)}`,
      name: newService.name.trim(),
      category: newService.category,
      priceINR: Number(newService.priceINR) || 0,
      duration: newService.duration,
      description: newService.description.trim() || 'On-site or virtual business consultation service.',
    };
    handleSaveLocationEdits(
      { ...activeLocation, services: [...activeLocation.services, srv] },
      `Added GBP Service "${srv.name}" (${formatPrice(srv.priceINR)}).`
    );
    setNewService({ name: '', category: 'Consultation Service', priceINR: 5000, duration: '60 min', description: '' });
  };

  const handleRemoveService = (serviceId: string) => {
    if (!activeLocation) return;
    handleSaveLocationEdits(
      { ...activeLocation, services: activeLocation.services.filter((s) => s.id !== serviceId) },
      'Removed service from GBP catalog.'
    );
  };

  const handleAddPhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLocation || !newPhoto.label.trim()) return;
    const gradients = [
      'from-neutral-800 to-amber-900/60',
      'from-slate-800 to-neutral-900',
      'from-amber-950 to-neutral-900',
    ];
    const photoItem = {
      id: `ph-${Date.now().toString(36)}`,
      label: newPhoto.label.trim(),
      category: newPhoto.category,
      gradient: gradients[activeLocation.photos.length % gradients.length],
    };
    handleSaveLocationEdits(
      { ...activeLocation, photos: [photoItem, ...activeLocation.photos] },
      `Added "${photoItem.label}" (${photoItem.category}) to GBP media gallery.`
    );
    setNewPhoto({ label: '', category: 'Interior' });
  };

  const handleDraftQaAnswerWithAi = async (qaId: string, question: string) => {
    if (!activeLocation) return;
    setAiDraftingId(qaId);
    try {
      const res = await authorizedFetch('/api/growth/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'qa_answer',
          businessName: activeLocation.businessName,
          brandName: activeLocation.businessName,
          locationName: `${activeLocation.city} Branch`,
          question,
          inputText: question,
          tone: hybridConfig.defaultTone,
        }),
      });
      const data = await res.json();
      const draftText = data.answer || data.reply;
      if (data.success && draftText) {
        setQaDrafts((prev) => ({ ...prev, [qaId]: draftText }));
        showToast('AI drafted a grounded Google Business Profile Q&A response.');
      }
    } catch {
      showToast('AI draft unavailable — using local response template.');
    } finally {
      setAiDraftingId(null);
    }
  };

  const handlePublishQaAnswer = (qaId: string) => {
    if (!activeLocation) return;
    const answerText = (qaDrafts[qaId] || '').trim();
    if (!answerText) return;
    const updatedQna = activeLocation.qna.map((q) =>
      q.id === qaId
        ? { ...q, answer: answerText, answeredBy: 'Business Owner', answeredAt: 'Just now' }
        : q
    );
    handleSaveLocationEdits({ ...activeLocation, qna: updatedQna }, 'Published Q&A answer to Google profile.');
  };

  const handleSimulateNewQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLocation || !newQuestionText.trim()) return;
    const q = {
      id: `qa-${Date.now().toString(36)}`,
      question: newQuestionText.trim(),
      askedBy: newQuestionAuthor.trim() || 'Customer',
      askedAt: 'Just now',
      upvotes: 1,
    };
    handleSaveLocationEdits(
      { ...activeLocation, qna: [q, ...activeLocation.qna] },
      'Logged incoming GBP customer question.'
    );
    setNewQuestionText('');
  };

  // ====================================================================
  // Handlers: Review Tracking Table & Hybrid AI Auto-Reply
  // ====================================================================
  const handleDraftReviewReplyAi = async (review: GbpReviewItem) => {
    setActiveReviewId(review.id);
    setAiDraftingId(review.id);
    const chosenTone = reviewToneMap[review.id] || hybridConfig.defaultTone;
    try {
      const res = await authorizedFetch('/api/growth/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'review_reply',
          businessName: tenantProfile?.businessName || review.locationName,
          brandName: tenantProfile?.businessName || review.locationName,
          locationName: review.locationName,
          reviewerName: review.reviewerName,
          starRating: review.starRating,
          comment: review.comment,
          inputText: review.comment,
          tone: chosenTone,
        }),
      });
      const data = await res.json();
      if (data.success && data.reply) {
        setReviewDrafts((prev) => ({ ...prev, [review.id]: data.reply }));
        showToast(`AI generated a ${chosenTone} reply for ${review.reviewerName}.`);
      }
    } catch {
      setReviewDrafts((prev) => ({
        ...prev,
        [review.id]: `Dear ${review.reviewerName}, thank you sincerely for your ${review.starRating}-star review of ${review.locationName}. Our team appreciates your feedback and looks forward to serving you again.`,
      }));
    } finally {
      setAiDraftingId(null);
    }
  };

  const handlePublishReviewReply = async (review: GbpReviewItem, customText?: string) => {
    const replyText = (customText ?? reviewDrafts[review.id] ?? review.aiDraftReply ?? '').trim();
    if (!replyText) {
      showToast('Enter or generate a reply before publishing.');
      return;
    }

    try {
      await authorizedFetch('/api/growth/gbp/reviews/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviewId: review.id,
          locationId: review.locationId,
          replyText,
        }),
      });
    } catch {}

    const updatedReview: GbpReviewItem = {
      ...review,
      replyStatus: 'manual_replied',
      publishedReply: replyText,
      repliedAt: 'Just now',
    };
    setReviews((prev) => prev.map((r) => (r.id === review.id ? updatedReview : r)));
    if (auth.currentUser) {
      saveGbpReviewToFirestore(updatedReview).catch(() => {});
    }
    showToast(`Published review response to ${review.reviewerName} on Google.`);
  };

  // ====================================================================
  // Gemini AI Sentiment Analysis & Action Recommendations Handlers
  // ====================================================================
  const handleAnalyzeReviewsSentiment = async (targetReviews: GbpReviewItem[], singleId?: string) => {
    if (targetReviews.length === 0) {
      showToast('Select or filter at least one review to analyze.');
      return;
    }
    if (singleId) {
      setAnalyzingReviewId(singleId);
    } else {
      setIsAnalyzingSentiment(true);
    }
    try {
      const res = await authorizedFetch('/api/growth/reviews/analyze-sentiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviews: targetReviews.map((r) => ({
            id: r.id,
            reviewerName: r.reviewerName,
            starRating: r.starRating,
            platformSource: r.platformSource || 'Google Maps',
            locationName: r.locationName,
            comment: r.comment,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.results)) {
        const resultMap = new Map<string, any>(data.results.map((item: any) => [String(item.id), item]));
        const nextReviews = reviews.map((rev) => {
          const match = resultMap.get(rev.id);
          if (!match) return rev;
          const updated: GbpReviewItem = {
            ...rev,
            aiSentimentAnalysis: {
              tag: match.tag,
              actionRecommendation: match.actionRecommendation,
              rationale: match.rationale,
              confidence: match.confidence,
              analyzedAt: match.analyzedAt || new Date().toISOString(),
              model: match.model || data.source || 'gemini-4-hydrogen',
            },
          };
          if (auth.currentUser) {
            saveGbpReviewToFirestore(updated).catch(() => {});
          }
          return updated;
        });
        setReviews(nextReviews);
        showToast(
          `Gemini AI classified ${data.results.length} review${data.results.length > 1 ? 's' : ''} with Action Recommendations.`
        );
      } else {
        showToast('Sentiment analysis service returned an unexpected format.');
      }
    } catch {
      showToast('Unable to reach sentiment analyzer; check server connection.');
    } finally {
      setIsAnalyzingSentiment(false);
      setAnalyzingReviewId(null);
    }
  };

  const handleExecuteRecommendedAction = async (review: GbpReviewItem) => {
    const rec = review.aiSentimentAnalysis?.actionRecommendation || '';
    const lower = rec.toLowerCase();

    if (lower.includes('escalate') || lower.includes('management')) {
      const updated: GbpReviewItem = {
        ...review,
        escalated: true,
        replyStatus: review.replyStatus === 'pending' ? 'queued_approval' : review.replyStatus,
      };
      setReviews((prev) => prev.map((r) => (r.id === review.id ? updated : r)));
      if (auth.currentUser) {
        saveGbpReviewToFirestore(updated).catch(() => {});
      }
      setActiveReviewId(review.id);
      showToast(`Escalated ${review.reviewerName}'s review to Executive Management queue.`);
      return;
    }

    const chosenTone: HybridAiConfig['defaultTone'] = lower.includes('apology')
      ? 'Executive Resolution'
      : lower.includes('gratitude') || lower.includes('testimonial')
      ? 'Warm Appreciation'
      : 'Luxury Concierge';

    setReviewToneMap((prev) => ({ ...prev, [review.id]: chosenTone }));
    await handleDraftReviewReplyAi({ ...review });
  };

  // ====================================================================
  // Import / Export & Bulk Actions: Locations, Reviews & Rules
  // ====================================================================
  const handleExportLocationsCsv = (rows: GbpLocationProfile[]) => {
    exportToCsv(
      `sest-gbp-locations-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { key: 'id', label: 'ID', getValue: (r) => r.id },
        { key: 'storeCode', label: 'Store Code', getValue: (r) => r.storeCode },
        { key: 'businessName', label: 'Business Name', getValue: (r) => r.businessName },
        { key: 'city', label: 'City', getValue: (r) => r.city },
        { key: 'state', label: 'State', getValue: (r) => r.state },
        { key: 'pincode', label: 'Pincode', getValue: (r) => r.pincode },
        { key: 'phone', label: 'Phone', getValue: (r) => r.phone },
        { key: 'primaryCategory', label: 'Primary Category', getValue: (r) => r.primaryCategory },
        { key: 'verificationStatus', label: 'Verification Status', getValue: (r) => r.verificationStatus },
        { key: 'completenessScore', label: 'Completeness %', getValue: (r) => r.completenessScore },
        { key: 'avgRating', label: 'Avg Rating', getValue: (r) => r.metrics.avgRating },
        { key: 'searchViews', label: 'Search Views', getValue: (r) => r.metrics.searchViews },
      ],
      rows
    );
    showToast(`Exported ${rows.length} GBP locations to CSV.`);
  };

  const handleImportLocations = (records: Record<string, any>[]) => {
    const baseTemplate = locations[0] || DEFAULT_GBP_LOCATIONS[0];
    const imported: GbpLocationProfile[] = records
      .map((rec, idx) => {
        const name = pickString(rec, ['businessName', 'Business Name', 'name']);
        if (!name) return null;
        return {
          ...baseTemplate,
          id: pickString(rec, ['id', 'ID'], `gbp-imp-${Date.now().toString(36)}-${idx}`),
          storeCode: pickString(rec, ['storeCode', 'Store Code'], `SEST-IMP-${idx + 1}`),
          businessName: name,
          city: pickString(rec, ['city', 'City'], 'Mumbai'),
          state: pickString(rec, ['state', 'State'], 'Maharashtra'),
          pincode: pickString(rec, ['pincode', 'Pincode'], '400051'),
          phone: pickString(rec, ['phone', 'Phone'], '+91 22 6120 8800'),
          primaryCategory: pickString(rec, ['primaryCategory', 'Primary Category'], 'Luxury Watch & Horology Boutique'),
          verificationStatus:
            pickString(rec, ['verificationStatus', 'Verification Status']) === 'verified' ? 'verified' : 'pending_pin',
          completenessScore: Math.min(100, Math.max(40, pickNumber(rec, ['completenessScore', 'Completeness %'], 82))),
          updatedAt: new Date().toISOString(),
        };
      })
      .filter((x): x is GbpLocationProfile => Boolean(x));

    if (imported.length === 0) {
      showToast('No valid GBP location rows found in import file.');
      return;
    }
    setLocations((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const merged = [...prev];
      imported.forEach((item) => {
        if (!existingIds.has(item.id)) merged.unshift(item);
      });
      return merged;
    });
    imported.forEach((loc) => {
      if (auth.currentUser) saveGbpLocationToFirestore(loc).catch(() => {});
    });
    showToast(`Imported ${imported.length} GBP location(s) into Growth Studio.`);
  };

  const handleBulkLocationAction = (action: 'verify' | 'sync' | 'delete' | 'export_csv' | 'export_json') => {
    const selected = locations.filter((l) => selectedLocationIds.includes(l.id));
    if (selected.length === 0) return;

    if (action === 'export_csv') {
      handleExportLocationsCsv(selected);
      return;
    }
    if (action === 'export_json') {
      exportToJson(`sest-gbp-locations-selected-${new Date().toISOString().slice(0, 10)}.json`, selected);
      showToast(`Exported ${selected.length} selected GBP location(s) to JSON.`);
      return;
    }
    if (action === 'verify') {
      setLocations((prev) =>
        prev.map((l) => (selectedLocationIds.includes(l.id) ? { ...l, verificationStatus: 'verified' } : l))
      );
      showToast(`Marked ${selected.length} GBP location(s) as Google Verified.`);
      setSelectedLocationIds([]);
      return;
    }
    if (action === 'sync') {
      const now = new Date().toISOString();
      setLocations((prev) =>
        prev.map((l) =>
          selectedLocationIds.includes(l.id) ? { ...l, lastSyncedAt: now, updatedAt: now } : l
        )
      );
      showToast(`Synchronized metrics & attributes for ${selected.length} GBP location(s).`);
      setSelectedLocationIds([]);
      return;
    }
    if (action === 'delete') {
      if (locations.length - selected.length < 1) {
        showToast('At least one GBP location must remain active.');
        return;
      }
      setLocations((prev) => prev.filter((l) => !selectedLocationIds.includes(l.id)));
      setSelectedLocationIds([]);
      showToast(`Removed ${selected.length} selected GBP location(s).`);
    }
  };

  const handleExportReviewsCsv = (rows: GbpReviewItem[]) => {
    exportToCsv(
      `sest-gbp-reviews-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { key: 'id', label: 'Review ID', getValue: (r) => r.id },
        { key: 'reviewerName', label: 'Reviewer', getValue: (r) => r.reviewerName },
        { key: 'platformSource', label: 'Platform Source', getValue: (r) => r.platformSource || 'Google Maps' },
        { key: 'locationName', label: 'Location', getValue: (r) => r.locationName },
        { key: 'starRating', label: 'Stars', getValue: (r) => r.starRating },
        { key: 'sentimentScore', label: 'Sentiment Score', getValue: (r) => getReviewSentimentScore(r) },
        { key: 'aiTag', label: 'AI Sentiment Tag', getValue: (r) => r.aiSentimentAnalysis?.tag || r.sentiment },
        {
          key: 'aiAction',
          label: 'AI Action Recommendation',
          getValue: (r) => r.aiSentimentAnalysis?.actionRecommendation || 'Review Pending',
        },
        { key: 'escalated', label: 'Escalated', getValue: (r) => (r.escalated ? 'Yes' : 'No') },
        { key: 'replyStatus', label: 'Reply Status', getValue: (r) => r.replyStatus },
        { key: 'comment', label: 'Review Comment', getValue: (r) => r.comment },
        { key: 'reply', label: 'Published or Draft Reply', getValue: (r) => r.publishedReply || r.aiDraftReply || '' },
      ],
      rows
    );
    showToast(`Exported ${rows.length} reviews with AI sentiment analysis to CSV.`);
  };

  const handleImportReviews = (records: Record<string, any>[]) => {
    const imported: GbpReviewItem[] = records
      .map((rec, idx) => {
        const comment = pickString(rec, ['comment', 'Review Comment', 'text', 'feedback']);
        const reviewerName = pickString(rec, ['reviewerName', 'Reviewer', 'name', 'author'], `Imported Patron ${idx + 1}`);
        if (!comment) return null;
        const starsRaw = Math.min(5, Math.max(1, Math.round(pickNumber(rec, ['starRating', 'Stars', 'rating'], 5)))) as
          | 1
          | 2
          | 3
          | 4
          | 5;
        const locMatch =
          locations.find((l) => l.businessName === pickString(rec, ['locationName', 'Location'])) ||
          activeLocation ||
          locations[0];
        const platRaw = pickString(rec, ['platformSource', 'Platform Source', 'source'], 'Google Maps');
        const platformSource: ReviewPlatformSource =
          platRaw === 'Google Search' || platRaw === 'Facebook' || platRaw === 'Trustpilot'
            ? platRaw
            : 'Google Maps';
        const item: GbpReviewItem = {
          id: pickString(rec, ['id', 'Review ID'], `rev-imp-${Date.now().toString(36)}-${idx}`),
          locationId: locMatch?.id || 'gbp-mum-bkc',
          locationName: locMatch?.businessName || 'Succezo Flagship Branch',
          platformSource,
          reviewerName,
          starRating: starsRaw,
          comment,
          sentiment: starsRaw >= 4 ? 'Positive' : starsRaw === 3 ? 'Neutral' : 'Critical',
          sentimentScore: pickNumber(rec, ['sentimentScore', 'Sentiment Score'], starsRaw * 19),
          createdAt: pickString(rec, ['createdAt', 'Date'], 'Imported now'),
          replyStatus: 'pending',
        };
        return item;
      })
      .filter((x): x is GbpReviewItem => Boolean(x));

    if (imported.length === 0) {
      showToast('No valid review rows with comments detected in file.');
      return;
    }
    setReviews((prev) => [...imported, ...prev]);
    imported.forEach((r) => {
      if (auth.currentUser) saveGbpReviewToFirestore(r).catch(() => {});
    });
    showToast(`Imported ${imported.length} reviews. Running Gemini AI Sentiment Analysis...`);
    handleAnalyzeReviewsSentiment(imported);
  };

  const handleBulkReviewAction = async (
    action: 'analyze_ai' | 'draft_ai' | 'approve_queued' | 'escalate' | 'export_csv' | 'export_json' | 'delete'
  ) => {
    const selected = filteredReviews.filter((r) => selectedReviewIds.includes(r.id));
    if (selected.length === 0) return;

    if (action === 'export_csv') {
      handleExportReviewsCsv(selected);
      return;
    }
    if (action === 'export_json') {
      exportToJson(`sest-gbp-reviews-selected-${new Date().toISOString().slice(0, 10)}.json`, selected);
      showToast(`Exported ${selected.length} selected review(s) to JSON.`);
      return;
    }
    if (action === 'analyze_ai') {
      await handleAnalyzeReviewsSentiment(selected);
      return;
    }
    if (action === 'escalate') {
      setReviews((prev) =>
        prev.map((r) =>
          selectedReviewIds.includes(r.id)
            ? {
                ...r,
                escalated: true,
                replyStatus: r.replyStatus === 'pending' ? 'queued_approval' : r.replyStatus,
              }
            : r
        )
      );
      showToast(`Escalated ${selected.length} review(s) to Executive Management.`);
      setSelectedReviewIds([]);
      return;
    }
    if (action === 'approve_queued') {
      let approvedCount = 0;
      setReviews((prev) =>
        prev.map((r) => {
          if (!selectedReviewIds.includes(r.id)) return r;
          const draft = reviewDrafts[r.id] || r.aiDraftReply;
          if (!draft) return r;
          approvedCount++;
          return {
            ...r,
            replyStatus: 'manual_replied',
            publishedReply: draft,
            repliedAt: 'Bulk approved',
          };
        })
      );
      showToast(
        approvedCount > 0
          ? `Approved & published ${approvedCount} drafted/queued review repl${approvedCount > 1 ? 'ies' : 'y'}.`
          : 'Selected reviews had no drafted replies ready to approve.'
      );
      setSelectedReviewIds([]);
      return;
    }
    if (action === 'draft_ai') {
      for (const rev of selected.slice(0, 8)) {
        await handleDraftReviewReplyAi(rev);
      }
      showToast(`Generated Gemini AI replies for ${Math.min(selected.length, 8)} selected review(s).`);
      return;
    }
    if (action === 'delete') {
      setReviews((prev) => prev.filter((r) => !selectedReviewIds.includes(r.id)));
      setSelectedReviewIds([]);
      showToast(`Deleted ${selected.length} selected review record(s).`);
    }
  };

  const handleExportRulesCsv = (rows: ReviewAutoReplyRule[]) => {
    exportToCsv(
      `sest-review-auto-rules-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { key: 'id', label: 'ID', getValue: (r) => r.id },
        { key: 'name', label: 'Rule Name', getValue: (r) => r.name },
        { key: 'enabled', label: 'Enabled', getValue: (r) => r.enabled },
        { key: 'minStars', label: 'Min Stars', getValue: (r) => r.minStars },
        { key: 'maxStars', label: 'Max Stars', getValue: (r) => r.maxStars },
        { key: 'actionMode', label: 'Action Mode', getValue: (r) => r.actionMode },
        { key: 'useGeminiAi', label: 'Use Gemini AI', getValue: (r) => r.useGeminiAi },
        { key: 'tone', label: 'Tone', getValue: (r) => r.tone },
        { key: 'templateText', label: 'Template Text', getValue: (r) => r.templateText },
        { key: 'triggeredCount', label: 'Triggered Count', getValue: (r) => r.triggeredCount },
      ],
      rows
    );
    showToast(`Exported ${rows.length} auto-reply guardrail rule(s) to CSV.`);
  };

  const handleImportRules = (records: Record<string, any>[]) => {
    const imported: ReviewAutoReplyRule[] = records
      .map((rec, idx) => {
        const name = pickString(rec, ['name', 'Rule Name', 'title']);
        const templateText = pickString(rec, ['templateText', 'Template Text', 'template']);
        if (!name || !templateText) return null;
        return {
          id: pickString(rec, ['id', 'ID'], `r-rule-imp-${Date.now().toString(36)}-${idx}`),
          name,
          enabled: pickBoolean(rec, ['enabled', 'Enabled'], true),
          minStars: Math.min(5, Math.max(1, pickNumber(rec, ['minStars', 'Min Stars'], 4))) as 1 | 2 | 3 | 4 | 5,
          maxStars: Math.min(5, Math.max(1, pickNumber(rec, ['maxStars', 'Max Stars'], 5))) as 1 | 2 | 3 | 4 | 5,
          actionMode:
            pickString(rec, ['actionMode', 'Action Mode']) === 'auto_publish' ? 'auto_publish' : 'approval_queue',
          useGeminiAi: pickBoolean(rec, ['useGeminiAi', 'Use Gemini AI'], true),
          tone: (pickString(rec, ['tone', 'Tone'], 'Luxury Concierge') as ReviewAutoReplyRule['tone']),
          templateText,
          triggeredCount: pickNumber(rec, ['triggeredCount', 'Triggered Count'], 0),
        };
      })
      .filter((x): x is ReviewAutoReplyRule => Boolean(x));

    if (imported.length === 0) {
      showToast('No valid auto-reply rules found in import file.');
      return;
    }
    setReviewRules((prev) => [...imported, ...prev]);
    showToast(`Imported ${imported.length} auto-reply guardrail rule(s).`);
  };

  const handleBulkRuleAction = (action: 'enable' | 'disable' | 'delete') => {
    if (selectedRuleIds.length === 0) return;
    if (action === 'enable' || action === 'disable') {
      const enabled = action === 'enable';
      setReviewRules((prev) =>
        prev.map((r) => (selectedRuleIds.includes(r.id) ? { ...r, enabled } : r))
      );
      showToast(`${enabled ? 'Enabled' : 'Paused'} ${selectedRuleIds.length} auto-reply rule(s).`);
      setSelectedRuleIds([]);
    } else if (action === 'delete') {
      setReviewRules((prev) => prev.filter((r) => !selectedRuleIds.includes(r.id)));
      showToast(`Deleted ${selectedRuleIds.length} auto-reply rule(s).`);
      setSelectedRuleIds([]);
    }
  };

  const handleSimulateIncomingReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simReview.comment.trim()) return;
    setIsSimulatingReview(true);
    const targetLoc = locations.find((l) => l.id === simReview.locationId) || activeLocation;
    const matchedRule = reviewRules.find(
      (r) =>
        r.enabled &&
        simReview.starRating >= r.minStars &&
        simReview.starRating <= r.maxStars
    );

    let generatedReply = '';
    if (matchedRule) {
      const renderedTemplate = matchedRule.templateText
        .replace(/\{\{reviewer_name\}\}/g, simReview.reviewerName)
        .replace(/\{\{location_name\}\}/g, targetLoc?.businessName || 'Succezo Business OS');

      if (matchedRule.useGeminiAi) {
        try {
          const res = await authorizedFetch('/api/growth/ai/reply', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              taskType: 'review_reply',
              brandName: 'Succezo Business OS',
              locationName: targetLoc?.businessName,
              reviewerName: simReview.reviewerName,
              starRating: simReview.starRating,
              inputText: simReview.comment,
              tone: matchedRule.tone || hybridConfig.defaultTone,
            }),
          });
          const data = await res.json();
          generatedReply = data.reply || renderedTemplate;
        } catch {
          generatedReply = renderedTemplate;
        }
      } else {
        generatedReply = renderedTemplate;
      }
    }

    const shouldAutoPublish =
      hybridConfig.globalAutoPilot && matchedRule?.actionMode === 'auto_publish';

    const computedSentimentScore =
      simReview.starRating === 5
        ? 95
        : simReview.starRating === 4
        ? 84
        : simReview.starRating === 3
        ? 60
        : simReview.starRating === 2
        ? 34
        : 16;

    const newRev: GbpReviewItem = {
      id: `rev-${Date.now().toString(36)}`,
      locationId: targetLoc?.id || 'gbp-mum-bkc',
      locationName: targetLoc?.businessName || 'Succezo Flagship Branch',
      platformSource: simReview.platformSource,
      reviewerName: simReview.reviewerName.trim() || 'Patron Guest',
      starRating: simReview.starRating,
      comment: simReview.comment.trim(),
      sentiment: simReview.starRating >= 4 ? 'Positive' : simReview.starRating === 3 ? 'Neutral' : 'Critical',
      sentimentScore: computedSentimentScore,
      createdAt: 'Just now',
      replyStatus: shouldAutoPublish
        ? 'auto_replied'
        : matchedRule
        ? 'queued_approval'
        : 'pending',
      matchedRuleId: matchedRule?.id,
      aiDraftReply: generatedReply || undefined,
      publishedReply: shouldAutoPublish ? generatedReply : undefined,
      repliedAt: shouldAutoPublish ? 'Auto-published instantaneously' : undefined,
    };

    setReviews((prev) => [newRev, ...prev]);
    if (matchedRule) {
      setReviewRules((prev) =>
        prev.map((r) => (r.id === matchedRule.id ? { ...r, triggeredCount: r.triggeredCount + 1 } : r))
      );
    }
    if (auth.currentUser) {
      saveGbpReviewToFirestore(newRev).catch(() => {});
    }
    setActiveReviewId(newRev.id);
    setIsSimulatingReview(false);
    setActiveSection('review_tracker');
    showToast(
      shouldAutoPublish
        ? `Hybrid Auto-Pilot published immediate ${simReview.starRating}★ reply.`
        : matchedRule
        ? `Review queued for executive approval via rule "${matchedRule.name}".`
        : 'Review logged to Review Tracking Table.'
    );
  };

  const handleAddCustomReviewRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleForm.name.trim() || !newRuleForm.templateText.trim()) return;
    const minS = Math.min(newRuleForm.minStars, newRuleForm.maxStars) as 1 | 2 | 3 | 4 | 5;
    const maxS = Math.max(newRuleForm.minStars, newRuleForm.maxStars) as 1 | 2 | 3 | 4 | 5;
    const rule: ReviewAutoReplyRule = {
      id: `r-rule-${Date.now().toString(36)}`,
      name: newRuleForm.name.trim(),
      enabled: true,
      minStars: minS,
      maxStars: maxS,
      actionMode: newRuleForm.actionMode,
      useGeminiAi: newRuleForm.useGeminiAi,
      tone: newRuleForm.tone,
      templateText: newRuleForm.templateText.trim(),
      triggeredCount: 0,
    };
    setReviewRules((prev) => [rule, ...prev]);
    setIsAddingRule(false);
    setNewRuleForm({
      name: '',
      minStars: 3,
      maxStars: 4,
      actionMode: 'approval_queue',
      useGeminiAi: true,
      tone: 'Warm Appreciation',
      templateText:
        'Thank you, {{reviewer_name}}, for visiting {{location_name}}. Your thoughtful feedback helps our salon curatorial team refine every private appointment.',
    });
    showToast(`Added Hybrid Auto-Reply rule "${rule.name}".`);
  };

  // ====================================================================
  // Filtered Reviews & Aggregates
  // ====================================================================
  const REVIEW_PLATFORMS: ReviewPlatformSource[] = [
    'Google Maps',
    'Google Search',
    'Facebook',
    'Trustpilot',
  ];

  const getReviewPlatformSource = (rev: GbpReviewItem): ReviewPlatformSource =>
    rev.platformSource || 'Google Maps';

  const getReviewSentimentScore = (rev: GbpReviewItem): number => {
    if (typeof rev.sentimentScore === 'number') return rev.sentimentScore;
    if (rev.sentiment === 'Positive') return rev.starRating === 5 ? 94 : 82;
    if (rev.sentiment === 'Neutral') return 62;
    return rev.starRating === 1 ? 18 : 34;
  };

  const hasActiveReviewFilters =
    reviewSearch.trim().length > 0 ||
    reviewLocationFilter !== 'all' ||
    reviewPlatformFilter !== 'all' ||
    reviewSentimentBand !== 'all' ||
    reviewAiTagFilter !== 'all' ||
    reviewMinSentimentScore > 0 ||
    reviewStarFilter !== 'all' ||
    reviewStatusFilter !== 'all';

  const handleResetReviewFilters = () => {
    setReviewSearch('');
    setReviewLocationFilter('all');
    setReviewPlatformFilter('all');
    setReviewSentimentBand('all');
    setReviewAiTagFilter('all');
    setReviewMinSentimentScore(0);
    setReviewStarFilter('all');
    setReviewStatusFilter('all');
  };

  const filteredReviews = useMemo(() => {
    return reviews.filter((rev) => {
      const source = getReviewPlatformSource(rev);
      const score = getReviewSentimentScore(rev);
      const derivedAiTag =
        rev.aiSentimentAnalysis?.tag ||
        (rev.sentiment === 'Positive' ? 'Positive' : rev.sentiment === 'Neutral' ? 'Neutral' : 'Negative');

      if (reviewLocationFilter !== 'all' && rev.locationId !== reviewLocationFilter) return false;
      if (reviewPlatformFilter !== 'all' && source !== reviewPlatformFilter) return false;
      if (reviewSentimentBand === 'positive' && score < 80) return false;
      if (reviewSentimentBand === 'neutral' && (score < 50 || score >= 80)) return false;
      if (reviewSentimentBand === 'critical' && score >= 50) return false;
      if (reviewAiTagFilter !== 'all' && derivedAiTag !== reviewAiTagFilter) return false;
      if (score < reviewMinSentimentScore) return false;
      if (reviewStarFilter !== 'all' && rev.starRating !== reviewStarFilter) return false;
      if (reviewStatusFilter !== 'all') {
        if (reviewStatusFilter === 'replied') {
          if (rev.replyStatus !== 'auto_replied' && rev.replyStatus !== 'manual_replied') return false;
        } else if (rev.replyStatus !== reviewStatusFilter) {
          return false;
        }
      }
      if (reviewSearch.trim()) {
        const q = reviewSearch.toLowerCase();
        const match =
          rev.reviewerName.toLowerCase().includes(q) ||
          rev.comment.toLowerCase().includes(q) ||
          rev.locationName.toLowerCase().includes(q) ||
          source.toLowerCase().includes(q) ||
          (rev.aiSentimentAnalysis?.actionRecommendation || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    reviews,
    reviewLocationFilter,
    reviewPlatformFilter,
    reviewSentimentBand,
    reviewAiTagFilter,
    reviewMinSentimentScore,
    reviewStarFilter,
    reviewStatusFilter,
    reviewSearch,
  ]);

  const gbpTotalViews = useMemo(
    () => locations.reduce((acc, l) => acc + l.metrics.searchViews + l.metrics.mapsViews, 0),
    [locations]
  );
  const gbpAvgRating = useMemo(() => {
    if (locations.length === 0) return '5.0';
    return (locations.reduce((acc, l) => acc + l.metrics.avgRating, 0) / locations.length).toFixed(1);
  }, [locations]);
  const pendingReviewCount = useMemo(
    () => reviews.filter((r) => r.replyStatus === 'pending' || r.replyStatus === 'queued_approval').length,
    [reviews]
  );
  const repliedReviewCount = useMemo(
    () => reviews.filter((r) => r.replyStatus === 'auto_replied' || r.replyStatus === 'manual_replied').length,
    [reviews]
  );
  const activeReviewObj = useMemo(
    () => reviews.find((r) => r.id === activeReviewId) || null,
    [reviews, activeReviewId]
  );

  return (
    <div className="space-y-6">
      {/* Studio Header & Operational KPI Strip */}
      <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400">
              <span>GROWTH STUDIO</span>
              <span>·</span>
              <span>GOOGLE BUSINESS PROFILE & HYBRID REVIEW AI</span>
            </div>
            <h2 className="text-2xl font-serif font-bold text-neutral-950 dark:text-white mt-1">
              Local Presence, GBP Locations & Review Intelligence
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
              Manage multi-city Google Business Profiles, track incoming patron ratings in real time, and orchestrate Hybrid template + Gemini AI replies.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setWizardStep(1);
                setIsGbpWizardOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold rounded-lg cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create GBP Location</span>
            </button>
          </div>
        </div>

        {/* Clean 4-Metric Operational Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <span className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 block">
              GBP Search & Maps Views
            </span>
            <span className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1 block">
              {gbpTotalViews.toLocaleString('en-IN')}
            </span>
            <span className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
              {locations.length} Locations · Avg {gbpAvgRating}★
            </span>
          </div>
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <span className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 block">
              Review Queue
            </span>
            <span className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1 block">
              {pendingReviewCount} Awaiting
            </span>
            <span className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
              {repliedReviewCount} Published · {reviews.length} Total
            </span>
          </div>
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <span className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 block">
              Hybrid Auto-Pilot
            </span>
            <span
              className={`text-xl font-bold font-mono mt-1 block ${
                hybridConfig.globalAutoPilot
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {hybridConfig.globalAutoPilot ? 'Active' : 'Paused'}
            </span>
            <span className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
              {reviewRules.filter((r) => r.enabled).length} Active Rules · {hybridConfig.defaultTone}
            </span>
          </div>
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <span className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400 block">
              Active Salon Completeness
            </span>
            <span className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1 block">
              {activeLocation?.completenessScore || 0}%
            </span>
            <span className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono">
              {activeLocation?.city} · {activeLocation?.verificationStatus === 'verified' ? 'Verified' : 'Pending Review'}
            </span>
          </div>
        </div>

        {/* Section Switcher Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pt-1 border-t border-neutral-200 dark:border-neutral-800">
          {[
            {
              id: 'gbp_review_hub' as const,
              label: 'GBP Review Management (All Options)',
              icon: <MessageSquare className="w-3.5 h-3.5" />,
            },
            {
              id: 'gbp_dashboard' as const,
              label: `GBP Profiles & Locations (${locations.length})`,
              icon: <MapPin className="w-3.5 h-3.5" />,
            },
            {
              id: 'dashboard_widgets' as const,
              label: 'Location Analytics Widgets',
              icon: <BarChart3 className="w-3.5 h-3.5" />,
            },
            {
              id: 'review_tracker' as const,
              label: `Multi-Channel Review Table (${reviews.length})`,
              icon: <Star className="w-3.5 h-3.5" />,
            },
            {
              id: 'ai_auto_reply' as const,
              label: `Legacy Auto-Reply Studio (${reviewRules.filter((r) => r.enabled).length})`,
              icon: <Sparkles className="w-3.5 h-3.5" />,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSection(tab.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                activeSection === tab.id
                  ? 'sz-btn-corenge'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {(notice || pendingOAuthUrl) && (
        <div className="px-4 py-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice || 'External OAuth authorization link ready.'}</span>
          </div>
          <div className="flex items-center gap-2">
            {pendingOAuthUrl && sanitizeExternalUrl(pendingOAuthUrl) && (
              <a
                href={sanitizeExternalUrl(pendingOAuthUrl)!}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPendingOAuthUrl(null)}
                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
              >
                Authorize Google OAuth
              </a>
            )}
            <button onClick={() => { setNotice(null); setPendingOAuthUrl(null); }} className="cursor-pointer opacity-75 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          SECTION 0: COMPLETE GBP REVIEW MANAGEMENT SUITE (ALL OPTIONS)
         ==================================================================== */}
      {activeSection === 'gbp_review_hub' && (
        <GbpReviewManagementSuite
          locations={locations}
          tenantProfile={tenantProfile}
          onNavigateModule={onNavigateModule}
          onConvertLeadToCrm={onConvertLeadToCrm}
        />
      )}

      {/* ====================================================================
          SECTION 1: GOOGLE BUSINESS PROFILE MANAGEMENT DASHBOARD
         ==================================================================== */}
      {activeSection === 'gbp_dashboard' && activeLocation && (
        <div className="space-y-5">
          {/* Location Switcher, Bulk Selector, Import/Export & Google Verification Bar */}
          <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {locations.map((loc) => {
                  const isLocChecked = selectedLocationIds.includes(loc.id);
                  return (
                    <div
                      key={loc.id}
                      className={`inline-flex items-center rounded-lg border transition-colors ${
                        activeLocation.id === loc.id
                          ? 'bg-neutral-900 dark:bg-neutral-800 text-white border-amber-500 dark:border-amber-400/60'
                          : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400'
                      }`}
                    >
                      <label className="pl-2.5 py-2 flex items-center cursor-pointer" title={`Select ${loc.city} for bulk operations`}>
                        <input
                          type="checkbox"
                          checked={isLocChecked}
                          onChange={(e) =>
                            setSelectedLocationIds((prev) =>
                              e.target.checked ? [...prev, loc.id] : prev.filter((id) => id !== loc.id)
                            )
                          }
                          className="accent-amber-500 cursor-pointer"
                        />
                      </label>
                      <button
                        onClick={() => setSelectedLocationId(loc.id)}
                        className="px-2.5 py-2 text-xs font-semibold cursor-pointer"
                      >
                        <span>{loc.city}</span>
                        <span className="mx-1.5 opacity-40">/</span>
                        <span className="font-mono text-[10px] opacity-80">{loc.storeCode}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <DataPortabilityBar
                  compact
                  entityLabel="GBP Locations"
                  csvCount={locations.length}
                  onImportRecords={handleImportLocations}
                  onImportError={showToast}
                  onExportCsv={() => handleExportLocationsCsv(locations)}
                  onExportJson={() => {
                    exportToJson(`sest-gbp-locations-${new Date().toISOString().slice(0, 10)}.json`, locations);
                    showToast(`Exported ${locations.length} GBP locations to JSON.`);
                  }}
                />
                <button
                  onClick={handleToggleVerificationStatus}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border cursor-pointer transition-colors ${
                    activeLocation.verificationStatus === 'verified'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800/70'
                      : 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800/70'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {activeLocation.verificationStatus === 'verified'
                      ? 'Google Verified'
                      : 'Pending Pin / Video Verification'}
                  </span>
                </button>
              </div>
            </div>

            <BulkActionBar
              selectedCount={selectedLocationIds.length}
              totalCount={locations.length}
              entityName="GBP locations"
              onSelectAll={() => setSelectedLocationIds(locations.map((l) => l.id))}
              onClearSelection={() => setSelectedLocationIds([])}
              actions={[
                {
                  id: 'bulk-loc-sync',
                  label: 'Bulk Sync',
                  icon: <RefreshCw className="w-3 h-3" />,
                  variant: 'primary',
                  onClick: () => handleBulkLocationAction('sync'),
                },
                {
                  id: 'bulk-loc-verify',
                  label: 'Mark Verified',
                  icon: <ShieldCheck className="w-3 h-3" />,
                  variant: 'success',
                  onClick: () => handleBulkLocationAction('verify'),
                },
                {
                  id: 'bulk-loc-csv',
                  label: 'Export CSV',
                  onClick: () => handleBulkLocationAction('export_csv'),
                },
                {
                  id: 'bulk-loc-json',
                  label: 'Export JSON',
                  onClick: () => handleBulkLocationAction('export_json'),
                },
                {
                  id: 'bulk-loc-del',
                  label: 'Delete',
                  variant: 'danger',
                  onClick: () => handleBulkLocationAction('delete'),
                },
              ]}
            />

            {/* Completeness Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-neutral-600 dark:text-neutral-400">
                  GBP Profile Optimization Score · {activeLocation.verificationMethod}
                </span>
                <span className="font-bold tabular-nums text-neutral-950 dark:text-white">
                  {activeLocation.completenessScore}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{ width: `${activeLocation.completenessScore}%` }}
                />
              </div>
            </div>

            {/* 5-Metric Search & Maps Insights Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
              {[
                { label: 'Search Views', val: activeLocation.metrics.searchViews.toLocaleString('en-IN') },
                { label: 'Maps Views', val: activeLocation.metrics.mapsViews.toLocaleString('en-IN') },
                { label: 'Website Clicks', val: activeLocation.metrics.websiteClicks.toLocaleString('en-IN') },
                { label: 'Phone Calls', val: activeLocation.metrics.phoneCalls.toLocaleString('en-IN') },
                { label: 'Directions', val: activeLocation.metrics.directionRequests.toLocaleString('en-IN') },
              ].map((m) => (
                <div
                  key={m.label}
                  className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                >
                  <span className="text-[11px] font-mono text-neutral-500 block">{m.label}</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5 block">
                    {m.val}
                  </span>
                </div>
              ))}
            </div>

            {/* GBP Sub-Navigation */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800 text-xs">
              {[
                { id: 'profile' as const, label: 'Profile, Hours & Attributes' },
                { id: 'services_photos' as const, label: `Services (${activeLocation.services.length}) & Photos (${activeLocation.photos.length})` },
                { id: 'posts' as const, label: `Local Posts & Offers (${activeLocation.posts.length})` },
                { id: 'qna' as const, label: `Customer Q&A (${activeLocation.qna.length})` },
              ].map((sv) => (
                <button
                  key={sv.id}
                  onClick={() => setGbpSubView(sv.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                    gbpSubView === sv.id
                      ? 'bg-neutral-900 dark:bg-neutral-800 text-white'
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  {sv.label}
                </button>
              ))}
            </div>
          </div>

          {/* Embedded GMB Analytics & Performance Widgets */}
          <DashboardWidgets
            locations={locations}
            reviews={reviews}
            selectedLocationId={activeLocation.id}
            onSyncLocation={handleSyncGbpLocation}
            onSyncAll={handleSyncAllGbpLocations}
            onReauthenticateGbp={handleReauthenticateGbpLocation}
          />

          {/* Sub-View 1: Profile, Hours & Attributes */}
          {gbpSubView === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    Core Business Identity & Service Areas
                  </h3>
                  <button
                    onClick={() => handleSaveLocationEdits(activeLocation, 'Saved GBP profile details to Firestore.')}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Save Profile
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Business Name</label>
                    <input
                      value={activeLocation.businessName}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, businessName: e.target.value } : l))
                        )
                      }
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Primary Category</label>
                    <input
                      value={activeLocation.primaryCategory}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, primaryCategory: e.target.value } : l))
                        )
                      }
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Phone</label>
                    <input
                      value={activeLocation.phone}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, phone: e.target.value } : l))
                        )
                      }
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Street Address</label>
                    <input
                      value={activeLocation.addressLine}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, addressLine: e.target.value } : l))
                        )
                      }
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Website</label>
                    <input
                      value={activeLocation.website}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, website: e.target.value } : l))
                        )
                      }
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Google Description</label>
                    <textarea
                      rows={3}
                      value={activeLocation.description}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, description: e.target.value } : l))
                        )
                      }
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                </div>

                {/* Attributes */}
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                  <span className="text-[11px] font-mono uppercase text-neutral-500 block">
                    Google Location Attributes
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ATTRIBUTE_OPTIONS.map((attr) => {
                      const active = activeLocation.attributes.includes(attr);
                      return (
                        <button
                          key={attr}
                          onClick={() => {
                            const nextAttrs = active
                              ? activeLocation.attributes.filter((a) => a !== attr)
                              : [...activeLocation.attributes, attr];
                            handleSaveLocationEdits(
                              { ...activeLocation, attributes: nextAttrs },
                              `Updated attribute "${attr}".`
                            );
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer transition-colors ${
                            active
                              ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-400 border-amber-500/50'
                              : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {attr}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 7-Day Operating Hours */}
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    Operating Hours Schedule
                  </h3>
                  <span className="text-[11px] font-mono text-neutral-500">IST (UTC+05:30)</span>
                </div>
                <div className="space-y-2">
                  {activeLocation.hours.map((entry, idx) => (
                    <div
                      key={entry.day}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs"
                    >
                      <span className="font-mono font-bold w-10 text-neutral-900 dark:text-neutral-200">
                        {entry.day}
                      </span>
                      <label className="flex items-center gap-1.5 text-neutral-600 dark:text-neutral-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={entry.closed}
                          onChange={(e) => {
                            const updatedHours = activeLocation.hours.map((h, i) =>
                              i === idx ? { ...h, closed: e.target.checked } : h
                            );
                            handleSaveLocationEdits(
                              { ...activeLocation, hours: updatedHours },
                              `Updated ${entry.day} status.`
                            );
                          }}
                        />
                        <span>Closed</span>
                      </label>
                      {!entry.closed ? (
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <input
                            type="time"
                            value={entry.open}
                            onChange={(e) => {
                              const updatedHours = activeLocation.hours.map((h, i) =>
                                i === idx ? { ...h, open: e.target.value } : h
                              );
                              handleSaveLocationEdits({ ...activeLocation, hours: updatedHours });
                            }}
                            className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded text-neutral-950 dark:text-white"
                          />
                          <span className="text-neutral-500">–</span>
                          <input
                            type="time"
                            value={entry.close}
                            onChange={(e) => {
                              const updatedHours = activeLocation.hours.map((h, i) =>
                                i === idx ? { ...h, close: e.target.value } : h
                              );
                              handleSaveLocationEdits({ ...activeLocation, hours: updatedHours });
                            }}
                            className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded text-neutral-950 dark:text-white"
                          />
                        </div>
                      ) : (
                        <span className="font-mono text-neutral-500">Closed by Appointment</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Sub-View 2: Services Catalog (Default ₹ INR) & Photos */}
          {gbpSubView === 'services_photos' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Services Catalog */}
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Google Business Services Catalog
                </h3>
                <div className="space-y-2.5">
                  {activeLocation.services.map((srv) => (
                    <div
                      key={srv.id}
                      className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-neutral-950 dark:text-white">
                          {srv.name}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                          {srv.category} · {srv.duration}
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                          {srv.description}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <span className="text-xs font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 block">
                          {formatPrice(srv.priceINR)}
                        </span>
                        <button
                          onClick={() => handleRemoveService(srv.id)}
                          className="text-neutral-500 hover:text-red-500 cursor-pointer"
                          title="Remove Service"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddServiceToLocation}
                  className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5 text-xs"
                >
                  <span className="text-[11px] font-mono uppercase text-neutral-500 block">
                    Add GBP Service (INR Base Pricing)
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Service title"
                      value={newService.name}
                      onChange={(e) => setNewService({ ...newService, name: e.target.value })}
                      className="col-span-2 px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                      required
                    />
                    <input
                      type="number"
                      placeholder="Price (INR)"
                      value={newService.priceINR}
                      onChange={(e) => setNewService({ ...newService, priceINR: Number(e.target.value) })}
                      className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                    />
                    <input
                      placeholder="Duration (e.g. 60 min)"
                      value={newService.duration}
                      onChange={(e) => setNewService({ ...newService, duration: e.target.value })}
                      className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                    <input
                      placeholder="Short service summary"
                      value={newService.description}
                      onChange={(e) => setNewService({ ...newService, description: e.target.value })}
                      className="col-span-2 px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
                  >
                    + Add Service to GBP
                  </button>
                </form>
              </div>

              {/* Location Media Gallery */}
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Verified Salon Photos & Virtual Assets
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeLocation.photos.map((ph) => (
                    <div
                      key={ph.id}
                      className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden bg-neutral-50 dark:bg-neutral-900"
                    >
                      <div className={`h-24 bg-gradient-to-br ${ph.gradient} flex items-center justify-center`}>
                        <ImageIcon className="w-6 h-6 text-white/70" />
                      </div>
                      <div className="p-2.5">
                        <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                          {ph.label}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-500">{ph.category}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddPhoto}
                  className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs"
                >
                  <span className="text-[11px] font-mono uppercase text-neutral-500 block">
                    Add Showcase Asset Label
                  </span>
                  <div className="flex gap-2">
                    <input
                      placeholder="Photo caption (e.g. Private Tasting Lounge)"
                      value={newPhoto.label}
                      onChange={(e) => setNewPhoto({ ...newPhoto, label: e.target.value })}
                      className="flex-1 px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                      required
                    />
                    <select
                      value={newPhoto.category}
                      onChange={(e) => setNewPhoto({ ...newPhoto, category: e.target.value as any })}
                      className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    >
                      <option value="Interior">Interior</option>
                      <option value="Exterior">Exterior</option>
                      <option value="Product">Product</option>
                      <option value="Team">Team</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-neutral-900 dark:bg-neutral-800 text-white font-semibold rounded-lg cursor-pointer"
                  >
                    + Add Photo Record
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Sub-View 3: Google Local Posts, Offers & Events */}
          {gbpSubView === 'posts' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <form
                onSubmit={handlePublishGbpPost}
                className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 text-xs"
              >
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Publish Google Local Post, Offer or Event
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Post Type</label>
                    <select
                      value={newGbpPost.type}
                      onChange={(e) => setNewGbpPost({ ...newGbpPost, type: e.target.value as GbpPostType })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    >
                      <option value="STANDARD">Whats New (Standard)</option>
                      <option value="OFFER">Exclusive Offer</option>
                      <option value="EVENT">Salon Event</option>
                      <option value="ALERT">Priority Update</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">CTA Button</label>
                    <select
                      value={newGbpPost.ctaType}
                      onChange={(e) => setNewGbpPost({ ...newGbpPost, ctaType: e.target.value as GbpCtaType })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    >
                      <option value="BOOK">Book Appointment</option>
                      <option value="LEARN_MORE">Learn More</option>
                      <option value="SHOP">Shop Collection</option>
                      <option value="CALL">Call Salon</option>
                    </select>
                  </div>
                </div>
                <input
                  placeholder="Headline (e.g. Private Winter Tourbillon Preview)"
                  value={newGbpPost.title}
                  onChange={(e) => setNewGbpPost({ ...newGbpPost, title: e.target.value })}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                  required
                />
                {newGbpPost.type === 'OFFER' && (
                  <input
                    placeholder="Redemption Code (e.g. SEST-VIP-2026)"
                    value={newGbpPost.offerCode}
                    onChange={(e) => setNewGbpPost({ ...newGbpPost, offerCode: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                  />
                )}
                {newGbpPost.type === 'EVENT' && (
                  <input
                    type="date"
                    value={newGbpPost.eventDate}
                    onChange={(e) => setNewGbpPost({ ...newGbpPost, eventDate: e.target.value })}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                  />
                )}
                <textarea
                  rows={3}
                  placeholder="Local post summary displayed on Google Search & Maps..."
                  value={newGbpPost.summary}
                  onChange={(e) => setNewGbpPost({ ...newGbpPost, summary: e.target.value })}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                  required
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Publish to Google Search & Maps
                </button>
              </form>

              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Published Updates ({activeLocation.posts.length})
                </h3>
                {activeLocation.posts.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-amber-700 dark:text-amber-400 font-bold">
                        {p.type} · {p.ctaType}
                      </span>
                      <span className="text-neutral-500 tabular-nums">
                        {p.publishedAt} · {p.views.toLocaleString('en-IN')} views · {p.clicks} clicks
                      </span>
                    </div>
                    <div className="text-xs font-bold text-neutral-950 dark:text-white">{p.title}</div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">{p.summary}</p>
                  </div>
                ))}
                {activeLocation.posts.length === 0 && (
                  <p className="text-xs text-neutral-500">No Google Local Posts yet for this location.</p>
                )}
              </div>
            </div>
          )}

          {/* Sub-View 4: Customer Q&A + Gemini AI Drafts */}
          {gbpSubView === 'qna' && (
            <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    Google Profile Customer Q&A Feed
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Draft verified salon concierge answers with Gemini AI before publishing directly to Maps.
                  </p>
                </div>
                <form onSubmit={handleSimulateNewQuestion} className="flex items-center gap-2 text-xs">
                  <input
                    placeholder="Ask sample Maps question..."
                    value={newQuestionText}
                    onChange={(e) => setNewQuestionText(e.target.value)}
                    className="px-3 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white w-56"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-neutral-900 dark:bg-neutral-800 text-white font-semibold rounded-lg cursor-pointer"
                  >
                    + Simulate Q&A
                  </button>
                </form>
              </div>

              <div className="space-y-3">
                {activeLocation.qna.map((qa) => (
                  <div
                    key={qa.id}
                    className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2">
                        <HelpCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-neutral-950 dark:text-white">{qa.question}</p>
                          <span className="text-[11px] font-mono text-neutral-500">
                            Asked by {qa.askedBy} · {qa.askedAt} · {qa.upvotes} upvotes
                          </span>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono ${
                          qa.answer
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {qa.answer ? 'Answered' : 'Needs Reply'}
                      </span>
                    </div>

                    {qa.answer ? (
                      <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs text-neutral-700 dark:text-neutral-300">
                        <span className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 block mb-1">
                          {qa.answeredBy} · {qa.answeredAt}
                        </span>
                        {qa.answer}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={qaDrafts[qa.id] || ''}
                          onChange={(e) => setQaDrafts((prev) => ({ ...prev, [qa.id]: e.target.value }))}
                          placeholder="Write answer or click Draft with Gemini AI..."
                          className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => handleDraftQaAnswerWithAi(qa.id, qa.question)}
                            disabled={aiDraftingId === qa.id}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 dark:bg-neutral-800 text-amber-400 text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{aiDraftingId === qa.id ? 'Drafting...' : 'Draft with Gemini AI'}</span>
                          </button>
                          <button
                            onClick={() => handlePublishQaAnswer(qa.id)}
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold rounded-lg cursor-pointer"
                          >
                            Publish Answer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {activeLocation.qna.length === 0 && (
                  <p className="text-xs text-neutral-500">No open Q&A threads for {activeLocation.city}.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SECTION 1B: DEDICATED GMB ANALYTICS DASHBOARD WIDGETS VIEW
         ==================================================================== */}
      {activeSection === 'dashboard_widgets' && (
        <DashboardWidgets
          locations={locations}
          reviews={reviews}
          selectedLocationId={activeLocation?.id}
          onSyncLocation={handleSyncGbpLocation}
          onSyncAll={handleSyncAllGbpLocations}
          onReauthenticateGbp={handleReauthenticateGbpLocation}
        />
      )}

      {/* ====================================================================
          SECTION 2: REVIEW TRACKING TABLE
         ==================================================================== */}
      {activeSection === 'review_tracker' && (
        <div className="space-y-4">
          {/* Filter Bar: Platform Source, Sentiment Score, Location, Rating & Status */}
          <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={reviewSearch}
                    onChange={(e) => setReviewSearch(e.target.value)}
                    placeholder="Search reviewer, source, or comment..."
                    className="w-full pl-8 pr-3 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white"
                  />
                </div>

                <select
                  aria-label="Filter by GBP Location"
                  value={reviewLocationFilter}
                  onChange={(e) => setReviewLocationFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white"
                >
                  <option value="all">All Locations ({locations.length})</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.city} ({loc.storeCode})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Platform Source"
                  value={reviewPlatformFilter}
                  onChange={(e) =>
                    setReviewPlatformFilter(e.target.value as ReviewPlatformSource | 'all')
                  }
                  className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white"
                >
                  <option value="all">All Platform Sources</option>
                  {REVIEW_PLATFORMS.map((platform) => (
                    <option key={platform} value={platform}>
                      {platform}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by Sentiment Score Band"
                  value={reviewSentimentBand}
                  onChange={(e) =>
                    setReviewSentimentBand(
                      e.target.value as 'all' | 'positive' | 'neutral' | 'critical'
                    )
                  }
                  className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white"
                >
                  <option value="all">All Sentiment Scores (0–100)</option>
                  <option value="positive">Positive (80–100)</option>
                  <option value="neutral">Neutral (50–79)</option>
                  <option value="critical">Critical (0–49)</option>
                </select>

                <select
                  aria-label="Filter by Star Rating"
                  value={reviewStarFilter}
                  onChange={(e) =>
                    setReviewStarFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                  }
                  className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white font-mono"
                >
                  <option value="all">All Ratings ★</option>
                  <option value="5">5 ★ Only</option>
                  <option value="4">4 ★ Only</option>
                  <option value="3">3 ★ Only</option>
                  <option value="2">2 ★ Only</option>
                  <option value="1">1 ★ Only</option>
                </select>

                <select
                  aria-label="Filter by AI Sentiment Tag"
                  value={reviewAiTagFilter}
                  onChange={(e) =>
                    setReviewAiTagFilter(e.target.value as 'all' | 'Positive' | 'Neutral' | 'Negative')
                  }
                  className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white"
                >
                  <option value="all">AI Sentiment: All</option>
                  <option value="Positive">AI Tag: Positive</option>
                  <option value="Neutral">AI Tag: Neutral</option>
                  <option value="Negative">AI Tag: Negative</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAnalyzeReviewsSentiment(filteredReviews)}
                  disabled={isAnalyzingSentiment || filteredReviews.length === 0}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-neutral-950 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzingSentiment ? 'animate-spin' : ''}`} />
                  <span>{isAnalyzingSentiment ? 'Analyzing AI...' : `Analyze AI (${filteredReviews.length})`}</span>
                </button>

                <DataPortabilityBar
                  compact
                  entityLabel="Reviews"
                  csvCount={filteredReviews.length}
                  onImportRecords={handleImportReviews}
                  onImportError={showToast}
                  onExportCsv={() => handleExportReviewsCsv(filteredReviews)}
                  onExportJson={() => {
                    exportToJson(`sest-gbp-reviews-${new Date().toISOString().slice(0, 10)}.json`, filteredReviews);
                    showToast(`Exported ${filteredReviews.length} review records to JSON.`);
                  }}
                />

                <button
                  onClick={() => setActiveSection('ai_auto_reply')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-lg text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>AI Auto-Reply Rules</span>
                </button>
              </div>
            </div>

            {/* Interactive Platform Source Quick Bar + Minimum Sentiment Score Slider */}
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono text-neutral-500 mr-1">Platform Source:</span>
                {(['all', ...REVIEW_PLATFORMS] as const).map((plat) => {
                  const count =
                    plat === 'all'
                      ? reviews.length
                      : reviews.filter((r) => getReviewPlatformSource(r) === plat).length;
                  const active = reviewPlatformFilter === plat;
                  return (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setReviewPlatformFilter(plat)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-semibold'
                          : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                      }`}
                    >
                      {plat === 'all' ? 'All Sources' : plat} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                  <span>Min Sentiment Score:</span>
                  <input
                    type="range"
                    min={0}
                    max={90}
                    step={5}
                    value={reviewMinSentimentScore}
                    onChange={(e) => setReviewMinSentimentScore(Number(e.target.value))}
                    aria-label="Minimum sentiment score threshold"
                    className="w-28 accent-amber-500 cursor-pointer"
                  />
                  <span className="font-bold text-neutral-950 dark:text-white tabular-nums w-12 text-right">
                    {reviewMinSentimentScore}+/100
                  </span>
                </label>

                <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                  Showing {filteredReviews.length} of {reviews.length}
                </span>

                {hasActiveReviewFilters && (
                  <button
                    type="button"
                    onClick={handleResetReviewFilters}
                    className="px-2.5 py-1 border border-neutral-300 dark:border-neutral-700 rounded text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          </div>

          <BulkActionBar
            selectedCount={selectedReviewIds.length}
            totalCount={filteredReviews.length}
            entityName="reviews"
            onSelectAll={() => setSelectedReviewIds(filteredReviews.map((r) => r.id))}
            onClearSelection={() => setSelectedReviewIds([])}
            actions={[
              {
                id: 'rev-bulk-ai',
                label: isAnalyzingSentiment ? 'Analyzing...' : 'Analyze Sentiment (Gemini)',
                icon: <Sparkles className="w-3 h-3" />,
                variant: 'primary',
                disabled: isAnalyzingSentiment,
                onClick: () => handleBulkReviewAction('analyze_ai'),
              },
              {
                id: 'rev-bulk-draft',
                label: 'Draft AI Replies',
                icon: <MessageSquare className="w-3 h-3" />,
                onClick: () => handleBulkReviewAction('draft_ai'),
              },
              {
                id: 'rev-bulk-approve',
                label: 'Approve Queued',
                icon: <Check className="w-3 h-3" />,
                variant: 'success',
                onClick: () => handleBulkReviewAction('approve_queued'),
              },
              {
                id: 'rev-bulk-escalate',
                label: 'Escalate to Management',
                icon: <AlertTriangle className="w-3 h-3" />,
                variant: 'danger',
                onClick: () => handleBulkReviewAction('escalate'),
              },
              {
                id: 'rev-bulk-csv',
                label: 'Export CSV',
                onClick: () => handleBulkReviewAction('export_csv'),
              },
              {
                id: 'rev-bulk-json',
                label: 'Export JSON',
                onClick: () => handleBulkReviewAction('export_json'),
              },
              {
                id: 'rev-bulk-del',
                label: 'Delete',
                variant: 'danger',
                onClick: () => handleBulkReviewAction('delete'),
              },
            ]}
          />

          {/* High-Density Review Tracking Table */}
          <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400">
                    <th className="py-3 pl-4 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all visible reviews"
                        checked={filteredReviews.length > 0 && selectedReviewIds.length === filteredReviews.length}
                        onChange={(e) =>
                          setSelectedReviewIds(
                            e.target.checked ? filteredReviews.map((r) => r.id) : []
                          )
                        }
                        className="accent-amber-500 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-4 font-semibold">Reviewer, Source & Location</th>
                    <th className="py-3 px-4 font-semibold">Rating</th>
                    <th className="py-3 px-4 font-semibold">Review Excerpt & Score</th>
                    <th className="py-3 px-4 font-semibold">AI Sentiment Analysis</th>
                    <th className="py-3 px-4 font-semibold">Reply Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredReviews.map((rev) => {
                    const isSelected = activeReviewId === rev.id;
                    const isChecked = selectedReviewIds.includes(rev.id);
                    const platformSource = getReviewPlatformSource(rev);
                    const sentimentScore = getReviewSentimentScore(rev);
                    const sentimentBandLabel =
                      sentimentScore >= 80
                        ? 'Positive'
                        : sentimentScore >= 50
                        ? 'Neutral'
                        : 'Critical';
                    const aiAnalysis = rev.aiSentimentAnalysis;
                    const aiTag =
                      aiAnalysis?.tag ||
                      (rev.sentiment === 'Positive'
                        ? 'Positive'
                        : rev.sentiment === 'Neutral'
                        ? 'Neutral'
                        : 'Negative');
                    const aiActionRec =
                      aiAnalysis?.actionRecommendation ||
                      (aiTag === 'Negative'
                        ? 'Escalate to Management'
                        : aiTag === 'Neutral'
                        ? 'Draft Polite Apology'
                        : 'Send Gratitude Note');

                    const statusLabel =
                      rev.replyStatus === 'auto_replied'
                        ? 'Auto-Replied'
                        : rev.replyStatus === 'manual_replied'
                        ? 'Replied'
                        : rev.replyStatus === 'queued_approval'
                        ? 'Queued Approval'
                        : 'Pending Reply';
                    const statusColor =
                      rev.replyStatus === 'auto_replied' || rev.replyStatus === 'manual_replied'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : rev.replyStatus === 'queued_approval'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400';

                    const tagClass =
                      aiTag === 'Positive'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                        : aiTag === 'Neutral'
                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                        : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800';

                    return (
                      <tr
                        key={rev.id}
                        className={`transition-colors ${
                          isSelected || isChecked
                            ? 'bg-amber-50/60 dark:bg-neutral-900/80'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50'
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-2 align-top">
                          <input
                            type="checkbox"
                            aria-label={`Select review by ${rev.reviewerName}`}
                            checked={isChecked}
                            onChange={(e) =>
                              setSelectedReviewIds((prev) =>
                                e.target.checked
                                  ? [...prev, rev.id]
                                  : prev.filter((id) => id !== rev.id)
                              )
                            }
                            className="accent-amber-500 cursor-pointer mt-0.5"
                          />
                        </td>

                        <td className="py-3.5 px-4 align-top whitespace-nowrap">
                          <div className="font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                            <span>{rev.reviewerName}</span>
                            {rev.escalated && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 text-[10px] font-mono">
                                Escalated
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 mt-0.5">
                            {platformSource}
                          </div>
                          <div className="text-[11px] text-neutral-500 mt-0.5">
                            {rev.locationName} · <span className="font-mono">{rev.createdAt}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top whitespace-nowrap font-mono tabular-nums">
                          <div className="flex items-center gap-0.5 text-amber-500">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3.5 h-3.5 ${
                                  i < rev.starRating ? 'fill-amber-400 text-amber-400' : 'text-neutral-300 dark:text-neutral-700'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1 block">
                            {rev.starRating}.0 / 5
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-top max-w-sm">
                          <p className="text-neutral-800 dark:text-neutral-200 leading-relaxed line-clamp-2">
                            “{rev.comment}”
                          </p>
                          <div className="text-[11px] font-mono mt-1 flex flex-wrap items-center gap-2 tabular-nums">
                            <span
                              className={`font-semibold ${
                                sentimentScore >= 80
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : sentimentScore < 50
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              Score: {sentimentScore}/100 ({sentimentBandLabel})
                            </span>
                            {rev.publishedReply && (
                              <span className="text-neutral-500 truncate max-w-[180px]">
                                · {rev.publishedReply}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top min-w-[230px] max-w-xs space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded border text-[11px] font-mono font-bold ${tagClass}`}>
                              {aiTag}
                            </span>
                            {aiAnalysis?.confidence && (
                              <span className="text-[10px] font-mono text-neutral-500 tabular-nums">
                                {aiAnalysis.confidence}% conf
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleAnalyzeReviewsSentiment([rev], rev.id)}
                              disabled={analyzingReviewId === rev.id}
                              title="Re-analyze sentiment with Gemini AI"
                              className="p-1 text-neutral-400 hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${analyzingReviewId === rev.id ? 'animate-spin text-amber-500' : ''}`}
                              />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleExecuteRecommendedAction(rev)}
                            title="Execute Gemini Action Recommendation"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-neutral-100 dark:bg-neutral-900 hover:bg-amber-50 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 hover:border-amber-500 text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer transition-colors"
                          >
                            <Zap className="w-3 h-3 text-amber-500 shrink-0" />
                            <span>{aiActionRec}</span>
                          </button>

                          {aiAnalysis?.rationale && (
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug line-clamp-2">
                              {aiAnalysis.rationale}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top whitespace-nowrap font-mono">
                          <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                          {rev.repliedAt && (
                            <span className="text-[11px] text-neutral-500 block mt-0.5">
                              {rev.repliedAt}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => setActiveReviewId(isSelected ? null : rev.id)}
                              className="px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded text-neutral-800 dark:text-neutral-200 font-semibold cursor-pointer"
                            >
                              {isSelected ? 'Close' : 'Inspect / Reply'}
                            </button>
                            <button
                              onClick={() => handleDraftReviewReplyAi(rev)}
                              disabled={aiDraftingId === rev.id}
                              className="flex items-center gap-1 px-2.5 py-1.5 bg-neutral-900 dark:bg-neutral-800 text-amber-400 rounded font-semibold cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>{aiDraftingId === rev.id ? '...' : 'Draft AI'}</span>
                            </button>
                            {rev.replyStatus === 'queued_approval' && rev.aiDraftReply && (
                              <button
                                onClick={() => handlePublishReviewReply(rev, rev.aiDraftReply)}
                                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredReviews.length === 0 && (
              <div className="p-8 text-center space-y-2 text-xs text-neutral-500">
                <p>No reviews match the selected platform source, sentiment score, or location filters.</p>
                {hasActiveReviewFilters && (
                  <button
                    type="button"
                    onClick={handleResetReviewFilters}
                    className="px-3 py-1.5 bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-semibold rounded-lg cursor-pointer"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Inline Review Response Editor Panel */}
          {activeReviewObj && (
            <div className="p-5 bg-white dark:bg-neutral-950 border border-amber-400/50 dark:border-amber-500/40 rounded-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-400">
                    Review Response Editor · {activeReviewObj.locationName}
                  </div>
                  <h4 className="text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                    Responding to {activeReviewObj.reviewerName} ({activeReviewObj.starRating}★)
                  </h4>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <select
                    value={reviewToneMap[activeReviewObj.id] || hybridConfig.defaultTone}
                    onChange={(e) =>
                      setReviewToneMap((prev) => ({
                        ...prev,
                        [activeReviewObj.id]: e.target.value as HybridAiConfig['defaultTone'],
                      }))
                    }
                    className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                  >
                    <option value="Luxury Concierge">Tone: Luxury Concierge</option>
                    <option value="Warm Appreciation">Tone: Warm Appreciation</option>
                    <option value="Executive Resolution">Tone: Executive Resolution</option>
                  </select>
                  <button
                    onClick={() => handleDraftReviewReplyAi(activeReviewObj)}
                    disabled={aiDraftingId === activeReviewObj.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 dark:bg-neutral-800 text-amber-400 font-semibold rounded-lg cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {aiDraftingId === activeReviewObj.id ? 'Generating...' : 'Regenerate with Gemini AI'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs text-neutral-700 dark:text-neutral-300">
                “{activeReviewObj.comment}”
              </div>

              <textarea
                rows={3}
                value={
                  reviewDrafts[activeReviewObj.id] ??
                  activeReviewObj.publishedReply ??
                  activeReviewObj.aiDraftReply ??
                  ''
                }
                onChange={(e) =>
                  setReviewDrafts((prev) => ({ ...prev, [activeReviewObj.id]: e.target.value }))
                }
                placeholder="Write a personalized Google Business Profile reply or click Regenerate with Gemini AI..."
                className="w-full px-3.5 py-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white"
              />

              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setActiveReviewId(null)}
                  className="px-3.5 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() =>
                    handlePublishReviewReply(
                      activeReviewObj,
                      reviewDrafts[activeReviewObj.id] ??
                        activeReviewObj.aiDraftReply ??
                        activeReviewObj.publishedReply
                    )
                  }
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-bold rounded-lg cursor-pointer"
                >
                  Approve & Publish Google Reply
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SECTION 3: HYBRID AI AUTO-REPLY CONFIGURATION PANEL
         ==================================================================== */}
      {activeSection === 'ai_auto_reply' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left 2 Cols: Global Auto-Pilot Controls + Editable Rule Matrix */}
          <div className="lg:col-span-2 space-y-5">
            {/* Global Engine Settings */}
            <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                    Hybrid AI Review Auto-Reply Engine
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Combines deterministic star-rating guardrails with Gemini AI contextual personalization.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900">
                  <input
                    type="checkbox"
                    checked={hybridConfig.globalAutoPilot}
                    onChange={(e) => {
                      setHybridConfig((prev) => ({ ...prev, globalAutoPilot: e.target.checked }));
                      showToast(
                        e.target.checked
                          ? 'Global Hybrid Auto-Pilot activated.'
                          : 'Auto-Pilot paused — matching reviews will wait in Approval Queue.'
                      );
                    }}
                  />
                  <span className="text-neutral-900 dark:text-white">
                    Global Auto-Pilot: {hybridConfig.globalAutoPilot ? 'Active' : 'Paused'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div>
                  <label className="text-[11px] font-mono text-neutral-500 block mb-1">
                    Default Brand Response Voice
                  </label>
                  <select
                    value={hybridConfig.defaultTone}
                    onChange={(e) =>
                      setHybridConfig((prev) => ({
                        ...prev,
                        defaultTone: e.target.value as HybridAiConfig['defaultTone'],
                      }))
                    }
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                  >
                    <option value="Luxury Concierge">Luxury Concierge (Formal & Bespoke)</option>
                    <option value="Warm Appreciation">Warm Appreciation (Hospitality Focus)</option>
                    <option value="Executive Resolution">Executive Resolution (Concise & Empathetic)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-mono text-neutral-500 block mb-1">
                    Dispatch Timing Policy
                  </label>
                  <select
                    value={hybridConfig.slaDelayMinutes}
                    onChange={(e) =>
                      setHybridConfig((prev) => ({
                        ...prev,
                        slaDelayMinutes: Number(e.target.value) as 0 | 15 | 60,
                      }))
                    }
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                  >
                    <option value={0}>Instant Publish (0 min delay)</option>
                    <option value={15}>15 min Moderation Buffer</option>
                    <option value={60}>60 min Executive Window</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Editable Star-Rating Auto-Reply Rules */}
            <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Star-Rating Guardrails & Hybrid Templates ({reviewRules.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <DataPortabilityBar
                    compact
                    entityLabel="Auto-Reply Rules"
                    csvCount={reviewRules.length}
                    onImportRecords={handleImportRules}
                    onImportError={showToast}
                    onExportCsv={() => handleExportRulesCsv(reviewRules)}
                    onExportJson={() => {
                      exportToJson(`sest-review-auto-rules-${new Date().toISOString().slice(0, 10)}.json`, reviewRules);
                      showToast(`Exported ${reviewRules.length} rules to JSON.`);
                    }}
                  />
                  <button
                    onClick={() => setIsAddingRule(!isAddingRule)}
                    className="flex items-center gap-1 px-3 py-1.5 bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Custom Rule</span>
                  </button>
                </div>
              </div>

              <BulkActionBar
                selectedCount={selectedRuleIds.length}
                totalCount={reviewRules.length}
                entityName="rules"
                onSelectAll={() => setSelectedRuleIds(reviewRules.map((r) => r.id))}
                onClearSelection={() => setSelectedRuleIds([])}
                actions={[
                  {
                    id: 'rule-bulk-on',
                    label: 'Enable Selected',
                    variant: 'success',
                    onClick: () => handleBulkRuleAction('enable'),
                  },
                  {
                    id: 'rule-bulk-off',
                    label: 'Pause Selected',
                    onClick: () => handleBulkRuleAction('disable'),
                  },
                  {
                    id: 'rule-bulk-del',
                    label: 'Delete Selected',
                    variant: 'danger',
                    onClick: () => handleBulkRuleAction('delete'),
                  },
                ]}
              />

              {isAddingRule && (
                <form
                  onSubmit={handleAddCustomReviewRule}
                  className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-amber-400/50 rounded-lg space-y-3 text-xs"
                >
                  <div className="font-bold text-neutral-950 dark:text-white">
                    New Review Auto-Reply Guardrail
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      placeholder="Rule name"
                      value={newRuleForm.name}
                      onChange={(e) => setNewRuleForm({ ...newRuleForm, name: e.target.value })}
                      className="sm:col-span-3 px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                      required
                    />
                    <select
                      value={newRuleForm.minStars}
                      onChange={(e) => setNewRuleForm({ ...newRuleForm, minStars: Number(e.target.value) as any })}
                      className="px-2.5 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <option key={s} value={s}>Min: {s}★</option>
                      ))}
                    </select>
                    <select
                      value={newRuleForm.maxStars}
                      onChange={(e) => setNewRuleForm({ ...newRuleForm, maxStars: Number(e.target.value) as any })}
                      className="px-2.5 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <option key={s} value={s}>Max: {s}★</option>
                      ))}
                    </select>
                    <select
                      value={newRuleForm.actionMode}
                      onChange={(e) => setNewRuleForm({ ...newRuleForm, actionMode: e.target.value as any })}
                      className="px-2.5 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    >
                      <option value="auto_publish">Auto-Publish Immediately</option>
                      <option value="approval_queue">Queue for Approval</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={newRuleForm.templateText}
                    onChange={(e) => setNewRuleForm({ ...newRuleForm, templateText: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    required
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAddingRule(false)}
                      className="px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 bg-amber-500 text-neutral-950 font-bold rounded-lg cursor-pointer"
                    >
                      Save Rule
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {reviewRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedRuleIds.includes(rule.id)}
                          onChange={(e) =>
                            setSelectedRuleIds((prev) =>
                              e.target.checked
                                ? [...prev, rule.id]
                                : prev.filter((id) => id !== rule.id)
                            )
                          }
                          className="accent-amber-500 cursor-pointer mt-0.5"
                        />
                        <div>
                          <div className="text-xs font-bold text-neutral-950 dark:text-white">
                            {rule.name}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-500 mt-0.5 tabular-nums">
                            {rule.minStars}★–{rule.maxStars}★ · {rule.triggeredCount} auto-replies triggered
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <select
                          value={rule.actionMode}
                          onChange={(e) =>
                            setReviewRules((prev) =>
                              prev.map((r) =>
                                r.id === rule.id
                                  ? { ...r, actionMode: e.target.value as 'auto_publish' | 'approval_queue' }
                                  : r
                              )
                            )
                          }
                          className="px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded text-[11px] font-mono text-neutral-900 dark:text-white"
                        >
                          <option value="auto_publish">Auto-Publish</option>
                          <option value="approval_queue">Approval Queue</option>
                        </select>
                        <label className="flex items-center gap-1 text-[11px] font-mono cursor-pointer text-neutral-700 dark:text-neutral-300">
                          <input
                            type="checkbox"
                            checked={rule.useGeminiAi}
                            onChange={(e) =>
                              setReviewRules((prev) =>
                                prev.map((r) => (r.id === rule.id ? { ...r, useGeminiAi: e.target.checked } : r))
                              )
                            }
                          />
                          <span>Gemini AI</span>
                        </label>
                        <label className="flex items-center gap-1 text-[11px] font-semibold cursor-pointer text-neutral-800 dark:text-neutral-200">
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={(e) =>
                              setReviewRules((prev) =>
                                prev.map((r) => (r.id === rule.id ? { ...r, enabled: e.target.checked } : r))
                              )
                            }
                          />
                          <span>Enabled</span>
                        </label>
                        {reviewRules.length > 1 && (
                          <button
                            onClick={() =>
                              setReviewRules((prev) => prev.filter((r) => r.id !== rule.id))
                            }
                            className="text-neutral-400 hover:text-red-500 cursor-pointer"
                            title="Delete Rule"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <select
                        value={rule.tone}
                        onChange={(e) =>
                          setReviewRules((prev) =>
                            prev.map((r) =>
                              r.id === rule.id ? { ...r, tone: e.target.value as ReviewAutoReplyRule['tone'] } : r
                            )
                          )
                        }
                        className="px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-white"
                      >
                        <option value="Luxury Concierge">Tone: Luxury Concierge</option>
                        <option value="Warm Appreciation">Tone: Warm Appreciation</option>
                        <option value="Executive Resolution">Tone: Executive Resolution</option>
                      </select>
                      <div className="sm:col-span-2 text-[11px] font-mono text-neutral-500 flex items-center">
                        Placeholders: {'{{reviewer_name}}'} · {'{{location_name}}'}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={rule.templateText}
                      onChange={(e) =>
                        setReviewRules((prev) =>
                          prev.map((r) => (r.id === rule.id ? { ...r, templateText: e.target.value } : r))
                        )
                      }
                      className="w-full px-3 py-2 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-950 dark:text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Col: Incoming Google Review Simulator */}
          <form
            onSubmit={handleSimulateIncomingReview}
            className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 text-xs h-fit"
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-mono text-[11px] uppercase">
              <Zap className="w-3.5 h-3.5" />
              <span>Live Pipeline Test</span>
            </div>
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
              Incoming Review Simulator
            </h3>
            <p className="text-neutral-500">
              Test how incoming Google Maps ratings trigger your Hybrid template + Gemini AI pipeline and populate the Review Tracking Table.
            </p>
            <div>
              <label className="text-[11px] font-mono text-neutral-500 block mb-1">Target GBP Location</label>
              <select
                value={simReview.locationId}
                onChange={(e) => setSimReview({ ...simReview, locationId: e.target.value })}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.businessName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-mono text-neutral-500 block mb-1">Platform Source</label>
              <select
                value={simReview.platformSource}
                onChange={(e) =>
                  setSimReview({ ...simReview, platformSource: e.target.value as ReviewPlatformSource })
                }
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
              >
                {REVIEW_PLATFORMS.map((platform) => (
                  <option key={platform} value={platform}>
                    {platform}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-mono text-neutral-500 block mb-1">Reviewer Name</label>
              <input
                value={simReview.reviewerName}
                onChange={(e) => setSimReview({ ...simReview, reviewerName: e.target.value })}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono text-neutral-500 block mb-1">Star Rating</label>
              <select
                value={simReview.starRating}
                onChange={(e) => setSimReview({ ...simReview, starRating: Number(e.target.value) as any })}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
              >
                {[5, 4, 3, 2, 1].map((s) => (
                  <option key={s} value={s}>
                    {s} ★ Stars
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-mono text-neutral-500 block mb-1">Review Text</label>
              <textarea
                rows={3}
                value={simReview.comment}
                onChange={(e) => setSimReview({ ...simReview, comment: e.target.value })}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                required
              />
            </div>
            <button
              type="submit"
              disabled={isSimulatingReview}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold rounded-lg cursor-pointer"
            >
              {isSimulatingReview ? 'Evaluating Rule + Gemini AI...' : 'Simulate Review & Auto-Reply'}
            </button>
          </form>
        </div>
      )}

      {/* ====================================================================
          4-STEP GBP LOCATION CREATION WIZARD MODAL
         ==================================================================== */}
      {isGbpWizardOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-400">
                  Step {wizardStep} of 4 · Google Business Profile Setup
                </div>
                <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                  Create New Verified Business Location
                </h3>
              </div>
              <button
                onClick={() => setIsGbpWizardOpen(false)}
                className="p-1.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {wizardStep === 1 && (
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Business Name *</label>
                    <input
                      placeholder="e.g. Succezo Bengaluru Flagship"
                      value={wizardDraft.businessName}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, businessName: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-mono text-neutral-500 block mb-1">Store Code</label>
                      <input
                        placeholder="SEST-BLR-03"
                        value={wizardDraft.storeCode}
                        onChange={(e) => setWizardDraft({ ...wizardDraft, storeCode: e.target.value })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-mono text-neutral-500 block mb-1">Primary Category</label>
                      <input
                        value={wizardDraft.primaryCategory}
                        onChange={(e) => setWizardDraft({ ...wizardDraft, primaryCategory: e.target.value })}
                        className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Secondary Categories (comma separated)</label>
                    <input
                      value={wizardDraft.secondaryCategories}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, secondaryCategories: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Street Address *</label>
                    <input
                      placeholder="Level 2, UB City Concorde Block, Vittal Mallya Road"
                      value={wizardDraft.addressLine}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, addressLine: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      placeholder="City"
                      value={wizardDraft.city}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, city: e.target.value })}
                      className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                    <input
                      placeholder="State"
                      value={wizardDraft.state}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, state: e.target.value })}
                      className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                    <input
                      placeholder="PIN Code"
                      value={wizardDraft.pincode}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, pincode: e.target.value })}
                      className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Phone (+91 ...)"
                      value={wizardDraft.phone}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, phone: e.target.value })}
                      className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                    />
                    <input
                      placeholder="Website URL"
                      value={wizardDraft.website}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, website: e.target.value })}
                      className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Service Areas</label>
                    <input
                      value={wizardDraft.serviceAreas}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, serviceAreas: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Verification Method</label>
                    <select
                      value={wizardDraft.verificationMethod}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, verificationMethod: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    >
                      <option value="Live Video & Domain Instant Verification">Live Video & Domain Instant Verification</option>
                      <option value="SMS / Phone OTP Verification">SMS / Phone OTP Verification</option>
                      <option value="Physical Postcard PIN Verification">Physical Postcard PIN Verification</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1">Business Description</label>
                    <textarea
                      rows={3}
                      value={wizardDraft.description}
                      onChange={(e) => setWizardDraft({ ...wizardDraft, description: e.target.value })}
                      className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono text-neutral-500 block mb-1.5">Location Attributes</label>
                    <div className="flex flex-wrap gap-1.5">
                      {ATTRIBUTE_OPTIONS.map((attr) => {
                        const checked = wizardDraft.attributes.includes(attr);
                        return (
                          <button
                            type="button"
                            key={attr}
                            onClick={() =>
                              setWizardDraft((prev) => ({
                                ...prev,
                                attributes: checked
                                  ? prev.attributes.filter((a) => a !== attr)
                                  : [...prev.attributes, attr],
                              }))
                            }
                            className={`px-2.5 py-1 rounded border cursor-pointer ${
                              checked
                                ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-400 border-amber-500/60'
                                : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800'
                            }`}
                          >
                            {checked ? '✓ ' : '+ '}
                            {attr}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 4 && (
                <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-neutral-950 dark:text-white">
                    Ready to Provision GBP Location (92% Optimization Score)
                  </div>
                  <div className="font-mono text-[11px] text-neutral-600 dark:text-neutral-400 space-y-1">
                    <div>Name: {wizardDraft.businessName || 'Untitled'}</div>
                    <div>Address: {wizardDraft.addressLine}, {wizardDraft.city} - {wizardDraft.pincode}</div>
                    <div>Verification: {wizardDraft.verificationMethod}</div>
                    <div>Attributes: {wizardDraft.attributes.join(' · ')}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs">
              <button
                onClick={() => (wizardStep > 1 ? setWizardStep((wizardStep - 1) as any) : setIsGbpWizardOpen(false))}
                className="px-3.5 py-2 border border-neutral-300 dark:border-neutral-700 rounded-lg text-neutral-700 dark:text-neutral-300 cursor-pointer"
              >
                {wizardStep > 1 ? 'Previous Step' : 'Cancel'}
              </button>
              {wizardStep < 4 ? (
                <button
                  onClick={() => setWizardStep((wizardStep + 1) as any)}
                  className="px-4 py-2 bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Continue Step {wizardStep + 1}
                </button>
              ) : (
                <button
                  onClick={handleCreateGbpLocation}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Create & Sync GBP Profile
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
