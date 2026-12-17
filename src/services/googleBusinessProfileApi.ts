import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth } from '../firebase/config';
import { authorizedFetch } from '../utils/apiClient';

export const GBP_OAUTH_SCOPE = 'https://www.googleapis.com/auth/business.manage';

export interface GoogleBusinessLocationDto {
  accountName: string;
  accountDisplayName: string;
  locationName: string;
  fullResourceName: string;
  title: string;
  address: string;
  phone: string;
  websiteUri: string;
  placeId: string;
}

export interface GbpReputationReviewDto {
  id: string;
  tenantId: string;
  locationId: string;
  locationName: string;
  platformSource: string;
  reviewerName: string;
  isVerifiedVisit?: boolean;
  hasPhotos?: boolean;
  starRating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  language?: string;
  sentiment: 'Positive' | 'Neutral' | 'Critical';
  sentimentScore: number;
  replyStatus: 'pending' | 'queued_approval' | 'auto_replied' | 'manual_replied';
  aiDraftReply?: string;
  publishedReply?: string;
  repliedAt?: string;
  repliedBy?: string;
  escalated?: boolean;
  assignedTo?: string;
  tags?: string[];
  dispute?: {
    status: string;
    reason?: string;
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

export interface GbpReplyTemplateDto {
  id: string;
  tenantId?: string;
  name: string;
  category: '5_star' | '4_star' | '3_star' | '1_2_star' | 'star_only' | 'multilingual';
  sentimentTarget: GbpSentimentTarget;
  tone: string;
  language: string;
  body: string;
  usageCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface GbpAutoReplyRuleDto {
  id: string;
  tenantId?: string;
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
  updatedAt?: string;
}

export interface GbpAutoReplyMatchItem {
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
}

export interface GbpAutoReplyRunResponse {
  ok: boolean;
  dryRun: boolean;
  matchedCount: number;
  autoPublishedCount: number;
  queuedDraftCount: number;
  googleSyncedCount: number;
  matches: GbpAutoReplyMatchItem[];
  reviews: GbpReputationReviewDto[];
  templates: GbpReplyTemplateDto[];
  rules: GbpAutoReplyRuleDto[];
  analytics: GbpOverviewResponse['analytics'];
}

export interface GbpOverviewResponse {
  ok: boolean;
  tenantId: string;
  reviews: GbpReputationReviewDto[];
  templates?: GbpReplyTemplateDto[];
  rules?: GbpAutoReplyRuleDto[];
  analytics: {
    totalReviews: number;
    avgRating: number;
    responseRate: number;
    repliedCount: number;
    pendingCount: number;
    criticalUnrepliedCount: number;
    disputedCount: number;
    starDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
    sentimentSplit: { positive: number; neutral: number; critical: number };
  };
}

export function renderReplyTemplatePreview(
  templateBody: string,
  ctx: {
    reviewerName: string;
    locationName: string;
    starRating: number;
    businessName: string;
    supportPhone?: string;
    supportEmail?: string;
  }
): string {
  return String(templateBody || '')
    .replace(/\{\{reviewer_name\}\}/g, ctx.reviewerName || 'Valued Customer')
    .replace(/\{\{location_name\}\}/g, ctx.locationName || ctx.businessName || 'our location')
    .replace(/\{\{star_rating\}\}/g, String(ctx.starRating || 5))
    .replace(/\{\{business_name\}\}/g, ctx.businessName || 'our team')
    .replace(/\{\{support_phone\}\}/g, ctx.supportPhone || 'our support desk')
    .replace(/\{\{support_email\}\}/g, ctx.supportEmail || 'support@yourbusiness.com');
}

// Strict in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedGbpToken: string | null = null;
let cachedGbpEmail: string | null = null;
let isSigningIn = false;

const gbpAuthProvider = new GoogleAuthProvider();
gbpAuthProvider.addScope(GBP_OAUTH_SCOPE);
gbpAuthProvider.setCustomParameters({ prompt: 'consent' });

export function initGbpAuthListener(
  onConnected?: (email: string | null, token: string) => void,
  onCleared?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedGbpToken) {
      onConnected?.(cachedGbpEmail || user.email, cachedGbpToken);
    } else if (!user && !isSigningIn) {
      cachedGbpToken = null;
      cachedGbpEmail = null;
      onCleared?.();
    }
  });
}

export async function connectGoogleBusinessProfile(): Promise<{
  email: string | null;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, gbpAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Business Profile access token was not returned by sign-in.');
    }
    cachedGbpToken = credential.accessToken;
    cachedGbpEmail = result.user.email || result.user.displayName || null;
    return { email: cachedGbpEmail, accessToken: cachedGbpToken };
  } finally {
    isSigningIn = false;
  }
}

export function disconnectGoogleBusinessProfile(): void {
  cachedGbpToken = null;
  cachedGbpEmail = null;
}

