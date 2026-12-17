import crypto from 'crypto';
import { Router } from 'express';
import { persistence } from '../persistence';
import { crossModuleEventBus } from './crossModuleEventBus';
import { ModuleServiceId } from '../../src/modules/moduleRegistry';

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

export interface PersistentGbpReviewRecord {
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
  googleReviewName?: string;
  sourceSyncType?: 'google_api_live' | 'workspace_synced';
  createdAt: string;
  updatedAt: string;
}

export type GbpSentimentTarget = 'positive' | 'neutral' | 'negative';

export interface PersistentGbpReplyTemplate {
  id: string;
  tenantId: string;
  name: string;
  category: '5_star' | '4_star' | '3_star' | '1_2_star' | 'star_only' | 'multilingual';
  sentimentTarget: GbpSentimentTarget;
  tone: string;
  language: string;
  body: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PersistentGbpReviewRule {
  id: string;
  tenantId: string;
  name: string;
  enabled: boolean;
  sentimentTarget?: GbpSentimentTarget;
  templateId?: string;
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
  updatedAt: string;
}

export function deriveTemplateSentiment(
  category?: string,
  explicit?: string
): GbpSentimentTarget {
  if (explicit === 'positive' || explicit === 'neutral' || explicit === 'negative') {
    return explicit;
  }
  if (category === '1_2_star') return 'negative';
  if (category === '3_star') return 'neutral';
  return 'positive';
}

export function deriveReviewSentimentTarget(starRating: number): GbpSentimentTarget {
  if (starRating >= 4) return 'positive';
  if (starRating === 3) return 'neutral';
  return 'negative';
}

export function interpolateGbpTemplate(
  templateText: string,
  ctx: {
    reviewerName: string;
    locationName: string;
    starRating: number;
    businessName?: string;
    supportPhone?: string;
    supportEmail?: string;
  }
): string {
  return String(templateText || '')
    .replace(/\{\{reviewer_name\}\}/g, ctx.reviewerName || 'Valued Customer')
    .replace(/\{\{location_name\}\}/g, ctx.locationName || ctx.businessName || 'our location')
    .replace(/\{\{star_rating\}\}/g, String(ctx.starRating || 5))
    .replace(/\{\{business_name\}\}/g, ctx.businessName || ctx.locationName || 'our team')
    .replace(/\{\{support_phone\}\}/g, ctx.supportPhone || 'our support desk')
    .replace(/\{\{support_email\}\}/g, ctx.supportEmail || 'support@workspace.local');
}

export interface PersistentGbpReviewCampaign {
  id: string;
  tenantId: string;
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
  createdAt: string;
  updatedAt: string;
}

const POSITIVE_KEYWORDS = [
  'fast',
  'clean',
  'friendly',
  'professional',
  'transparent',
  'helpful',
  'seamless',
  'quality',
  'excellent',
  'responsive',
  'courteous',
  'punctual',
  'billing',
  'support',
  'value',
  'fresh',
  'accurate',
  'recommended',
];

const NEGATIVE_KEYWORDS = [
  'wait',
  'delay',
  'delayed',
  'late',
  'rude',
  'missing',
  'wrong',
  'slow',
  'refund',
  'callback',
  'overcharged',
  'broken',
  'dirty',
  'cancel',
  'cancelled',
  'unresponsive',
  'billing',
  'parking',
];

function nowIso(): string {
  return new Date().toISOString();
}

function defaultSeedReviews(tenantId: string): PersistentGbpReviewRecord[] {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();
  return [
    {
      id: `gbp-rev-${tenantId}-1`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Maps',
      reviewerName: 'Vikramaditya Singhania',
      isVerifiedVisit: true,
      hasPhotos: true,
      starRating: 5,
      comment:
        'Seamless service experience from check-in to final GST invoice. Staff were punctual, transparent on pricing, and followed up promptly.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 96,
      aiSentimentAnalysis: {
        tag: 'Positive',
        actionRecommendation: 'Feature as Testimonial',
        rationale: '5-star review praising punctual service, transparent pricing, and clean GST billing.',
        confidence: 97,
        analyzedAt: hoursAgo(2),
        model: 'gemini-2.5-flash',
      },
      replyStatus: 'pending',
      tags: ['Punctual', 'Transparent Billing', 'Photo Review'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(3),
      updatedAt: hoursAgo(2),
    },
    {
      id: `gbp-rev-${tenantId}-2`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Search',
      reviewerName: 'Ananya Oberoi',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 5,
      comment:
        'Very professional team and super clean premises. Booking online was effortless and checkout accepted UPI seamlessly.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 94,
      aiSentimentAnalysis: {
        tag: 'Positive',
        actionRecommendation: 'Send Gratitude Note',
        rationale: 'Highlights effortless online booking, clean premises, and smooth UPI payment.',
        confidence: 95,
        analyzedAt: hoursAgo(18),
        model: 'gemini-2.5-flash',
      },
      replyStatus: 'auto_replied',
      matchedRuleId: 'rule-5star-auto',
      publishedReply:
        'Thank you so much, Ananya! We are delighted you had a smooth booking and checkout experience. We look forward to welcoming you again soon.',
      replyHistory: [
        {
          text: 'Thank you so much, Ananya! We are delighted you had a smooth booking and checkout experience. We look forward to welcoming you again soon.',
          actor: 'Auto-Pilot Rule (5-Star Gratitude)',
          action: 'published',
          timestamp: hoursAgo(17),
        },
      ],
      repliedAt: hoursAgo(17),
      repliedBy: 'Auto-Pilot',
      tags: ['Online Booking', 'UPI'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(19),
      updatedAt: hoursAgo(17),
    },
    {
      id: `gbp-rev-${tenantId}-3`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Maps',
      reviewerName: 'Siddharth Mehta',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 2,
      comment:
        'Quality of service was good once started, but waiting 20 minutes past our confirmed appointment slot without an update was frustrating.',
      language: 'English',
      sentiment: 'Critical',
      sentimentScore: 31,
      aiSentimentAnalysis: {
        tag: 'Negative',
        actionRecommendation: 'Draft Polite Apology',
        rationale: '20-minute wait past scheduled appointment slot without proactive status update.',
        confidence: 94,
        analyzedAt: hoursAgo(26),
        model: 'gemini-2.5-flash',
      },
      replyStatus: 'queued_approval',
      matchedRuleId: 'rule-1to3-escalate',
      aiDraftReply:
        'Dear Siddharth, we sincerely apologize for the 20-minute wait past your confirmed slot and for not updating you proactively. Our location manager is reviewing our queue alerts so this does not recur—please reach us directly so we can make this right.',
      assignedTo: 'Location Manager',
      internalNotes: [
        {
          id: 'note-seed-1',
          author: 'Operations Desk',
          text: 'Confirmed front-desk check-in backlog between 11:00–11:30 AM. Offering priority slot credit on next visit.',
          createdAt: hoursAgo(20),
        },
      ],
      tags: ['Wait Time', 'SLA Overdue'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(28),
      updatedAt: hoursAgo(20),
    },
    {
      id: `gbp-rev-${tenantId}-4`,
      tenantId,
      locationId: 'gbp-del-chanakya',
      locationName: 'Regional Branch — New Delhi',
      platformSource: 'Google Maps',
      reviewerName: 'Dr. Kabir Kapoor',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 4,
      comment:
        'Helpful staff and clear pricing. Adding extended Saturday evening hours would make visits even more convenient.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 84,
      aiSentimentAnalysis: {
        tag: 'Positive',
        actionRecommendation: 'Follow Up with Schedule',
        rationale: 'Satisfied customer requesting extended weekend operating hours.',
        confidence: 91,
        analyzedAt: hoursAgo(40),
        model: 'gemini-2.5-flash',
      },
      replyStatus: 'pending',
      tags: ['Weekend Hours', 'Pricing'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(44),
      updatedAt: hoursAgo(40),
    },
    {
      id: `gbp-rev-${tenantId}-5`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Search',
      reviewerName: 'Devika Malhotra',
      isVerifiedVisit: false,
      hasPhotos: false,
      starRating: 1,
      comment:
        'Requested a callback for an urgent quote before closing and received no response until the next afternoon.',
      language: 'English',
      sentiment: 'Critical',
      sentimentScore: 18,
      aiSentimentAnalysis: {
        tag: 'Negative',
        actionRecommendation: 'Escalate to Management',
        rationale: 'Missed same-day callback SLA on urgent customer inquiry.',
        confidence: 96,
        analyzedAt: hoursAgo(8),
        model: 'gemini-2.5-flash',
      },
      escalated: true,
      replyStatus: 'pending',
      assignedTo: 'Support Lead',
      tags: ['Callback Delay', 'High Priority'],
      dispute: { status: 'none' },
      slaTargetHours: 12,
      createdAt: hoursAgo(14),
      updatedAt: hoursAgo(8),
    },
    {
      id: `gbp-rev-${tenantId}-6`,
      tenantId,
      locationId: 'gbp-del-chanakya',
      locationName: 'Regional Branch — New Delhi',
      platformSource: 'Google Maps',
      reviewerName: 'PromoBot Deals 99',
      isVerifiedVisit: false,
      hasPhotos: false,
      starRating: 1,
      comment: 'Buy cheap followers and promo coupons at spam-example-link.biz! Best rates worldwide.',
      language: 'English',
      sentiment: 'Critical',
      sentimentScore: 10,
      aiSentimentAnalysis: {
        tag: 'Negative',
        actionRecommendation: 'Flag Policy Violation',
        rationale: 'Promotional spam link unrelated to actual business visit; eligible for Google removal.',
        confidence: 99,
        analyzedAt: hoursAgo(6),
        model: 'gemini-2.5-flash',
      },
      replyStatus: 'pending',
      tags: ['Suspected Spam'],
      dispute: {
        status: 'reported',
        reason: 'spam',
        notes: 'Contains external promotional spam URL; zero customer transaction history.',
        reportedAt: hoursAgo(5),
        reportedBy: 'Reputation Ops',
        caseReference: 'GBP-DISP-4812',
      },
      slaTargetHours: 24,
      createdAt: hoursAgo(7),
      updatedAt: hoursAgo(5),
    },
    {
      id: `gbp-rev-${tenantId}-7`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Maps',
      reviewerName: 'Meera Krishnan',
      isVerifiedVisit: true,
      hasPhotos: true,
      starRating: 5,
      comment:
        'Prompt consultation, zero hidden charges, and digital GST receipt delivered on WhatsApp before I even left the reception.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 95,
      replyStatus: 'manual_replied',
      publishedReply: 'Thank you so much, Meera! We love making every billing and booking step effortless.',
      repliedAt: hoursAgo(24 * 6 - 3),
      repliedBy: 'Operations Desk',
      tags: ['GST Billing', 'Fast Service'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(24 * 6),
      updatedAt: hoursAgo(24 * 6 - 3),
    },
    {
      id: `gbp-rev-${tenantId}-8`,
      tenantId,
      locationId: 'gbp-del-chanakya',
      locationName: 'Regional Branch — New Delhi',
      platformSource: 'Google Search',
      reviewerName: 'Rohan Banerjee',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 4,
      comment: 'Knowledgeable team and clean environment. Parking gets tight around 6 PM.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 81,
      replyStatus: 'auto_replied',
      publishedReply: 'Thank you for visiting our New Delhi branch, Rohan! We appreciate the parking feedback.',
      repliedAt: hoursAgo(24 * 11 - 1),
      repliedBy: 'Auto-Pilot',
      tags: ['Staff Quality', 'Parking'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(24 * 11),
      updatedAt: hoursAgo(24 * 11 - 1),
    },
    {
      id: `gbp-rev-${tenantId}-9`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Maps',
      reviewerName: 'Vikramaditya Joshi',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 2,
      comment: 'Invoice revision took three follow-up calls. The product itself was fine, but billing desk responsiveness needs work.',
      language: 'English',
      sentiment: 'Critical',
      sentimentScore: 28,
      replyStatus: 'manual_replied',
      publishedReply: 'We sincerely apologize for the delay in issuing your revised invoice, Vikramaditya. We have streamlined our billing desk SLA.',
      repliedAt: hoursAgo(24 * 18 - 4),
      repliedBy: 'Branch Manager',
      tags: ['Billing Delay'],
      dispute: { status: 'none' },
      slaTargetHours: 12,
      createdAt: hoursAgo(24 * 18),
      updatedAt: hoursAgo(24 * 18 - 4),
    },
    {
      id: `gbp-rev-${tenantId}-10`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Maps',
      reviewerName: 'Ananya Sengupta',
      isVerifiedVisit: true,
      hasPhotos: true,
      starRating: 5,
      comment: 'Best customer care experience we have had this quarter. Clear communication from booking to delivery.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 97,
      replyStatus: 'auto_replied',
      publishedReply: 'Thank you, Ananya! Delighted to hear you enjoyed our booking-to-delivery workflow.',
      repliedAt: hoursAgo(24 * 26 - 1),
      repliedBy: 'Auto-Pilot',
      tags: ['Communication', 'Delivery'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(24 * 26),
      updatedAt: hoursAgo(24 * 26 - 1),
    },
    {
      id: `gbp-rev-${tenantId}-11`,
      tenantId,
      locationId: 'gbp-del-chanakya',
      locationName: 'Regional Branch — New Delhi',
      platformSource: 'Google Search',
      reviewerName: 'Farhan Siddiqui',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 3,
      comment: 'Average turnaround time during peak weekend hours, though the staff stayed courteous throughout.',
      language: 'English',
      sentiment: 'Neutral',
      sentimentScore: 56,
      replyStatus: 'manual_replied',
      publishedReply: 'Thank you for your candid feedback, Farhan. We have added extra weekend counter staffing to reduce wait times.',
      repliedAt: hoursAgo(24 * 34 - 5),
      repliedBy: 'Operations Desk',
      tags: ['Weekend Traffic'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(24 * 34),
      updatedAt: hoursAgo(24 * 34 - 5),
    },
    {
      id: `gbp-rev-${tenantId}-12`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Maps',
      reviewerName: 'Priya Nair',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 5,
      comment: 'Very transparent pricing and super polite specialists. Highly recommended for both individuals and business teams.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 94,
      replyStatus: 'auto_replied',
      publishedReply: 'Thank you so much for recommending us, Priya!',
      repliedAt: hoursAgo(24 * 46 - 1),
      repliedBy: 'Auto-Pilot',
      tags: ['Transparent Pricing'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(24 * 46),
      updatedAt: hoursAgo(24 * 46 - 1),
    },
    {
      id: `gbp-rev-${tenantId}-13`,
      tenantId,
      locationId: 'gbp-del-chanakya',
      locationName: 'Regional Branch — New Delhi',
      platformSource: 'Google Maps',
      reviewerName: 'Nikhil Arora',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 2,
      comment: 'Rescheduled appointment notification arrived too late on the same morning.',
      language: 'English',
      sentiment: 'Critical',
      sentimentScore: 26,
      replyStatus: 'manual_replied',
      publishedReply: 'Apologies for the short-notice reschedule, Nikhil. We now send automated 24-hour SMS & WhatsApp alerts.',
      repliedAt: hoursAgo(24 * 58 - 6),
      repliedBy: 'Branch Manager',
      tags: ['Scheduling'],
      dispute: { status: 'none' },
      slaTargetHours: 12,
      createdAt: hoursAgo(24 * 58),
      updatedAt: hoursAgo(24 * 58 - 6),
    },
    {
      id: `gbp-rev-${tenantId}-14`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Maps',
      reviewerName: 'Shruti Kulkarni',
      isVerifiedVisit: true,
      hasPhotos: true,
      starRating: 5,
      comment: 'Spotless premises, zero waiting with pre-booked QR token, and top-notch follow-up support.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 96,
      replyStatus: 'auto_replied',
      publishedReply: 'Thank you, Shruti! We are glad the QR check-in made your visit seamless.',
      repliedAt: hoursAgo(24 * 74 - 1),
      repliedBy: 'Auto-Pilot',
      tags: ['QR Check-in', 'Support'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(24 * 74),
      updatedAt: hoursAgo(24 * 74 - 1),
    },
    {
      id: `gbp-rev-${tenantId}-15`,
      tenantId,
      locationId: 'gbp-del-chanakya',
      locationName: 'Regional Branch — New Delhi',
      platformSource: 'Google Search',
      reviewerName: 'Gaurav Bhatia',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 4,
      comment: 'Solid execution and polite team. Would happily visit again.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 86,
      replyStatus: 'auto_replied',
      publishedReply: 'Appreciate the 4-star review, Gaurav! Look forward to serving you again.',
      repliedAt: hoursAgo(24 * 92 - 2),
      repliedBy: 'Auto-Pilot',
      tags: ['Team'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(24 * 92),
      updatedAt: hoursAgo(24 * 92 - 2),
    },
    {
      id: `gbp-rev-${tenantId}-16`,
      tenantId,
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      platformSource: 'Google Maps',
      reviewerName: 'Kavita Deshpande',
      isVerifiedVisit: true,
      hasPhotos: false,
      starRating: 5,
      comment: 'Consistently reliable service across all three visits this year. Always on schedule.',
      language: 'English',
      sentiment: 'Positive',
      sentimentScore: 95,
      replyStatus: 'auto_replied',
      publishedReply: 'Thank you for your continued loyalty, Kavita!',
      repliedAt: hoursAgo(24 * 112 - 1),
      repliedBy: 'Auto-Pilot',
      tags: ['Reliability'],
      dispute: { status: 'none' },
      slaTargetHours: 24,
      createdAt: hoursAgo(24 * 112),
      updatedAt: hoursAgo(24 * 112 - 1),
    },
  ];
}

function defaultSeedTemplates(tenantId: string): PersistentGbpReplyTemplate[] {
  const ts = nowIso();
  return [
    {
      id: `tpl-${tenantId}-5star`,
      tenantId,
      name: 'Positive Review — Warm Thank You',
      category: '5_star',
      sentimentTarget: 'positive',
      tone: 'Professional & Warm',
      language: 'English',
      body: 'Thank you so much, {{reviewer_name}}, for your {{star_rating}}-star review of {{location_name}}! We are thrilled you had a great experience with {{business_name}} and look forward to serving you again soon.',
      usageCount: 42,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: `tpl-${tenantId}-4star`,
      tenantId,
      name: '4-Star Appreciation & Improvement Invite',
      category: '4_star',
      sentimentTarget: 'positive',
      tone: 'Friendly Local',
      language: 'English',
      body: 'Thank you for visiting {{location_name}} and sharing your 4-star feedback, {{reviewer_name}}. We appreciate your kind words and would love to hear how we can make your next visit a 5-star experience!',
      usageCount: 19,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: `tpl-${tenantId}-3star`,
      tenantId,
      name: 'Neutral Review — Feedback Inquiry',
      category: '3_star',
      sentimentTarget: 'neutral',
      tone: 'Inquiry & Feedback',
      language: 'English',
      body: 'Thank you for sharing your honest 3-star feedback about {{location_name}}, {{reviewer_name}}. We are always looking to raise the bar—could you share what would have made your visit stand out? Reach us anytime at {{support_email}}.',
      usageCount: 14,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: `tpl-${tenantId}-recovery`,
      tenantId,
      name: 'Negative Review — Apology & Direct Inquiry',
      category: '1_2_star',
      sentimentTarget: 'negative',
      tone: 'Empathetic Resolution',
      language: 'English',
      body: 'Dear {{reviewer_name}}, we are truly sorry that your recent experience at {{location_name}} did not meet our standards. We would like to understand what happened and make this right—please contact our manager directly at {{support_phone}} or {{support_email}}.',
      usageCount: 11,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: `tpl-${tenantId}-staronly`,
      tenantId,
      name: 'Rating-Only (No Comment) Quick Thanks',
      category: 'star_only',
      sentimentTarget: 'positive',
      tone: 'Concise & Direct',
      language: 'English',
      body: 'Thank you for rating {{location_name}} {{star_rating}} stars, {{reviewer_name}}! We value your support and look forward to welcoming you back.',
      usageCount: 27,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: `tpl-${tenantId}-hindi`,
      tenantId,
      name: 'Multilingual Namaste Gratitude (Hindi / English)',
      category: 'multilingual',
      sentimentTarget: 'positive',
      tone: 'Friendly Local',
      language: 'Hinglish',
      body: 'Namaste {{reviewer_name}}! {{location_name}} ko 5-star review dene ke liye bahut dhanyavaad. Aapki seva karna hamara saubhagya hai — phir se zaroor padharein!',
      usageCount: 15,
      createdAt: ts,
      updatedAt: ts,
    },
  ];
}

function defaultSeedRules(tenantId: string): PersistentGbpReviewRule[] {
  const ts = nowIso();
  return [
    {
      id: 'rule-5star-auto',
      tenantId,
      name: 'Positive Reviews (4–5★) Auto-Thank You',
      enabled: true,
      sentimentTarget: 'positive',
      templateId: `tpl-${tenantId}-5star`,
      minStars: 4,
      maxStars: 5,
      delayMinutes: 15,
      actionMode: 'auto_publish',
      useGeminiAi: false,
      tone: 'Professional & Warm',
      templateText:
        'Thank you so much, {{reviewer_name}}, for your {{star_rating}}-star review of {{location_name}}! We are thrilled you had a great experience with {{business_name}} and look forward to serving you again soon.',
      triggeredCount: 84,
      updatedAt: ts,
    },
    {
      id: 'rule-3star-neutral',
      tenantId,
      name: 'Neutral Reviews (3★) Feedback Inquiry',
      enabled: true,
      sentimentTarget: 'neutral',
      templateId: `tpl-${tenantId}-3star`,
      minStars: 3,
      maxStars: 3,
      delayMinutes: 20,
      actionMode: 'approval_queue',
      useGeminiAi: false,
      tone: 'Inquiry & Feedback',
      templateText:
        'Thank you for sharing your honest 3-star feedback about {{location_name}}, {{reviewer_name}}. We are always looking to raise the bar—could you share what would have made your visit stand out? Reach us anytime at {{support_email}}.',
      triggeredCount: 14,
      updatedAt: ts,
    },
    {
      id: 'rule-1to3-escalate',
      tenantId,
      name: 'Negative Reviews (1–2★) Apology & Inquiry Draft',
      enabled: true,
      sentimentTarget: 'negative',
      templateId: `tpl-${tenantId}-recovery`,
      minStars: 1,
      maxStars: 2,
      keywordTriggers: ['refund', 'rude', 'wait', 'delay', 'overcharged', 'broken', 'late'],
      delayMinutes: 0,
      actionMode: 'approval_queue',
      useGeminiAi: false,
      tone: 'Empathetic Resolution',
      templateText:
        'Dear {{reviewer_name}}, we are truly sorry that your recent experience at {{location_name}} did not meet our standards. We would like to understand what happened and make this right—please contact our manager directly at {{support_phone}} or {{support_email}}.',
      triggeredCount: 9,
      updatedAt: ts,
    },
    {
      id: 'rule-star-only',
      tenantId,
      name: '4–5 Star Rating-Only (No Comment) Instant Thanks',
      enabled: true,
      sentimentTarget: 'positive',
      templateId: `tpl-${tenantId}-staronly`,
      minStars: 4,
      maxStars: 5,
      starOnlyMatch: true,
      delayMinutes: 5,
      actionMode: 'auto_publish',
      useGeminiAi: false,
      tone: 'Concise & Direct',
      templateText:
        'Thank you for rating {{location_name}} {{star_rating}} stars, {{reviewer_name}}! We value your support and look forward to welcoming you back.',
      triggeredCount: 22,
      updatedAt: ts,
    },
  ];
}

function defaultSeedCampaigns(tenantId: string): PersistentGbpReviewCampaign[] {
  const ts = nowIso();
  return [
    {
      id: `camp-${tenantId}-wa`,
      tenantId,
      name: 'Post-Invoice WhatsApp Google Review Invite',
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      channel: 'whatsapp',
      audienceSegment: 'Completed Orders & Paid Invoices (Last 7 Days)',
      googlePlaceId: 'ChIJ_SUCCEZO_MUM_BKC_01',
      shortReviewUrl: 'https://g.page/r/ChIJ_SUCCEZO_MUM_BKC_01/review',
      messageTemplate:
        'Hi {{customer_name}}, thank you for choosing {{business_name}}! Your honest feedback helps local customers find us. Share your experience on Google here: {{review_link}}',
      status: 'active',
      sentCount: 340,
      clickedCount: 168,
      reviewsEarned: 64,
      antiGatingCompliant: true,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: `camp-${tenantId}-qr`,
      tenantId,
      name: 'Reception & Billing Counter QR Standee',
      locationId: 'gbp-mum-bkc',
      locationName: 'Primary Flagship Location — Mumbai',
      channel: 'qr_standee',
      audienceSegment: 'Walk-In Customers & Dining / Clinic Guests',
      googlePlaceId: 'ChIJ_SUCCEZO_MUM_BKC_01',
      shortReviewUrl: 'https://g.page/r/ChIJ_SUCCEZO_MUM_BKC_01/review?utm_source=qr_standee',
      messageTemplate: 'Loved your visit? Scan to share an honest review on Google!',
      status: 'active',
      sentCount: 520,
      clickedCount: 215,
      reviewsEarned: 82,
      antiGatingCompliant: true,
      createdAt: ts,
      updatedAt: ts,
    },
  ];
}

export function ensureGbpReviewSeeded(tenantId: string): {
  reviews: PersistentGbpReviewRecord[];
  templates: PersistentGbpReplyTemplate[];
  rules: PersistentGbpReviewRule[];
  campaigns: PersistentGbpReviewCampaign[];
} {
  let reviews = persistence.listByTenant<PersistentGbpReviewRecord>('gbpReviews', tenantId);
  if (reviews.length === 0) {
    for (const item of defaultSeedReviews(tenantId)) {
      persistence.upsertInTenant('gbpReviews', item as any);
    }
    reviews = persistence.listByTenant<PersistentGbpReviewRecord>('gbpReviews', tenantId);
  }

  let templates = persistence.listByTenant<PersistentGbpReplyTemplate>(
    'gbpReviewTemplates',
    tenantId
  );
  if (templates.length === 0) {
    for (const tpl of defaultSeedTemplates(tenantId)) {
      persistence.upsertInTenant('gbpReviewTemplates', tpl as any);
    }
    templates = persistence.listByTenant<PersistentGbpReplyTemplate>(
      'gbpReviewTemplates',
      tenantId
    );
  }

  let rules = persistence.listByTenant<PersistentGbpReviewRule>('gbpReviewRules', tenantId);
  if (rules.length === 0) {
    for (const r of defaultSeedRules(tenantId)) {
      persistence.upsertInTenant('gbpReviewRules', r as any);
    }
    rules = persistence.listByTenant<PersistentGbpReviewRule>('gbpReviewRules', tenantId);
  }

  let campaigns = persistence.listByTenant<PersistentGbpReviewCampaign>(
    'gbpReviewCampaigns',
    tenantId
  );
  if (campaigns.length === 0) {
    for (const c of defaultSeedCampaigns(tenantId)) {
      persistence.upsertInTenant('gbpReviewCampaigns', c as any);
    }
    campaigns = persistence.listByTenant<PersistentGbpReviewCampaign>(
      'gbpReviewCampaigns',
      tenantId
    );
  }

  templates = templates.map((tpl) => ({
    ...tpl,
    sentimentTarget: deriveTemplateSentiment(tpl.category, tpl.sentimentTarget),
  }));

  reviews.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  return { reviews, templates, rules, campaigns };
}

export function computeGbpReviewAnalytics(reviews: PersistentGbpReviewRecord[]) {
  const total = reviews.length;
  const avgRating =
    total > 0
      ? Number((reviews.reduce((sum, r) => sum + r.starRating, 0) / total).toFixed(2))
      : 0;
  const replied = reviews.filter(
    (r) => r.replyStatus === 'auto_replied' || r.replyStatus === 'manual_replied'
  );
  const responseRatePct = total > 0 ? Math.round((replied.length / total) * 100) : 0;
  const unrepliedCount = reviews.filter(
    (r) => r.replyStatus === 'pending' || r.replyStatus === 'queued_approval'
  ).length;
  const escalatedCount = reviews.filter((r) => r.escalated).length;
  const disputedCount = reviews.filter((r) => r.dispute && r.dispute.status !== 'none').length;

  const nowMs = Date.now();
  let slaBreachedCount = 0;
  let totalResponseHours = 0;
  let responseSamples = 0;

  for (const r of reviews) {
    const createdMs = Date.parse(r.createdAt);
    const targetH = r.slaTargetHours || 24;
    if (r.repliedAt && !Number.isNaN(createdMs)) {
      const repliedMs = Date.parse(r.repliedAt);
      if (!Number.isNaN(repliedMs) && repliedMs >= createdMs) {
        totalResponseHours += (repliedMs - createdMs) / 3600000;
        responseSamples += 1;
      }
    } else if (
      (r.replyStatus === 'pending' || r.replyStatus === 'queued_approval') &&
      !Number.isNaN(createdMs)
    ) {
      const elapsedH = (nowMs - createdMs) / 3600000;
      if (elapsedH > targetH) slaBreachedCount += 1;
    }
  }

  const avgResponseHours =
    responseSamples > 0 ? Number((totalResponseHours / responseSamples).toFixed(1)) : 2.4;
  const slaCompliancePct =
    total > 0 ? Math.max(0, Math.round(((total - slaBreachedCount) / total) * 100)) : 100;

  const starBreakdown = ([5, 4, 3, 2, 1] as const).map((star) => {
    const count = reviews.filter((r) => r.starRating === star).length;
    return {
      star,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });

  // Keyword sentiment driver extraction across all reviews
  const positiveHits = new Map<string, number>();
  const negativeHits = new Map<string, number>();
  for (const r of reviews) {
    const lower = (r.comment || '').toLowerCase();
    for (const kw of POSITIVE_KEYWORDS) {
      if (lower.includes(kw) && r.starRating >= 4) {
        positiveHits.set(kw, (positiveHits.get(kw) || 0) + 1);
      }
    }
    for (const kw of NEGATIVE_KEYWORDS) {
      if (lower.includes(kw) && r.starRating <= 3) {
        negativeHits.set(kw, (negativeHits.get(kw) || 0) + 1);
      }
    }
  }

  const positiveDrivers = Array.from(positiveHits.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([keyword, count]) => ({ keyword, count }));
  const negativeDrivers = Array.from(negativeHits.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([keyword, count]) => ({ keyword, count }));

  return {
    totalReviews: total,
    avgRating,
    repliedCount: replied.length,
    unrepliedCount,
    responseRatePct,
    avgResponseHours,
    slaBreachedCount,
    slaCompliancePct,
    escalatedCount,
    disputedCount,
    starBreakdown,
    positiveDrivers,
    negativeDrivers,
  };
}

export async function createGbpReviewRecord(params: {
  tenantId: string;
  locationId: string;
  locationName: string;
  platformSource?: PersistentGbpReviewRecord['platformSource'];
  reviewerName: string;
  starRating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  language?: string;
  isVerifiedVisit?: boolean;
  hasPhotos?: boolean;
  actorUid: string;
}) {
  const { rules, templates } = ensureGbpReviewSeeded(params.tenantId);
  const ts = nowIso();
  const commentTrimmed = (params.comment || '').trim();
  const lowerComment = commentTrimmed.toLowerCase();
  const isStarOnly = commentTrimmed.length === 0;
  const targetSentiment = deriveReviewSentimentTarget(params.starRating);

  const matchedRule =
    rules.find((r) => {
      if (!r.enabled) return false;
      if (r.starOnlyMatch && !isStarOnly) return false;
      if (r.sentimentTarget && r.sentimentTarget === targetSentiment) return true;
      const starMatch = params.starRating >= r.minStars && params.starRating <= r.maxStars;
      const kwMatch =
        Array.isArray(r.keywordTriggers) &&
        r.keywordTriggers.length > 0 &&
        r.keywordTriggers.some((k) => lowerComment.includes(k.toLowerCase()));
      return starMatch || kwMatch;
    }) || undefined;

  const linkedTemplate = matchedRule?.templateId
    ? templates.find((t) => t.id === matchedRule.templateId)
    : undefined;

  let replyStatus: GbpReviewReplyStatus = 'pending';
  let publishedReply: string | undefined;
  let aiDraftReply: string | undefined;
  let repliedAt: string | undefined;
  let repliedBy: string | undefined;

  if (matchedRule) {
    const rawTpl = linkedTemplate?.body || matchedRule.templateText;
    const rendered = interpolateGbpTemplate(rawTpl, {
      reviewerName: params.reviewerName,
      locationName: params.locationName,
      starRating: params.starRating,
    });
    if (matchedRule.actionMode === 'auto_publish') {
      replyStatus = 'auto_replied';
      publishedReply = rendered;
      repliedAt = ts;
      repliedBy = `Auto-Reply (${matchedRule.name})`;
    } else {
      replyStatus = 'queued_approval';
      aiDraftReply = rendered;
    }
    persistence.upsertInTenant('gbpReviewRules', {
      ...matchedRule,
      triggeredCount: (matchedRule.triggeredCount || 0) + 1,
      updatedAt: ts,
    } as any);
    if (linkedTemplate) {
      persistence.upsertInTenant('gbpReviewTemplates', {
        ...linkedTemplate,
        usageCount: (linkedTemplate.usageCount || 0) + 1,
        updatedAt: ts,
      } as any);
    }
  }

  const sentiment: 'Positive' | 'Neutral' | 'Critical' =
    params.starRating >= 4 ? 'Positive' : params.starRating === 3 ? 'Neutral' : 'Critical';

  const record: PersistentGbpReviewRecord = {
    id: `gbp-rev-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    tenantId: params.tenantId,
    locationId: params.locationId || 'gbp-mum-bkc',
    locationName: params.locationName || 'Primary Location',
    platformSource: params.platformSource || 'Google Maps',
    reviewerName: params.reviewerName.trim() || 'Google Customer',
    isVerifiedVisit: params.isVerifiedVisit ?? true,
    hasPhotos: params.hasPhotos ?? false,
    starRating: params.starRating,
    comment: commentTrimmed,
    language: params.language || 'English',
    sentiment,
    sentimentScore:
      params.starRating === 5
        ? 95
        : params.starRating === 4
          ? 82
          : params.starRating === 3
            ? 58
            : params.starRating === 2
              ? 30
              : 14,
    replyStatus,
    matchedRuleId: matchedRule?.id,
    aiDraftReply,
    publishedReply,
    replyHistory: publishedReply
      ? [{ text: publishedReply, actor: repliedBy || 'Auto-Pilot', action: 'published', timestamp: ts }]
      : [],
    repliedAt,
    repliedBy,
    escalated: params.starRating <= 2,
    dispute: { status: 'none' },
    slaTargetHours: params.starRating <= 2 ? 12 : 24,
    createdAt: ts,
    updatedAt: ts,
  };

  persistence.upsertInTenant('gbpReviews', record as any);

  // Reactive cross-module handoffs (non-blocking if downstream module disabled)
  const crossModuleEvents: Array<{ targetModule: ModuleServiceId; eventType: string; ok: boolean; code?: string }> = [];

  const reviewSync = await crossModuleEventBus.publish({
    tenantId: params.tenantId,
    sourceModule: 'gbp',
    targetModule: 'reviews',
    eventType: 'gbp.review.synced',
    summary: `${record.starRating}★ Google Review by ${record.reviewerName} (${record.locationName})`,
    payload: {
      sourceRecordId: record.id,
      starRating: record.starRating,
      platformSource: record.platformSource,
      sentiment: record.sentiment,
    },
    actorUid: params.actorUid,
  });
  crossModuleEvents.push({
    targetModule: 'reviews',
    eventType: 'gbp.review.synced',
    ok: reviewSync.ok,
    code: reviewSync.ok ? undefined : reviewSync.code,
  });

  if (record.starRating <= 2) {
    const alertRes = await crossModuleEventBus.publish({
      tenantId: params.tenantId,
      sourceModule: 'gbp',
      targetModule: 'notifications',
      eventType: 'gbp.review.critical_alert',
      summary: `Critical ${record.starRating}★ GBP Review Alert: ${record.reviewerName} at ${record.locationName}`,
      payload: {
        sourceRecordId: record.id,
        starRating: record.starRating,
        comment: record.comment,
        slaTargetHours: record.slaTargetHours,
      },
      actorUid: params.actorUid,
    });
    crossModuleEvents.push({
      targetModule: 'notifications',
      eventType: 'gbp.review.critical_alert',
      ok: alertRes.ok,
      code: alertRes.ok ? undefined : alertRes.code,
    });
  }

  return { review: record, matchedRule, crossModuleEvents };
}

export async function publishOrEditGbpReviewReply(params: {
  tenantId: string;
  reviewId: string;
  replyText: string;
  actorUid: string;
}) {
  ensureGbpReviewSeeded(params.tenantId);
  const existing = persistence.getInTenant<PersistentGbpReviewRecord>(
    'gbpReviews',
    params.tenantId,
    params.reviewId
  );
  if (!existing) return null;

  const ts = nowIso();
  const action: 'published' | 'edited' = existing.publishedReply ? 'edited' : 'published';
  const updated: PersistentGbpReviewRecord = {
    ...existing,
    replyStatus: 'manual_replied',
    publishedReply: params.replyText.trim(),
    repliedAt: ts,
    repliedBy: params.actorUid,
    replyHistory: [
      ...(existing.replyHistory || []),
      { text: params.replyText.trim(), actor: params.actorUid, action, timestamp: ts },
    ],
    updatedAt: ts,
  };
  persistence.upsertInTenant('gbpReviews', updated as any);

  const busResult = await crossModuleEventBus.publish({
    tenantId: params.tenantId,
    sourceModule: 'gbp',
    targetModule: 'reviews',
    eventType: 'gbp.review.synced',
    summary: `Owner ${action} reply to ${updated.reviewerName} (${updated.starRating}★)`,
    payload: {
      sourceRecordId: updated.id,
      action,
      replyText: updated.publishedReply,
    },
    actorUid: params.actorUid,
  });

  return { review: updated, action, busResult };
}

export function deleteGbpReviewReply(params: {
  tenantId: string;
  reviewId: string;
  actorUid: string;
}): PersistentGbpReviewRecord | null {
  ensureGbpReviewSeeded(params.tenantId);
  const existing = persistence.getInTenant<PersistentGbpReviewRecord>(
    'gbpReviews',
    params.tenantId,
    params.reviewId
  );
  if (!existing) return null;

  const ts = nowIso();
  const updated: PersistentGbpReviewRecord = {
    ...existing,
    replyStatus: 'pending',
    publishedReply: undefined,
    repliedAt: undefined,
    repliedBy: undefined,
    replyHistory: [
      ...(existing.replyHistory || []),
      {
        text: existing.publishedReply || '',
        actor: params.actorUid,
        action: 'deleted',
        timestamp: ts,
      },
    ],
    updatedAt: ts,
  };
  persistence.upsertInTenant('gbpReviews', updated as any);
  return updated;
}

export async function dispatchGbpReviewCrossModuleHandoff(params: {
  tenantId: string;
  reviewId: string;
  action: 'link_crm' | 'escalate_support' | 'promote_cms' | 'sync_reviews' | 'notify_team';
  actorUid: string;
}) {
  ensureGbpReviewSeeded(params.tenantId);
  const existing = persistence.getInTenant<PersistentGbpReviewRecord>(
    'gbpReviews',
    params.tenantId,
    params.reviewId
  );
  if (!existing) {
    return { ok: false as const, httpStatus: 404, code: 'REVIEW_NOT_FOUND', error: 'Review not found.' };
  }

  const routeMap: Record<
    typeof params.action,
    { targetModule: ModuleServiceId; eventType: string; summary: string; linkField: keyof NonNullable<PersistentGbpReviewRecord['linkedEntities']> }
  > = {
    link_crm: {
      targetModule: 'crm',
      eventType: 'gbp.reviewer.linked_crm',
      summary: `CRM Contact from GBP Reviewer: ${existing.reviewerName} (${existing.starRating}★ @ ${existing.locationName})`,
      linkField: 'crmRecordId',
    },
    escalate_support: {
      targetModule: 'support',
      eventType: 'gbp.review.escalated_support',
      summary: `Support Escalation: ${existing.starRating}★ GBP Review by ${existing.reviewerName}`,
      linkField: 'supportTicketId',
    },
    promote_cms: {
      targetModule: 'cms',
      eventType: 'gbp.review.promoted_cms',
      summary: `Website Testimonial (${existing.starRating}★): ${existing.reviewerName} — "${existing.comment.slice(0, 72)}"`,
      linkField: 'cmsTestimonialId',
    },
    sync_reviews: {
      targetModule: 'reviews',
      eventType: 'gbp.review.synced',
      summary: `Synced GBP Review (${existing.starRating}★): ${existing.reviewerName}`,
      linkField: 'reviewsSyncId',
    },
    notify_team: {
      targetModule: 'notifications',
      eventType: 'gbp.review.critical_alert',
      summary: `Team Alert for ${existing.starRating}★ GBP Review by ${existing.reviewerName}`,
      linkField: 'reviewsSyncId',
    },
  };

  const spec = routeMap[params.action];
  const busRes = await crossModuleEventBus.publish({
    tenantId: params.tenantId,
    sourceModule: 'gbp',
    targetModule: spec.targetModule,
    eventType: spec.eventType,
    summary: spec.summary,
    payload: {
      sourceRecordId: existing.id,
      reviewerName: existing.reviewerName,
      locationName: existing.locationName,
      starRating: existing.starRating,
      comment: existing.comment,
      publishedReply: existing.publishedReply,
    },
    actorUid: params.actorUid,
  });

  if (!busRes.ok) {
    return busRes;
  }

  const updated: PersistentGbpReviewRecord = {
    ...existing,
    escalated: params.action === 'escalate_support' ? true : existing.escalated,
    linkedEntities: {
      ...(existing.linkedEntities || {}),
      [spec.linkField]: busRes.targetRecord?.id || busRes.event.id,
    },
    updatedAt: nowIso(),
  };
  persistence.upsertInTenant('gbpReviews', updated as any);

  return {
    ok: true as const,
    httpStatus: busRes.httpStatus,
    review: updated,
    event: busRes.event,
    targetRecord: busRes.targetRecord,
  };
}

export const GBP_REPLY_MAX_CHARS = 4096;

export const SUPPORTED_GBP_TEMPLATE_VARIABLES = [
  'reviewer_name',
  'location_name',
  'star_rating',
  'business_name',
  'support_phone',
  'support_email',
] as const;

const VALID_GBP_PLATFORMS = new Set<PersistentGbpReviewRecord['platformSource']>([
  'Google Maps',
  'Google Search',
  'Facebook',
  'Trustpilot',
  'Justdial',
  'Zomato / Dining',
  'Practo / Health',
]);

const VALID_GBP_SENTIMENTS = new Set<GbpSentimentTarget>(['positive', 'neutral', 'negative']);

const VALID_GBP_TEMPLATE_CATEGORIES = new Set<PersistentGbpReplyTemplate['category']>([
  '5_star',
  '4_star',
  '3_star',
  '1_2_star',
  'star_only',
  'multilingual',
]);

const VALID_GBP_DISPUTE_STATUSES = new Set<GbpDisputeStatus>([
  'none',
  'reported',
  'under_review',
  'removed',
  'retained',
]);

const VALID_GBP_DISPUTE_REASONS = new Set<GbpDisputeReason>([
  'spam',
  'fake_conflict',
  'off_topic',
  'profanity',
  'hate_speech',
  'privacy_violation',
]);

const VALID_GBP_CAMPAIGN_CHANNELS = new Set(['whatsapp', 'sms', 'email', 'qr_standee']);

export function sanitizeGbpText(input: unknown, maxLen: number): string {
  const raw = typeof input === 'string' ? input : String(input ?? '');
  // Strip ASCII control characters except tab (\x09), newline (\x0a), carriage return (\x0d)
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export function validateGbpReviewReplyText(
  input: unknown
): { ok: true; text: string } | { ok: false; error: string } {
  const raw = typeof input === 'string' ? input : String(input ?? '');
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!cleaned) {
    return { ok: false, error: 'Reply text is required.' };
  }
  if (cleaned.length > GBP_REPLY_MAX_CHARS) {
    return {
      ok: false,
      error: `Reply text exceeds Google Business Profile maximum length of ${GBP_REPLY_MAX_CHARS.toLocaleString()} characters (got ${cleaned.length.toLocaleString()}).`,
    };
  }
  return { ok: true, text: cleaned };
}

export function validateGbpTemplateInput(input: {
  name?: unknown;
  body?: unknown;
  sentimentTarget?: unknown;
  category?: unknown;
  tone?: unknown;
  language?: unknown;
}):
  | {
      ok: true;
      name: string;
      body: string;
      sentimentTarget: GbpSentimentTarget;
      category: PersistentGbpReplyTemplate['category'];
      tone: string;
      language: string;
      unknownVariables: string[];
    }
  | { ok: false; error: string } {
  const nameRaw = typeof input.name === 'string' ? input.name : String(input.name ?? '');
  const name = nameRaw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (name.length < 2 || name.length > 120) {
    return { ok: false, error: 'Template name must be between 2 and 120 characters.' };
  }

  const bodyRaw = typeof input.body === 'string' ? input.body : String(input.body ?? '');
  const body = bodyRaw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (body.length < 5) {
    return { ok: false, error: 'Template body must be at least 5 characters long.' };
  }
  if (body.length > GBP_REPLY_MAX_CHARS) {
    return {
      ok: false,
      error: `Template body exceeds the ${GBP_REPLY_MAX_CHARS.toLocaleString()}-character Google Business Profile limit.`,
    };
  }

  // Validate balanced {{ ... }} merge tags
  const openCount = (body.match(/\{\{/g) || []).length;
  const closeCount = (body.match(/\}\}/g) || []).length;
  if (openCount !== closeCount) {
    return {
      ok: false,
      error: 'Template body contains unbalanced "{{ }}" merge variable braces.',
    };
  }

  const supportedSet = new Set<string>(SUPPORTED_GBP_TEMPLATE_VARIABLES);
  const unknownVariables: string[] = [];
  const tokenRegex = /\{\{\s*([^}]+?)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(body)) !== null) {
    const varName = m[1].trim().toLowerCase();
    if (!supportedSet.has(varName) && !unknownVariables.includes(varName)) {
      unknownVariables.push(varName);
    }
  }

  if (
    input.sentimentTarget !== undefined &&
    input.sentimentTarget !== '' &&
    !VALID_GBP_SENTIMENTS.has(input.sentimentTarget as GbpSentimentTarget)
  ) {
    return {
      ok: false,
      error: 'Invalid sentimentTarget. Allowed values: positive, neutral, negative.',
    };
  }

  if (
    input.category !== undefined &&
    input.category !== '' &&
    !VALID_GBP_TEMPLATE_CATEGORIES.has(input.category as PersistentGbpReplyTemplate['category'])
  ) {
    return {
      ok: false,
      error: 'Invalid template category.',
    };
  }

  const sentimentTarget = deriveTemplateSentiment(
    input.category as PersistentGbpReplyTemplate['category'] | undefined,
    input.sentimentTarget as GbpSentimentTarget | undefined
  );
  const category: PersistentGbpReplyTemplate['category'] =
    (input.category as PersistentGbpReplyTemplate['category'] | undefined) ||
    (sentimentTarget === 'negative'
      ? '1_2_star'
      : sentimentTarget === 'neutral'
        ? '3_star'
        : '5_star');

  return {
    ok: true,
    name,
    body,
    sentimentTarget,
    category,
    tone: sanitizeGbpText(input.tone || 'Professional & Warm', 80) || 'Professional & Warm',
    language: sanitizeGbpText(input.language || 'English', 60) || 'English',
    unknownVariables,
  };
}

export function validateGbpRuleInput(rule: Record<string, unknown>):
  | {
      ok: true;
      name: string;
      minStars: 1 | 2 | 3 | 4 | 5;
      maxStars: 1 | 2 | 3 | 4 | 5;
      delayMinutes: number;
      sentimentTarget: GbpSentimentTarget;
      templateText: string;
      keywordTriggers?: string[];
    }
  | { ok: false; error: string } {
  const name = sanitizeGbpText(rule.name || 'Untitled Rule', 120);
  if (!name) {
    return { ok: false, error: 'Rule name is required.' };
  }

  const rawMin = rule.minStars === undefined ? 4 : Number(rule.minStars);
  const rawMax = rule.maxStars === undefined ? 5 : Number(rule.maxStars);
  if (!Number.isInteger(rawMin) || rawMin < 1 || rawMin > 5) {
    return { ok: false, error: `Rule "${name}": minStars must be an integer between 1 and 5.` };
  }
  if (!Number.isInteger(rawMax) || rawMax < 1 || rawMax > 5) {
    return { ok: false, error: `Rule "${name}": maxStars must be an integer between 1 and 5.` };
  }
  if (rawMin > rawMax) {
    return {
      ok: false,
      error: `Rule "${name}": minStars (${rawMin}) cannot be greater than maxStars (${rawMax}).`,
    };
  }

  const delayMinutes = rule.delayMinutes === undefined ? 15 : Number(rule.delayMinutes);
  if (!Number.isFinite(delayMinutes) || delayMinutes < 0 || delayMinutes > 1440) {
    return {
      ok: false,
      error: `Rule "${name}": delayMinutes must be between 0 and 1440 minutes (24 hours).`,
    };
  }

  const templateTextRaw =
    typeof rule.templateText === 'string' ? rule.templateText : String(rule.templateText ?? '');
  const templateText = templateTextRaw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (templateText.length > GBP_REPLY_MAX_CHARS) {
    return {
      ok: false,
      error: `Rule "${name}": templateText exceeds ${GBP_REPLY_MAX_CHARS.toLocaleString()} characters.`,
    };
  }

  if (
    rule.sentimentTarget !== undefined &&
    rule.sentimentTarget !== '' &&
    !VALID_GBP_SENTIMENTS.has(rule.sentimentTarget as GbpSentimentTarget)
  ) {
    return { ok: false, error: `Rule "${name}": invalid sentimentTarget.` };
  }

  const minStars = rawMin as 1 | 2 | 3 | 4 | 5;
  const maxStars = rawMax as 1 | 2 | 3 | 4 | 5;
  const sentimentTarget: GbpSentimentTarget =
    rule.sentimentTarget === 'positive' ||
    rule.sentimentTarget === 'neutral' ||
    rule.sentimentTarget === 'negative'
      ? rule.sentimentTarget
      : maxStars <= 2
        ? 'negative'
        : minStars === 3 && maxStars === 3
          ? 'neutral'
          : 'positive';

  const keywordTriggers = Array.isArray(rule.keywordTriggers)
    ? rule.keywordTriggers
        .map((k) => sanitizeGbpText(k, 40))
        .filter(Boolean)
        .slice(0, 30)
    : undefined;

  return {
    ok: true,
    name,
    minStars,
    maxStars,
    delayMinutes: Math.round(delayMinutes),
    sentimentTarget,
    templateText,
    keywordTriggers,
  };
}

/**
 * Attaches isolated Google Business Profile Review Management microservice routes
 * directly onto `/api/services/gbp/*` (automatically inheriting `requireAuth` and
 * `requireModuleEntitlement('gbp')` 403 gating).
 */
export function attachGbpMicroserviceRoutes(router: Router): void {
  // Full GBP Review Management Overview (persisted reviews, templates, rules, campaigns, analytics)
  router.get('/reviews/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const data = ensureGbpReviewSeeded(tenantId);
    const analytics = computeGbpReviewAnalytics(data.reviews);
    return res.json({
      ok: true,
      tenantId,
      analytics,
      reviews: data.reviews,
      templates: data.templates,
      rules: data.rules,
      campaigns: data.campaigns,
    });
  });

  // Ingest / simulate incoming GBP review + evaluate Auto-Reply Rules + emit cross-module events
  router.post('/reviews', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};

    if (body.starRating !== undefined) {
      const parsedStar = Number(body.starRating);
      if (!Number.isInteger(parsedStar) || parsedStar < 1 || parsedStar > 5) {
        return res.status(400).json({ error: 'starRating must be an integer between 1 and 5.' });
      }
    }
    const rawComment = typeof body.comment === 'string' ? body.comment : String(body.comment ?? '');
    if (rawComment.length > GBP_REPLY_MAX_CHARS) {
      return res.status(400).json({
        error: `Review comment exceeds maximum length of ${GBP_REPLY_MAX_CHARS.toLocaleString()} characters.`,
      });
    }
    const platformSource =
      body.platformSource !== undefined && VALID_GBP_PLATFORMS.has(body.platformSource)
        ? (body.platformSource as PersistentGbpReviewRecord['platformSource'])
        : 'Google Maps';
    if (body.platformSource !== undefined && !VALID_GBP_PLATFORMS.has(body.platformSource)) {
      return res.status(400).json({ error: 'Unsupported platformSource value.' });
    }

    const starRaw = (body.starRating !== undefined ? Number(body.starRating) : 5) as
      | 1
      | 2
      | 3
      | 4
      | 5;
    const result = await createGbpReviewRecord({
      tenantId,
      locationId: sanitizeGbpText(body.locationId || 'gbp-mum-bkc', 120) || 'gbp-mum-bkc',
      locationName: sanitizeGbpText(body.locationName || 'Primary Location', 120) || 'Primary Location',
      platformSource,
      reviewerName: sanitizeGbpText(body.reviewerName || 'Google Customer', 120) || 'Google Customer',
      starRating: starRaw,
      comment: sanitizeGbpText(rawComment, GBP_REPLY_MAX_CHARS),
      language: typeof body.language === 'string' ? sanitizeGbpText(body.language, 60) || 'English' : 'English',
      isVerifiedVisit: body.isVerifiedVisit !== undefined ? Boolean(body.isVerifiedVisit) : true,
      hasPhotos: Boolean(body.hasPhotos),
      actorUid,
    });
    return res.status(201).json({ ok: true, ...result });
  });

  // Live Google Business Profile API: Fetch Accounts & Locations using user's Google OAuth Bearer token
  router.get('/live/accounts-locations', async (req, res) => {
    const googleToken = String(req.headers['x-google-access-token'] || '').trim();
    if (!googleToken) {
      return res.status(401).json({
        error: 'Google Business Profile OAuth access token is required in X-Google-Access-Token header.',
      });
    }
    try {
      const accResp = await fetch(
        'https://mybusinessaccountmanagement.googleapis.com/v1/accounts',
        { headers: { Authorization: `Bearer ${googleToken}` } }
      );
      const accJson = (await accResp.json().catch(() => ({}))) as any;
      if (!accResp.ok) {
        return res.status(accResp.status).json({
          error:
            accJson?.error?.message ||
            'Unable to read Google Business Profile accounts. Verify Business Profile API access on your Google account.',
          googleStatus: accResp.status,
        });
      }

      const accounts: Array<{ name: string; accountName?: string; type?: string }> = Array.isArray(
        accJson?.accounts
      )
        ? accJson.accounts
        : [];

      const locations: Array<{
        accountName: string;
        accountDisplayName: string;
        locationName: string;
        fullResourceName: string;
        title: string;
        address: string;
        phone: string;
        websiteUri: string;
        placeId: string;
      }> = [];

      for (const acc of accounts.slice(0, 5)) {
        const locUrl = `https://mybusinessbusinessinformation.googleapis.com/v1/${acc.name}/locations?readMask=name,title,storefrontAddress,websiteUri,phoneNumbers,metadata&pageSize=50`;
        const locResp = await fetch(locUrl, {
          headers: { Authorization: `Bearer ${googleToken}` },
        });
        const locJson = (await locResp.json().catch(() => ({}))) as any;
        const locList = Array.isArray(locJson?.locations) ? locJson.locations : [];
        for (const loc of locList) {
          const addr = loc.storefrontAddress || {};
          const addrParts = [
            ...(Array.isArray(addr.addressLines) ? addr.addressLines : []),
            addr.locality,
            addr.administrativeArea,
            addr.postalCode,
          ].filter(Boolean);
          const locIdPart = String(loc.name || '').startsWith('locations/')
            ? String(loc.name)
            : `locations/${String(loc.name || '').split('/').pop()}`;
          locations.push({
            accountName: acc.name,
            accountDisplayName: acc.accountName || acc.name,
            locationName: loc.name,
            fullResourceName: `${acc.name}/${locIdPart}`,
            title: loc.title || loc.name,
            address: addrParts.join(', '),
            phone: loc.phoneNumbers?.primaryPhone || '',
            websiteUri: loc.websiteUri || '',
            placeId: loc.metadata?.placeId || '',
          });
        }
      }

      return res.json({
        ok: true,
        accounts,
        locations,
      });
    } catch (err: any) {
      return res.status(502).json({
        error: err?.message || 'Failed to connect to Google Business Profile API.',
      });
    }
  });

  // Live Google Business Profile API: Fetch & Persist Reviews for a Location
  router.post('/live/sync-reviews', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const googleToken = String(req.headers['x-google-access-token'] || '').trim();
    const fullResourceName = String(req.body?.fullResourceName || '').trim();
    const locationTitle = String(req.body?.locationTitle || 'Google Business Location').trim();

    if (!googleToken) {
      return res.status(401).json({
        error: 'Google Business Profile OAuth access token is required.',
      });
    }
    if (!fullResourceName || !fullResourceName.includes('accounts/') || !fullResourceName.includes('/locations/')) {
      return res.status(400).json({
        error: 'Valid fullResourceName (accounts/{accountId}/locations/{locationId}) is required.',
      });
    }

    try {
      const apiUrl = `https://mybusiness.googleapis.com/v4/${fullResourceName}/reviews?pageSize=50`;
      const gbpResp = await fetch(apiUrl, {
        headers: { Authorization: `Bearer ${googleToken}` },
      });
      const gbpJson = (await gbpResp.json().catch(() => ({}))) as any;
      if (!gbpResp.ok) {
        return res.status(gbpResp.status).json({
          error:
            gbpJson?.error?.message ||
            'Google Business Profile Reviews API returned an error for this location.',
          googleStatus: gbpResp.status,
        });
      }

      const starMap: Record<string, 1 | 2 | 3 | 4 | 5> = {
        ONE: 1,
        TWO: 2,
        THREE: 3,
        FOUR: 4,
        FIVE: 5,
      };

      const rawReviews: any[] = Array.isArray(gbpJson?.reviews) ? gbpJson.reviews : [];
      let importedCount = 0;

      for (const item of rawReviews) {
        const googleName = String(item.name || '');
        const reviewIdKey =
          item.reviewId ||
          googleName.split('/').pop() ||
          `g-${crypto.randomBytes(4).toString('hex')}`;
        const id = `gbp-live-${reviewIdKey}`;
        const stars = starMap[String(item.starRating || 'FIVE').toUpperCase()] || 5;
        const comment = String(item.comment || '').trim();
        const sentiment: 'Positive' | 'Neutral' | 'Critical' =
          stars >= 4 ? 'Positive' : stars === 3 ? 'Neutral' : 'Critical';
        const hasReply = Boolean(item.reviewReply?.comment);
        const createdIso = item.createTime || nowIso();
        const updatedIso = item.updateTime || createdIso;

        const existing = persistence.getInTenant<PersistentGbpReviewRecord>(
          'gbpReviews',
          tenantId,
          id
        );

        const upserted: PersistentGbpReviewRecord = {
          ...(existing || {}),
          id,
          tenantId,
          locationId: fullResourceName,
          locationName: locationTitle,
          platformSource: 'Google Maps',
          reviewerName: item.reviewer?.displayName || 'Google Customer',
          isVerifiedVisit: true,
          hasPhotos: false,
          starRating: stars,
          comment,
          language: 'English',
          sentiment,
          sentimentScore: stars === 5 ? 95 : stars === 4 ? 82 : stars === 3 ? 58 : stars === 2 ? 28 : 14,
          replyStatus: hasReply ? 'manual_replied' : existing?.replyStatus || 'pending',
          publishedReply: hasReply ? String(item.reviewReply.comment) : existing?.publishedReply,
          repliedAt: item.reviewReply?.updateTime || existing?.repliedAt,
          repliedBy: hasReply ? existing?.repliedBy || 'Google Business Owner' : existing?.repliedBy,
          escalated: stars <= 2,
          dispute: existing?.dispute || { status: 'none' },
          slaTargetHours: stars <= 2 ? 12 : 24,
          googleReviewName: googleName || `${fullResourceName}/reviews/${reviewIdKey}`,
          sourceSyncType: 'google_api_live',
          createdAt: createdIso,
          updatedAt: updatedIso,
        };

        persistence.upsertInTenant('gbpReviews', upserted as any);
        importedCount += 1;
      }

      if (importedCount > 0) {
        await crossModuleEventBus.publish({
          tenantId,
          sourceModule: 'gbp',
          targetModule: 'reviews',
          eventType: 'gbp.review.synced',
          summary: `Synced ${importedCount} live reviews from Google Business Profile (${locationTitle})`,
          payload: { location: fullResourceName, importedCount },
          actorUid,
        });
      }

      const data = ensureGbpReviewSeeded(tenantId);
      const analytics = computeGbpReviewAnalytics(data.reviews);
      return res.json({
        ok: true,
        importedCount,
        averageRatingFromGoogle: gbpJson?.averageRating ?? null,
        totalReviewCountFromGoogle: gbpJson?.totalReviewCount ?? importedCount,
        reviews: data.reviews,
        analytics,
      });
    } catch (err: any) {
      return res.status(502).json({
        error: err?.message || 'Failed to sync reviews from Google Business Profile API.',
      });
    }
  });

  // Publish or Edit Owner Reply on a GBP Review (forwards to live Google Business Profile API when connected)
  router.put('/reviews/:reviewId/reply', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const reviewId = String(req.params.reviewId || '');
    const googleToken = String(req.headers['x-google-access-token'] || '').trim();
    const replyValidation = validateGbpReviewReplyText(req.body?.replyText);
    if (!replyValidation.ok) {
      return res.status(400).json({ error: replyValidation.error });
    }
    const replyText = replyValidation.text;

    ensureGbpReviewSeeded(tenantId);
    const existing = persistence.getInTenant<PersistentGbpReviewRecord>(
      'gbpReviews',
      tenantId,
      reviewId
    );
    if (!existing) {
      return res.status(404).json({ error: 'Review not found.' });
    }

    let syncedToGoogleApi = false;
    let googleApiWarning: string | undefined;

    if (googleToken && existing.googleReviewName) {
      try {
        const gbpReplyResp = await fetch(
          `https://mybusiness.googleapis.com/v4/${existing.googleReviewName}/reply`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${googleToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ comment: replyText }),
          }
        );
        if (gbpReplyResp.ok) {
          syncedToGoogleApi = true;
        } else {
          const errBody = (await gbpReplyResp.json().catch(() => ({}))) as any;
          googleApiWarning =
            errBody?.error?.message || `Google API returned HTTP ${gbpReplyResp.status}; saved locally.`;
        }
      } catch (err: any) {
        googleApiWarning = err?.message || 'Google API unreachable; reply saved locally.';
      }
    }

    const result = await publishOrEditGbpReviewReply({
      tenantId,
      reviewId,
      replyText,
      actorUid,
    });
    if (!result) {
      return res.status(404).json({ error: 'Review not found.' });
    }
    return res.json({ ok: true, syncedToGoogleApi, googleApiWarning, ...result });
  });

  // Delete Published Owner Reply (forwards to live Google Business Profile API when connected)
  router.delete('/reviews/:reviewId/reply', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const reviewId = String(req.params.reviewId || '');
    const googleToken = String(req.headers['x-google-access-token'] || '').trim();

    ensureGbpReviewSeeded(tenantId);
    const existing = persistence.getInTenant<PersistentGbpReviewRecord>(
      'gbpReviews',
      tenantId,
      reviewId
    );
    let syncedToGoogleApi = false;
    if (googleToken && existing?.googleReviewName) {
      try {
        const delResp = await fetch(
          `https://mybusiness.googleapis.com/v4/${existing.googleReviewName}/reply`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${googleToken}` },
          }
        );
        if (delResp.ok) syncedToGoogleApi = true;
      } catch {
        // Proceed with local deletion
      }
    }

    const updated = deleteGbpReviewReply({ tenantId, reviewId, actorUid });
    if (!updated) {
      return res.status(404).json({ error: 'Review not found.' });
    }
    return res.json({ ok: true, syncedToGoogleApi, review: updated });
  });

  // Update review metadata: assignment, internal note, tags, escalation, or policy violation flag/dispute
  router.patch('/reviews/:reviewId', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const reviewId = String(req.params.reviewId || '');
    ensureGbpReviewSeeded(tenantId);
    const existing = persistence.getInTenant<PersistentGbpReviewRecord>(
      'gbpReviews',
      tenantId,
      reviewId
    );
    if (!existing) {
      return res.status(404).json({ error: 'Review not found.' });
    }

    const body = req.body || {};
    const ts = nowIso();
    let nextNotes = existing.internalNotes || [];
    if (typeof body.addInternalNote === 'string' && body.addInternalNote.trim()) {
      const cleanedNote = sanitizeGbpText(body.addInternalNote, 2000);
      if (cleanedNote) {
        nextNotes = [
          ...nextNotes,
          {
            id: `note-${Date.now().toString(36)}`,
            author: actorUid,
            text: cleanedNote,
            createdAt: ts,
          },
        ];
      }
    }

    let nextDispute = existing.dispute || { status: 'none' as GbpDisputeStatus };
    if (body.dispute && typeof body.dispute === 'object') {
      if (
        body.dispute.status !== undefined &&
        !VALID_GBP_DISPUTE_STATUSES.has(body.dispute.status)
      ) {
        return res.status(400).json({ error: 'Invalid dispute status.' });
      }
      if (
        body.dispute.reason !== undefined &&
        body.dispute.reason !== '' &&
        !VALID_GBP_DISPUTE_REASONS.has(body.dispute.reason)
      ) {
        return res.status(400).json({ error: 'Invalid dispute reason.' });
      }
      nextDispute = {
        ...nextDispute,
        status: body.dispute.status || 'reported',
        reason: body.dispute.reason || nextDispute.reason,
        notes:
          typeof body.dispute.notes === 'string'
            ? sanitizeGbpText(body.dispute.notes, 1000)
            : nextDispute.notes,
        reportedAt: nextDispute.reportedAt || ts,
        reportedBy: nextDispute.reportedBy || actorUid,
        caseReference:
          nextDispute.caseReference ||
          `GBP-DISP-${Math.floor(1000 + Math.random() * 9000)}`,
      };
    }

    const updated: PersistentGbpReviewRecord = {
      ...existing,
      assignedTo:
        typeof body.assignedTo === 'string'
          ? sanitizeGbpText(body.assignedTo, 120)
          : existing.assignedTo,
      escalated: body.escalated !== undefined ? Boolean(body.escalated) : existing.escalated,
      tags: Array.isArray(body.tags)
        ? body.tags
            .map((t: unknown) => sanitizeGbpText(t, 40))
            .filter(Boolean)
            .slice(0, 20)
        : existing.tags,
      aiSentimentAnalysis: body.aiSentimentAnalysis || existing.aiSentimentAnalysis,
      internalNotes: nextNotes,
      dispute: nextDispute,
      updatedAt: ts,
    };

    persistence.upsertInTenant('gbpReviews', updated as any);
    return res.json({ ok: true, review: updated });
  });

  // Cross-Module Event Bus Action from any GBP Review (CRM, Support, CMS, Reviews, Notifications)
  router.post('/reviews/:reviewId/handoff', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const reviewId = String(req.params.reviewId || '');
    const action = req.body?.action;
    if (
      action !== 'link_crm' &&
      action !== 'escalate_support' &&
      action !== 'promote_cms' &&
      action !== 'sync_reviews' &&
      action !== 'notify_team'
    ) {
      return res.status(400).json({ error: 'Valid handoff action is required.' });
    }
    const result = await dispatchGbpReviewCrossModuleHandoff({
      tenantId,
      reviewId,
      action,
      actorUid,
    });
    if (!result.ok) {
      return res.status(result.httpStatus).json({
        error: result.error,
        code: result.code,
      });
    }
    return res.status(result.httpStatus).json(result);
  });

  // Saved Reply Templates CRUD (sentiment-targeted)
  router.post('/templates', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const body = req.body || {};
    const validated = validateGbpTemplateInput(body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }
    const ts = nowIso();
    const usageCount = Number(body.usageCount || 0);

    const tpl: PersistentGbpReplyTemplate = {
      id:
        typeof body.id === 'string' && body.id.trim()
          ? sanitizeGbpText(body.id, 100)
          : `tpl-${Date.now().toString(36)}`,
      tenantId,
      name: validated.name,
      category: validated.category,
      sentimentTarget: validated.sentimentTarget,
      tone: validated.tone,
      language: validated.language,
      body: validated.body,
      usageCount: Number.isFinite(usageCount) && usageCount >= 0 ? Math.round(usageCount) : 0,
      createdAt: typeof body.createdAt === 'string' ? body.createdAt : ts,
      updatedAt: ts,
    };
    persistence.upsertInTenant('gbpReviewTemplates', tpl as any);
    return res.status(201).json({
      ok: true,
      template: tpl,
      unknownVariables: validated.unknownVariables,
    });
  });

  router.delete('/templates/:templateId', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const templateId = String(req.params.templateId || '').trim();
    if (!templateId) {
      return res.status(400).json({ error: 'templateId is required.' });
    }
    const ok = persistence.deleteInTenant('gbpReviewTemplates', tenantId, templateId);
    if (!ok) {
      return res.status(404).json({ ok: false, error: 'Reply template not found.' });
    }
    // Unlink any auto-reply rules pointing to the deleted template so no dangling references persist
    const tenantRules = persistence.listByTenant<PersistentGbpReviewRule>('gbpReviewRules', tenantId);
    const ts = nowIso();
    let unlinkedRuleCount = 0;
    for (const rule of tenantRules) {
      if (rule.templateId === templateId) {
        persistence.upsertInTenant('gbpReviewRules', {
          ...rule,
          templateId: undefined,
          updatedAt: ts,
        } as any);
        unlinkedRuleCount += 1;
      }
    }
    return res.json({ ok: true, unlinkedRuleCount });
  });

  // Auto-Reply Rules Upsert / Sync
  router.put('/rules', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    if (!Array.isArray(req.body?.rules)) {
      return res.status(400).json({ error: 'Request body must include a "rules" array.' });
    }
    const list = req.body.rules;
    if (list.length > 50) {
      return res.status(400).json({ error: 'A maximum of 50 auto-reply rules per workspace is allowed.' });
    }

    const validatedItems: Array<{ raw: Record<string, unknown>; valid: Extract<ReturnType<typeof validateGbpRuleInput>, { ok: true }> }> = [];
    for (const rawRule of list) {
      if (!rawRule || typeof rawRule !== 'object') {
        return res.status(400).json({ error: 'Each rule entry must be a JSON object.' });
      }
      const v = validateGbpRuleInput(rawRule as Record<string, unknown>);
      if (!v.ok) {
        return res.status(400).json({ error: v.error });
      }
      validatedItems.push({ raw: rawRule as Record<string, unknown>, valid: v });
    }

    const ts = nowIso();
    const existing = persistence.listByTenant<PersistentGbpReviewRule>('gbpReviewRules', tenantId);
    const keepIds = new Set<string>();
    const saved: PersistentGbpReviewRule[] = [];
    for (const { raw: r, valid } of validatedItems) {
      const id =
        typeof r.id === 'string' && r.id.trim()
          ? sanitizeGbpText(r.id, 100)
          : `rule-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
      keepIds.add(id);

      const triggeredCount = Number(r.triggeredCount || 0);
      const item: PersistentGbpReviewRule = {
        id,
        tenantId,
        name: valid.name,
        enabled: Boolean(r.enabled),
        sentimentTarget: valid.sentimentTarget,
        templateId:
          typeof r.templateId === 'string' && r.templateId.trim()
            ? sanitizeGbpText(r.templateId, 100)
            : undefined,
        minStars: valid.minStars,
        maxStars: valid.maxStars,
        keywordTriggers: valid.keywordTriggers,
        starOnlyMatch: Boolean(r.starOnlyMatch),
        delayMinutes: valid.delayMinutes,
        actionMode: r.actionMode === 'auto_publish' ? 'auto_publish' : 'approval_queue',
        useGeminiAi: Boolean(r.useGeminiAi),
        tone: sanitizeGbpText(r.tone || 'Professional & Warm', 80) || 'Professional & Warm',
        templateText: valid.templateText,
        triggeredCount: Number.isFinite(triggeredCount) && triggeredCount >= 0 ? Math.round(triggeredCount) : 0,
        updatedAt: ts,
      };
      persistence.upsertInTenant('gbpReviewRules', item as any);
      saved.push(item);
    }
    for (const old of existing) {
      if (!keepIds.has(old.id)) {
        persistence.deleteInTenant('gbpReviewRules', tenantId, old.id);
      }
    }
    return res.json({ ok: true, rules: saved });
  });

  // Auto-Reply Batch Preview & Execution Engine for Unreplied Reviews
  router.post('/auto-reply/run', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const googleToken = String(req.headers['x-google-access-token'] || '').trim();
    const dryRun = Boolean(req.body?.dryRun);
    const businessName =
      typeof req.body?.businessName === 'string'
        ? sanitizeGbpText(req.body.businessName, 120)
        : undefined;
    const supportPhone =
      typeof req.body?.supportPhone === 'string'
        ? sanitizeGbpText(req.body.supportPhone, 40)
        : undefined;
    const supportEmail =
      typeof req.body?.supportEmail === 'string'
        ? sanitizeGbpText(req.body.supportEmail, 120)
        : undefined;

    if (req.body?.reviewIds !== undefined) {
      if (!Array.isArray(req.body.reviewIds)) {
        return res.status(400).json({ error: 'reviewIds must be an array of review IDs.' });
      }
      if (req.body.reviewIds.length > 200) {
        return res.status(400).json({ error: 'A maximum of 200 reviewIds can be processed per batch.' });
      }
    }
    const reviewIdFilter: Set<string> | null = Array.isArray(req.body?.reviewIds)
      ? new Set<string>(req.body.reviewIds.map(String))
      : null;

    const { reviews, rules, templates } = ensureGbpReviewSeeded(tenantId);
    const enabledRules = rules.filter((r) => r.enabled);
    const unreplied = reviews.filter((r) => {
      if (r.publishedReply) return false;
      if (reviewIdFilter && !reviewIdFilter.has(r.id)) return false;
      return true;
    });

    const matches: Array<{
      reviewId: string;
      reviewerName: string;
      locationName: string;
      starRating: number;
      sentimentTarget: GbpSentimentTarget;
      comment: string;
      matchedRuleId: string;
      matchedRuleName: string;
      templateId?: string;
      templateName: string;
      actionMode: 'auto_publish' | 'approval_queue';
      renderedReply: string;
      syncedToGoogleApi: boolean;
      googleApiWarning?: string;
    }> = [];

    const ts = nowIso();
    let autoPublishedCount = 0;
    let queuedDraftCount = 0;
    let googleSyncedCount = 0;

    for (const review of unreplied) {
      const sentimentTarget = deriveReviewSentimentTarget(review.starRating);
      const isStarOnly = !(review.comment || '').trim();
      const lowerComment = (review.comment || '').toLowerCase();

      // Prefer star-only rule if applicable, then exact sentiment match, then star/keyword match
      const matchedRule =
        (isStarOnly
          ? enabledRules.find(
              (r) =>
                r.starOnlyMatch &&
                review.starRating >= r.minStars &&
                review.starRating <= r.maxStars
            )
          : undefined) ||
        enabledRules.find((r) => !r.starOnlyMatch && r.sentimentTarget === sentimentTarget) ||
        enabledRules.find((r) => {
          if (r.starOnlyMatch && !isStarOnly) return false;
          const starMatch = review.starRating >= r.minStars && review.starRating <= r.maxStars;
          const kwMatch =
            Array.isArray(r.keywordTriggers) &&
            r.keywordTriggers.length > 0 &&
            r.keywordTriggers.some((k) => lowerComment.includes(k.toLowerCase()));
          return starMatch || kwMatch;
        });

      if (!matchedRule) continue;

      const linkedTemplate =
        (matchedRule.templateId ? templates.find((t) => t.id === matchedRule.templateId) : undefined) ||
        templates.find((t) => deriveTemplateSentiment(t.category, t.sentimentTarget) === sentimentTarget);

      const rawTemplateBody = (linkedTemplate?.body || matchedRule.templateText || '').trim();
      if (!rawTemplateBody) continue;

      const renderedReply = sanitizeGbpText(
        interpolateGbpTemplate(rawTemplateBody, {
          reviewerName: review.reviewerName,
          locationName: review.locationName,
          starRating: review.starRating,
          businessName,
          supportPhone,
          supportEmail,
        }),
        GBP_REPLY_MAX_CHARS
      );
      if (!renderedReply) continue;

      let syncedToGoogleApi = false;
      let googleApiWarning: string | undefined;

      if (!dryRun) {
        if (matchedRule.actionMode === 'auto_publish') {
          if (googleToken && review.googleReviewName) {
            try {
              const gbpResp = await fetch(
                `https://mybusiness.googleapis.com/v4/${review.googleReviewName}/reply`,
                {
                  method: 'PUT',
                  headers: {
                    Authorization: `Bearer ${googleToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({ comment: renderedReply }),
                }
              );
              if (gbpResp.ok) {
                syncedToGoogleApi = true;
                googleSyncedCount += 1;
              } else {
                const errJson = (await gbpResp.json().catch(() => ({}))) as any;
                googleApiWarning =
                  errJson?.error?.message || `Google API HTTP ${gbpResp.status}; saved locally.`;
              }
            } catch (err: any) {
              googleApiWarning = err?.message || 'Google API unreachable; saved locally.';
            }
          }

          const updatedReview: PersistentGbpReviewRecord = {
            ...review,
            replyStatus: 'auto_replied',
            matchedRuleId: matchedRule.id,
            publishedReply: renderedReply,
            repliedAt: ts,
            repliedBy: `Auto-Reply (${linkedTemplate?.name || matchedRule.name})`,
            replyHistory: [
              ...(review.replyHistory || []),
              {
                text: renderedReply,
                actor: `Auto-Reply (${actorUid})`,
                action: 'published',
                timestamp: ts,
              },
            ],
            updatedAt: ts,
          };
          persistence.upsertInTenant('gbpReviews', updatedReview as any);
          autoPublishedCount += 1;
        } else {
          const updatedReview: PersistentGbpReviewRecord = {
            ...review,
            replyStatus: 'queued_approval',
            matchedRuleId: matchedRule.id,
            aiDraftReply: renderedReply,
            updatedAt: ts,
          };
          persistence.upsertInTenant('gbpReviews', updatedReview as any);
          queuedDraftCount += 1;
        }

        persistence.upsertInTenant('gbpReviewRules', {
          ...matchedRule,
          triggeredCount: (matchedRule.triggeredCount || 0) + 1,
          updatedAt: ts,
        } as any);

        if (linkedTemplate) {
          linkedTemplate.usageCount = (linkedTemplate.usageCount || 0) + 1;
          persistence.upsertInTenant('gbpReviewTemplates', {
            ...linkedTemplate,
            updatedAt: ts,
          } as any);
        }
      }

      matches.push({
        reviewId: review.id,
        reviewerName: review.reviewerName,
        locationName: review.locationName,
        starRating: review.starRating,
        sentimentTarget,
        comment: review.comment,
        matchedRuleId: matchedRule.id,
        matchedRuleName: matchedRule.name,
        templateId: linkedTemplate?.id,
        templateName: linkedTemplate?.name || matchedRule.name,
        actionMode: matchedRule.actionMode,
        renderedReply,
        syncedToGoogleApi,
        googleApiWarning,
      });
    }

    if (!dryRun && matches.length > 0) {
      await crossModuleEventBus.publish({
        tenantId,
        sourceModule: 'gbp',
        targetModule: 'reviews',
        eventType: 'gbp.review.synced',
        summary: `Auto-Reply processed ${matches.length} review(s): ${autoPublishedCount} published, ${queuedDraftCount} queued for approval`,
        payload: {
          autoPublishedCount,
          queuedDraftCount,
          googleSyncedCount,
          reviewIds: matches.map((m) => m.reviewId),
        },
        actorUid,
      });
    }

    const refreshed = ensureGbpReviewSeeded(tenantId);
    return res.json({
      ok: true,
      dryRun,
      matchedCount: matches.length,
      autoPublishedCount,
      queuedDraftCount,
      googleSyncedCount,
      matches,
      reviews: refreshed.reviews,
      templates: refreshed.templates,
      rules: refreshed.rules,
      analytics: computeGbpReviewAnalytics(refreshed.reviews),
    });
  });

  // Review Generation Campaigns (WhatsApp / SMS / Email / QR Standee)
  router.post('/campaigns', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actorUid = req.auth?.email || req.auth?.uid || 'operator';
    const body = req.body || {};
    const campName = sanitizeGbpText(body.name, 120);
    if (campName.length < 2) {
      return res.status(400).json({ error: 'Campaign name must be between 2 and 120 characters.' });
    }
    const channel = body.channel || 'whatsapp';
    if (!VALID_GBP_CAMPAIGN_CHANNELS.has(channel)) {
      return res.status(400).json({ error: 'Invalid campaign channel.' });
    }
    const ts = nowIso();
    const placeId = sanitizeGbpText(body.googlePlaceId || 'ChIJ_PLACE_ID_READY', 120) || 'ChIJ_PLACE_ID_READY';
    const camp: PersistentGbpReviewCampaign = {
      id: `camp-${Date.now().toString(36)}`,
      tenantId,
      name: campName,
      locationId: sanitizeGbpText(body.locationId || 'gbp-mum-bkc', 120) || 'gbp-mum-bkc',
      locationName: sanitizeGbpText(body.locationName || 'Primary Location', 120) || 'Primary Location',
      channel,
      audienceSegment: sanitizeGbpText(body.audienceSegment || 'Recent Customers', 120) || 'Recent Customers',
      googlePlaceId: placeId,
      shortReviewUrl:
        typeof body.shortReviewUrl === 'string' && body.shortReviewUrl.trim()
          ? sanitizeGbpText(body.shortReviewUrl, 500)
          : `https://g.page/r/${encodeURIComponent(placeId)}/review`,
      messageTemplate: sanitizeGbpText(
        body.messageTemplate ||
          'Thank you for visiting {{business_name}}! Share your honest experience on Google: {{review_link}}',
        1500
      ),
      status: 'active',
      sentCount: Math.max(0, Math.round(Number(body.sentCount || 25) || 0)),
      clickedCount: Math.max(0, Math.round(Number(body.clickedCount || 0) || 0)),
      reviewsEarned: Math.max(0, Math.round(Number(body.reviewsEarned || 0) || 0)),
      antiGatingCompliant: true,
      createdAt: ts,
      updatedAt: ts,
    };
    persistence.upsertInTenant('gbpReviewCampaigns', camp as any);

    await crossModuleEventBus.publish({
      tenantId,
      sourceModule: 'gbp',
      targetModule: 'notifications',
      eventType: 'gbp.review.critical_alert',
      summary: `Launched GBP Review Request Campaign: ${camp.name} via ${camp.channel.toUpperCase()}`,
      payload: {
        sourceRecordId: camp.id,
        channel: camp.channel,
        audienceSegment: camp.audienceSegment,
        shortReviewUrl: camp.shortReviewUrl,
      },
      actorUid,
    });

    return res.status(201).json({ ok: true, campaign: camp });
  });
}
