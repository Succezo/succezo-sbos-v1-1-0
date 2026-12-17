import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { sanitizeExternalUrl } from '../utils/urlSecurity';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Edit2,
  ExternalLink,
  FileText,
  Flag,
  Globe,
  Headphones,
  Layers,
  Link2,
  MessageSquare,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { authorizedFetch } from '../utils/apiClient';
import { GbpLocationProfile, TenantBusinessProfile } from '../types';
import { ModuleServiceId } from '../modules/moduleRegistry';
import { exportToCsv, exportToJson } from '../utils/dataPortability';

export type GbpReviewReplyStatus =
  | 'pending'
  | 'queued_approval'
  | 'auto_replied'
  | 'manual_replied';

export type GbpDisputeReason =
  | 'spam'
  | 'fake_conflict'
  | 'off_topic'
  | 'profanity'
  | 'hate_speech'
  | 'privacy_violation';

export type GbpDisputeStatus = 'none' | 'reported' | 'under_review' | 'removed' | 'retained';

export interface PersistentGbpReviewDto {
  id: string;
  tenantId: string;
  locationId: string;
  locationName: string;
  platformSource:
    | 'Google Maps'
    | 'Google Search'
    | 'Facebook'
    | 'Trustpilot'
    | 'Justdial'
    | 'Zomato / Dining'
    | 'Practo / Health';
  reviewerName: string;
  reviewerPhoneOrHandle?: string;
  isVerifiedVisit?: boolean;
  hasPhotos?: boolean;
  starRating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  language?: string;
  sentiment: 'Positive' | 'Neutral' | 'Critical';
  sentimentScore: number;
  aiSentimentAnalysis?: {
    tag: 'Positive' | 'Neutral' | 'Negative';
    actionRecommendation: string;
    rationale: string;
    confidence: number;
    analyzedAt: string;
    model: string;
  };
  replyStatus: GbpReviewReplyStatus;
  matchedRuleId?: string;
  aiDraftReply?: string;
  publishedReply?: string;
  replyHistory?: Array<{
    text: string;
    actor: string;
    action: 'published' | 'edited' | 'deleted';
    timestamp: string;
  }>;
  repliedAt?: string;
  repliedBy?: string;
  escalated?: boolean;
  assignedTo?: string;
  internalNotes?: Array<{
    id: string;
    author: string;
    text: string;
    createdAt: string;
  }>;
  tags?: string[];
  dispute?: {
    status: GbpDisputeStatus;
    reason?: GbpDisputeReason;
    notes?: string;
    reportedAt?: string;
    reportedBy?: string;
    caseReference?: string;
  };
  linkedEntities?: {
    crmRecordId?: string;
    supportTicketId?: string;
    cmsTestimonialId?: string;
    reviewsSyncId?: string;
  };
  slaTargetHours?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PersistentGbpTemplateDto {
  id: string;
  name: string;
  category: '5_star' | '4_star' | '3_star' | '1_2_star' | 'star_only' | 'multilingual';
  tone: string;
  language: string;
  body: string;
  usageCount: number;
}

export interface PersistentGbpRuleDto {
  id: string;
  name: string;
  enabled: boolean;
  minStars: 1 | 2 | 3 | 4 | 5;
  maxStars: 1 | 2 | 3 | 4 | 5;
  keywordTriggers?: string[];
  starOnlyMatch?: boolean;
  delayMinutes?: number;
  actionMode: 'auto_publish' | 'approval_queue';
  useGeminiAi: boolean;
  tone: string;
  templateText: string;
  triggeredCount: number;
}

export interface PersistentGbpCampaignDto {
  id: string;
  name: string;
  locationId: string;
  locationName: string;
  channel: 'whatsapp' | 'sms' | 'email' | 'qr_standee' | 'invoice_footer';
  audienceSegment: string;
  googlePlaceId: string;
  shortReviewUrl: string;
  messageTemplate: string;
  status: 'active' | 'scheduled' | 'completed';
  sentCount: number;
  clickedCount: number;
  reviewsEarned: number;
  antiGatingCompliant: boolean;
}

interface GbpAnalyticsSummary {
  totalReviews: number;
  avgRating: number;
  repliedCount: number;
  unrepliedCount: number;
  responseRatePct: number;
  avgResponseHours: number;
  slaBreachedCount: number;
  slaCompliancePct: number;
  escalatedCount: number;
  disputedCount: number;
  starBreakdown: Array<{ star: number; count: number; percent: number }>;
  positiveDrivers: Array<{ keyword: string; count: number }>;
  negativeDrivers: Array<{ keyword: string; count: number }>;
}

export interface GbpReviewManagementSuiteProps {
  locations: GbpLocationProfile[];
  tenantProfile?: TenantBusinessProfile;
  initialSubTab?: 'inbox' | 'campaigns' | 'templates_rules' | 'analytics_widget';
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
  onConvertLeadToCrm?: (leadData: {
    patronName: string;
    patronHandle: string;
    platform: 'facebook' | 'instagram' | 'twitter' | 'linkedin' | 'youtube';
    messageText: string;
    sourcePostTitle: string;
  }) => void;
}

const REPLY_TONES = [
  'Professional & Warm',
  'Friendly Local',
  'Formal Executive',
  'Empathetic Resolution',
  'Concise & Direct',
  'Hospitality & Care',
] as const;

const REPLY_LANGUAGES = [
  'English',
  'Hindi',
  'Hinglish',
  'Tamil',
  'Spanish',
  'Arabic',
  'French',
] as const;

const DISPUTE_REASONS: Array<{ id: GbpDisputeReason; label: string; policyHint: string }> = [
  { id: 'spam', label: 'Spam or Promotional Content', policyHint: 'Contains links, ads, or repetitive bot text.' },
  { id: 'fake_conflict', label: 'Fake Review / Conflict of Interest', policyHint: 'Competitor, former employee, or no visit record.' },
  { id: 'off_topic', label: 'Off-Topic / Wrong Business', policyHint: 'Describes a different business or political rant.' },
  { id: 'profanity', label: 'Profanity or Harassment', policyHint: 'Abusive language or personal attacks on staff.' },
  { id: 'hate_speech', label: 'Hate Speech / Discrimination', policyHint: 'Targets protected attributes or incites harm.' },
  { id: 'privacy_violation', label: 'Personal Info / Privacy Leak', policyHint: 'Exposes private phone numbers, addresses, or staff PII.' },
];

const BUSINESS_INDUSTRY_PROFILES = [
  { id: 'general', label: 'General / Multi-Category Business', seoKeywords: 'customer service, transparent pricing, trusted local business' },
  { id: 'retail', label: 'Retail Store & E-Commerce', seoKeywords: 'retail store, genuine products, fast billing, customer care' },
  { id: 'restaurant', label: 'Restaurant, Cafe & Cloud Kitchen', seoKeywords: 'fresh food, dining experience, quick service, family restaurant' },
  { id: 'healthcare', label: 'Clinic, Hospital & Pharmacy', seoKeywords: 'patient care, experienced doctors, hygienic clinic, timely appointments' },
  { id: 'salon', label: 'Salon, Spa & Wellness Studio', seoKeywords: 'hair & wellness studio, skilled stylists, relaxing spa, hygiene' },
  { id: 'hospitality', label: 'Hotel, Resort & Homestay', seoKeywords: 'comfortable stay, clean rooms, warm hospitality, great location' },
  { id: 'auto', label: 'Auto Workshop & Service Center', seoKeywords: 'car service, genuine spare parts, on-time delivery, transparent estimate' },
  { id: 'education', label: 'Academy, Coaching & Institute', seoKeywords: 'expert faculty, structured courses, student outcomes, career guidance' },
  { id: 'realestate', label: 'Real Estate & Construction', seoKeywords: 'property advisory, on-time handover, transparent documentation' },
  { id: 'b2b', label: 'B2B Agency, Consulting & SaaS', seoKeywords: 'reliable partner, measurable ROI, responsive implementation' },
];

/** Deterministic scannable-style SVG QR matrix renderer for counter standees & printables */
const DeterministicQrSvg: React.FC<{ value: string; size?: number }> = ({ value, size = 148 }) => {
  const cells = 21;
  const grid = useMemo(() => {
    const matrix: boolean[][] = Array.from({ length: cells }, () => Array(cells).fill(false));
    const drawFinder = (ox: number, oy: number) => {
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 7; x++) {
          const border = x === 0 || y === 0 || x === 6 || y === 6;
          const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          matrix[oy + y][ox + x] = border || center;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(cells - 7, 0);
    drawFinder(0, cells - 7);

    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        const inFinder =
          (x < 8 && y < 8) ||
          (x >= cells - 8 && y < 8) ||
          (x < 8 && y >= cells - 8);
        if (inFinder) continue;
        const bit = ((hash ^ ((x + 1) * 73856093) ^ ((y + 1) * 19349663)) >>> 0) % 3;
        matrix[y][x] = bit === 0 || (x === 6 && y % 2 === 0) || (y === 6 && x % 2 === 0);
      }
    }
    return matrix;
  }, [value]);

