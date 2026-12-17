import React, { useEffect, useMemo, useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  MapPin,
  Star,
  Sparkles,
  Plus,
  CheckCircle2,
  Zap,
  Trash2,
  X,
  Copy,
  UserPlus,
  Calendar,
  Video,
  MessageCircle,
  Link2,
  HelpCircle,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import {
  GbpLocationProfile,
  GbpReviewItem,
  ReviewAutoReplyRule,
  OmnichannelSocialPost,
  KeywordAutomationRule,
  SocialInboxThread,
  GrowthChannelConnection,
  SocialNetworkId,
  SocialSurface,
  SocialContentFormat,
  GbpPostType,
  GbpCtaType,
  ProductItem,
  CustomerProfile360,
} from '../types';
import {
  DEFAULT_GBP_LOCATIONS,
  DEFAULT_GBP_REVIEWS,
  DEFAULT_REVIEW_RULES,
  DEFAULT_GROWTH_POSTS,
  DEFAULT_KEYWORD_RULES,
  DEFAULT_SOCIAL_INBOX,
  DEFAULT_CHANNEL_CONNECTIONS,
} from '../data/defaultGrowthData';
import {
  saveGbpLocationToFirestore,
  subscribeGbpLocations,
  saveGbpReviewToFirestore,
  subscribeGbpReviews,
  saveGrowthSocialPostToFirestore,
  deleteGrowthSocialPostFromFirestore,
  subscribeGrowthSocialPosts,
  saveKeywordRuleToFirestore,
  deleteKeywordRuleFromFirestore,
  subscribeKeywordRules,
  saveSocialInboxThreadToFirestore,
  subscribeSocialInbox,
  saveGrowthChannelToFirestore,
  subscribeGrowthChannels,
  fetchUserRoleFromFirestore,
} from '../firebase/firestoreService';
import { useCurrency } from '../utils/currencyFormatter';

export interface GrowthStudioModuleProps {
  accentColor: string;
  products: ProductItem[];
  customers?: CustomerProfile360[];
  onConvertLeadToCrm?: (leadData: {
    patronName: string;
    patronHandle: string;
    platform: SocialNetworkId;
    messageText: string;
    sourcePostTitle: string;
  }) => void;
}

type StudioTab = 'gbp' | 'reviews' | 'social' | 'keywords' | 'inbox' | 'channels';
type GbpSubView = 'profile' | 'services_photos' | 'posts' | 'qna';

const STORAGE_KEYS = {
  locations: 'sest_growth_gbp_locations_v1',
  reviews: 'sest_growth_gbp_reviews_v1',
  reviewRules: 'sest_growth_review_rules_v1',
  posts: 'sest_growth_social_posts_v1',
  keywordRules: 'sest_growth_keyword_rules_v1',
  inbox: 'sest_growth_social_inbox_v1',
  channels: 'sest_growth_channels_v1',
};

const PLATFORM_META: Record<
  SocialNetworkId,
  { label: string; short: string; colorClass: string; badgeClass: string }
> = {
  facebook: {
    label: 'Facebook',
    short: 'FB',
    colorClass: 'text-blue-600 dark:text-blue-400',
    badgeClass: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/60',
  },
  instagram: {
    label: 'Instagram',
    short: 'IG',
    colorClass: 'text-pink-600 dark:text-pink-400',
    badgeClass: 'bg-pink-50 dark:bg-pink-950/50 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-800/60',
  },
  twitter: {
    label: 'X (Twitter)',
    short: 'X',
    colorClass: 'text-neutral-900 dark:text-neutral-100',
    badgeClass: 'bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 border-neutral-300 dark:border-neutral-700',
  },
  linkedin: {
    label: 'LinkedIn',
    short: 'IN',
    colorClass: 'text-sky-700 dark:text-sky-400',
    badgeClass: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60',
  },
  youtube: {
    label: 'YouTube',
    short: 'YT',
    colorClass: 'text-red-600 dark:text-red-400',
    badgeClass: 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60',
  },
};

const SURFACE_LABELS: Record<SocialSurface, string> = {
  post_comment: 'Post Comment',
  reel_comment: 'Reel Comment',
  youtube_short: 'YouTube Short',
  direct_message: 'Direct Message',
};

const FORMAT_LABELS: Record<SocialContentFormat, string> = {
  feed_post: 'Feed Post',
  reel_short: 'Reel / YouTube Short',
  carousel: 'Carousel',
  story: 'Story',
  thread: 'X Thread',
  video: 'Long-Form Video',
};

const ATTRIBUTE_OPTIONS = [
  'Appointment Required',
  'Private Valet & Chauffeur',
  'Armored Dispatch Available',
  'Multi-Currency Settlement',
  'Wheelchair Accessible Vault',
  'Verified Luxury Salon',
  'GST Invoicing Ready',
];

const DEV_OAUTH_CALLBACK =
  'https://ais-dev-bx5zdiw6xypqu5y2klavro-994969611126.asia-southeast1.run.app/auth/callback';
const SHARED_OAUTH_CALLBACK =
  'https://ais-pre-bx5zdiw6xypqu5y2klavro-994969611126.asia-southeast1.run.app/auth/callback';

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

export const GrowthStudioModule: React.FC<GrowthStudioModuleProps> = ({
  products,
  onConvertLeadToCrm,
}) => {
  const { formatPrice } = useCurrency();

  const [activeTab, setActiveTab] = useState<StudioTab>('gbp');
  const [notice, setNotice] = useState<string | null>(null);

  // Core Synced State
  const [locations, setLocations] = useState<GbpLocationProfile[]>(() =>
    loadStored(STORAGE_KEYS.locations, DEFAULT_GBP_LOCATIONS)
  );
  const [selectedLocationId, setSelectedLocationId] = useState<string>(
    () => loadStored(STORAGE_KEYS.locations, DEFAULT_GBP_LOCATIONS)[0]?.id || 'gbp-mum-bkc'
  );
  const [gbpSubView, setGbpSubView] = useState<GbpSubView>('profile');

  const [reviews, setReviews] = useState<GbpReviewItem[]>(() =>
    loadStored(STORAGE_KEYS.reviews, DEFAULT_GBP_REVIEWS)
  );
  const [reviewRules, setReviewRules] = useState<ReviewAutoReplyRule[]>(() =>
    loadStored(STORAGE_KEYS.reviewRules, DEFAULT_REVIEW_RULES)
  );
  const [globalReviewAutoPilot, setGlobalReviewAutoPilot] = useState(true);

  const [socialPosts, setSocialPosts] = useState<OmnichannelSocialPost[]>(() =>
    loadStored(STORAGE_KEYS.posts, DEFAULT_GROWTH_POSTS)
  );
  const [keywordRules, setKeywordRules] = useState<KeywordAutomationRule[]>(() =>
    loadStored(STORAGE_KEYS.keywordRules, DEFAULT_KEYWORD_RULES)
  );
  const [inboxThreads, setInboxThreads] = useState<SocialInboxThread[]>(() =>
    loadStored(STORAGE_KEYS.inbox, DEFAULT_SOCIAL_INBOX)
  );
  const [channels, setChannels] = useState<GrowthChannelConnection[]>(() =>
    loadStored(STORAGE_KEYS.channels, DEFAULT_CHANNEL_CONNECTIONS)
  );

  // Persist locally on every update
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
      localStorage.setItem(STORAGE_KEYS.posts, JSON.stringify(socialPosts));
    } catch {}
  }, [socialPosts]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.keywordRules, JSON.stringify(keywordRules));
    } catch {}
  }, [keywordRules]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.inbox, JSON.stringify(inboxThreads));
    } catch {}
  }, [inboxThreads]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.channels, JSON.stringify(channels));
    } catch {}
  }, [channels]);

  // Real-time Firestore Subscriptions when authenticated as staff/admin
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
        subscribeGrowthSocialPosts((items) => {
          if (items.length > 0) setSocialPosts(items);
        }, () => {}),
        subscribeKeywordRules((items) => {
          if (items.length > 0) setKeywordRules(items);
        }, () => {}),
        subscribeSocialInbox((items) => {
          if (items.length > 0) setInboxThreads(items);
        }, () => {}),
        subscribeGrowthChannels((items) => {
          if (items.length > 0) setChannels(items);
        }, () => {}),
      ];
    });

    return () => {
      active = false;
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, []);

  // OAuth popup message listener
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (data && data.type === 'OAUTH_AUTH_SUCCESS') {
        const provider = data.provider as GrowthChannelConnection['id'];
        if (data.error) {
          showToast(`Authorization cancelled for ${provider}.`);
          return;
        }
        setChannels((prev) =>
          prev.map((ch) => {
            if (ch.id !== provider) return ch;
            const updated: GrowthChannelConnection = {
              ...ch,
              connected: true,
              connectionMode: 'oauth_live',
              lastSyncAt: 'Just now',
            };
            if (auth.currentUser) {
              saveGrowthChannelToFirestore(updated).catch(() => {});
            }
            return updated;
          })
        );
        showToast(`${provider} OAuth authorization completed and synced.`);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const [pendingOAuthLink, setPendingOAuthLink] = useState<{ label: string; url: string } | null>(null);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 4500);
  };

  const activeLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocationId) || locations[0],
    [locations, selectedLocationId]
  );

  // --------------------------------------------------------------------
  // TAB 1: GBP Creation Wizard & Management States
  // --------------------------------------------------------------------
  const [showCreateGbpModal, setShowCreateGbpModal] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [newGbp, setNewGbp] = useState({
    businessName: '',
    storeCode: '',
    primaryCategory: 'Business Services & Retail Hub',
    secondaryCategories: 'Software Consulting, POS & Billing Center',
    addressLine: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    serviceAreas: 'Bengaluru, Indiranagar, Koramangala, Whitefield',
    phone: '+91 80 4120 9000',
    website: 'https://succezo.app/locations/bengaluru',
    description: '',
    verificationMethod: 'Video & Domain Instant Verification',
  });

  // Editable form for selected GBP Location
  const [newServiceForm, setNewServiceForm] = useState({
    name: '',
    category: 'On-Site Consultation',
    priceINR: 5000,
    duration: '60 min',
    description: '',
  });
  const [newPhotoForm, setNewPhotoForm] = useState({
    label: '',
    category: 'Interior' as 'Exterior' | 'Interior' | 'Team' | 'Product',
  });
  const [newGbpPostForm, setNewGbpPostForm] = useState<{
    type: GbpPostType;
    title: string;
    summary: string;
    ctaType: GbpCtaType;
    ctaUrl: string;
    offerCode: string;
    eventDate: string;
  }>({
    type: 'OFFER',
    title: '',
    summary: '',
    ctaType: 'BOOK',
    ctaUrl: 'https://succezo.app/book',
    offerCode: 'SUZ-VIP',
    eventDate: '2026-11-28',
  });
  const [qaDrafts, setQaDrafts] = useState<Record<string, string>>({});
  const [qaAiLoadingId, setQaAiLoadingId] = useState<string | null>(null);

  const persistLocation = async (updated: GbpLocationProfile, toastMsg?: string) => {
    setLocations((prev) => {
      const exists = prev.some((l) => l.id === updated.id);
      return exists ? prev.map((l) => (l.id === updated.id ? updated : l)) : [updated, ...prev];
    });
    try {
      await authorizedFetch('/api/growth/gbp/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location: updated }),
      });
    } catch {}
    if (auth.currentUser) {
      saveGbpLocationToFirestore(updated).catch(() => {});
    }
    if (toastMsg) showToast(toastMsg);
  };

  const handleCreateGbpSubmit = async () => {
    if (!newGbp.businessName.trim()) {
      showToast('Business name is required to create a Google Business Profile.');
      return;
    }
    const created: GbpLocationProfile = {
      id: `gbp-${Date.now().toString(36)}`,
      businessName: newGbp.businessName.trim(),
      storeCode: newGbp.storeCode.trim() || `SUZ-${Date.now().toString().slice(-3)}`,
      primaryCategory: newGbp.primaryCategory,
      secondaryCategories: newGbp.secondaryCategories
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      verificationStatus: newGbp.verificationMethod.includes('Instant') ? 'verified' : 'pending_pin',
      verificationMethod: newGbp.verificationMethod,
      addressLine: newGbp.addressLine || 'Private Enclave Level 2',
      city: newGbp.city,
      state: newGbp.state,
      pincode: newGbp.pincode,
      country: 'India',
      serviceAreas: newGbp.serviceAreas
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      phone: newGbp.phone,
      website: newGbp.website,
      description:
        newGbp.description ||
        `${newGbp.businessName} offers private appointment viewings, bespoke allocations in ₹ INR, and insured armored delivery.`,
      attributes: ['Appointment Required', 'GST Invoicing Ready', 'Armored Dispatch Available'],
      hours: DEFAULT_GBP_LOCATIONS[0].hours,
      services: [
        {
          id: `srv-${Date.now()}`,
          name: 'Private Consultation & Showcase',
          category: newGbp.primaryCategory,
          priceINR: 25000,
          duration: '60 min',
          description: 'Dedicated one-on-one curatorial session at the new salon.',
        },
      ],
      posts: [],
      qna: [],
      photos: [
        {
          id: `ph-${Date.now()}`,
          label: `${newGbp.city} Salon Entrance`,
          category: 'Exterior',
          gradient: 'from-amber-700 to-neutral-900',
        },
      ],
      metrics: {
        searchViews: 120,
        mapsViews: 85,
        websiteClicks: 14,
        phoneCalls: 6,
        directionRequests: 11,
        avgRating: 5.0,
        totalReviews: 0,
      },
      completenessScore: 92,
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };
    await persistLocation(created, `Created Google Business Profile for ${created.businessName}.`);
    setSelectedLocationId(created.id);
    setShowCreateGbpModal(false);
    setWizardStep(1);
    setNewGbp((prev) => ({ ...prev, businessName: '', addressLine: '', description: '' }));
  };

  const handlePublishGbpPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLocation || !newGbpPostForm.title.trim()) return;
    const newPost = {
      id: `gbp-post-${Date.now().toString(36)}`,
      type: newGbpPostForm.type,
      title: newGbpPostForm.title.trim(),
      summary: newGbpPostForm.summary.trim() || 'Private allocation window now open.',
      ctaType: newGbpPostForm.ctaType,
      ctaUrl: newGbpPostForm.ctaUrl,
      offerCode: newGbpPostForm.type === 'OFFER' ? newGbpPostForm.offerCode : undefined,
      eventDate: newGbpPostForm.type === 'EVENT' ? newGbpPostForm.eventDate : undefined,
      status: 'published' as const,
      publishedAt: new Date().toISOString().slice(0, 10),
      views: 1,
      clicks: 0,
    };
    try {
      await authorizedFetch('/api/growth/gbp/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locationId: activeLocation.id, post: newPost }),
      });
    } catch {}
    await persistLocation(
      { ...activeLocation, posts: [newPost, ...activeLocation.posts], updatedAt: new Date().toISOString() },
      `Published Google ${newPost.type} Post.`
    );
    setNewGbpPostForm((p) => ({ ...p, title: '', summary: '' }));
  };

  const handleDraftQaAi = async (qaId: string, question: string) => {
    if (!activeLocation) return;
    setQaAiLoadingId(qaId);
    try {
      const resp = await authorizedFetch('/api/growth/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'qa_answer',
          businessName: activeLocation.businessName,
          question,
          tone: 'Luxury Concierge',
        }),
      });
      const data = await resp.json();
      if (data.answer) {
        setQaDrafts((prev) => ({ ...prev, [qaId]: data.answer }));
      }
    } catch {
      showToast('Unable to generate AI Q&A draft right now.');
    } finally {
      setQaAiLoadingId(null);
    }
  };

  // --------------------------------------------------------------------
  // TAB 2: Review Tracker & Auto-Reply States
  // --------------------------------------------------------------------
  const [reviewStarFilter, setReviewStarFilter] = useState<'all' | 1 | 2 | 3 | 4 | 5>('all');
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'all' | 'pending' | 'queued_approval' | 'replied'>('all');
  const [reviewDraftEdits, setReviewDraftEdits] = useState<Record<string, string>>({});
  const [reviewAiLoadingId, setReviewAiLoadingId] = useState<string | null>(null);
  const [simReview, setSimReview] = useState({
    reviewerName: 'Vikramaditya Rao',
    starRating: 5 as 1 | 2 | 3 | 4 | 5,
    comment: 'Exceptional private consultation in Mumbai BKC. Transparent INR valuation and immediate provenance dossier.',
  });
  const [isSimulatingReview, setIsSimulatingReview] = useState(false);

  const persistReview = async (updated: GbpReviewItem) => {
    setReviews((prev) => {
      const exists = prev.some((r) => r.id === updated.id);
      return exists ? prev.map((r) => (r.id === updated.id ? updated : r)) : [updated, ...prev];
    });
    if (auth.currentUser) {
      saveGbpReviewToFirestore(updated).catch(() => {});
    }
  };

  const handleGenerateReviewAiDraft = async (rev: GbpReviewItem) => {
    setReviewAiLoadingId(rev.id);
    const matchedRule = reviewRules.find(
      (r) => r.enabled && rev.starRating >= r.minStars && rev.starRating <= r.maxStars
    );
    try {
      const resp = await authorizedFetch('/api/growth/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'review_reply',
          businessName: rev.locationName,
          reviewerName: rev.reviewerName,
          starRating: rev.starRating,
          comment: rev.comment,
          templateText: matchedRule?.templateText || '',
          tone: matchedRule?.tone || 'Luxury Concierge',
        }),
      });
      const data = await resp.json();
      if (data.reply) {
        setReviewDraftEdits((prev) => ({ ...prev, [rev.id]: data.reply }));
        await persistReview({ ...rev, aiDraftReply: data.reply });
      }
    } catch {
      showToast('Failed to generate Gemini review reply.');
    } finally {
      setReviewAiLoadingId(null);
    }
  };

  const handlePublishReviewReply = async (rev: GbpReviewItem, text: string, isAuto = false) => {
    const clean = text.trim();
    if (!clean) return;
    try {
      await authorizedFetch('/api/growth/gbp/reviews/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId: rev.id, replyText: clean }),
      });
    } catch {}
    await persistReview({
      ...rev,
      replyStatus: isAuto ? 'auto_replied' : 'manual_replied',
      publishedReply: clean,
      repliedAt: 'Just now',
    });
    showToast(`Published reply to ${rev.reviewerName}'s ${rev.starRating}-star review.`);
  };

  const handleSimulateIncomingReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simReview.comment.trim() || !activeLocation) return;
    setIsSimulatingReview(true);
    const revId = `rev-${Date.now().toString(36)}`;
    const sentiment: GbpReviewItem['sentiment'] =
      simReview.starRating >= 4 ? 'Positive' : simReview.starRating === 3 ? 'Neutral' : 'Critical';

    const matchedRule = globalReviewAutoPilot
      ? reviewRules.find(
          (r) => r.enabled && simReview.starRating >= r.minStars && simReview.starRating <= r.maxStars
        )
      : undefined;

    let draftText = '';
    if (matchedRule) {
      if (matchedRule.useGeminiAi) {
        try {
          const resp = await authorizedFetch('/api/growth/ai/reply', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              taskType: 'review_reply',
              businessName: activeLocation.businessName,
              reviewerName: simReview.reviewerName,
              starRating: simReview.starRating,
              comment: simReview.comment,
              templateText: matchedRule.templateText,
              tone: matchedRule.tone,
            }),
          });
          const data = await resp.json();
          draftText = data.reply || '';
        } catch {}
      }
      if (!draftText) {
        draftText = matchedRule.templateText
          .replace(/\{\{reviewer_name\}\}/g, simReview.reviewerName)
          .replace(/\{\{location_name\}\}/g, activeLocation.businessName);
      }
    }

    const newRev: GbpReviewItem = {
      id: revId,
      locationId: activeLocation.id,
      locationName: activeLocation.businessName,
      reviewerName: simReview.reviewerName.trim() || 'Patron',
      starRating: simReview.starRating,
      comment: simReview.comment.trim(),
      sentiment,
      createdAt: 'Just now',
      matchedRuleId: matchedRule?.id,
      replyStatus: !matchedRule
        ? 'pending'
        : matchedRule.actionMode === 'auto_publish'
        ? 'auto_replied'
        : 'queued_approval',
      aiDraftReply: draftText || undefined,
      publishedReply: matchedRule?.actionMode === 'auto_publish' ? draftText : undefined,
      repliedAt: matchedRule?.actionMode === 'auto_publish' ? 'Just now' : undefined,
    };

    await persistReview(newRev);
    if (matchedRule) {
      setReviewRules((prev) =>
        prev.map((r) => (r.id === matchedRule.id ? { ...r, triggeredCount: r.triggeredCount + 1 } : r))
      );
      showToast(
        matchedRule.actionMode === 'auto_publish'
          ? `Auto-Replied (${matchedRule.name}) using Gemini personalization.`
          : `Queued ${simReview.starRating}-star escalation draft for Admin approval.`
      );
    } else {
      showToast('New review logged in pending queue.');
    }
    setIsSimulatingReview(false);
  };

  // --------------------------------------------------------------------
  // TAB 3: Omnichannel Social Publisher & Reels Studio States
  // --------------------------------------------------------------------
  const [composer, setComposer] = useState<{
    title: string;
    platforms: SocialNetworkId[];
    format: SocialContentFormat;
    caption: string;
    hashtags: string;
    firstCommentCta: string;
    reelScriptHook: string;
    youtubeTags: string;
    youtubePrivacy: 'public' | 'unlisted' | 'private';
    mediaLabel: string;
    productTagId: string;
    scheduledDate: string;
  }>({
    title: '',
    platforms: ['instagram', 'facebook', 'youtube'],
    format: 'reel_short',
    caption: '',
    hashtags: '#SuccezoOS #BusinessAutomation #UnifiedERP',
    firstCommentCta: 'Comment "DEMO" or "PRICING" for deployment details.',
    reelScriptHook: '',
    youtubeTags: 'Succezo Business OS, GST Billing, POS Inventory, Cloud ERP',
    youtubePrivacy: 'public',
    mediaLabel: 'Vertical 9:16 Product Walkthrough',
    productTagId: products[0]?.id || '',
    scheduledDate: '2026-11-18 19:00',
  });
  const [isAiWritingPost, setIsAiWritingPost] = useState(false);
  const [socialPlatformFilter, setSocialPlatformFilter] = useState<'all' | SocialNetworkId>('all');

  const toggleComposerPlatform = (net: SocialNetworkId) => {
    setComposer((prev) => {
      const exists = prev.platforms.includes(net);
      const next = exists ? prev.platforms.filter((p) => p !== net) : [...prev.platforms, net];
      return { ...prev, platforms: next.length ? next : [net] };
    });
  };

  const handleGenerateSocialAi = async () => {
    setIsAiWritingPost(true);
    const taggedProduct = products.find((p) => p.id === composer.productTagId);
    try {
      const resp = await authorizedFetch('/api/growth/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'social_caption',
          businessName: activeLocation?.businessName || 'Succezo Business OS',
          platform: composer.platforms[0] || 'instagram',
          format: composer.format,
          topic: composer.title || taggedProduct?.title || 'Unified Business Operations & Growth',
          productTitle: taggedProduct ? `${taggedProduct.title} (${formatPrice(taggedProduct.price)})` : undefined,
          tone: 'Professional & Helpful',
        }),
      });
      const data = await resp.json();
      setComposer((prev) => ({
        ...prev,
        title: prev.title || data.title || 'Bespoke Showcase Spotlight',
        caption: data.caption || prev.caption,
        hashtags: data.hashtags || prev.hashtags,
        reelScriptHook: data.reelScriptHook || prev.reelScriptHook,
        firstCommentCta: data.firstCommentCta || prev.firstCommentCta,
        youtubeTags: data.youtubeTags || prev.youtubeTags,
      }));
      showToast('Generated Gemini 4 Hydrogen campaign copy, hashtags & Reel/Short hook.');
    } catch {
      showToast('Unable to generate social copy right now.');
    } finally {
      setIsAiWritingPost(false);
    }
  };

  const handleSaveSocialPost = async (publishStatus: 'published' | 'scheduled') => {
    if (!composer.title.trim() || !composer.caption.trim()) {
      showToast('Post title and caption are required.');
      return;
    }
    const post: OmnichannelSocialPost = {
      id: `gpost-${Date.now().toString(36)}`,
      title: composer.title.trim(),
      platforms: composer.platforms,
      format: composer.format,
      caption: composer.caption.trim(),
      hashtags: composer.hashtags.trim(),
      firstCommentCta: composer.firstCommentCta.trim() || undefined,
      reelScriptHook: composer.reelScriptHook.trim() || undefined,
      youtubeTags: composer.youtubeTags.trim() || undefined,
      youtubePrivacy: composer.youtubePrivacy,
      mediaLabel: composer.mediaLabel,
      productTagId: composer.productTagId || undefined,
      scheduledDate: publishStatus === 'published' ? 'Now' : composer.scheduledDate,
      status: publishStatus,
      metrics:
        publishStatus === 'published'
          ? { impressions: 1240, likes: 118, comments: 19, shares: 14, saves: 42 }
          : { impressions: 0, likes: 0, comments: 0, shares: 0, saves: 0 },
      createdAt: new Date().toISOString().slice(0, 10),
    };
    try {
      await authorizedFetch('/api/growth/social/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post }),
      });
    } catch {}
    setSocialPosts((prev) => [post, ...prev]);
    if (auth.currentUser) {
      saveGrowthSocialPostToFirestore(post).catch(() => {});
    }
    showToast(
      publishStatus === 'published'
        ? `Dispatched ${FORMAT_LABELS[post.format]} across ${post.platforms.length} networks.`
        : `Scheduled ${FORMAT_LABELS[post.format]} for ${post.scheduledDate}.`
    );
    setComposer((p) => ({ ...p, title: '', caption: '', reelScriptHook: '' }));
  };

  // --------------------------------------------------------------------
  // TAB 4: Keyword Auto-Reply Rules States
  // --------------------------------------------------------------------
  const [newRule, setNewRule] = useState<{
    name: string;
    platforms: SocialNetworkId[];
    surfaces: SocialSurface[];
    matchMode: 'contains' | 'exact' | 'regex';
    keywordsCsv: string;
    actionMode: 'auto_send' | 'approval_queue';
    useGeminiAi: boolean;
    tone: 'Executive Luxury' | 'Concierge Helpful' | 'Direct Sales';
    publicReplyTemplate: string;
    dmFollowUpTemplate: string;
    ctaUrl: string;
  }>({
    name: '',
    platforms: ['instagram', 'facebook', 'youtube', 'twitter', 'linkedin'],
    surfaces: ['reel_comment', 'post_comment', 'youtube_short', 'direct_message'],
    matchMode: 'contains',
    keywordsCsv: 'escrow, warranty, insured',
    actionMode: 'auto_send',
    useGeminiAi: true,
    tone: 'Concierge Helpful',
    publicReplyTemplate: 'Thank you @{{handle}}! Sent full SLA & pricing details to your inbox.',
    dmFollowUpTemplate:
      'Hello {{name}}, thank you for reaching out to Succezo Business OS. Here is your onboarding & SLA guide: {{ctaUrl}}',
    ctaUrl: 'https://succezo.app/concierge',
  });

  const handleSaveKeywordRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const keywords = newRule.keywordsCsv
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    if (!newRule.name.trim() || keywords.length === 0) {
      showToast('Rule name and at least one trigger keyword are required.');
      return;
    }
    const created: KeywordAutomationRule = {
      id: `kw-${Date.now().toString(36)}`,
      name: newRule.name.trim(),
      enabled: true,
      platforms: newRule.platforms,
      surfaces: newRule.surfaces,
      matchMode: newRule.matchMode,
      keywords,
      actionMode: newRule.actionMode,
      useGeminiAi: newRule.useGeminiAi,
      tone: newRule.tone,
      publicReplyTemplate: newRule.publicReplyTemplate.trim(),
      dmFollowUpTemplate: newRule.dmFollowUpTemplate.trim(),
      ctaUrl: newRule.ctaUrl.trim(),
      triggeredCount: 0,
      lastTriggeredAt: 'New rule',
    };
    setKeywordRules((prev) => [created, ...prev]);
    if (auth.currentUser) {
      saveKeywordRuleToFirestore(created).catch(() => {});
    }
    showToast(`Created automation rule "${created.name}".`);
    setNewRule((p) => ({ ...p, name: '', keywordsCsv: '' }));
  };

  // --------------------------------------------------------------------
  // TAB 5: Unified Social Inbox & Trigger Simulator States
  // --------------------------------------------------------------------
  const [inboxPlatformFilter, setInboxPlatformFilter] = useState<'all' | SocialNetworkId>('all');
  const [inboxSurfaceFilter, setInboxSurfaceFilter] = useState<'all' | SocialSurface>('all');
  const [selectedThreadId, setSelectedThreadId] = useState<string>(
    () => loadStored(STORAGE_KEYS.inbox, DEFAULT_SOCIAL_INBOX)[0]?.id || 'th-ig-reel-1'
  );
  const [simEvent, setSimEvent] = useState<{
    platform: SocialNetworkId;
    surface: SocialSurface;
    patronName: string;
    patronHandle: string;
    sourcePostTitle: string;
    incomingText: string;
  }>({
    platform: 'instagram',
    surface: 'reel_comment',
    patronName: 'Ananya Oberoi',
    patronHandle: '@ananya.oberoi',
    sourcePostTitle: 'Succezo Q4 Release & GST Billing Walkthrough (Reel)',
    incomingText: 'Looks great! Could you share pricing and a Bengaluru/Mumbai demo booking link?',
  });
  const [isSimulatingEvent, setIsSimulatingEvent] = useState(false);
  const [manualReplyText, setManualReplyText] = useState('');
  const [manualReplyChannel, setManualReplyChannel] = useState<'direct_message' | 'public_comment'>('direct_message');

  const filteredThreads = useMemo(
    () =>
      inboxThreads.filter(
        (t) =>
          (inboxPlatformFilter === 'all' || t.platform === inboxPlatformFilter) &&
          (inboxSurfaceFilter === 'all' || t.surface === inboxSurfaceFilter)
      ),
    [inboxThreads, inboxPlatformFilter, inboxSurfaceFilter]
  );

  const activeThread = useMemo(
    () => inboxThreads.find((t) => t.id === selectedThreadId) || filteredThreads[0] || inboxThreads[0],
    [inboxThreads, selectedThreadId, filteredThreads]
  );

  const persistThread = async (updated: SocialInboxThread) => {
    setInboxThreads((prev) => {
      const exists = prev.some((t) => t.id === updated.id);
      return exists ? prev.map((t) => (t.id === updated.id ? updated : t)) : [updated, ...prev];
    });
    if (auth.currentUser) {
      saveSocialInboxThreadToFirestore(updated).catch(() => {});
    }
  };

  const handleRunTriggerSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simEvent.incomingText.trim()) return;
    setIsSimulatingEvent(true);
    try {
      const resp = await authorizedFetch('/api/growth/automation/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...simEvent,
          rules: keywordRules,
        }),
      });
      const resData = await resp.json();
      const threadId = `th-sim-${Date.now().toString(36)}`;
      const msgs: SocialInboxThread['messages'] = [
        {
          id: `msg-${Date.now()}-1`,
          sender: 'patron',
          authorName: simEvent.patronName,
          text: simEvent.incomingText.trim(),
          timestamp: 'Just now',
          deliveryChannel: simEvent.surface === 'direct_message' ? 'direct_message' : 'public_comment',
          matchedKeyword: resData.matchedKeyword || undefined,
        },
      ];

      let status: SocialInboxThread['status'] = 'unread';
      if (resData.matched) {
        if (resData.actionMode === 'auto_send') {
          status = 'auto_replied';
          if (resData.publicReply && simEvent.surface !== 'direct_message') {
            msgs.push({
              id: `msg-${Date.now()}-2`,
              sender: 'brand_auto',
              authorName: resData.aiEnhanced ? 'Auto-Pilot · Gemini AI' : 'Auto-Pilot',
              text: resData.publicReply,
              timestamp: 'Just now',
              deliveryChannel: 'public_comment',
              matchedKeyword: resData.matchedKeyword,
            });
          }
          if (resData.dmReply) {
            msgs.push({
              id: `msg-${Date.now()}-3`,
              sender: 'brand_auto',
              authorName: resData.aiEnhanced ? 'Auto-Pilot DM · Gemini AI' : 'Auto-Pilot DM',
              text: resData.dmReply,
              timestamp: 'Just now',
              deliveryChannel: 'direct_message',
              matchedKeyword: resData.matchedKeyword,
            });
          }
        } else {
          status = 'queued_approval';
        }

        // Increment trigger count on matched rule
        setKeywordRules((prev) =>
          prev.map((r) => {
            if (r.id !== resData.matchedRuleId) return r;
            const upd = { ...r, triggeredCount: r.triggeredCount + 1, lastTriggeredAt: 'Just now' };
            if (auth.currentUser) saveKeywordRuleToFirestore(upd).catch(() => {});
            return upd;
          })
        );
      }

      const newThread: SocialInboxThread = {
        id: threadId,
        platform: simEvent.platform,
        surface: simEvent.surface,
        patronName: simEvent.patronName.trim() || 'Patron',
        patronHandle: simEvent.patronHandle.trim() || '@patron',
        sourcePostTitle: simEvent.sourcePostTitle,
        status,
        matchedRuleId: resData.matchedRuleId,
        matchedRuleName: resData.matchedRuleName,
        queuedPublicReply: resData.actionMode === 'approval_queue' ? resData.publicReply : undefined,
        queuedDmReply: resData.actionMode === 'approval_queue' ? resData.dmReply : undefined,
        messages: msgs,
        updatedAt: 'Just now',
      };

      await persistThread(newThread);
      setSelectedThreadId(newThread.id);
      showToast(
        resData.matched
          ? `Matched keyword "${resData.matchedKeyword}" (${resData.actionMode === 'auto_send' ? 'Auto-Replied' : 'Queued for Approval'}).`
          : 'No keyword matched — logged to Unread Inbox.'
      );
    } catch {
      showToast('Failed to simulate incoming comment/DM.');
    } finally {
      setIsSimulatingEvent(false);
    }
  };

  const handleApproveQueuedInbox = async (th: SocialInboxThread) => {
    const newMsgs = [...th.messages];
    if (th.queuedPublicReply && th.surface !== 'direct_message') {
      newMsgs.push({
        id: `msg-${Date.now()}-pub`,
        sender: 'brand_auto',
        authorName: 'Approved Auto-Reply',
        text: th.queuedPublicReply,
        timestamp: 'Just now',
        deliveryChannel: 'public_comment',
      });
    }
    if (th.queuedDmReply) {
      newMsgs.push({
        id: `msg-${Date.now()}-dm`,
        sender: 'brand_auto',
        authorName: 'Approved DM Follow-Up',
        text: th.queuedDmReply,
        timestamp: 'Just now',
        deliveryChannel: 'direct_message',
      });
    }
    await persistThread({
      ...th,
      status: 'auto_replied',
      queuedPublicReply: undefined,
      queuedDmReply: undefined,
      messages: newMsgs,
      updatedAt: 'Just now',
    });
    showToast(`Approved and sent response to ${th.patronName}.`);
  };

  const handleSendManualInboxReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !manualReplyText.trim()) return;
    const msg = {
      id: `msg-${Date.now()}`,
      sender: 'brand_manual' as const,
      authorName: 'Salon Concierge Desk',
      text: manualReplyText.trim(),
      timestamp: 'Just now',
      deliveryChannel: manualReplyChannel,
    };
    await persistThread({
      ...activeThread,
      status: 'resolved',
      messages: [...activeThread.messages, msg],
      updatedAt: 'Just now',
    });
    setManualReplyText('');
    showToast(`Sent ${manualReplyChannel === 'direct_message' ? 'Direct Message' : 'Public Reply'} to ${activeThread.patronHandle}.`);
  };

  // --------------------------------------------------------------------
  // TAB 6: OAuth & Channel Connectors States
  // --------------------------------------------------------------------
  const [tokenEditingChannelId, setTokenEditingChannelId] = useState<string | null>(null);
  const [channelPageIdInput, setChannelPageIdInput] = useState('');
  const [channelHandleInput, setChannelHandleInput] = useState('');

  const handleOAuthPopupConnect = async (channel: GrowthChannelConnection) => {
    try {
      const resp = await authorizedFetch(`/api/oauth/${channel.id}/url`);
      const data = await resp.json();

      if (data.configured && data.url) {
        setPendingOAuthLink({ label: channel.displayName, url: data.url });
        showToast(`OAuth link generated for ${channel.displayName}. Click "Authorize OAuth" below to continue.`);
        return;
      }

      // If Google GBP or YouTube isn't configured with standalone OAuth client env yet, offer Firebase Google Popup auth
      if (channel.id === 'google_gbp' || channel.id === 'youtube') {
        try {
          const result = await signInWithPopup(auth, googleProvider);
          const updated: GrowthChannelConnection = {
            ...channel,
            connected: true,
            connectionMode: 'oauth_live',
            handleOrAccount: result.user.email || channel.handleOrAccount,
            lastSyncAt: 'Just now',
          };
          setChannels((prev) => prev.map((c) => (c.id === channel.id ? updated : c)));
          if (auth.currentUser) saveGrowthChannelToFirestore(updated).catch(() => {});
          showToast(`Verified ${channel.displayName} via Google account (${result.user.email}).`);
          return;
        } catch {
          // User closed popup or Firebase Auth restricted; open token/ID inline drawer smoothly
        }
      }

      setTokenEditingChannelId(channel.id);
      setChannelPageIdInput(channel.pageOrChannelId || '');
      setChannelHandleInput(channel.handleOrAccount);
      showToast(
        data.message ||
          `Configure ${channel.displayName} Page/Channel ID or add OAuth Client ID to connect live.`
      );
    } catch {
      showToast(`Unable to initialize OAuth for ${channel.displayName}.`);
    }
  };

  // KPI Aggregates
  const avgRatingAll = useMemo(() => {
    if (!reviews.length) return 4.9;
    const sum = reviews.reduce((acc, r) => acc + r.starRating, 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews]);

  const totalAutoTriggers = useMemo(
    () => keywordRules.reduce((acc, r) => acc + r.triggeredCount, 0),
    [keywordRules]
  );

  const pendingApprovalsCount = useMemo(
    () =>
      reviews.filter((r) => r.replyStatus === 'queued_approval' || r.replyStatus === 'pending').length +
      inboxThreads.filter((t) => t.status === 'queued_approval' || t.status === 'unread').length,
    [reviews, inboxThreads]
  );

  return (
    <div className="space-y-6">
      {/* Header Banner + KPI Strip */}
      <div className="p-5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400">
              <Zap className="w-3.5 h-3.5" />
              <span>Growth Studio · Google Business Profile & Omnichannel Social Suite</span>
            </div>
            <h3 className="text-lg font-bold text-neutral-950 dark:text-neutral-100 mt-1">
              Local Discovery, Review Auto-Pilot & Keyword Comment-to-DM Engine
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Create & verify Google Business locations, automate star-based review replies, publish Reels/Shorts across 5 social networks, and trigger instant Comment-to-DM workflows.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setShowCreateGbpModal(true);
                setWizardStep(1);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-lg cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create GBP Profile</span>
            </button>
          </div>
        </div>

        {/* 4-Metric KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <div className="text-[11px] font-mono text-neutral-500 uppercase">GBP Locations</div>
            <div className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-neutral-100 mt-1">
              {locations.length}{' '}
              <span className="text-xs font-normal text-emerald-700 dark:text-emerald-400">
                · {locations.filter((l) => l.verificationStatus === 'verified').length} Verified
              </span>
            </div>
          </div>
          <div className="p-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <div className="text-[11px] font-mono text-neutral-500 uppercase">Review Rating</div>
            <div className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-neutral-100 mt-1">
              {avgRatingAll}★{' '}
              <span className="text-xs font-normal text-neutral-600 dark:text-neutral-400">
                · {reviews.length} Tracked
              </span>
            </div>
          </div>
          <div className="p-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <div className="text-[11px] font-mono text-neutral-500 uppercase">Keyword Triggers</div>
            <div className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-neutral-100 mt-1">
              {totalAutoTriggers}{' '}
              <span className="text-xs font-normal text-amber-700 dark:text-amber-400">
                · {keywordRules.filter((r) => r.enabled).length} Active Rules
              </span>
            </div>
          </div>
          <div className="p-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <div className="text-[11px] font-mono text-neutral-500 uppercase">Approval & Triage Queue</div>
            <div className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-neutral-100 mt-1">
              {pendingApprovalsCount}{' '}
              <span className="text-xs font-normal text-neutral-600 dark:text-neutral-400">
                · {channels.filter((c) => c.connected).length}/6 Channels Ready
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {(notice || pendingOAuthLink) && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/60 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{notice || `Authorize ${pendingOAuthLink?.label}`}</span>
          </div>
          <div className="flex items-center gap-2">
            {pendingOAuthLink && (
              <a
                href={pendingOAuthLink.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPendingOAuthLink(null)}
                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
              >
                Authorize OAuth
              </a>
            )}
            <button
              onClick={() => { setNotice(null); setPendingOAuthLink(null); }}
              className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Growth Studio Internal Navigation */}
      <div className="flex items-center gap-1.5 border-b border-neutral-200 dark:border-neutral-800 pb-3 overflow-x-auto text-xs">
        {[
          { id: 'gbp' as const, label: 'Google Business Profile', icon: MapPin, count: locations.length },
          { id: 'reviews' as const, label: 'Reviews & Auto-Reply', icon: Star, count: reviews.length },
          { id: 'social' as const, label: 'Social & Reels Studio', icon: Video, count: socialPosts.length },
          { id: 'keywords' as const, label: 'Keyword Auto-Reply Rules', icon: Zap, count: keywordRules.length },
          { id: 'inbox' as const, label: 'Unified Social Inbox', icon: MessageCircle, count: inboxThreads.length },
          { id: 'channels' as const, label: 'OAuth & Channels', icon: Link2, count: channels.filter((c) => c.connected).length },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                active
                  ? 'bg-neutral-900 dark:bg-neutral-800 text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : 'text-neutral-500'}`} />
              <span>{tab.label}</span>
              <span
                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                  active
                    ? 'bg-neutral-800 dark:bg-neutral-950 text-amber-300'
                    : 'bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* =================================================================
          VIEW 1: GOOGLE BUSINESS PROFILE CREATION & MANAGEMENT
         ================================================================= */}
      {activeTab === 'gbp' && activeLocation && (
        <div className="space-y-5">
          {/* Location Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {locations.map((loc) => (
                <button
                  key={loc.id}
                  onClick={() => setSelectedLocationId(loc.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    loc.id === activeLocation.id
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400 text-amber-900 dark:text-amber-200 font-semibold'
                      : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-neutral-400'
                  }`}
                >
                  {loc.city} · {loc.storeCode}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono text-neutral-500">Verification:</span>
              <span
                className={`font-mono font-semibold uppercase text-[11px] px-2 py-0.5 rounded border ${
                  activeLocation.verificationStatus === 'verified'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                }`}
              >
                {activeLocation.verificationStatus.replace('_', ' ')}
              </span>
              {activeLocation.verificationStatus !== 'verified' && (
                <button
                  onClick={() =>
                    persistLocation(
                      {
                        ...activeLocation,
                        verificationStatus: 'verified',
                        verificationMethod: 'Domain & Video Instant Check',
                      },
                      `${activeLocation.businessName} marked Verified.`
                    )
                  }
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[11px] font-semibold cursor-pointer"
                >
                  Complete Verification
                </button>
              )}
            </div>
          </div>

          {/* Search & Maps Insights Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            {[
              { label: 'Google Search Views', value: activeLocation.metrics.searchViews.toLocaleString() },
              { label: 'Google Maps Views', value: activeLocation.metrics.mapsViews.toLocaleString() },
              { label: 'Website Clicks', value: activeLocation.metrics.websiteClicks.toLocaleString() },
              { label: 'Call Actions', value: activeLocation.metrics.phoneCalls.toLocaleString() },
              { label: 'Direction Requests', value: activeLocation.metrics.directionRequests.toLocaleString() },
            ].map((m) => (
              <div
                key={m.label}
                className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg"
              >
                <div className="text-[11px] text-neutral-500">{m.label}</div>
                <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-neutral-100 mt-0.5">
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {/* GBP Sub-View Tabs */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              { id: 'profile' as const, label: 'Profile, Hours & Attributes' },
              { id: 'services_photos' as const, label: `Services (${activeLocation.services.length}) & Photos (${activeLocation.photos.length})` },
              { id: 'posts' as const, label: `Local Posts & Offers (${activeLocation.posts.length})` },
              { id: 'qna' as const, label: `Customer Q&A (${activeLocation.qna.length})` },
            ].map((sv) => (
              <button
                key={sv.id}
                onClick={() => setGbpSubView(sv.id)}
                className={`px-3 py-1.5 rounded-md font-medium cursor-pointer border transition-colors ${
                  gbpSubView === sv.id
                    ? 'bg-neutral-950 dark:bg-neutral-100 text-white dark:text-neutral-950 border-neutral-950 dark:border-neutral-100'
                    : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400'
                }`}
              >
                {sv.label}
              </button>
            ))}
          </div>

          {/* GBP SUB-VIEW A: PROFILE, ADDRESS, HOURS & ATTRIBUTES */}
          {gbpSubView === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">Core Identity & Location</h4>
                  <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    Completeness: {activeLocation.completenessScore}%
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-neutral-500 mb-1">Business Name</label>
                    <input
                      type="text"
                      value={activeLocation.businessName}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, businessName: e.target.value } : l))
                        )
                      }
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Store Code</label>
                    <input
                      type="text"
                      value={activeLocation.storeCode}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, storeCode: e.target.value } : l))
                        )
                      }
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Primary Category</label>
                    <input
                      type="text"
                      value={activeLocation.primaryCategory}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, primaryCategory: e.target.value } : l))
                        )
                      }
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Phone</label>
                    <input
                      type="text"
                      value={activeLocation.phone}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, phone: e.target.value } : l))
                        )
                      }
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">Street Address</label>
                  <input
                    type="text"
                    value={activeLocation.addressLine}
                    onChange={(e) =>
                      setLocations((prev) =>
                        prev.map((l) => (l.id === activeLocation.id ? { ...l, addressLine: e.target.value } : l))
                      )
                    }
                    className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">City</label>
                    <input
                      type="text"
                      value={activeLocation.city}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, city: e.target.value } : l))
                        )
                      }
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">State</label>
                    <input
                      type="text"
                      value={activeLocation.state}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, state: e.target.value } : l))
                        )
                      }
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">PIN Code</label>
                    <input
                      type="text"
                      value={activeLocation.pincode}
                      onChange={(e) =>
                        setLocations((prev) =>
                          prev.map((l) => (l.id === activeLocation.id ? { ...l, pincode: e.target.value } : l))
                        )
                      }
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">Business Description</label>
                  <textarea
                    rows={3}
                    value={activeLocation.description}
                    onChange={(e) =>
                      setLocations((prev) =>
                        prev.map((l) => (l.id === activeLocation.id ? { ...l, description: e.target.value } : l))
                      )
                    }
                    className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1.5">Business Attributes</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ATTRIBUTE_OPTIONS.map((attr) => {
                      const has = activeLocation.attributes.includes(attr);
                      return (
                        <button
                          key={attr}
                          type="button"
                          onClick={() => {
                            const next = has
                              ? activeLocation.attributes.filter((a) => a !== attr)
                              : [...activeLocation.attributes, attr];
                            setLocations((prev) =>
                              prev.map((l) => (l.id === activeLocation.id ? { ...l, attributes: next } : l))
                            );
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] cursor-pointer border transition-colors ${
                            has
                              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-900 dark:text-amber-200 font-medium'
                              : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          {attr}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => persistLocation(activeLocation, `Saved Google Business Profile for ${activeLocation.businessName}.`)}
                    className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-lg cursor-pointer"
                  >
                    Save & Sync Profile
                  </button>
                </div>
              </div>

              {/* Right Column: Operating Hours */}
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
                <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">Operating Hours & Service Areas</h4>
                <div className="space-y-2">
                  {activeLocation.hours.map((entry, idx) => (
                    <div
                      key={entry.day}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800"
                    >
                      <span className="font-mono font-semibold w-10 text-neutral-800 dark:text-neutral-200">
                        {entry.day}
                      </span>
                      <label className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!entry.closed}
                          onChange={(e) => {
                            const updatedHours = activeLocation.hours.map((h, i) =>
                              i === idx ? { ...h, closed: !e.target.checked } : h
                            );
                            setLocations((prev) =>
                              prev.map((l) => (l.id === activeLocation.id ? { ...l, hours: updatedHours } : l))
                            );
                          }}
                        />
                        <span>{entry.closed ? 'Closed' : 'Open'}</span>
                      </label>
                      {!entry.closed ? (
                        <div className="flex items-center gap-1.5 font-mono">
                          <input
                            type="time"
                            value={entry.open}
                            onChange={(e) => {
                              const updatedHours = activeLocation.hours.map((h, i) =>
                                i === idx ? { ...h, open: e.target.value } : h
                              );
                              setLocations((prev) =>
                                prev.map((l) => (l.id === activeLocation.id ? { ...l, hours: updatedHours } : l))
                              );
                            }}
                            className="p-1 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
                          />
                          <span className="text-neutral-500">–</span>
                          <input
                            type="time"
                            value={entry.close}
                            onChange={(e) => {
                              const updatedHours = activeLocation.hours.map((h, i) =>
                                i === idx ? { ...h, close: e.target.value } : h
                              );
                              setLocations((prev) =>
                                prev.map((l) => (l.id === activeLocation.id ? { ...l, hours: updatedHours } : l))
                              );
                            }}
                            className="p-1 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
                          />
                        </div>
                      ) : (
                        <span className="text-[11px] font-mono text-neutral-400">Appointment Only</span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="pt-2">
                  <label className="block text-[11px] text-neutral-500 mb-1">Service Areas (comma-separated)</label>
                  <input
                    type="text"
                    value={activeLocation.serviceAreas.join(', ')}
                    onChange={(e) => {
                      const areas = e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      setLocations((prev) =>
                        prev.map((l) => (l.id === activeLocation.id ? { ...l, serviceAreas: areas } : l))
                      );
                    }}
                    className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-100"
                  />
                </div>
              </div>
            </div>
          )}

          {/* GBP SUB-VIEW B: SERVICES CATALOG (INR) & PHOTO MANAGER */}
          {gbpSubView === 'services_photos' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">GBP Services Catalog (INR)</h4>
                <div className="space-y-2.5">
                  {activeLocation.services.map((srv) => (
                    <div
                      key={srv.id}
                      className="p-3 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                          {srv.name} <span className="text-neutral-500 font-normal">· {srv.duration}</span>
                        </div>
                        <div className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">{srv.description}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400">
                          {formatPrice(srv.priceINR)}
                        </span>
                        <button
                          onClick={() =>
                            persistLocation(
                              {
                                ...activeLocation,
                                services: activeLocation.services.filter((s) => s.id !== srv.id),
                              },
                              'Removed service from Google Business Profile.'
                            )
                          }
                          className="text-neutral-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Service Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newServiceForm.name.trim()) return;
                    const created = { id: `srv-${Date.now().toString(36)}`, ...newServiceForm };
                    persistLocation(
                      { ...activeLocation, services: [...activeLocation.services, created] },
                      `Added "${created.name}" to GBP Services.`
                    );
                    setNewServiceForm({ name: '', category: 'Salon Consultation', priceINR: 35000, duration: '60 min', description: '' });
                  }}
                  className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2"
                >
                  <div className="font-semibold text-neutral-800 dark:text-neutral-200">Add New Service</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Service Name..."
                      value={newServiceForm.name}
                      onChange={(e) => setNewServiceForm((p) => ({ ...p, name: e.target.value }))}
                      className="sm:col-span-2 p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                      required
                    />
                    <input
                      type="number"
                      placeholder="Price (INR)"
                      value={newServiceForm.priceINR}
                      onChange={(e) => setNewServiceForm((p) => ({ ...p, priceINR: Number(e.target.value) || 0 }))}
                      className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Duration (e.g. 60 min)"
                      value={newServiceForm.duration}
                      onChange={(e) => setNewServiceForm((p) => ({ ...p, duration: e.target.value }))}
                      className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                    />
                    <input
                      type="text"
                      placeholder="Short description..."
                      value={newServiceForm.description}
                      onChange={(e) => setNewServiceForm((p) => ({ ...p, description: e.target.value }))}
                      className="sm:col-span-2 p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 font-semibold rounded cursor-pointer"
                  >
                    + Add GBP Service
                  </button>
                </form>
              </div>

              {/* Photo Showcase Manager */}
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
                <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">GBP Photo Showcase Manager</h4>
                <div className="grid grid-cols-2 gap-3">
                  {activeLocation.photos.map((ph) => (
                    <div
                      key={ph.id}
                      className="rounded-lg overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900"
                    >
                      <div className={`h-24 bg-gradient-to-br ${ph.gradient} flex items-end p-2.5`}>
                        <span className="text-[10px] font-mono uppercase text-white/90 bg-black/40 px-1.5 py-0.5 rounded">
                          {ph.category}
                        </span>
                      </div>
                      <div className="p-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium truncate text-neutral-900 dark:text-neutral-200">
                          {ph.label}
                        </span>
                        <button
                          onClick={() =>
                            persistLocation(
                              {
                                ...activeLocation,
                                photos: activeLocation.photos.filter((item) => item.id !== ph.id),
                              },
                              'Removed GBP photo.'
                            )
                          }
                          className="text-neutral-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newPhotoForm.label.trim()) return;
                    const gradients = [
                      'from-amber-700 to-neutral-900',
                      'from-emerald-800 to-neutral-950',
                      'from-slate-700 to-neutral-950',
                    ];
                    const item = {
                      id: `ph-${Date.now().toString(36)}`,
                      label: newPhotoForm.label.trim(),
                      category: newPhotoForm.category,
                      gradient: gradients[activeLocation.photos.length % gradients.length],
                    };
                    persistLocation(
                      { ...activeLocation, photos: [...activeLocation.photos, item] },
                      `Added "${item.label}" to GBP media gallery.`
                    );
                    setNewPhotoForm({ label: '', category: 'Interior' });
                  }}
                  className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap gap-2"
                >
                  <input
                    type="text"
                    placeholder="Photo caption (e.g. Private Tasting Suite)..."
                    value={newPhotoForm.label}
                    onChange={(e) => setNewPhotoForm((p) => ({ ...p, label: e.target.value }))}
                    className="flex-1 min-w-[160px] p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                    required
                  />
                  <select
                    value={newPhotoForm.category}
                    onChange={(e) => setNewPhotoForm((p) => ({ ...p, category: e.target.value as any }))}
                    className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                  >
                    <option value="Interior">Interior</option>
                    <option value="Exterior">Exterior</option>
                    <option value="Product">Product</option>
                    <option value="Team">Team</option>
                  </select>
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded cursor-pointer"
                  >
                    Add Photo
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* GBP SUB-VIEW C: GOOGLE LOCAL POSTS & OFFERS */}
          {gbpSubView === 'posts' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
              <form
                onSubmit={handlePublishGbpPost}
                className="lg:col-span-5 p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3"
              >
                <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">Publish Google Local Post</h4>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Post Type</label>
                    <select
                      value={newGbpPostForm.type}
                      onChange={(e) => setNewGbpPostForm((p) => ({ ...p, type: e.target.value as GbpPostType }))}
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                    >
                      <option value="STANDARD">Update (Standard)</option>
                      <option value="OFFER">Special Offer</option>
                      <option value="EVENT">Salon Event</option>
                      <option value="ALERT">Important Notice</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">Call-to-Action Button</label>
                    <select
                      value={newGbpPostForm.ctaType}
                      onChange={(e) => setNewGbpPostForm((p) => ({ ...p, ctaType: e.target.value as GbpCtaType }))}
                      className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                    >
                      <option value="BOOK">Book</option>
                      <option value="ORDER">Order Online</option>
                      <option value="SHOP">Shop</option>
                      <option value="LEARN_MORE">Learn More</option>
                      <option value="SIGN_UP">Sign Up</option>
                      <option value="CALL">Call Now</option>
                    </select>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Headline / Offer Title..."
                  value={newGbpPostForm.title}
                  onChange={(e) => setNewGbpPostForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                  required
                />
                <textarea
                  rows={3}
                  placeholder="Details, INR allocation terms, or event overview..."
                  value={newGbpPostForm.summary}
                  onChange={(e) => setNewGbpPostForm((p) => ({ ...p, summary: e.target.value }))}
                  className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                />
                {newGbpPostForm.type === 'OFFER' && (
                  <input
                    type="text"
                    placeholder="Offer Code (optional)"
                    value={newGbpPostForm.offerCode}
                    onChange={(e) => setNewGbpPostForm((p) => ({ ...p, offerCode: e.target.value }))}
                    className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono"
                  />
                )}
                {newGbpPostForm.type === 'EVENT' && (
                  <input
                    type="date"
                    value={newGbpPostForm.eventDate}
                    onChange={(e) => setNewGbpPostForm((p) => ({ ...p, eventDate: e.target.value }))}
                    className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono"
                  />
                )}
                <input
                  type="url"
                  placeholder="Action Destination URL"
                  value={newGbpPostForm.ctaUrl}
                  onChange={(e) => setNewGbpPostForm((p) => ({ ...p, ctaUrl: e.target.value }))}
                  className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                />
                <button
                  type="submit"
                  className="w-full py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Publish to Google Search & Maps
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {activeLocation.posts.length === 0 ? (
                  <div className="p-6 text-center text-neutral-500 border border-neutral-200 dark:border-neutral-800 rounded-xl">
                    No Google Local Posts yet for this location.
                  </div>
                ) : (
                  activeLocation.posts.map((post) => (
                    <div
                      key={post.id}
                      className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                          {post.type} · CTA: {post.ctaType}
                        </span>
                        <span className="text-[11px] font-mono text-neutral-500">
                          {post.publishedAt} · {post.views.toLocaleString()} views · {post.clicks} clicks
                        </span>
                      </div>
                      <h5 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">{post.title}</h5>
                      <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">{post.summary}</p>
                      {post.offerCode && (
                        <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                          Redemption Code: <strong>{post.offerCode}</strong>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* GBP SUB-VIEW D: CUSTOMER Q&A */}
          {gbpSubView === 'qna' && (
            <div className="space-y-3 text-xs">
              {activeLocation.qna.length === 0 ? (
                <div className="p-6 text-center text-neutral-500 border border-neutral-200 dark:border-neutral-800 rounded-xl">
                  No Google Search Q&A threads logged for this location yet.
                </div>
              ) : (
                activeLocation.qna.map((qa) => (
                  <div
                    key={qa.id}
                    className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        <HelpCircle className="w-3.5 h-3.5 inline mr-1.5 text-amber-500" />
                        {qa.question}
                      </span>
                      <span className="text-[11px] font-mono text-neutral-500">
                        {qa.askedBy} · {qa.askedAt} · {qa.upvotes} upvotes
                      </span>
                    </div>
                    {qa.answer ? (
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 rounded-lg text-neutral-800 dark:text-neutral-200">
                        <span className="font-mono text-[10px] uppercase text-emerald-700 dark:text-emerald-400 block mb-1">
                          Owner Answer · {qa.answeredBy} ({qa.answeredAt})
                        </span>
                        {qa.answer}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={qaDrafts[qa.id] ?? ''}
                          onChange={(e) => setQaDrafts((p) => ({ ...p, [qa.id]: e.target.value }))}
                          placeholder="Write official Google Business Profile owner response..."
                          className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleDraftQaAi(qa.id, qa.question)}
                            disabled={qaAiLoadingId === qa.id}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded font-semibold cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{qaAiLoadingId === qa.id ? 'Drafting...' : 'Draft with Gemini AI'}</span>
                          </button>
                          <button
                            onClick={() => {
                              const text = (qaDrafts[qa.id] || '').trim();
                              if (!text) return;
                              const updatedQna = activeLocation.qna.map((item) =>
                                item.id === qa.id
                                  ? { ...item, answer: text, answeredBy: 'Succezo Operations Desk', answeredAt: 'Just now' }
                                  : item
                              );
                              persistLocation({ ...activeLocation, qna: updatedQna }, 'Published Google Q&A answer.');
                            }}
                            className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded cursor-pointer"
                          >
                            Publish Answer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          VIEW 2: GOOGLE REVIEW TRACKER & HYBRID AUTO-REPLY ENGINE
         ================================================================= */}
      {activeTab === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Left: Auto-Reply Engine Rules & Simulator */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">Review Auto-Reply Engine</h4>
                  <p className="text-[11px] text-neutral-500">Hybrid rule templates + Gemini 4 Hydrogen personalization</p>
                </div>
                <label className="flex items-center gap-1.5 cursor-pointer font-mono text-[11px]">
                  <input
                    type="checkbox"
                    checked={globalReviewAutoPilot}
                    onChange={(e) => setGlobalReviewAutoPilot(e.target.checked)}
                  />
                  <span>{globalReviewAutoPilot ? 'ACTIVE' : 'PAUSED'}</span>
                </label>
              </div>

              <div className="space-y-2.5">
                {reviewRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="p-3 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">{rule.name}</span>
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) =>
                          setReviewRules((prev) =>
                            prev.map((r) => (r.id === rule.id ? { ...r, enabled: e.target.checked } : r))
                          )
                        }
                        className="cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                      <span className="font-mono">{rule.minStars}–{rule.maxStars}★</span>
                      <span>·</span>
                      <select
                        value={rule.actionMode}
                        onChange={(e) =>
                          setReviewRules((prev) =>
                            prev.map((r) => (r.id === rule.id ? { ...r, actionMode: e.target.value as any } : r))
                          )
                        }
                        className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded px-1.5 py-0.5 text-[11px]"
                      >
                        <option value="auto_publish">Auto-Publish Instantly</option>
                        <option value="approval_queue">Queue for Human Approval</option>
                      </select>
                      <span>·</span>
                      <label className="flex items-center gap-1 cursor-pointer">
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
                      <span className="ml-auto font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {rule.triggeredCount} sent
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={rule.templateText}
                      onChange={(e) =>
                        setReviewRules((prev) =>
                          prev.map((r) => (r.id === rule.id ? { ...r, templateText: e.target.value } : r))
                        )
                      }
                      className="w-full p-2 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Incoming Review Simulator */}
            <form
              onSubmit={handleSimulateIncomingReview}
              className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2.5"
            >
              <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">Simulate Incoming Google Review</h4>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={simReview.reviewerName}
                  onChange={(e) => setSimReview((p) => ({ ...p, reviewerName: e.target.value }))}
                  placeholder="Reviewer Name"
                  className="col-span-2 p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                />
                <select
                  value={simReview.starRating}
                  onChange={(e) => setSimReview((p) => ({ ...p, starRating: Number(e.target.value) as any }))}
                  className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono"
                >
                  {[5, 4, 3, 2, 1].map((s) => (
                    <option key={s} value={s}>
                      {s} ★ Stars
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={simReview.comment}
                onChange={(e) => setSimReview((p) => ({ ...p, comment: e.target.value }))}
                placeholder="Patron Google Maps review text..."
                className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              />
              <button
                type="submit"
                disabled={isSimulatingReview}
                className="w-full py-2 bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
              >
                {isSimulatingReview ? 'Processing Auto-Reply Engine...' : 'Test Live Review Trigger'}
              </button>
            </form>
          </div>

          {/* Right: Review Tracker Stream */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl">
              <div className="flex items-center gap-1.5">
                {(['all', 5, 4, 3, 2, 1] as const).map((s) => (
                  <button
                    key={String(s)}
                    onClick={() => setReviewStarFilter(s)}
                    className={`px-2.5 py-1 rounded font-mono text-[11px] cursor-pointer ${
                      reviewStarFilter === s
                        ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 font-bold'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    {s === 'all' ? 'All ★' : `${s}★`}
                  </button>
                ))}
              </div>
              <select
                value={reviewStatusFilter}
                onChange={(e) => setReviewStatusFilter(e.target.value as any)}
                className="p-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
              >
                <option value="all">All Reply Statuses</option>
                <option value="queued_approval">Queued for Approval</option>
                <option value="pending">Pending Reply</option>
                <option value="replied">Published Replies</option>
              </select>
            </div>

            {reviews
              .filter((r) => {
                if (reviewStarFilter !== 'all' && r.starRating !== reviewStarFilter) return false;
                if (reviewStatusFilter === 'pending') return r.replyStatus === 'pending';
                if (reviewStatusFilter === 'queued_approval') return r.replyStatus === 'queued_approval';
                if (reviewStatusFilter === 'replied')
                  return r.replyStatus === 'auto_replied' || r.replyStatus === 'manual_replied';
                return true;
              })
              .map((rev) => {
                const draftValue = reviewDraftEdits[rev.id] ?? rev.aiDraftReply ?? '';
                const isReplied = rev.replyStatus === 'auto_replied' || rev.replyStatus === 'manual_replied';
                return (
                  <div
                    key={rev.id}
                    className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-neutral-950 dark:text-neutral-100">{rev.reviewerName}</span>
                          <span className="font-mono text-amber-500">{'★'.repeat(rev.starRating)}</span>
                          <span className="text-[11px] text-neutral-500">· {rev.sentiment}</span>
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          {rev.locationName} · {rev.createdAt}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                          isReplied
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : rev.replyStatus === 'queued_approval'
                            ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                            : 'bg-neutral-100 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {rev.replyStatus.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-neutral-800 dark:text-neutral-200 leading-relaxed">{rev.comment}</p>

                    {isReplied && rev.publishedReply ? (
                      <div className="p-3 bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1">
                        <div className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400">
                          Owner Response · {rev.repliedAt || 'Published'}
                        </div>
                        <p className="text-neutral-700 dark:text-neutral-300">{rev.publishedReply}</p>
                      </div>
                    ) : (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          value={draftValue}
                          onChange={(e) => setReviewDraftEdits((p) => ({ ...p, [rev.id]: e.target.value }))}
                          placeholder="Draft or generate Gemini AI response..."
                          className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => handleGenerateReviewAiDraft(rev)}
                            disabled={reviewAiLoadingId === rev.id}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded font-semibold cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{reviewAiLoadingId === rev.id ? 'Drafting...' : 'Draft with Gemini AI'}</span>
                          </button>
                          <button
                            onClick={() => handlePublishReviewReply(rev, draftValue)}
                            disabled={!draftValue.trim()}
                            className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-neutral-950 font-bold rounded cursor-pointer"
                          >
                            {rev.replyStatus === 'queued_approval' ? 'Approve & Publish Reply' : 'Publish Reply'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* =================================================================
          VIEW 3: OMNICHANNEL SOCIAL PUBLISHER & REELS STUDIO
         ================================================================= */}
      {activeTab === 'social' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Composer */}
          <div className="lg:col-span-7 p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">
                Omnichannel Composer · Posts, Reels, Shorts & Threads
              </h4>
              <button
                type="button"
                onClick={handleGenerateSocialAi}
                disabled={isAiWritingPost}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 rounded-lg font-semibold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isAiWritingPost ? 'Generating...' : 'AI Package Generator'}</span>
              </button>
            </div>

            {/* Platform Multi-Select */}
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1.5">Target Networks</label>
              <div className="flex flex-wrap gap-2">
                {(['facebook', 'instagram', 'twitter', 'linkedin', 'youtube'] as SocialNetworkId[]).map((net) => {
                  const active = composer.platforms.includes(net);
                  return (
                    <button
                      key={net}
                      type="button"
                      onClick={() => toggleComposerPlatform(net)}
                      className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-colors ${
                        active
                          ? PLATFORM_META[net].badgeClass
                          : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-500'
                      }`}
                    >
                      {PLATFORM_META[net].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Format + Tagged Catalog Product */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Content Format</label>
                <select
                  value={composer.format}
                  onChange={(e) => setComposer((p) => ({ ...p, format: e.target.value as SocialContentFormat }))}
                  className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                >
                  {Object.entries(FORMAT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Tag Catalog Piece (INR)</label>
                <select
                  value={composer.productTagId}
                  onChange={(e) => setComposer((p) => ({ ...p, productTagId: e.target.value }))}
                  className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                >
                  <option value="">No product tag</option>
                  {products.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.title} ({formatPrice(prod.price)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <input
              type="text"
              placeholder="Campaign / Video Title..."
              value={composer.title}
              onChange={(e) => setComposer((p) => ({ ...p, title: e.target.value }))}
              className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
            />

            <div>
              <div className="flex justify-between text-[11px] text-neutral-500 mb-1">
                <span>Primary Caption / Post Body</span>
                {composer.platforms.includes('twitter') && (
                  <span
                    className={`font-mono tabular-nums ${
                      composer.caption.length > 280 ? 'text-amber-600 dark:text-amber-400' : ''
                    }`}
                  >
                    X length: {composer.caption.length}/280
                  </span>
                )}
              </div>
              <textarea
                rows={4}
                placeholder="Write caption or click AI Package Generator above..."
                value={composer.caption}
                onChange={(e) => setComposer((p) => ({ ...p, caption: e.target.value }))}
                className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              />
            </div>

            {(composer.format === 'reel_short' || composer.format === 'video') && (
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">3-Second Reel / YouTube Short Hook Script</label>
                <input
                  type="text"
                  placeholder="Opening visual & voiceover hook..."
                  value={composer.reelScriptHook}
                  onChange={(e) => setComposer((p) => ({ ...p, reelScriptHook: e.target.value }))}
                  className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Pinned First-Comment Keyword CTA</label>
                <input
                  type="text"
                  value={composer.firstCommentCta}
                  onChange={(e) => setComposer((p) => ({ ...p, firstCommentCta: e.target.value }))}
                  className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">Hashtags</label>
                <input
                  type="text"
                  value={composer.hashtags}
                  onChange={(e) => setComposer((p) => ({ ...p, hashtags: e.target.value }))}
                  className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono text-[11px]"
                />
              </div>
            </div>

            {composer.platforms.includes('youtube') && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="YouTube SEO Tags..."
                  value={composer.youtubeTags}
                  onChange={(e) => setComposer((p) => ({ ...p, youtubeTags: e.target.value }))}
                  className="sm:col-span-2 p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                />
                <select
                  value={composer.youtubePrivacy}
                  onChange={(e) => setComposer((p) => ({ ...p, youtubePrivacy: e.target.value as any }))}
                  className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                >
                  <option value="public">YouTube: Public</option>
                  <option value="unlisted">YouTube: Unlisted</option>
                  <option value="private">YouTube: Private</option>
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                <input
                  type="text"
                  value={composer.scheduledDate}
                  onChange={(e) => setComposer((p) => ({ ...p, scheduledDate: e.target.value }))}
                  className="p-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono text-[11px] w-36"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveSocialPost('scheduled')}
                  className="px-3.5 py-2 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-100 font-semibold rounded-lg cursor-pointer"
                >
                  Schedule Campaign
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSocialPost('published')}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Publish Across Networks
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live Preview + Campaign Stream */}
          <div className="lg:col-span-5 space-y-4">
            {/* Live Preview */}
            <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase text-neutral-500">
                <span>Live Preview · {PLATFORM_META[composer.platforms[0] || 'instagram'].label}</span>
                <span>{FORMAT_LABELS[composer.format]}</span>
              </div>
              <div className="p-4 rounded-lg bg-gradient-to-br from-neutral-900 to-neutral-950 text-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">@maison.sest</span>
                  <span className="text-[10px] font-mono text-amber-400">{composer.mediaLabel}</span>
                </div>
                {composer.reelScriptHook && (
                  <div className="p-2 rounded bg-white/10 text-[11px] text-amber-200">
                    Hook: {composer.reelScriptHook}
                  </div>
                )}
                <div className="font-bold text-sm">{composer.title || 'Your Campaign Headline'}</div>
                <p className="text-neutral-200 leading-relaxed whitespace-pre-wrap">
                  {composer.caption || 'Compose your omnichannel copy or invoke the Gemini AI Package Generator.'}
                </p>
                <div className="text-[11px] text-sky-300 font-mono">{composer.hashtags}</div>
                {composer.firstCommentCta && (
                  <div className="pt-2 border-t border-white/10 text-[11px] text-emerald-300">
                    Pinned Comment CTA: {composer.firstCommentCta}
                  </div>
                )}
              </div>
            </div>

            {/* Filterable Campaign Calendar / History */}
            <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">Content Calendar & Reach</h4>
                <select
                  value={socialPlatformFilter}
                  onChange={(e) => setSocialPlatformFilter(e.target.value as any)}
                  className="p-1 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
                >
                  <option value="all">All Networks</option>
                  {Object.entries(PLATFORM_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {socialPosts
                  .filter((p) => socialPlatformFilter === 'all' || p.platforms.includes(socialPlatformFilter))
                  .map((p) => (
                    <div
                      key={p.id}
                      className="p-3 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{p.title}</span>
                        <span
                          className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded ${
                            p.status === 'published'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        {p.platforms.map((n) => PLATFORM_META[n].short).join(' · ')} · {FORMAT_LABELS[p.format]} · {p.scheduledDate}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                        <span>
                          {p.metrics.impressions.toLocaleString()} reach · {p.metrics.likes} likes · {p.metrics.comments} comments
                        </span>
                        <div className="flex items-center gap-2">
                          {p.status === 'scheduled' && (
                            <button
                              onClick={() => {
                                const upd = {
                                  ...p,
                                  status: 'published' as const,
                                  scheduledDate: 'Now',
                                  metrics: { impressions: 950, likes: 84, comments: 11, shares: 9, saves: 22 },
                                };
                                setSocialPosts((prev) => prev.map((x) => (x.id === p.id ? upd : x)));
                                if (auth.currentUser) saveGrowthSocialPostToFirestore(upd).catch(() => {});
                                showToast(`Published "${p.title}" across ${p.platforms.length} channels.`);
                              }}
                              className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                            >
                              Publish Now
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setSocialPosts((prev) => prev.filter((x) => x.id !== p.id));
                              if (auth.currentUser) deleteGrowthSocialPostFromFirestore(p.id).catch(() => {});
                            }}
                            className="text-neutral-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          VIEW 4: KEYWORD AUTO-REPLY & COMMENT-TO-DM ENGINE
         ================================================================= */}
      {activeTab === 'keywords' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Create Keyword Rule Form */}
          <form
            onSubmit={handleSaveKeywordRule}
            className="lg:col-span-5 p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3"
          >
            <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">
              Create Post / Reel / DM Keyword Rule
            </h4>
            <input
              type="text"
              placeholder="Rule Name (e.g. Reel PRICE -> Instant DM Quote)"
              value={newRule.name}
              onChange={(e) => setNewRule((p) => ({ ...p, name: e.target.value }))}
              className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              required
            />

            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">Platforms</label>
              <div className="flex flex-wrap gap-1.5">
                {(['facebook', 'instagram', 'twitter', 'linkedin', 'youtube'] as SocialNetworkId[]).map((net) => {
                  const has = newRule.platforms.includes(net);
                  return (
                    <button
                      key={net}
                      type="button"
                      onClick={() =>
                        setNewRule((p) => {
                          const next = has ? p.platforms.filter((x) => x !== net) : [...p.platforms, net];
                          return { ...p, platforms: next.length ? next : [net] };
                        })
                      }
                      className={`px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                        has ? PLATFORM_META[net].badgeClass : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-500'
                      }`}
                    >
                      {PLATFORM_META[net].short}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">Trigger Surfaces</label>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(SURFACE_LABELS) as SocialSurface[]).map((surf) => {
                  const has = newRule.surfaces.includes(surf);
                  return (
                    <button
                      key={surf}
                      type="button"
                      onClick={() =>
                        setNewRule((p) => {
                          const next = has ? p.surfaces.filter((x) => x !== surf) : [...p.surfaces, surf];
                          return { ...p, surfaces: next.length ? next : [surf] };
                        })
                      }
                      className={`px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                        has
                          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-900 dark:text-amber-200 font-medium'
                          : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-500'
                      }`}
                    >
                      {SURFACE_LABELS[surf]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={newRule.matchMode}
                onChange={(e) => setNewRule((p) => ({ ...p, matchMode: e.target.value as any }))}
                className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              >
                <option value="contains">Contains</option>
                <option value="exact">Exact Match</option>
                <option value="regex">Regex</option>
              </select>
              <input
                type="text"
                placeholder="Keywords (comma-separated)..."
                value={newRule.keywordsCsv}
                onChange={(e) => setNewRule((p) => ({ ...p, keywordsCsv: e.target.value }))}
                className="col-span-2 p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded font-mono"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={newRule.actionMode}
                onChange={(e) => setNewRule((p) => ({ ...p, actionMode: e.target.value as any }))}
                className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              >
                <option value="auto_send">Instant Auto-Send</option>
                <option value="approval_queue">Queue for Approval</option>
              </select>
              <label className="flex items-center gap-2 p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={newRule.useGeminiAi}
                  onChange={(e) => setNewRule((p) => ({ ...p, useGeminiAi: e.target.checked }))}
                />
                <span>Gemini AI Personalization</span>
              </label>
            </div>

            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">Public Comment Auto-Reply Template</label>
              <textarea
                rows={2}
                value={newRule.publicReplyTemplate}
                onChange={(e) => setNewRule((p) => ({ ...p, publicReplyTemplate: e.target.value }))}
                className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">Private DM Follow-Up Template</label>
              <textarea
                rows={2}
                value={newRule.dmFollowUpTemplate}
                onChange={(e) => setNewRule((p) => ({ ...p, dmFollowUpTemplate: e.target.value }))}
                className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              />
            </div>
            <input
              type="url"
              placeholder="CTA Link URL..."
              value={newRule.ctaUrl}
              onChange={(e) => setNewRule((p) => ({ ...p, ctaUrl: e.target.value }))}
              className="w-full p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
            />
            <button
              type="submit"
              className="w-full py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-lg cursor-pointer"
            >
              + Activate Keyword Automation Rule
            </button>
          </form>

          {/* Active Keyword Rules List */}
          <div className="lg:col-span-7 space-y-3">
            {keywordRules.map((rule) => (
              <div
                key={rule.id}
                className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-neutral-950 dark:text-neutral-100">{rule.name}</div>
                    <div className="text-[11px] text-neutral-500 mt-0.5">
                      {rule.platforms.map((p) => PLATFORM_META[p].label).join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-400">
                      {rule.triggeredCount} triggers
                    </span>
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => {
                        const upd = { ...rule, enabled: e.target.checked };
                        setKeywordRules((prev) => prev.map((r) => (r.id === rule.id ? upd : r)));
                        if (auth.currentUser) saveKeywordRuleToFirestore(upd).catch(() => {});
                      }}
                      className="cursor-pointer"
                    />
                    <button
                      onClick={() => {
                        setKeywordRules((prev) => prev.filter((r) => r.id !== rule.id));
                        if (auth.currentUser) deleteKeywordRuleFromFirestore(rule.id).catch(() => {});
                      }}
                      className="text-neutral-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <span className="text-neutral-500 uppercase">{rule.matchMode}:</span>
                  {rule.keywords.map((k) => (
                    <span
                      key={k}
                      className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-200"
                    >
                      "{k}"
                    </span>
                  ))}
                  <span className="ml-auto text-neutral-500">
                    {rule.surfaces.map((s) => SURFACE_LABELS[s]).join(' · ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                  <div className="p-2.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                    <div className="text-[10px] font-mono uppercase text-neutral-500 mb-1">Public Comment Reply</div>
                    <p className="text-neutral-700 dark:text-neutral-300">{rule.publicReplyTemplate}</p>
                  </div>
                  <div className="p-2.5 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                    <div className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 mb-1">
                      Private DM Follow-Up {rule.useGeminiAi ? '· Gemini AI' : ''}
                    </div>
                    <p className="text-neutral-700 dark:text-neutral-300">{rule.dmFollowUpTemplate}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================
          VIEW 5: UNIFIED SOCIAL INBOX & LIVE WEBHOOK SIMULATOR
         ================================================================= */}
      {activeTab === 'inbox' && (
        <div className="space-y-4 text-xs">
          {/* Incoming Event Simulator Bar */}
          <form
            onSubmit={handleRunTriggerSimulation}
            className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-neutral-950 dark:text-neutral-100">
                Simulate Incoming Post Comment, Reel Comment, YouTube Short or DM
              </span>
              <span className="text-[11px] font-mono text-neutral-500">
                Executes live Keyword Match + Gemini 4 Hydrogen Comment-to-DM
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
              <select
                value={simEvent.platform}
                onChange={(e) => setSimEvent((p) => ({ ...p, platform: e.target.value as SocialNetworkId }))}
                className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              >
                {Object.entries(PLATFORM_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <select
                value={simEvent.surface}
                onChange={(e) => setSimEvent((p) => ({ ...p, surface: e.target.value as SocialSurface }))}
                className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              >
                {Object.entries(SURFACE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={simEvent.patronName}
                onChange={(e) => setSimEvent((p) => ({ ...p, patronName: e.target.value }))}
                placeholder="Patron Name"
                className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              />
              <input
                type="text"
                value={simEvent.incomingText}
                onChange={(e) => setSimEvent((p) => ({ ...p, incomingText: e.target.value }))}
                placeholder='Incoming message (try "PRICE", "CATALOG", or "BOOK")...'
                className="sm:col-span-2 p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
              />
              <button
                type="submit"
                disabled={isSimulatingEvent}
                className="px-3 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded cursor-pointer"
              >
                {isSimulatingEvent ? 'Running...' : 'Trigger Auto-Reply'}
              </button>
            </div>
          </form>

          {/* 2-Column Inbox */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Thread Selector List */}
            <div className="lg:col-span-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 space-y-3">
              <div className="flex gap-2">
                <select
                  value={inboxPlatformFilter}
                  onChange={(e) => setInboxPlatformFilter(e.target.value as any)}
                  className="flex-1 p-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
                >
                  <option value="all">All Channels</option>
                  {Object.entries(PLATFORM_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <select
                  value={inboxSurfaceFilter}
                  onChange={(e) => setInboxSurfaceFilter(e.target.value as any)}
                  className="flex-1 p-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
                >
                  <option value="all">All Surfaces</option>
                  {Object.entries(SURFACE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 max-h-[440px] overflow-y-auto">
                {filteredThreads.map((th) => {
                  const selected = activeThread?.id === th.id;
                  const lastMsg = th.messages[th.messages.length - 1];
                  return (
                    <button
                      key={th.id}
                      onClick={() => setSelectedThreadId(th.id)}
                      className={`w-full text-left p-3 rounded-lg border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400'
                          : 'bg-neutral-50 dark:bg-neutral-900/50 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-neutral-950 dark:text-neutral-100 truncate">
                          {th.patronName}
                        </span>
                        <span className="font-mono text-[10px] text-neutral-500 shrink-0">{th.updatedAt}</span>
                      </div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">
                        <span className={PLATFORM_META[th.platform].colorClass}>{PLATFORM_META[th.platform].label}</span> ·{' '}
                        {SURFACE_LABELS[th.surface]} · <span className="uppercase font-mono">{th.status.replace('_', ' ')}</span>
                      </div>
                      <p className="text-[11px] text-neutral-700 dark:text-neutral-300 truncate mt-1">
                        {lastMsg?.text}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Conversation Detail */}
            {activeThread && (
              <div className="lg:col-span-7 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                    <div>
                      <div className="font-bold text-sm text-neutral-950 dark:text-neutral-100">
                        {activeThread.patronName}{' '}
                        <span className="font-mono font-normal text-xs text-neutral-500">{activeThread.patronHandle}</span>
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        {PLATFORM_META[activeThread.platform].label} · {SURFACE_LABELS[activeThread.surface]} · {activeThread.sourcePostTitle}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        if (onConvertLeadToCrm) {
                          onConvertLeadToCrm({
                            patronName: activeThread.patronName,
                            patronHandle: activeThread.patronHandle,
                            platform: activeThread.platform,
                            messageText: activeThread.messages[0]?.text || '',
                            sourcePostTitle: activeThread.sourcePostTitle,
                          });
                        }
                        persistThread({ ...activeThread, leadCaptured: true, status: 'resolved' });
                        showToast(`Converted ${activeThread.patronName} into CRM Customer 360° dossier.`);
                      }}
                      disabled={activeThread.leadCaptured}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-200 dark:disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-semibold rounded-lg cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{activeThread.leadCaptured ? 'Saved in CRM' : 'Convert to CRM Lead'}</span>
                    </button>
                  </div>

                  {/* Conversation History */}
                  <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                    {activeThread.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-lg border ${
                          m.sender === 'patron'
                            ? 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'
                            : 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 mb-1">
                          <span>
                            {m.authorName} · {m.deliveryChannel === 'direct_message' ? 'PRIVATE DM' : 'PUBLIC COMMENT'}
                            {m.matchedKeyword ? ` · Trigger: "${m.matchedKeyword}"` : ''}
                          </span>
                          <span>{m.timestamp}</span>
                        </div>
                        <p className="text-neutral-800 dark:text-neutral-200 leading-relaxed">{m.text}</p>
                      </div>
                    ))}
                  </div>

                  {/* Queued Approval Banner */}
                  {activeThread.status === 'queued_approval' && (activeThread.queuedPublicReply || activeThread.queuedDmReply) && (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 rounded-lg space-y-2">
                      <div className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                        Queued Keyword Draft ({activeThread.matchedRuleName})
                      </div>
                      {activeThread.queuedPublicReply && (
                        <div className="text-[11px] text-neutral-700 dark:text-neutral-300">
                          <strong>Public Reply:</strong> {activeThread.queuedPublicReply}
                        </div>
                      )}
                      {activeThread.queuedDmReply && (
                        <div className="text-[11px] text-neutral-700 dark:text-neutral-300">
                          <strong>Private DM:</strong> {activeThread.queuedDmReply}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleApproveQueuedInbox(activeThread)}
                          className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded cursor-pointer"
                        >
                          Approve & Dispatch
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Manual Reply Bar */}
                <form onSubmit={handleSendManualInboxReply} className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={manualReplyChannel}
                      onChange={(e) => setManualReplyChannel(e.target.value as any)}
                      className="p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
                    >
                      <option value="direct_message">Reply via Private DM</option>
                      <option value="public_comment">Reply Publicly on Post/Reel</option>
                    </select>
                    <input
                      type="text"
                      value={manualReplyText}
                      onChange={(e) => setManualReplyText(e.target.value)}
                      placeholder="Write a concierge response..."
                      className="flex-1 p-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 font-bold rounded cursor-pointer"
                    >
                      Send
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          VIEW 6: OAUTH & CHANNEL CONNECTORS
         ================================================================= */}
      {activeTab === 'channels' && (
        <div className="space-y-4 text-xs">
          {/* Authorized Callback Redirect URIs */}
          <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
            <h4 className="font-bold text-sm text-neutral-950 dark:text-neutral-100">
              Authorized OAuth 2.0 Redirect URIs
            </h4>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
              Register these callback URLs in Google Cloud Console (Business Profile & YouTube), Meta App Dashboard (Facebook/Instagram), X Developer Portal, and LinkedIn Developer Portal:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 font-mono text-[11px]">
              {[
                { label: 'Development URL', url: DEV_OAUTH_CALLBACK },
                { label: 'Shared Production URL', url: SHARED_OAUTH_CALLBACK },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] text-neutral-500 uppercase">{item.label}</div>
                    <div className="truncate text-neutral-900 dark:text-neutral-200">{item.url}</div>
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(item.url);
                      showToast(`Copied ${item.label} callback URL.`);
                    }}
                    className="p-1.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-700 rounded hover:border-amber-400 cursor-pointer shrink-0"
                    title="Copy URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 6 Channel Connection Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-neutral-950 dark:text-neutral-100">{ch.displayName}</div>
                    <div className="text-[11px] font-mono text-neutral-500">{ch.handleOrAccount}</div>
                  </div>
                  <span
                    className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                      ch.connected
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-neutral-100 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-500'
                    }`}
                  >
                    {ch.connectionMode.replace('_', ' ')}
                  </span>
                </div>

                <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  {ch.followerOrLocationLabel} · Synced {ch.lastSyncAt}
                </div>

                <label className="flex items-center justify-between p-2 bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded cursor-pointer">
                  <span>Webhook Auto-Reply Active</span>
                  <input
                    type="checkbox"
                    checked={ch.webhookAutoReplyEnabled}
                    onChange={(e) => {
                      const upd = { ...ch, webhookAutoReplyEnabled: e.target.checked };
                      setChannels((prev) => prev.map((c) => (c.id === ch.id ? upd : c)));
                      if (auth.currentUser) saveGrowthChannelToFirestore(upd).catch(() => {});
                    }}
                  />
                </label>

                {tokenEditingChannelId === ch.id && (
                  <div className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded space-y-2">
                    <input
                      type="text"
                      value={channelHandleInput}
                      onChange={(e) => setChannelHandleInput(e.target.value)}
                      placeholder="Account handle or name..."
                      className="w-full p-1.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded text-[11px]"
                    />
                    <input
                      type="text"
                      value={channelPageIdInput}
                      onChange={(e) => setChannelPageIdInput(e.target.value)}
                      placeholder="Page / Channel / Account ID..."
                      className="w-full p-1.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded font-mono text-[11px]"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          const upd: GrowthChannelConnection = {
                            ...ch,
                            connected: true,
                            connectionMode: 'token_configured',
                            handleOrAccount: channelHandleInput.trim() || ch.handleOrAccount,
                            pageOrChannelId: channelPageIdInput.trim() || ch.pageOrChannelId,
                            lastSyncAt: 'Just now',
                          };
                          setChannels((prev) => prev.map((c) => (c.id === ch.id ? upd : c)));
                          if (auth.currentUser) saveGrowthChannelToFirestore(upd).catch(() => {});
                          setTokenEditingChannelId(null);
                          showToast(`Saved Page/Channel ID for ${ch.displayName}.`);
                        }}
                        className="px-2.5 py-1 bg-amber-400 text-neutral-950 font-bold rounded cursor-pointer text-[11px]"
                      >
                        Save Connector
                      </button>
                      <button
                        onClick={() => setTokenEditingChannelId(null)}
                        className="px-2.5 py-1 bg-neutral-200 dark:bg-neutral-800 rounded cursor-pointer text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => handleOAuthPopupConnect(ch)}
                    className="flex-1 py-1.5 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 font-semibold rounded cursor-pointer"
                  >
                    Connect via OAuth
                  </button>
                  <button
                    onClick={() => {
                      setTokenEditingChannelId(ch.id);
                      setChannelPageIdInput(ch.pageOrChannelId || '');
                      setChannelHandleInput(ch.handleOrAccount);
                    }}
                    className="px-3 py-1.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded cursor-pointer"
                  >
                    Configure ID
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================
          CREATE NEW GOOGLE BUSINESS PROFILE (4-STEP WIZARD MODAL)
         ================================================================= */}
      {showCreateGbpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 space-y-5 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div>
                <div className="text-[11px] font-mono uppercase text-amber-700 dark:text-amber-400">
                  Step {wizardStep} of 4 · Google Business Profile Setup
                </div>
                <h4 className="text-base font-bold text-neutral-950 dark:text-neutral-100">
                  Create & Verify New Business Location
                </h4>
              </div>
              <button
                onClick={() => setShowCreateGbpModal(false)}
                className="p-1.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {wizardStep === 1 && (
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Official Business / Salon Name..."
                  value={newGbp.businessName}
                  onChange={(e) => setNewGbp((p) => ({ ...p, businessName: e.target.value }))}
                  className="w-full p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Store Code (e.g. SUZ-BLR-01)"
                    value={newGbp.storeCode}
                    onChange={(e) => setNewGbp((p) => ({ ...p, storeCode: e.target.value }))}
                    className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Primary Category"
                    value={newGbp.primaryCategory}
                    onChange={(e) => setNewGbp((p) => ({ ...p, primaryCategory: e.target.value }))}
                    className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Secondary Categories (comma-separated)"
                  value={newGbp.secondaryCategories}
                  onChange={(e) => setNewGbp((p) => ({ ...p, secondaryCategories: e.target.value }))}
                  className="w-full p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                />
              </div>
            )}

            {wizardStep === 2 && (
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Street Address / Suite..."
                  value={newGbp.addressLine}
                  onChange={(e) => setNewGbp((p) => ({ ...p, addressLine: e.target.value }))}
                  className="w-full p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="City"
                    value={newGbp.city}
                    onChange={(e) => setNewGbp((p) => ({ ...p, city: e.target.value }))}
                    className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="State"
                    value={newGbp.state}
                    onChange={(e) => setNewGbp((p) => ({ ...p, state: e.target.value }))}
                    className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                  />
                  <input
                    type="text"
                    placeholder="PIN Code"
                    value={newGbp.pincode}
                    onChange={(e) => setNewGbp((p) => ({ ...p, pincode: e.target.value }))}
                    className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg font-mono"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Service Areas (comma-separated)"
                  value={newGbp.serviceAreas}
                  onChange={(e) => setNewGbp((p) => ({ ...p, serviceAreas: e.target.value }))}
                  className="w-full p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                />
              </div>
            )}

            {wizardStep === 3 && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Business Phone"
                    value={newGbp.phone}
                    onChange={(e) => setNewGbp((p) => ({ ...p, phone: e.target.value }))}
                    className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg font-mono"
                  />
                  <input
                    type="url"
                    placeholder="Website URL"
                    value={newGbp.website}
                    onChange={(e) => setNewGbp((p) => ({ ...p, website: e.target.value }))}
                    className="p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                  />
                </div>
                <textarea
                  rows={3}
                  placeholder="Business Summary & Services Highlight..."
                  value={newGbp.description}
                  onChange={(e) => setNewGbp((p) => ({ ...p, description: e.target.value }))}
                  className="w-full p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                />
              </div>
            )}

            {wizardStep === 4 && (
              <div className="space-y-3">
                <label className="block text-[11px] text-neutral-500">Select Google Verification Channel</label>
                <select
                  value={newGbp.verificationMethod}
                  onChange={(e) => setNewGbp((p) => ({ ...p, verificationMethod: e.target.value }))}
                  className="w-full p-2.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg"
                >
                  <option value="Video & Domain Instant Verification">Instant Domain & Video Verification</option>
                  <option value="Phone SMS Verification PIN">Phone SMS Verification PIN</option>
                  <option value="Google Postcard PIN Mail">Physical Postcard PIN Mail</option>
                </select>
                <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-1 text-[11px]">
                  <div className="font-bold text-neutral-900 dark:text-neutral-100">{newGbp.businessName || 'New Location'}</div>
                  <div className="text-neutral-600 dark:text-neutral-400">
                    {newGbp.primaryCategory} · {newGbp.city}, {newGbp.state} {newGbp.pincode}
                  </div>
                  <div className="font-mono text-neutral-500">{newGbp.phone}</div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => (wizardStep > 1 ? setWizardStep((s) => (s - 1) as any) : setShowCreateGbpModal(false))}
                className="px-4 py-2 bg-neutral-100 dark:bg-neutral-900 rounded-lg font-semibold cursor-pointer"
              >
                {wizardStep > 1 ? 'Back' : 'Cancel'}
              </button>
              {wizardStep < 4 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep((s) => (s + 1) as any)}
                  className="px-4 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Continue
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCreateGbpSubmit}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold rounded-lg cursor-pointer"
                >
                  Create & Sync Business Profile
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