export function getGbpAccessToken(): string | null {
  return cachedGbpToken;
}

export function getGbpConnectedEmail(): string | null {
  return cachedGbpEmail;
}

export async function fetchGbpWorkspaceOverview(): Promise<GbpOverviewResponse> {
  const resp = await authorizedFetch('/api/services/gbp/reviews/overview');
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} loading Google Business Profile reviews`);
  }
  return data as GbpOverviewResponse;
}

export async function fetchLiveGoogleBusinessLocations(
  accessToken?: string | null
): Promise<GoogleBusinessLocationDto[]> {
  const token = accessToken || cachedGbpToken;
  if (!token) {
    throw new Error('Connect your Google Business Profile account first.');
  }
  const resp = await authorizedFetch('/api/services/gbp/live/accounts-locations', {
    headers: { 'X-Google-Access-Token': token },
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} fetching Google Business locations`);
  }
  return Array.isArray(data.locations) ? data.locations : [];
}

export async function syncLiveGoogleBusinessReviews(params: {
  fullResourceName: string;
  locationTitle: string;
  accessToken?: string | null;
}): Promise<{
  importedCount: number;
  reviews: GbpReputationReviewDto[];
  analytics: GbpOverviewResponse['analytics'];
}> {
  const token = params.accessToken || cachedGbpToken;
  if (!token) {
    throw new Error('Connect your Google Business Profile account first.');
  }
  const resp = await authorizedFetch('/api/services/gbp/live/sync-reviews', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Google-Access-Token': token,
    },
    body: JSON.stringify({
      fullResourceName: params.fullResourceName,
      locationTitle: params.locationTitle,
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} syncing Google Business Profile reviews`);
  }
  return data;
}

export async function publishGbpReviewReply(params: {
  reviewId: string;
  replyText: string;
  accessToken?: string | null;
}): Promise<{
  review: GbpReputationReviewDto;
  syncedToGoogleApi: boolean;
  googleApiWarning?: string;
}> {
  const token = params.accessToken || cachedGbpToken;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['X-Google-Access-Token'] = token;

  const resp = await authorizedFetch(
    `/api/services/gbp/reviews/${encodeURIComponent(params.reviewId)}/reply`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({ replyText: params.replyText }),
    }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} publishing review reply`);
  }
  return data;
}

export async function removeGbpReviewReply(params: {
  reviewId: string;
  accessToken?: string | null;
}): Promise<{ review: GbpReputationReviewDto; syncedToGoogleApi: boolean }> {
  const token = params.accessToken || cachedGbpToken;
  const headers: Record<string, string> = {};
  if (token) headers['X-Google-Access-Token'] = token;

  const resp = await authorizedFetch(
    `/api/services/gbp/reviews/${encodeURIComponent(params.reviewId)}/reply`,
    {
      method: 'DELETE',
      headers,
    }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} removing review reply`);
  }
  return data;
}

export async function saveGbpReplyTemplate(template: {
  id?: string;
  name: string;
  sentimentTarget: GbpSentimentTarget;
  category?: GbpReplyTemplateDto['category'];
  tone: string;
  language: string;
  body: string;
  usageCount?: number;
  createdAt?: string;
}): Promise<GbpReplyTemplateDto> {
  const resp = await authorizedFetch('/api/services/gbp/templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(template),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} saving reply template`);
  }
  return data.template as GbpReplyTemplateDto;
}

export async function deleteGbpReplyTemplate(templateId: string): Promise<boolean> {
  const resp = await authorizedFetch(
    `/api/services/gbp/templates/${encodeURIComponent(templateId)}`,
    { method: 'DELETE' }
  );
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} deleting reply template`);
  }
  return Boolean(data.ok);
}

export async function saveGbpAutoReplyRules(
  rules: GbpAutoReplyRuleDto[]
): Promise<GbpAutoReplyRuleDto[]> {
  const resp = await authorizedFetch('/api/services/gbp/rules', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rules }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} saving auto-reply rules`);
  }
  return Array.isArray(data.rules) ? data.rules : [];
}

export async function runGbpAutoReplyBatch(params: {
  dryRun: boolean;
  reviewIds?: string[];
  businessName?: string;
  supportPhone?: string;
  supportEmail?: string;
  accessToken?: string | null;
}): Promise<GbpAutoReplyRunResponse> {
  const token = params.accessToken ?? cachedGbpToken;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['X-Google-Access-Token'] = token;

  const resp = await authorizedFetch('/api/services/gbp/auto-reply/run', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      dryRun: params.dryRun,
      reviewIds: params.reviewIds,
      businessName: params.businessName,
      supportPhone: params.supportPhone,
      supportEmail: params.supportEmail,
    }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data?.error || `HTTP ${resp.status} running auto-reply engine`);
  }
  return data as GbpAutoReplyRunResponse;
}