  const cellSize = size / cells;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="bg-white p-2 rounded-lg border border-blue-200"
      aria-label={`QR code for ${value}`}
    >
      {grid.map((row, y) =>
        row.map((on, x) =>
          on ? (
            <rect
              key={`${x}-${y}`}
              x={x * cellSize}
              y={y * cellSize}
              width={cellSize}
              height={cellSize}
              fill="#071436"
            />
          ) : null
        )
      )}
    </svg>
  );
};

function formatRelativeAge(iso?: string): string {
  if (!iso) return 'Recently';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const hours = Math.max(0, Math.floor((Date.now() - ms) / 3600000));
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function getSlaState(review: PersistentGbpReviewDto): { breached: boolean; label: string } {
  if (review.replyStatus === 'auto_replied' || review.replyStatus === 'manual_replied') {
    return { breached: false, label: 'Replied' };
  }
  const ms = Date.parse(review.createdAt);
  const target = review.slaTargetHours || 24;
  if (Number.isNaN(ms)) return { breached: false, label: `${target}h SLA` };
  const elapsed = (Date.now() - ms) / 3600000;
  if (elapsed > target) {
    return { breached: true, label: `SLA Overdue (+${Math.round(elapsed - target)}h)` };
  }
  return { breached: false, label: `${Math.max(1, Math.round(target - elapsed))}h left` };
}

export const GbpReviewManagementSuite: React.FC<GbpReviewManagementSuiteProps> = ({
  locations,
  tenantProfile,
  initialSubTab = 'inbox',
  onNavigateModule,
  onConvertLeadToCrm,
}) => {
  const [subTab, setSubTab] = useState<'inbox' | 'campaigns' | 'templates_rules' | 'analytics_widget'>(
    initialSubTab
  );
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  const [reviews, setReviews] = useState<PersistentGbpReviewDto[]>([]);
  const [templates, setTemplates] = useState<PersistentGbpTemplateDto[]>([]);
  const [rules, setRules] = useState<PersistentGbpRuleDto[]>([]);
  const [campaigns, setCampaigns] = useState<PersistentGbpCampaignDto[]>([]);
  const [analytics, setAnalytics] = useState<GbpAnalyticsSummary | null>(null);

  // Business context for universal replies
  const [industryProfile, setIndustryProfile] = useState<string>('general');
  const [seoKeywordsInput, setSeoKeywordsInput] = useState<string>(
    BUSINESS_INDUSTRY_PROFILES[0].seoKeywords
  );
  const [includeSeoKeywords, setIncludeSeoKeywords] = useState<boolean>(true);
  const [defaultLanguage, setDefaultLanguage] = useState<string>('English');
  const [defaultTone, setDefaultTone] = useState<string>('Professional & Warm');

  // Inbox filter & sort state
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [starFilter, setStarFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sentimentFilter, setSentimentFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'urgent_sla' | 'lowest_rating' | 'highest_rating'>('newest');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Per-review interactive state
  const [expandedReviewId, setExpandedReviewId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [aiWorkingId, setAiWorkingId] = useState<string | null>(null);
  const [analyzingAll, setAnalyzingAll] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [assignDrafts, setAssignDrafts] = useState<Record<string, string>>({});
  const [disputeReviewId, setDisputeReviewId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState<GbpDisputeReason>('spam');
  const [disputeNotes, setDisputeNotes] = useState('');

  // Simulator / Log Incoming Review
  const [showLogReviewForm, setShowLogReviewForm] = useState(false);
  const [newReviewForm, setNewReviewForm] = useState({
    reviewerName: 'Rohan Sharma',
    locationId: locations[0]?.id || 'gbp-mum-bkc',
    platformSource: 'Google Maps' as PersistentGbpReviewDto['platformSource'],
    starRating: 5 as 1 | 2 | 3 | 4 | 5,
    comment: 'Super friendly staff, fast billing, and clean space. Highly recommend!',
    hasPhotos: false,
  });

  // Template Creator
  const [newTemplate, setNewTemplate] = useState({
    name: '',
    category: '5_star' as PersistentGbpTemplateDto['category'],
    tone: 'Professional & Warm',
    language: 'English',
    body: '',
  });

  // Rule Creator
  const [newRule, setNewRule] = useState({
    name: '',
    minStars: 4 as 1 | 2 | 3 | 4 | 5,
    maxStars: 5 as 1 | 2 | 3 | 4 | 5,
    keywordTriggersText: '',
    delayMinutes: 15,
    actionMode: 'approval_queue' as 'auto_publish' | 'approval_queue',
    useGeminiAi: true,
    tone: 'Professional & Warm',
    templateText:
      'Thank you, {{reviewer_name}}, for visiting {{location_name}}! We value your feedback.',
  });

  // Review Generation & QR Campaign Builder
  const [placeIdInput, setPlaceIdInput] = useState('ChIJ_YOUR_BUSINESS_PLACE_ID');
  const [standeeHeadline, setStandeeHeadline] = useState(
    `Loved your experience at ${tenantProfile?.businessName || locations[0]?.businessName || 'our business'}?`
  );
  const [campaignForm, setCampaignForm] = useState({
    name: 'Post-Visit WhatsApp Review Invite',
    locationId: locations[0]?.id || 'gbp-mum-bkc',
    channel: 'whatsapp' as PersistentGbpCampaignDto['channel'],
    audienceSegment: 'Customers Served in Last 7 Days (All Ratings — Policy Compliant)',
    messageTemplate:
      'Hi {{customer_name}}, thank you for choosing {{business_name}}! We value every honest review on Google: {{review_link}}',
  });

  // Embeddable Website Review Widget Config
  const [widgetLayout, setWidgetLayout] = useState<'carousel' | 'grid' | 'badge' | 'wall'>('grid');
  const [widgetMinStars, setWidgetMinStars] = useState<number>(4);
  const [widgetTheme, setWidgetTheme] = useState<'dark' | 'light'>('dark');
  const [copiedCode, setCopiedCode] = useState(false);

  const businessDisplayName =
    tenantProfile?.businessName || locations[0]?.businessName || 'Your Business';

  const notify = useCallback((tone: 'ok' | 'err' | 'warn', text: string) => {
    setNotice({ tone, text });
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authorizedFetch('/api/services/gbp/reviews/overview');
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || `HTTP ${resp.status} loading GBP review center.`);
      }
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      setTemplates(Array.isArray(data.templates) ? data.templates : []);
      setRules(Array.isArray(data.rules) ? data.rules : []);
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
      setAnalytics(data.analytics || null);
    } catch (err: any) {
      notify('err', err?.message || 'Unable to load GBP Review Management data.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleSelectIndustryProfile = (id: string) => {
    setIndustryProfile(id);
    const match = BUSINESS_INDUSTRY_PROFILES.find((p) => p.id === id);
    if (match) {
      setSeoKeywordsInput(match.seoKeywords);
    }
  };

  // Filtered & sorted inbox
  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reviews.filter((r) => {
      if (locationFilter !== 'all' && r.locationId !== locationFilter) return false;
      if (starFilter !== 'all' && r.starRating !== starFilter) return false;
      if (statusFilter === 'unreplied' && r.replyStatus !== 'pending' && r.replyStatus !== 'queued_approval') {
        return false;
      }
      if (statusFilter === 'replied' && r.replyStatus !== 'auto_replied' && r.replyStatus !== 'manual_replied') {
        return false;
      }
      if (statusFilter === 'escalated' && !r.escalated) return false;
      if (statusFilter === 'disputed' && (!r.dispute || r.dispute.status === 'none')) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'unreplied' &&
        statusFilter !== 'replied' &&
        statusFilter !== 'escalated' &&
        statusFilter !== 'disputed' &&
        r.replyStatus !== statusFilter
      ) {
        return false;
      }
      if (sentimentFilter !== 'all') {
        const tag = (r.aiSentimentAnalysis?.tag || r.sentiment || '').toLowerCase();
        if (sentimentFilter === 'negative' && tag !== 'negative' && tag !== 'critical') return false;
        if (sentimentFilter !== 'negative' && tag !== sentimentFilter) return false;
      }
      if (!q) return true;
      return (
        r.reviewerName.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q) ||
        r.locationName.toLowerCase().includes(q) ||
        (r.publishedReply || '').toLowerCase().includes(q) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });

    const sorted = [...list];
    if (sortBy === 'lowest_rating') {
      sorted.sort((a, b) => a.starRating - b.starRating);
    } else if (sortBy === 'highest_rating') {
      sorted.sort((a, b) => b.starRating - a.starRating);
    } else if (sortBy === 'urgent_sla') {
      sorted.sort((a, b) => {
        const sa = getSlaState(a).breached ? 1 : 0;
        const sb = getSlaState(b).breached ? 1 : 0;
        if (sb !== sa) return sb - sa;
        return a.starRating - b.starRating;
      });
    } else {
      sorted.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
    }
    return sorted;
  }, [reviews, searchQuery, locationFilter, starFilter, statusFilter, sentimentFilter, sortBy]);

  // =========================================================================
  // Core Handlers (Persisted on /api/services/gbp/* + /api/growth/*)
  // =========================================================================

  const handleGenerateAiReply = async (
    review: PersistentGbpReviewDto,
    refinement: '' | 'shorten' | 'empathetic' | 'include_contact' = ''
  ) => {
    setExpandedReviewId(review.id);
    setAiWorkingId(review.id);
    const industryLabel =
      BUSINESS_INDUSTRY_PROFILES.find((p) => p.id === industryProfile)?.label || 'General Business';
    const refinementInstruction =
      refinement === 'shorten'
        ? 'Make the reply concise (maximum 2 crisp sentences).'
        : refinement === 'empathetic'
          ? 'Use extra warmth and genuine empathy while acknowledging the customer experience.'
          : refinement === 'include_contact'
            ? `Invite the customer to contact our support desk at ${tenantProfile?.supportPhone || locations[0]?.phone || 'our store phone'} or ${tenantProfile?.supportEmail || 'support'}.`
            : '';

    try {
      const resp = await authorizedFetch('/api/growth/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'review_reply',
          businessName: businessDisplayName,
          locationName: review.locationName,
          reviewerName: review.reviewerName,
          starRating: review.starRating,
          comment: review.comment,
          tone: defaultTone,
          language: defaultLanguage,
          industry: industryLabel,
          seoKeywords: includeSeoKeywords ? seoKeywordsInput : '',
          refinement: refinementInstruction,
        }),
      });
      const data = await resp.json();
      if (data?.reply) {
        setReplyDrafts((prev) => ({ ...prev, [review.id]: data.reply }));
        notify('ok', `Generated ${defaultLanguage} (${defaultTone}) reply for ${review.reviewerName}.`);
      } else {
        throw new Error('No reply returned.');
      }
    } catch {
      const fallback =
        review.starRating >= 4
          ? `Thank you so much, ${review.reviewerName}, for your ${review.starRating}-star review of ${review.locationName}! We truly appreciate your support and look forward to welcoming you again.`
          : `Dear ${review.reviewerName}, we sincerely apologize that your visit to ${review.locationName} did not meet expectations. Please reach our manager at ${tenantProfile?.supportPhone || locations[0]?.phone || 'our desk'} so we can make this right promptly.`;
      setReplyDrafts((prev) => ({ ...prev, [review.id]: fallback }));
      notify('warn', 'Loaded local smart reply template.');
    } finally {
      setAiWorkingId(null);
    }
  };

  const handlePublishOrEditReply = async (review: PersistentGbpReviewDto) => {
    const text = (replyDrafts[review.id] ?? review.aiDraftReply ?? review.publishedReply ?? '').trim();
    if (!text) {
      notify('warn', 'Write or generate a reply before publishing.');
      return;
    }
    try {
      const resp = await authorizedFetch(`/api/services/gbp/reviews/${encodeURIComponent(review.id)}/reply`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyText: text }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to publish reply.');
      setEditingReplyId(null);
      notify(
        'ok',
        `${data.action === 'edited' ? 'Updated' : 'Published'} owner reply to ${review.reviewerName} and synced Reviews service.`
      );
      await loadOverview();
    } catch (err: any) {
      notify('err', err?.message || 'Unable to publish reply.');
    }
  };

  const handleDeletePublishedReply = async (review: PersistentGbpReviewDto) => {
    try {
      const resp = await authorizedFetch(`/api/services/gbp/reviews/${encodeURIComponent(review.id)}/reply`, {
        method: 'DELETE',
      });
      if (!resp.ok) throw new Error('Failed to remove reply.');
      setEditingReplyId(null);
      notify('ok', `Removed published owner reply for ${review.reviewerName}. Status reset to pending.`);
      await loadOverview();
    } catch (err: any) {
      notify('err', err?.message || 'Unable to delete published reply.');
    }
  };

  const handleAddInternalNoteOrAssignee = async (reviewId: string) => {
    const note = (noteDrafts[reviewId] || '').trim();
    const assignedTo = assignDrafts[reviewId];
    if (!note && assignedTo === undefined) return;
    try {
      const resp = await authorizedFetch(`/api/services/gbp/reviews/${encodeURIComponent(reviewId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(note ? { addInternalNote: note } : {}),
          ...(assignedTo !== undefined ? { assignedTo } : {}),
        }),
      });
      if (!resp.ok) throw new Error('Failed to save internal note.');
      setNoteDrafts((prev) => ({ ...prev, [reviewId]: '' }));
      notify('ok', 'Saved team assignment & private internal note.');
      await loadOverview();
    } catch (err: any) {
      notify('err', err?.message || 'Failed to update review collaboration details.');
    }
  };

  const handleSubmitPolicyDispute = async (reviewId: string) => {
    try {
      const resp = await authorizedFetch(`/api/services/gbp/reviews/${encodeURIComponent(reviewId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dispute: {
            status: 'reported',
            reason: disputeReason,
            notes: disputeNotes.trim() || 'Flagged for Google Business Profile policy review.',
          },
        }),
      });
      if (!resp.ok) throw new Error('Failed to submit policy dispute.');
      setDisputeReviewId(null);
      setDisputeNotes('');
      notify('ok', 'Flagged review to Google Policy Dispute queue with case reference.');
      await loadOverview();
    } catch (err: any) {
      notify('err', err?.message || 'Unable to flag review.');
    }
  };

  const handleCrossModuleHandoff = async (
    review: PersistentGbpReviewDto,
    action: 'link_crm' | 'escalate_support' | 'promote_cms' | 'sync_reviews' | 'notify_team'
  ) => {
    try {
      const resp = await authorizedFetch(`/api/services/gbp/reviews/${encodeURIComponent(review.id)}/handoff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        notify('err', `HTTP ${resp.status} (${data?.code || 'BLOCKED'}): ${data?.error || 'Target module disabled.'}`);
        return;
      }

      if (action === 'link_crm' && onConvertLeadToCrm) {
        onConvertLeadToCrm({
          patronName: review.reviewerName,
          patronHandle: review.reviewerPhoneOrHandle || review.reviewerName.toLowerCase().replace(/\s+/g, '.'),
          platform: 'facebook',
          messageText: `[Google ${review.starRating}★ Review @ ${review.locationName}] ${review.comment}`,
          sourcePostTitle: `GBP Review (${review.locationName})`,
        });
      }

      const labels: Record<typeof action, string> = {
        link_crm: 'Linked reviewer to CRM 360',
        escalate_support: 'Escalated review to Support Helpdesk',
        promote_cms: 'Promoted 5★ review to CMS Website Testimonials',
        sync_reviews: 'Synchronized with Reviews & Reputation Engine',
        notify_team: 'Dispatched critical alert via Notifications Service',
      };
      notify('ok', `${labels[action]} (${data?.event?.correlationId || 'delivered'}).`);
      await loadOverview();
    } catch (err: any) {
      notify('err', err?.message || 'Cross-module handoff failed.');
    }
  };

  const handleAnalyzeSentimentBatch = async (targets: PersistentGbpReviewDto[]) => {
    if (targets.length === 0) return;
    setAnalyzingAll(true);
    try {
      const resp = await authorizedFetch('/api/growth/reviews/analyze-sentiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName: businessDisplayName,
          reviews: targets.map((r) => ({
            id: r.id,
            reviewerName: r.reviewerName,
            starRating: r.starRating,
            platformSource: r.platformSource,
            locationName: r.locationName,
            comment: r.comment,
          })),
        }),
      });
      const data = await resp.json();
      if (resp.ok && Array.isArray(data.results)) {
        for (const item of data.results) {
          await authorizedFetch(`/api/services/gbp/reviews/${encodeURIComponent(item.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ aiSentimentAnalysis: item }),
          });
        }
        notify('ok', `Analyzed sentiment & next-best-actions for ${data.results.length} review(s).`);
        await loadOverview();
      }
    } catch {
      notify('err', 'Unable to run batch sentiment analysis.');
    } finally {
      setAnalyzingAll(false);
    }
  };

  const handleLogIncomingReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const loc = locations.find((l) => l.id === newReviewForm.locationId) || locations[0];
    try {
      const resp = await authorizedFetch('/api/services/gbp/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationId: loc?.id || newReviewForm.locationId,
          locationName: loc?.businessName || businessDisplayName,
          platformSource: newReviewForm.platformSource,
          reviewerName: newReviewForm.reviewerName,
          starRating: newReviewForm.starRating,
          comment: newReviewForm.comment,
          hasPhotos: newReviewForm.hasPhotos,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Failed to ingest review.');
      setShowLogReviewForm(false);
      notify(
        'ok',
        `Ingested ${newReviewForm.starRating}★ review from ${newReviewForm.reviewerName}. Rule status: ${data.review?.replyStatus}. Cross-module syncs: ${(data.crossModuleEvents || []).length}.`
      );
      await loadOverview();
    } catch (err: any) {
      notify('err', err?.message || 'Unable to log incoming review.');
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplate.name.trim() || !newTemplate.body.trim()) return;
    try {
      const resp = await authorizedFetch('/api/services/gbp/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTemplate),
      });
      if (!resp.ok) throw new Error('Failed to save template.');
      setNewTemplate({
        name: '',
        category: '5_star',
        tone: 'Professional & Warm',
        language: 'English',
        body: '',
      });
      notify('ok', 'Saved new reusable reply template.');
      await loadOverview();
    } catch (err: any) {
      notify('err', err?.message || 'Unable to save template.');
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    try {
      await authorizedFetch(`/api/services/gbp/templates/${encodeURIComponent(templateId)}`, {
        method: 'DELETE',
      });
      notify('ok', 'Deleted reply template.');
      await loadOverview();
    } catch {
      notify('err', 'Failed to delete template.');
    }
  };

  const handleSaveRulesList = async (updatedRules: PersistentGbpRuleDto[], msg: string) => {
    setRules(updatedRules);
    try {
      const resp = await authorizedFetch('/api/services/gbp/rules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules: updatedRules }),
      });
      if (!resp.ok) throw new Error('Failed to save rules.');
      notify('ok', msg);
    } catch (err: any) {
      notify('err', err?.message || 'Unable to persist auto-reply rules.');
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRule.name.trim() || !newRule.templateText.trim()) return;
    const created: PersistentGbpRuleDto = {
      id: `rule-${Date.now().toString(36)}`,
      name: newRule.name.trim(),
      enabled: true,
      minStars: Math.min(newRule.minStars, newRule.maxStars) as 1 | 2 | 3 | 4 | 5,
      maxStars: Math.max(newRule.minStars, newRule.maxStars) as 1 | 2 | 3 | 4 | 5,
      keywordTriggers: newRule.keywordTriggersText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      delayMinutes: newRule.delayMinutes,
      actionMode: newRule.actionMode,
      useGeminiAi: newRule.useGeminiAi,
      tone: newRule.tone,
      templateText: newRule.templateText.trim(),
      triggeredCount: 0,
    };
    await handleSaveRulesList([created, ...rules], `Added auto-reply rule "${created.name}".`);
    setNewRule({
      name: '',
      minStars: 4,
      maxStars: 5,
      keywordTriggersText: '',
      delayMinutes: 15,
      actionMode: 'approval_queue',
      useGeminiAi: true,
      tone: 'Professional & Warm',
      templateText: 'Thank you, {{reviewer_name}}, for visiting {{location_name}}! We value your feedback.',
    });
  };

  const handleLaunchCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const loc = locations.find((l) => l.id === campaignForm.locationId) || locations[0];
    try {
      const resp = await authorizedFetch('/api/services/gbp/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...campaignForm,
          locationName: loc?.businessName || businessDisplayName,
          googlePlaceId: placeIdInput,
          shortReviewUrl: `https://g.page/r/${encodeURIComponent(placeIdInput.trim() || 'YOUR_PLACE_ID')}/review`,
        }),
      });
      if (!resp.ok) throw new Error('Failed to launch campaign.');
      notify('ok', `Launched Google Review campaign "${campaignForm.name}" and notified Notifications Service.`);
      await loadOverview();
    } catch (err: any) {
      notify('err', err?.message || 'Unable to launch campaign.');
    }
  };

  const handleBulkApproveSelected = async () => {
    const targets = filteredReviews.filter((r) => selectedIds.includes(r.id));
    let count = 0;
    for (const r of targets) {
      const draft = (replyDrafts[r.id] || r.aiDraftReply || '').trim();
      if (!draft) continue;
      const resp = await authorizedFetch(`/api/services/gbp/reviews/${encodeURIComponent(r.id)}/reply`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyText: draft }),
      });
      if (resp.ok) count += 1;
    }
    setSelectedIds([]);
    notify('ok', count > 0 ? `Published ${count} drafted review replies.` : 'Generate or enter drafts first for selected reviews.');
    await loadOverview();
  };

  const applyTemplateToReview = (review: PersistentGbpReviewDto, tpl: PersistentGbpTemplateDto) => {
    const rendered = tpl.body
      .replace(/\{\{reviewer_name\}\}/g, review.reviewerName)
      .replace(/\{\{location_name\}\}/g, review.locationName)
      .replace(/\{\{business_name\}\}/g, businessDisplayName)
      .replace(/\{\{support_phone\}\}/g, tenantProfile?.supportPhone || locations[0]?.phone || 'our support line')
      .replace(/\{\{support_email\}\}/g, tenantProfile?.supportEmail || 'support@business.com');
    setExpandedReviewId(review.id);
    setReplyDrafts((prev) => ({ ...prev, [review.id]: rendered }));
    notify('ok', `Applied template "${tpl.name}" to ${review.reviewerName}'s reply editor.`);
  };

  const directReviewUrl = `https://g.page/r/${encodeURIComponent(placeIdInput.trim() || 'YOUR_PLACE_ID')}/review`;

  const widgetPreviewReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.starRating >= widgetMinStars && r.dispute?.status !== 'reported')
        .slice(0, 4),
    [reviews, widgetMinStars]
  );

  const widgetEmbedCode = useMemo(() => {
    return `<!-- Google Business Profile Verified Reviews Widget (${widgetLayout}) -->
<div id="sz-gbp-reviews-widget"
  data-business="${businessDisplayName}"
  data-layout="${widgetLayout}"
  data-min-stars="${widgetMinStars}"
  data-theme="${widgetTheme}"
  data-review-url="${directReviewUrl}">
</div>
<script async src="${typeof window !== 'undefined' ? window.location.origin : 'https://app.example.com'}/api/services/gbp/reviews/overview"></script>`;
  }, [businessDisplayName, widgetLayout, widgetMinStars, widgetTheme, directReviewUrl]);

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
      notify('ok', `${label} copied to clipboard.`);
    } catch {
      notify('warn', 'Clipboard unavailable; select and copy manually.');
    }
  };

  const handlePrintStandee = () => {
    window.print();
  };

  return (
    <div className="space-y-5" data-testid="gbp-review-management-suite">
      {/* Header & Industry Context Bar */}
      <div className="sz-glass-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="sz-kicker">Google Business Profile · Universal Review Management</div>
          <h2 className="text-xl font-bold text-slate-950 dark:text-white tracking-tight">
            GBP Review Command Center — {businessDisplayName}
          </h2>
          <p className="text-xs text-slate-600 dark:text-sky-100/75 max-w-2xl">
            Manage Google Maps & Search reviews across all branches: AI multilingual replies, edit/delete owner responses, SLA countdowns, policy violation disputes, QR & WhatsApp review generation, embeddable website widgets, and live CRM / Support / CMS Event Bus handoffs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLogReviewForm((v) => !v)}
            className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Log / Simulate Review
          </button>
          <button
            type="button"
            onClick={() => void handleAnalyzeSentimentBatch(filteredReviews.slice(0, 15))}
            disabled={analyzingAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-blue-200/80 dark:border-sky-300/25 bg-white/85 dark:bg-[#0d275c]/80 text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FF6B1A]" />
            {analyzingAll ? 'Analyzing...' : 'AI Sentiment Scan'}
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-blue-200/80 dark:border-sky-300/25 bg-white/85 dark:bg-[#0d275c]/80 text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {analytics && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Average Rating', value: `${analytics.avgRating.toFixed(2)} ★`, sub: `${analytics.totalReviews} reviews` },
            { label: 'Response Rate', value: `${analytics.responseRatePct}%`, sub: `${analytics.repliedCount}/${analytics.totalReviews} replied` },
            { label: 'Unreplied Queue', value: String(analytics.unrepliedCount), sub: `${analytics.slaBreachedCount} SLA overdue` },
            { label: 'SLA Compliance', value: `${analytics.slaCompliancePct}%`, sub: `Avg ${analytics.avgResponseHours}h reply` },
            { label: 'Escalated Cases', value: String(analytics.escalatedCount), sub: 'Support & Management' },
            { label: 'Policy Disputes', value: String(analytics.disputedCount), sub: 'Flagged to Google' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="sz-glass-card rounded-xl p-3.5 space-y-1"
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-sky-200/70">
                {kpi.label}
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-950 dark:text-white">
                {kpi.value}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-sky-200/65">{kpi.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Notice Banner */}
      {notice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs ${
            notice.tone === 'err'
              ? 'bg-red-50/90 dark:bg-red-950/50 border-red-300 dark:border-red-500/40 text-red-800 dark:text-red-200'
              : notice.tone === 'warn'
                ? 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200'
                : 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer opacity-75 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-Navigation Segmented Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100/90 dark:bg-[#081738]/85 border border-blue-200/70 dark:border-sky-300/20">
          {[
            { id: 'inbox' as const, label: `Unified Review Inbox (${reviews.length})`, icon: MessageSquare },
            { id: 'campaigns' as const, label: `Review Generation & QR (${campaigns.length})`, icon: QrCode },
            { id: 'templates_rules' as const, label: `Templates & Auto-Reply (${templates.length + rules.length})`, icon: Sliders },
            { id: 'analytics_widget' as const, label: 'Reputation Insights & Widget', icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'sz-btn-corenge'
                    : 'text-slate-700 dark:text-sky-100/80 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Universal Business AI Reply Context Controls */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={industryProfile}
            onChange={(e) => handleSelectIndustryProfile(e.target.value)}
            aria-label="Business Industry Preset"
            className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] text-slate-800 dark:text-sky-100 text-xs"
          >
            {BUSINESS_INDUSTRY_PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <select
            value={defaultTone}
            onChange={(e) => setDefaultTone(e.target.value)}
            aria-label="Reply Tone"
            className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] text-slate-800 dark:text-sky-100 text-xs"
          >
            {REPLY_TONES.map((t) => (
              <option key={t} value={t}>
                Tone: {t}
              </option>
            ))}
          </select>
          <select
            value={defaultLanguage}
            onChange={(e) => setDefaultLanguage(e.target.value)}
            aria-label="Reply Language"
            className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] text-slate-800 dark:text-sky-100 text-xs"
          >
            {REPLY_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                Lang: {lang}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Collapsible Incoming Review Simulator / Logger */}
      {showLogReviewForm && (
        <form
          onSubmit={handleLogIncomingReview}
          className="sz-glass-card rounded-2xl p-4 space-y-3 border border-[#FF6B1A]/40"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="sz-kicker">Live Review Ingestion & Auto-Reply Rule Tester</div>
              <div className="text-sm font-semibold text-slate-950 dark:text-white">
                Simulate or Log Incoming Customer Review
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowLogReviewForm(false)}
              className="text-slate-500 hover:text-slate-900 dark:text-sky-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              value={newReviewForm.reviewerName}
              onChange={(e) => setNewReviewForm((p) => ({ ...p, reviewerName: e.target.value }))}
              placeholder="Reviewer Name"
              required
              className="px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
            />
            <select
              value={newReviewForm.locationId}
              onChange={(e) => setNewReviewForm((p) => ({ ...p, locationId: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
            >
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.businessName}
                </option>
              ))}
            </select>
            <select
              value={newReviewForm.platformSource}
              onChange={(e) =>
                setNewReviewForm((p) => ({
                  ...p,
                  platformSource: e.target.value as PersistentGbpReviewDto['platformSource'],
                }))
              }
              className="px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
            >
              <option value="Google Maps">Google Maps</option>
              <option value="Google Search">Google Search</option>
              <option value="Facebook">Facebook</option>
              <option value="Trustpilot">Trustpilot</option>
              <option value="Justdial">Justdial</option>
              <option value="Zomato / Dining">Zomato / Dining</option>
              <option value="Practo / Health">Practo / Health</option>
            </select>
            <select
              value={newReviewForm.starRating}
              onChange={(e) =>
                setNewReviewForm((p) => ({
                  ...p,
                  starRating: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                }))
              }
              className="px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
            >
              <option value={5}>5 Stars (Positive)</option>
              <option value={4}>4 Stars (Positive)</option>
              <option value={3}>3 Stars (Neutral)</option>
              <option value={2}>2 Stars (Critical — Triggers Alert)</option>
              <option value={1}>1 Star (Critical — Triggers Alert)</option>
            </select>
          </div>
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
            <input
              type="text"
              value={newReviewForm.comment}
              onChange={(e) => setNewReviewForm((p) => ({ ...p, comment: e.target.value }))}
              placeholder="Review comment (leave empty to test Star-Only auto-reply rule)"
              className="flex-1 px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white text-xs"
            />
            <button
              type="submit"
              className="sz-btn-corenge px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Ingest & Run Auto-Reply Engine
            </button>
          </div>
        </form>
      )}

      {/* =================================================================== */}
      {/* TAB 1: UNIFIED GBP REVIEW INBOX                                     */}
      {/* =================================================================== */}
      {subTab === 'inbox' && (
        <div className="space-y-4">
          {/* Filter, SEO Keyword Toggle, Bulk Actions & Export Bar */}
          <div className="sz-glass-card rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5 text-xs">
              <div className="relative md:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search reviewer, comment, reply, tag..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              >
                <option value="all">All Locations</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.businessName}
                  </option>
                ))}
              </select>
              <select
                value={String(starFilter)}
                onChange={(e) => setStarFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                className="px-2.5 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              >
                <option value="all">All Stars</option>
                {[5, 4, 3, 2, 1].map((s) => (
                  <option key={s} value={s}>
                    {s} Star{s > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              >
                <option value="all">All Statuses</option>
                <option value="unreplied">Needs Reply (Pending / Queued)</option>
                <option value="queued_approval">Queued for Approval</option>
                <option value="replied">Replied (Auto / Manual)</option>
                <option value="escalated">Escalated</option>
                <option value="disputed">Flagged / Disputed</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="px-2.5 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="urgent_sla">Sort: Urgent SLA First</option>
                <option value="lowest_rating">Sort: Lowest Rating First</option>
                <option value="highest_rating">Sort: Highest Rating First</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-200/50 dark:border-sky-300/15 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-sky-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSeoKeywords}
                    onChange={(e) => setIncludeSeoKeywords(e.target.checked)}
                    className="accent-[#FF6B1A]"
                  />
                  <span>Weave Local SEO Keywords into AI Replies:</span>
                </label>
                <input
                  type="text"
                  value={seoKeywordsInput}
                  onChange={(e) => setSeoKeywordsInput(e.target.value)}
                  className="px-2.5 py-1 rounded-md border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white w-64 text-[11px]"
                />
                <select
                  value={sentimentFilter}
                  onChange={(e) => setSentimentFilter(e.target.value)}
                  className="px-2 py-1 rounded-md border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white text-[11px]"
                >
                  <option value="all">Sentiment: All</option>
                  <option value="positive">Positive</option>
                  <option value="neutral">Neutral</option>
                  <option value="negative">Negative / Critical</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleBulkApproveSelected()}
                    className="sz-btn-corenge px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    Publish {selectedIds.length} Selected Drafts
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    exportToCsv(
                      `gbp-reviews-${new Date().toISOString().slice(0, 10)}.csv`,
                      [
                        { key: 'id', label: 'ID', getValue: (r) => r.id },
                        { key: 'reviewerName', label: 'Reviewer', getValue: (r) => r.reviewerName },
                        { key: 'locationName', label: 'Location', getValue: (r) => r.locationName },
                        { key: 'platformSource', label: 'Platform', getValue: (r) => r.platformSource },
                        { key: 'starRating', label: 'Stars', getValue: (r) => r.starRating },
                        { key: 'replyStatus', label: 'Reply Status', getValue: (r) => r.replyStatus },
                        { key: 'comment', label: 'Comment', getValue: (r) => r.comment },
                        { key: 'publishedReply', label: 'Owner Reply', getValue: (r) => r.publishedReply || '' },
                        { key: 'dispute', label: 'Dispute Status', getValue: (r) => r.dispute?.status || 'none' },
                      ],
                      filteredReviews
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-[11px] font-medium text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToJson(`gbp-reviews-${new Date().toISOString().slice(0, 10)}.json`, filteredReviews)
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-[11px] font-medium text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                >
                  Export JSON
                </button>
              </div>
            </div>
          </div>

          {/* Review Cards Feed */}
          {loading && reviews.length === 0 ? (
            <div className="sz-glass-card rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-sky-200/70">
              Loading Google Business Profile reviews...
            </div>
          ) : filteredReviews.length === 0 ? (
            <div className="sz-glass-card rounded-2xl p-8 text-center space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                No reviews match the current filters
              </div>
              <p className="text-xs text-slate-500 dark:text-sky-200/70">
                Reset filters or log a new customer review to test auto-reply rules and cross-module handoffs.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReviews.map((review) => {
                const sla = getSlaState(review);
                const isExpanded = expandedReviewId === review.id;
                const isEditingReply = editingReplyId === review.id;
                const currentDraft =
                  replyDrafts[review.id] ?? review.aiDraftReply ?? (isEditingReply ? review.publishedReply || '' : '');
                const isSelected = selectedIds.includes(review.id);

                return (
                  <div
                    key={review.id}
                    className="sz-glass-card rounded-2xl p-4 space-y-3 transition-colors"
                  >
                    {/* Top Metadata Line (Clean unboxed metadata per design constitution) */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() =>
                            setSelectedIds((prev) =>
                              prev.includes(review.id)
                                ? prev.filter((id) => id !== review.id)
                                : [...prev, review.id]
                            )
                          }
                          aria-label={`Select review by ${review.reviewerName}`}
                          className="mt-1 accent-[#FF6B1A]"
                        />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-slate-950 dark:text-white">
                              {review.reviewerName}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono tabular-nums text-xs">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-3.5 h-3.5 ${
                                    i < review.starRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'
                                  }`}
                                />
                              ))}
                              <span className="ml-1 text-slate-700 dark:text-sky-100">{review.starRating}.0</span>
                            </span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-xs text-slate-600 dark:text-sky-200/80">
                              {review.platformSource}
                            </span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-xs text-slate-600 dark:text-sky-200/80">
                              {review.locationName}
                            </span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-sky-200/70">
                              {formatRelativeAge(review.createdAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span
                              className={`font-semibold ${
                                review.replyStatus === 'auto_replied' || review.replyStatus === 'manual_replied'
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : review.replyStatus === 'queued_approval'
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-[#FF6B1A] dark:text-[#FF8542]'
                              }`}
                            >
                              Status: {review.replyStatus.replace(/_/g, ' ')}
                            </span>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span
                              className={
                                sla.breached
                                  ? 'font-semibold text-red-600 dark:text-red-400'
                                  : 'text-slate-600 dark:text-sky-200/75'
                              }
                            >
                              {sla.label}
                            </span>
                            {review.aiSentimentAnalysis && (
                              <>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className="text-slate-700 dark:text-sky-100">
                                  AI: <strong>{review.aiSentimentAnalysis.tag}</strong> ({review.aiSentimentAnalysis.confidence}%) —{' '}
                                  {review.aiSentimentAnalysis.actionRecommendation}
                                </span>
                              </>
                            )}
                            {review.assignedTo && (
                              <>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className="text-slate-600 dark:text-sky-200">
                                  Owner: {review.assignedTo}
                                </span>
                              </>
                            )}
                            {review.dispute && review.dispute.status !== 'none' && (
                              <>
                                <span aria-hidden="true" className="text-slate-400">·</span>
                                <span className="font-semibold text-red-600 dark:text-red-400">
                                  Google Dispute: {review.dispute.status} ({review.dispute.caseReference})
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Primary Action Triggers */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleGenerateAiReply(review)}
                          disabled={aiWorkingId === review.id}
                          className="sz-btn-corenge inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" />
                          {aiWorkingId === review.id ? 'Drafting...' : 'AI Reply'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedReviewId(isExpanded ? null : review.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-[11px] font-medium text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                        >
                          {isExpanded ? 'Close Workbench' : 'Reply / Notes'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisputeReviewId(disputeReviewId === review.id ? null : review.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-[11px] font-medium text-slate-700 dark:text-sky-100 hover:border-red-400 cursor-pointer"
                          title="Flag policy-violating review to Google"
                        >
                          <Flag className="w-3 h-3 text-red-500" />
                          Dispute
                        </button>
                      </div>
                    </div>

                    {/* Customer Review Body */}
                    <p className="text-sm text-slate-800 dark:text-sky-50 leading-relaxed pl-7">
                      {review.comment ? `"${review.comment}"` : '(Star-only rating with no written comment)'}
                    </p>

                    {/* Published Owner Reply with Edit & Delete Controls */}
                    {review.publishedReply && !isEditingReply && (
                      <div className="ml-7 p-3 rounded-xl bg-slate-50/90 dark:bg-[#07163b]/80 border border-blue-200/60 dark:border-sky-300/15 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-sky-200/70">
                          <span>
                            Published Owner Response · {review.repliedBy || 'Owner'} · {formatRelativeAge(review.repliedAt)}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingReplyId(review.id);
                                setExpandedReviewId(review.id);
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [review.id]: review.publishedReply || '',
                                }));
                              }}
                              className="inline-flex items-center gap-1 text-slate-700 dark:text-sky-100 hover:text-[#FF6B1A] font-medium cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" />
                              Edit Reply
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePublishedReply(review)}
                              className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline font-medium cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete Reply
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-slate-800 dark:text-sky-100">{review.publishedReply}</p>
                      </div>
                    )}

                    {/* Cross-Module Event Bus Actions Row */}
                    <div className="pl-7 flex flex-wrap items-center gap-2 text-[11px] pt-1 border-t border-blue-200/40 dark:border-sky-300/10">
                      <span className="font-semibold text-slate-500 dark:text-sky-200/70">Cross-Module Actions:</span>
                      <button
                        type="button"
                        onClick={() => void handleCrossModuleHandoff(review, 'link_crm')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-blue-200/70 dark:border-sky-300/20 text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                      >
                        <UserPlus className="w-3 h-3 text-teal-500" />
                        {review.linkedEntities?.crmRecordId ? 'Synced to CRM' : 'Link to CRM'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCrossModuleHandoff(review, 'escalate_support')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-blue-200/70 dark:border-sky-300/20 text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                      >
                        <Headphones className="w-3 h-3 text-amber-500" />
                        {review.linkedEntities?.supportTicketId ? 'Ticket Opened' : 'Escalate to Support'}
                      </button>
                      {review.starRating >= 4 && (
                        <button
                          type="button"
                          onClick={() => void handleCrossModuleHandoff(review, 'promote_cms')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-blue-200/70 dark:border-sky-300/20 text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                        >
                          <Globe className="w-3 h-3 text-sky-500" />
                          {review.linkedEntities?.cmsTestimonialId ? 'Live on Website CMS' : 'Publish to CMS Testimonials'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCrossModuleHandoff(review, 'notify_team')}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-blue-200/70 dark:border-sky-300/20 text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                      >
                        <Bell className="w-3 h-3 text-[#FF6B1A]" />
                        Alert Team
                      </button>
                      {onNavigateModule && (
                        <button
                          type="button"
                          onClick={() => onNavigateModule('reviews')}
                          className="inline-flex items-center gap-1 text-[#FF6B1A] dark:text-[#FF8542] hover:underline font-medium ml-auto cursor-pointer"
                        >
                          Open Reviews Hub
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Policy Dispute Modal/Inline Panel */}
                    {disputeReviewId === review.id && (
                      <div className="ml-7 p-3.5 rounded-xl border border-red-300/70 dark:border-red-500/35 bg-red-50/70 dark:bg-red-950/30 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-red-800 dark:text-red-200 inline-flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Flag Policy-Violating Review for Google Removal
                          </span>
                          <button
                            type="button"
                            onClick={() => setDisputeReviewId(null)}
                            className="text-red-700 dark:text-red-300 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <select
                            value={disputeReason}
                            onChange={(e) => setDisputeReason(e.target.value as GbpDisputeReason)}
                            className="px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-500/40 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                          >
                            {DISPUTE_REASONS.map((dr) => (
                              <option key={dr.id} value={dr.id}>
                                {dr.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={disputeNotes}
                            onChange={(e) => setDisputeNotes(e.target.value)}
                            placeholder="Evidence note (e.g., no matching invoice, spam URL)..."
                            className="px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-500/40 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-red-700 dark:text-red-300">
                            {DISPUTE_REASONS.find((d) => d.id === disputeReason)?.policyHint}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleSubmitPolicyDispute(review.id)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
                          >
                            Submit Google Dispute
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Expanded Reply Composer + Templates + Internal Team Collaboration */}
                    {isExpanded && (
                      <div className="ml-7 pt-3 border-t border-blue-200/50 dark:border-sky-300/15 grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                        {/* Left 2 cols: Public Reply Studio */}
                        <div className="lg:col-span-2 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {isEditingReply ? 'Edit Published Google Owner Reply' : 'Compose Public Google Owner Reply'}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleGenerateAiReply(review, 'shorten')}
                                className="px-2 py-1 rounded border border-blue-200/80 dark:border-sky-300/25 text-[11px] text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                              >
                                Shorten
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleGenerateAiReply(review, 'empathetic')}
                                className="px-2 py-1 rounded border border-blue-200/80 dark:border-sky-300/25 text-[11px] text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                              >
                                More Empathetic
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleGenerateAiReply(review, 'include_contact')}
                                className="px-2 py-1 rounded border border-blue-200/80 dark:border-sky-300/25 text-[11px] text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                              >
                                + Support Contact
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={4}
                            value={currentDraft}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                            }
                            placeholder="Write your public Google Business Profile owner response or pick a template below..."
                            className="w-full p-3 rounded-xl border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white text-xs leading-relaxed"
                          />

                          {/* Quick Saved Template Picker */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-500 dark:text-sky-200/70">Insert Template:</span>
                            {templates.slice(0, 5).map((tpl) => (
                              <button
                                key={tpl.id}
                                type="button"
                                onClick={() => applyTemplateToReview(review, tpl)}
                                className="px-2 py-1 rounded-md border border-blue-200/70 dark:border-sky-300/20 text-[11px] text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
                              >
                                {tpl.name}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-sky-200/70">
                              {currentDraft.length} / 4096 chars (Google GBP limit)
                            </span>
                            <div className="flex items-center gap-2">
                              {isEditingReply && (
                                <button
                                  type="button"
                                  onClick={() => setEditingReplyId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-slate-700 dark:text-sky-100 cursor-pointer"
                                >
                                  Cancel Edit
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handlePublishOrEditReply(review)}
                                className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-semibold cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                {isEditingReply ? 'Update Published Reply' : 'Publish Reply to Google'}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Right col: Internal Notes & Team Assignment */}
                        <div className="space-y-2.5 p-3 rounded-xl bg-slate-50/85 dark:bg-[#07163b]/70 border border-blue-200/50 dark:border-sky-300/15">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            Internal Team Collaboration (Private)
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={assignDrafts[review.id] ?? review.assignedTo ?? ''}
                              onChange={(e) =>
                                setAssignDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                              }
                              placeholder="Assign owner (e.g. Store Manager)"
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] text-slate-900 dark:text-white text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleAddInternalNoteOrAssignee(review.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-sky-500/25 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>

                          <div className="space-y-1.5 max-h-32 overflow-y-auto">
                            {(review.internalNotes || []).length === 0 ? (
                              <div className="text-[11px] text-slate-500 dark:text-sky-200/60">
                                No private team notes yet.
                              </div>
                            ) : (
                              (review.internalNotes || []).map((n) => (
                                <div
                                  key={n.id}
                                  className="p-2 rounded-lg bg-white/80 dark:bg-[#0b204d]/80 text-[11px] space-y-0.5"
                                >
                                  <div className="text-slate-500 dark:text-sky-200/70">
                                    {n.author} · {formatRelativeAge(n.createdAt)}
                                  </div>
                                  <div className="text-slate-800 dark:text-sky-50">{n.text}</div>
                                </div>
                              ))
                            )}
                          </div>

                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={noteDrafts[review.id] || ''}
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                              }
                              placeholder="Add private resolution note..."
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] text-slate-900 dark:text-white text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleAddInternalNoteOrAssignee(review.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-slate-800 dark:text-sky-100 text-[11px] font-semibold hover:border-[#FF6B1A] cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: REVIEW GENERATION, DIRECT GOOGLE LINK & PRINTABLE QR STANDEE */}
      {/* =================================================================== */}
      {subTab === 'campaigns' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 cols: Review Link Generator + Campaign Launcher */}
          <div className="lg:col-span-7 space-y-4">
            <div className="sz-glass-card rounded-2xl p-5 space-y-4">
              <div>
                <div className="sz-kicker">Direct Google Review Link Builder</div>
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  Instant Google Review URL & Anti-Gating Compliance
                </h3>
                <p className="text-xs text-slate-600 dark:text-sky-200/75 mt-1">
                  Enter your Google Place ID to generate an official direct review link for invoices, WhatsApp messages, SMS follow-ups, and counter QR cards.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-sky-100">Google Place ID</span>
                  <input
                    type="text"
                    value={placeIdInput}
                    onChange={(e) => setPlaceIdInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-sky-100">Standee / Card Headline</span>
                  <input
                    type="text"
                    value={standeeHeadline}
                    onChange={(e) => setStandeeHeadline(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50/90 dark:bg-[#07163b]/80 border border-blue-200/60 dark:border-sky-300/20 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Link2 className="w-4 h-4 text-[#FF6B1A] shrink-0" />
                  <span className="font-mono truncate text-slate-800 dark:text-sky-100">
                    {directReviewUrl}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyText(directReviewUrl, 'Direct Google Review Link')}
                  className="sz-btn-corenge inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy Review Link
                </button>
              </div>

              {/* Google Anti-Review-Gating Compliance Guardrail */}
              <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-300/60 dark:border-emerald-400/25 flex items-start gap-2.5 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-emerald-900 dark:text-emerald-100">
                  <strong>Google Anti-Gating Policy Active:</strong> Campaigns invite all customers equally to leave honest feedback without filtering out unhappy customers or offering monetary rewards for positive stars—keeping your Google Business Profile safe from suspension.
                </div>
              </div>
            </div>

            {/* Launch Multi-Channel Review Campaign */}
            <form onSubmit={handleLaunchCampaign} className="sz-glass-card rounded-2xl p-5 space-y-3 text-xs">
              <div className="sz-kicker">Automated Review Request Campaigns</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={campaignForm.name}
                  onChange={(e) => setCampaignForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Campaign Name"
                  required
                  className="px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                />
                <select
                  value={campaignForm.channel}
                  onChange={(e) =>
                    setCampaignForm((p) => ({
                      ...p,
                      channel: e.target.value as PersistentGbpCampaignDto['channel'],
                    }))
                  }
                  className="px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  <option value="whatsapp">WhatsApp Post-Purchase / Visit</option>
                  <option value="sms">SMS Automated Follow-Up</option>
                  <option value="email">Email Receipt / Feedback Request</option>
                  <option value="qr_standee">Physical Counter / Table QR Standee</option>
                  <option value="invoice_footer">GST Invoice & Receipt QR Footer</option>
                </select>
              </div>
              <input
                type="text"
                value={campaignForm.audienceSegment}
                onChange={(e) => setCampaignForm((p) => ({ ...p, audienceSegment: e.target.value }))}
                placeholder="Audience Segment (e.g. Completed Appointments, Delivered Orders)"
                className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              />
              <textarea
                rows={3}
                value={campaignForm.messageTemplate}
                onChange={(e) => setCampaignForm((p) => ({ ...p, messageTemplate: e.target.value }))}
                className="w-full p-3 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Launch Review Campaign
                </button>
              </div>
            </form>

            {/* Active Campaigns List */}
            <div className="sz-glass-card rounded-2xl p-5 space-y-3">
              <div className="sz-kicker">Active Review Acquisition Campaigns</div>
              <div className="space-y-2.5">
                {campaigns.map((camp) => {
                  const convRate =
                    camp.sentCount > 0 ? Math.round((camp.reviewsEarned / camp.sentCount) * 100) : 0;
                  return (
                    <div
                      key={camp.id}
                      className="p-3.5 rounded-xl bg-slate-50/85 dark:bg-[#07163b]/70 border border-blue-200/50 dark:border-sky-300/15 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-950 dark:text-white">{camp.name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-sky-200/70">
                            {camp.channel.toUpperCase()} · {camp.audienceSegment} · {camp.locationName}
                          </div>
                        </div>
                        <div className="font-mono tabular-nums text-right">
                          <span className="font-bold text-slate-950 dark:text-white">{camp.reviewsEarned} reviews</span>
                          <span className="text-slate-500 dark:text-sky-200/70"> ({convRate}% conv)</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums text-slate-600 dark:text-sky-200/80">
                        <span>Sent / Scans: {camp.sentCount}</span>
                        <span>Clicks: {camp.clickedCount}</span>
                        <span className="text-emerald-700 dark:text-emerald-300">Anti-Gating Verified</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Printable Counter / Table Tent QR Standee Preview */}
          <div className="lg:col-span-5">
            <div className="sz-glass-card rounded-2xl p-6 space-y-5 text-center sticky top-4">
              <div className="sz-kicker">Printable Counter / Table QR Standee</div>
              <div className="mx-auto max-w-xs p-6 rounded-2xl bg-gradient-to-b from-[#0b204d] to-[#071436] text-white border border-sky-300/30 shadow-xl space-y-4">
                <div className="text-[11px] font-semibold tracking-widest uppercase text-[#FF8542]">
                  {businessDisplayName}
                </div>
                <div className="text-lg font-bold leading-snug">{standeeHeadline}</div>
                <div className="flex justify-center">
                  <DeterministicQrSvg value={directReviewUrl} size={160} />
                </div>
                <div className="flex items-center justify-center gap-1 text-amber-400">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400" />
                  ))}
                </div>
                <p className="text-xs text-sky-100/85">
                  Scan with your phone camera to leave an honest Google review in 30 seconds.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintStandee}
                  className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Standee / Counter Card
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyText(directReviewUrl, 'QR Target URL')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-xs font-semibold text-slate-800 dark:text-sky-100 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Link
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: SAVED REPLY TEMPLATES & HYBRID AUTO-REPLY GUARDRAIL RULES    */}
      {/* =================================================================== */}
      {subTab === 'templates_rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Saved Reply Templates */}
          <div className="space-y-4">
            <form onSubmit={handleCreateTemplate} className="sz-glass-card rounded-2xl p-5 space-y-3 text-xs">
              <div className="sz-kicker">Reusable Reply Template Library</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newTemplate.name}
                  onChange={(e) => setNewTemplate((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Template Name (e.g. Clinic 5-Star Thanks)"
                  required
                  className="px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                />
                <select
                  value={newTemplate.category}
                  onChange={(e) =>
                    setNewTemplate((p) => ({
                      ...p,
                      category: e.target.value as PersistentGbpTemplateDto['category'],
                    }))
                  }
                  className="px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  <option value="5_star">5-Star Gratitude</option>
                  <option value="4_star">4-Star Follow-Up</option>
                  <option value="3_star">3-Star Reassurance</option>
                  <option value="1_2_star">1–2 Star Service Recovery</option>
                  <option value="star_only">Star-Only (No Comment)</option>
                  <option value="multilingual">Multilingual Reply</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={newTemplate.body}
                onChange={(e) => setNewTemplate((p) => ({ ...p, body: e.target.value }))}
                placeholder="Supports {{reviewer_name}}, {{location_name}}, {{business_name}}, {{support_phone}}, {{support_email}}"
                required
                className="w-full p-3 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Reply Template
                </button>
              </div>
            </form>

            <div className="sz-glass-card rounded-2xl p-5 space-y-3">
              <div className="sz-kicker">Saved Templates ({templates.length})</div>
              <div className="space-y-2.5">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-3 rounded-xl bg-slate-50/85 dark:bg-[#07163b]/70 border border-blue-200/50 dark:border-sky-300/15 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-950 dark:text-white">{tpl.name}</span>
                        <span className="ml-2 text-[11px] text-slate-500 dark:text-sky-200/70">
                          {tpl.language} · {tpl.tone}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                        className="text-red-500 hover:text-red-600 cursor-pointer"
                        title="Delete template"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-slate-700 dark:text-sky-100/85">{tpl.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Hybrid AI Auto-Reply Rules */}
          <div className="space-y-4">
            <form onSubmit={handleAddRule} className="sz-glass-card rounded-2xl p-5 space-y-3 text-xs">
              <div className="sz-kicker">Hybrid Auto-Reply & Escalation Guardrails</div>
              <input
                type="text"
                value={newRule.name}
                onChange={(e) => setNewRule((p) => ({ ...p, name: e.target.value }))}
                placeholder="Rule Name (e.g. Refund Keyword -> Human Approval)"
                required
                className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <select
                  value={newRule.minStars}
                  onChange={(e) =>
                    setNewRule((p) => ({ ...p, minStars: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 }))
                  }
                  className="px-2.5 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  {[1, 2, 3, 4, 5].map((s) => (
                    <option key={s} value={s}>Min: {s}★</option>
                  ))}
                </select>
                <select
                  value={newRule.maxStars}
                  onChange={(e) =>
                    setNewRule((p) => ({ ...p, maxStars: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 }))
                  }
                  className="px-2.5 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  {[1, 2, 3, 4, 5].map((s) => (
                    <option key={s} value={s}>Max: {s}★</option>
                  ))}
                </select>
                <select
                  value={newRule.actionMode}
                  onChange={(e) =>
                    setNewRule((p) => ({
                      ...p,
                      actionMode: e.target.value as 'auto_publish' | 'approval_queue',
                    }))
                  }
                  className="px-2.5 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  <option value="approval_queue">Human Approval Queue</option>
                  <option value="auto_publish">Auto-Publish</option>
                </select>
                <select
                  value={newRule.delayMinutes}
                  onChange={(e) => setNewRule((p) => ({ ...p, delayMinutes: Number(e.target.value) }))}
                  className="px-2.5 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  <option value={0}>Instant (0m)</option>
                  <option value={15}>15m natural delay</option>
                  <option value={60}>1h natural delay</option>
                  <option value={240}>4h natural delay</option>
                </select>
              </div>
              <input
                type="text"
                value={newRule.keywordTriggersText}
                onChange={(e) => setNewRule((p) => ({ ...p, keywordTriggersText: e.target.value }))}
                placeholder="Optional Keyword Triggers (comma-separated: refund, wait, overcharged, hygiene)"
                className="w-full px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              />
              <textarea
                rows={2}
                value={newRule.templateText}
                onChange={(e) => setNewRule((p) => ({ ...p, templateText: e.target.value }))}
                className="w-full p-2.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Guardrail Rule
                </button>
              </div>
            </form>

            <div className="sz-glass-card rounded-2xl p-5 space-y-3">
              <div className="sz-kicker">Active Guardrail Rules ({rules.length})</div>
              <div className="space-y-2.5">
                {rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="p-3 rounded-xl bg-slate-50/85 dark:bg-[#07163b]/70 border border-blue-200/50 dark:border-sky-300/15 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-950 dark:text-white">{rule.name}</span>
                        <div className="text-[11px] text-slate-500 dark:text-sky-200/70">
                          {rule.minStars}★–{rule.maxStars}★ ·{' '}
                          {rule.actionMode === 'auto_publish' ? 'Auto-Publish' : 'Human Approval'} ·{' '}
                          Delay {rule.delayMinutes ?? 0}m · Triggered {rule.triggeredCount}x
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = rules.map((r) =>
                              r.id === rule.id ? { ...r, enabled: !r.enabled } : r
                            );
                            void handleSaveRulesList(next, `${rule.enabled ? 'Paused' : 'Enabled'} rule "${rule.name}".`);
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            rule.enabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {rule.enabled ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = rules.filter((r) => r.id !== rule.id);
                            void handleSaveRulesList(next, `Deleted rule "${rule.name}".`);
                          }}
                          className="text-red-500 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {rule.keywordTriggers && rule.keywordTriggers.length > 0 && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">
                        Keywords: {rule.keywordTriggers.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: REPUTATION ANALYTICS, KEYWORD CLOUD & EMBEDDABLE WIDGET      */}
      {/* =================================================================== */}
      {subTab === 'analytics_widget' && analytics && (
        <div className="space-y-5">
          {/* Star Distribution & Keyword Drivers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="sz-glass-card rounded-2xl p-5 space-y-4">
              <div>
                <div className="sz-kicker">Star Rating Distribution</div>
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  {analytics.avgRating.toFixed(2)} Average across {analytics.totalReviews} Verified Reviews
                </h3>
              </div>
              <div className="space-y-3">
                {analytics.starBreakdown.map((row) => (
                  <div key={row.star} className="flex items-center gap-3 text-xs">
                    <span className="w-12 font-mono tabular-nums font-semibold text-slate-800 dark:text-sky-100">
                      {row.star} Star
                    </span>
                    <div className="flex-1 sz-bar-track h-3">
                      <div
                        className={`h-full ${row.star >= 4 ? 'sz-bar-teal' : 'sz-bar-corenge'}`}
                        style={{ width: `${Math.max(row.percent, row.count > 0 ? 6 : 0)}%` }}
                      />
                    </div>
                    <span className="w-20 text-right font-mono tabular-nums text-slate-600 dark:text-sky-200/80">
                      {row.count} ({row.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="sz-glass-card rounded-2xl p-5 space-y-4">
              <div>
                <div className="sz-kicker">Automated Keyword & Topic Intelligence</div>
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  What Customers Praise vs Operational Friction
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Top Positive Drivers
                  </div>
                  {analytics.positiveDrivers.length === 0 ? (
                    <div className="text-slate-500">Not enough 4–5★ text yet.</div>
                  ) : (
                    analytics.positiveDrivers.map((d) => (
                      <div key={d.keyword} className="flex items-center justify-between py-1 border-b border-blue-200/30 dark:border-sky-300/10">
                        <span className="capitalize text-slate-800 dark:text-sky-100">{d.keyword}</span>
                        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                          {d.count} mentions
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div className="space-y-2">
                  <div className="font-semibold text-red-600 dark:text-red-400">
                    Friction Topics to Fix
                  </div>
                  {analytics.negativeDrivers.length === 0 ? (
                    <div className="text-slate-500">Zero recurring complaints detected.</div>
                  ) : (
                    analytics.negativeDrivers.map((d) => (
                      <div key={d.keyword} className="flex items-center justify-between py-1 border-b border-blue-200/30 dark:border-sky-300/10">
                        <span className="capitalize text-slate-800 dark:text-sky-100">{d.keyword}</span>
                        <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                          {d.count} mentions
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Embeddable Website Google Reviews Widget Studio */}
          <div className="sz-glass-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="sz-kicker">Embeddable Website Social Proof Widget</div>
                <h3 className="text-base font-bold text-slate-950 dark:text-white">
                  Embed Live Google Reviews on Any Business Website
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={widgetLayout}
                  onChange={(e) => setWidgetLayout(e.target.value as typeof widgetLayout)}
                  className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  <option value="grid">Layout: Responsive Grid</option>
                  <option value="carousel">Layout: Slider Carousel</option>
                  <option value="badge">Layout: Floating Rating Badge</option>
                  <option value="wall">Layout: Wall of Love</option>
                </select>
                <select
                  value={widgetMinStars}
                  onChange={(e) => setWidgetMinStars(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  <option value={5}>Show 5★ Only</option>
                  <option value={4}>Show 4★ & 5★</option>
                  <option value={3}>Show 3★+</option>
                </select>
                <select
                  value={widgetTheme}
                  onChange={(e) => setWidgetTheme(e.target.value as 'dark' | 'light')}
                  className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#07163b] text-slate-900 dark:text-white"
                >
                  <option value="dark">Theme: Dark Glass</option>
                  <option value="light">Theme: Crisp Light</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleCopyText(widgetEmbedCode, 'Website Review Widget Embed Code')}
                  className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied Snippet' : 'Copy Embed Code'}
                </button>
              </div>
            </div>

            {/* Live Widget Preview */}
            <div
              className={`p-5 rounded-xl border ${
                widgetTheme === 'dark'
                  ? 'bg-[#071436] text-white border-sky-300/25'
                  : 'bg-white text-slate-900 border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <div className="text-sm font-bold">{businessDisplayName} — Verified Google Reviews</div>
                  <div className="text-xs opacity-75 font-mono tabular-nums">
                    {analytics.avgRating.toFixed(1)} / 5.0 · Based on {analytics.totalReviews} reviews
                  </div>
                </div>
                {sanitizeExternalUrl(directReviewUrl) && (
                  <a
                    href={sanitizeExternalUrl(directReviewUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sz-btn-corenge inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Write a Review
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div
                className={
                  widgetLayout === 'badge'
                    ? 'flex flex-wrap gap-3'
                    : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3'
                }
              >
                {widgetPreviewReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                      widgetTheme === 'dark'
                        ? 'bg-[#0e2a6b]/70 border-sky-300/20'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{rev.reviewerName}</span>
                      <span className="text-amber-400 font-mono">{'★'.repeat(rev.starRating)}</span>
                    </div>
                    <p className="opacity-85 line-clamp-3">{rev.comment}</p>
                    <div className="text-[10px] opacity-60">{rev.platformSource}</div>
                  </div>
                ))}
              </div>
            </div>

            <pre className="p-3 rounded-xl bg-slate-950 text-sky-100 text-[11px] font-mono overflow-x-auto">
              {widgetEmbedCode}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
