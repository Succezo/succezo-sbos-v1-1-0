import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  LogOut,
  MapPin,
  MessageSquareReply,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import { TenantBusinessProfile } from '../types';
import { ModuleServiceId } from '../modules/moduleRegistry';
import { authorizedFetch } from '../utils/apiClient';
import {
  connectGoogleBusinessProfile,
  disconnectGoogleBusinessProfile,
  fetchGbpWorkspaceOverview,
  fetchLiveGoogleBusinessLocations,
  GbpOverviewResponse,
  GbpReplyTemplateDto,
  GbpReputationReviewDto,
  getGbpAccessToken,
  getGbpConnectedEmail,
  GoogleBusinessLocationDto,
  initGbpAuthListener,
  publishGbpReviewReply,
  removeGbpReviewReply,
  renderReplyTemplatePreview,
  syncLiveGoogleBusinessReviews,
} from '../services/googleBusinessProfileApi';
import {
  ReputationSentimentD3Chart,
  SentimentTimeBucket,
} from './ReputationSentimentD3Chart';
import { ReputationAutoReplyPanel } from './ReputationAutoReplyPanel';

export interface ReputationManagementTabProps {
  tenantProfile: TenantBusinessProfile;
  brandName: string;
  isDarkMode: boolean;
  onNavigateModule?: (moduleId: ModuleServiceId) => void;
  onOpenGrowthStudio?: () => void;
}

type PendingReplyConfirm =
  | {
      kind: 'publish';
      review: GbpReputationReviewDto;
      replyText: string;
    }
  | {
      kind: 'delete';
      review: GbpReputationReviewDto;
    };

const GBP_REPLY_MAX_CHARS = 4096;

const PANEL_CLS =
  'rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md shadow-sm';
const INPUT_CLS =
  'px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#071636]/90 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-[#FF6B1A]/50';

function formatReviewDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const ReputationManagementTab: React.FC<ReputationManagementTabProps> = ({
  tenantProfile,
  brandName,
  isDarkMode,
  onNavigateModule,
  onOpenGrowthStudio,
}) => {
  const [overview, setOverview] = useState<GbpOverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncingLive, setSyncingLive] = useState<boolean>(false);
  const [connectingGoogle, setConnectingGoogle] = useState<boolean>(false);

  const [googleEmail, setGoogleEmail] = useState<string | null>(() => getGbpConnectedEmail());
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(() => Boolean(getGbpAccessToken()));
  const [liveLocations, setLiveLocations] = useState<GoogleBusinessLocationDto[]>([]);
  const [selectedLiveLocation, setSelectedLiveLocation] = useState<string>('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [sentimentFilter, setSentimentFilter] = useState<'all' | 'positive' | 'neutral' | 'negative'>('all');
  const [replyFilter, setReplyFilter] = useState<'all' | 'unreplied' | 'replied'>('all');
  const [selectedBucket, setSelectedBucket] = useState<SentimentTimeBucket | null>(null);

  const [activeSubView, setActiveSubView] = useState<'reviews' | 'auto_reply'>('reviews');

  // Reply editor state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [draftingAiId, setDraftingAiId] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingReplyConfirm | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const businessTitle = tenantProfile.businessName || brandName || 'Your Business';

  const loadWorkspaceOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchGbpWorkspaceOverview();
      setOverview(data);
    } catch (err: any) {
      setNotice({
        tone: 'err',
        text: err?.message || 'Unable to load Google Business Profile reviews.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceOverview();
  }, [loadWorkspaceOverview, tenantProfile.tenantId]);

  useEffect(() => {
    return initGbpAuthListener(
      (email) => {
        setGoogleEmail(email);
        setHasGoogleToken(true);
      },
      () => {
        setGoogleEmail(null);
        setHasGoogleToken(false);
        setLiveLocations([]);
        setSelectedLiveLocation('');
      }
    );
  }, []);

  const handleConnectGoogleGbp = async () => {
    setConnectingGoogle(true);
    setNotice(null);
    try {
      const { email, accessToken } = await connectGoogleBusinessProfile();
      setGoogleEmail(email);
      setHasGoogleToken(true);

      const locations = await fetchLiveGoogleBusinessLocations(accessToken);
      setLiveLocations(locations);
      if (locations.length > 0) {
        setSelectedLiveLocation(locations[0].fullResourceName);
        setNotice({
          tone: 'ok',
          text: `Connected to Google Business Profile (${email || 'Google Account'}) · Found ${locations.length} location${locations.length === 1 ? '' : 's'}. Click "Fetch GBP Reviews" to sync.`,
        });
      } else {
        setNotice({
          tone: 'warn',
          text: `Connected as ${email || 'Google Account'}, but no verified Google Business Profile locations were returned on this account. Showing synced workspace reviews.`,
        });
      }
    } catch (err: any) {
      setNotice({
        tone: 'warn',
        text:
          err?.message ||
          'Google Business Profile sign-in was cancelled or unavailable. Continuing with synced workspace reviews.',
      });
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = () => {
    disconnectGoogleBusinessProfile();
    setGoogleEmail(null);
    setHasGoogleToken(false);
    setLiveLocations([]);
    setSelectedLiveLocation('');
    setNotice({ tone: 'ok', text: 'Disconnected live Google Business Profile session token.' });
  };

  const handleFetchGbpReviews = async () => {
    setSyncingLive(true);
    setNotice(null);
    try {
      const token = getGbpAccessToken();
      if (token && selectedLiveLocation) {
        const locObj = liveLocations.find((l) => l.fullResourceName === selectedLiveLocation);
        const synced = await syncLiveGoogleBusinessReviews({
          fullResourceName: selectedLiveLocation,
          locationTitle: locObj?.title || businessTitle,
          accessToken: token,
        });
        setOverview((prev) =>
          prev
            ? { ...prev, reviews: synced.reviews, analytics: synced.analytics }
            : {
                ok: true,
                tenantId: tenantProfile.tenantId,
                reviews: synced.reviews,
                analytics: synced.analytics,
              }
        );
        setNotice({
          tone: 'ok',
          text: `Fetched ${synced.importedCount} live reviews from Google Business Profile (${locObj?.title || selectedLiveLocation}).`,
        });
      } else {
        await loadWorkspaceOverview();
        setNotice({
          tone: 'ok',
          text: hasGoogleToken
            ? 'Refreshed persisted Google Business Profile reviews.'
            : 'Refreshed synced Google Business Profile reviews. Connect your Google Business Profile account to pull live locations directly from Google.',
        });
      }
    } catch (err: any) {
      setNotice({
        tone: 'err',
        text: err?.message || 'Unable to fetch reviews from Google Business Profile API.',
      });
    } finally {
      setSyncingLive(false);
    }
  };

  const handleDraftAiReply = async (review: GbpReputationReviewDto) => {
    setDraftingAiId(review.id);
    try {
      const resp = await authorizedFetch('/api/growth/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'review_reply',
          businessName: businessTitle,
          locationName: review.locationName,
          reviewerName: review.reviewerName,
          starRating: review.starRating,
          comment: review.comment,
          tone: review.starRating <= 2 ? 'Empathetic Resolution' : 'Professional & Warm',
          language: review.language || 'English',
        }),
      });
      const data = await resp.json();
      const draft =
        data?.reply ||
        (review.starRating >= 4
          ? `Thank you, ${review.reviewerName}, for your ${review.starRating}-star review of ${review.locationName}! We appreciate your feedback and look forward to serving you again.`
          : `Dear ${review.reviewerName}, we sincerely apologize for the experience you described at ${review.locationName}. Please contact our team at ${tenantProfile.supportPhone || tenantProfile.supportEmail || 'our support desk'} so we can resolve this promptly.`);
      setReplyDrafts((prev) => ({ ...prev, [review.id]: draft }));
    } catch {
      const fallback =
        review.starRating >= 4
          ? `Thank you, ${review.reviewerName}, for sharing your ${review.starRating}-star review of ${review.locationName}!`
          : `Dear ${review.reviewerName}, we are sorry your visit to ${review.locationName} fell short. Our manager would like to make this right—please contact us directly.`;
      setReplyDrafts((prev) => ({ ...prev, [review.id]: fallback }));
    } finally {
      setDraftingAiId(null);
    }
  };

  const handleConfirmedReplyAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    setSubmittingId(action.review.id);
    setNotice(null);

    try {
      if (action.kind === 'publish') {
        const res = await publishGbpReviewReply({
          reviewId: action.review.id,
          replyText: action.replyText,
        });
        setReplyDrafts((prev) => {
          const next = { ...prev };
          delete next[action.review.id];
          return next;
        });
        setNotice({
          tone: res.googleApiWarning ? 'warn' : 'ok',
          text: res.syncedToGoogleApi
            ? `Reply published live to Google Business Profile for ${action.review.reviewerName}.`
            : res.googleApiWarning
              ? `Reply saved in workspace (${res.googleApiWarning})`
              : `Reply published and synced to Reputation Ledger for ${action.review.reviewerName}.`,
        });
      } else {
        const res = await removeGbpReviewReply({ reviewId: action.review.id });
        setNotice({
          tone: 'ok',
          text: res.syncedToGoogleApi
            ? `Owner reply deleted from Google Business Profile for ${action.review.reviewerName}.`
            : `Owner reply removed for ${action.review.reviewerName}.`,
        });
      }
      await loadWorkspaceOverview();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Failed to update review reply.' });
    } finally {
      setSubmittingId(null);
    }
  };

  const handleCrossModuleHandoff = async (
    review: GbpReputationReviewDto,
    action: 'link_crm' | 'escalate_support'
  ) => {
    setSubmittingId(review.id);
    try {
      const resp = await authorizedFetch(
        `/api/services/gbp/reviews/${encodeURIComponent(review.id)}/handoff`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        setNotice({
          tone: 'warn',
          text: data?.error || `HTTP ${resp.status}: target module may be disabled for this workspace.`,
        });
        return;
      }
      setNotice({
        tone: 'ok',
        text:
          action === 'link_crm'
            ? `Linked ${review.reviewerName} to CRM 360 via Cross-Module Event Bus.`
            : `Escalated ${review.reviewerName}'s ${review.starRating}★ review to Support Helpdesk.`,
      });
      await loadWorkspaceOverview();
    } catch (err: any) {
      setNotice({ tone: 'err', text: err?.message || 'Cross-module handoff failed.' });
    } finally {
      setSubmittingId(null);
    }
  };

  const reviews = overview?.reviews || [];
  const templates = overview?.templates || [];
  const rules = overview?.rules || [];
  const activeAutoReplyRulesCount = useMemo(
    () => rules.filter((r) => r.enabled && !r.starOnlyMatch).length,
    [rules]
  );

  const handleApplyTemplateToReview = (
    review: GbpReputationReviewDto,
    templateId: string
  ) => {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    const rendered = renderReplyTemplatePreview(tpl.body, {
      reviewerName: review.reviewerName,
      locationName: review.locationName,
      starRating: review.starRating,
      businessName: businessTitle,
      supportPhone: tenantProfile.supportPhone,
      supportEmail: tenantProfile.supportEmail,
    });
    setReplyDrafts((prev) => ({ ...prev, [review.id]: rendered }));
  };

  const availableLocationNames = useMemo(() => {
    const set = new Set<string>();
    reviews.forEach((r) => {
      if (r.locationName) set.add(r.locationName);
    });
    return Array.from(set);
  }, [reviews]);

  const locationScopedReviews = useMemo(() => {
    if (locationFilter === 'all') return reviews;
    return reviews.filter((r) => r.locationName === locationFilter);
  }, [reviews, locationFilter]);

  const metrics = useMemo(() => {
    const total = locationScopedReviews.length;
    const positive = locationScopedReviews.filter((r) => r.starRating >= 4).length;
    const negative = locationScopedReviews.filter((r) => r.starRating <= 2).length;
    const replied = locationScopedReviews.filter((r) => Boolean(r.publishedReply)).length;
    const criticalUnreplied = locationScopedReviews.filter(
      (r) => r.starRating <= 2 && !r.publishedReply
    ).length;
    const avgRating =
      total > 0
        ? Number(
            (
              locationScopedReviews.reduce((acc, r) => acc + Number(r.starRating || 0), 0) / total
            ).toFixed(2)
          )
        : 0;
    const responseRate = total > 0 ? Math.round((replied / total) * 100) : 0;
    const positivePct = total > 0 ? Math.round((positive / total) * 100) : 0;
    return { total, positive, negative, replied, criticalUnreplied, avgRating, responseRate, positivePct };
  }, [locationScopedReviews]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return locationScopedReviews
      .filter((r) => {
        if (selectedBucket) {
          const ts = new Date(r.createdAt).getTime();
          if (ts < selectedBucket.startMs || ts > selectedBucket.endMs) return false;
        }
        if (sentimentFilter === 'positive' && r.starRating < 4) return false;
        if (sentimentFilter === 'neutral' && r.starRating !== 3) return false;
        if (sentimentFilter === 'negative' && r.starRating > 2) return false;
        if (replyFilter === 'unreplied' && Boolean(r.publishedReply)) return false;
        if (replyFilter === 'replied' && !r.publishedReply) return false;
        if (q) {
          const hay = `${r.reviewerName} ${r.comment} ${r.locationName} ${r.publishedReply || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [locationScopedReviews, selectedBucket, sentimentFilter, replyFilter, searchQuery]);

  return (
    <div
      data-testid="reputation-management-tab"
      className="space-y-5 text-slate-900 dark:text-sky-50"
    >
      {/* Top Command Header + Live Google Business Profile API Bar */}
      <div className={`${PANEL_CLS} p-5 space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-xl sm:text-2xl font-bold font-serif-luxury tracking-tight text-slate-950 dark:text-white">
              Reputation Management
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-100/75">
              Connect Google Business Profile to fetch client reviews, track positive vs. negative sentiment trends over time, and publish owner replies directly from {businessTitle}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!hasGoogleToken ? (
              <button
                type="button"
                disabled={connectingGoogle}
                onClick={() => void handleConnectGoogleGbp()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-sky-300/30 bg-white dark:bg-[#071636] text-slate-900 dark:text-white text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#102960] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                {connectingGoogle ? 'Connecting...' : 'Sign in with Google'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDisconnectGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 dark:border-sky-300/25 bg-blue-50/70 dark:bg-[#071636] text-slate-800 dark:text-sky-100 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Disconnect {googleEmail ? `(${googleEmail})` : 'Google'}
              </button>
            )}

            <button
              type="button"
              disabled={syncingLive || loading}
              onClick={() => void handleFetchGbpReviews()}
              className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingLive || loading ? 'animate-spin' : ''}`} />
              Fetch GBP Reviews
            </button>
          </div>
        </div>

        {/* Live Location Picker & Connection Metadata */}
        <div className="pt-3 border-t border-blue-100/80 dark:border-sky-300/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-sky-100/80">
            <MapPin className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span>
              {hasGoogleToken
                ? `Google Business Profile API Connected (${googleEmail || 'Authorized'})`
                : 'Workspace Sync Active · Connect Google to sync live GBP locations'}
            </span>
            {liveLocations.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <select
                  aria-label="Live Google Business Profile Location"
                  value={selectedLiveLocation}
                  onChange={(e) => setSelectedLiveLocation(e.target.value)}
                  className={INPUT_CLS}
                >
                  {liveLocations.map((loc) => (
                    <option key={loc.fullResourceName} value={loc.fullResourceName}>
                      {loc.title} {loc.address ? `(${loc.address})` : ''}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            {availableLocationNames.length > 1 && (
              <select
                aria-label="Filter by Business Location"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="all">All Locations ({reviews.length})</option>
                {availableLocationNames.map((locName) => (
                  <option key={locName} value={locName}>
                    {locName}
                  </option>
                ))}
              </select>
            )}
            {onOpenGrowthStudio && (
              <button
                type="button"
                onClick={onOpenGrowthStudio}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6B1A] dark:text-[#FF8542] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                QR Standees &amp; Campaigns
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Feedback Notice */}
      {notice && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'border-teal-300/70 dark:border-teal-400/30 bg-teal-50/85 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
              : notice.tone === 'warn'
                ? 'border-amber-300/70 dark:border-amber-400/30 bg-amber-50/85 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                : 'border-red-300/70 dark:border-red-400/30 bg-red-50/85 dark:bg-red-950/40 text-red-800 dark:text-red-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Metric Reputation Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`${PANEL_CLS} p-4`}>
          <div className="text-xs text-slate-500 dark:text-sky-200/75">Average GBP Rating</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
              {metrics.avgRating.toFixed(2)}★
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-sky-200/70">
              / 5.00 ({metrics.total} reviews)
            </span>
          </div>
        </div>

        <div className={`${PANEL_CLS} p-4`}>
          <div className="text-xs text-slate-500 dark:text-sky-200/75">Positive vs. Negative</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-teal-600 dark:text-teal-300">
              {metrics.positivePct}%
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-sky-100/75">
              {metrics.positive} pos · {metrics.negative} neg
            </span>
          </div>
        </div>

        <div className={`${PANEL_CLS} p-4`}>
          <div className="text-xs text-slate-500 dark:text-sky-200/75">Owner Response Rate</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-950 dark:text-white">
              {metrics.responseRate}%
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-sky-200/70">
              {metrics.replied}/{metrics.total} replied
            </span>
          </div>
        </div>

        <div className={`${PANEL_CLS} p-4`}>
          <div className="text-xs text-slate-500 dark:text-sky-200/75">Unreplied Critical (1–2★)</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold tabular-nums ${
                metrics.criticalUnreplied > 0
                  ? 'text-[#FF5436] dark:text-[#FF8542]'
                  : 'text-teal-600 dark:text-teal-300'
              }`}
            >
              {metrics.criticalUnreplied}
            </span>
            <span className="text-xs text-slate-500 dark:text-sky-200/70">
              {metrics.criticalUnreplied > 0 ? 'Needs immediate reply' : 'All critical handled'}
            </span>
          </div>
        </div>
      </div>

      {/* Workspace Sub-Navigation: Reviews & Sentiment vs. Auto-Reply & Templates */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Reputation Management sections"
          className="inline-flex items-center p-1 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#071636]/90 shadow-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSubView === 'reviews'}
            onClick={() => setActiveSubView('reviews')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeSubView === 'reviews'
                ? 'bg-[#0c2459] text-white dark:bg-[#163a84] shadow-sm'
                : 'text-slate-600 dark:text-sky-100/75 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <MessageSquareReply className="w-3.5 h-3.5" />
            Reviews &amp; Sentiment ({locationScopedReviews.length})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSubView === 'auto_reply'}
            onClick={() => setActiveSubView('auto_reply')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeSubView === 'auto_reply'
                ? 'bg-[#0c2459] text-white dark:bg-[#163a84] shadow-sm'
                : 'text-slate-600 dark:text-sky-100/75 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-[#FF6B1A]" />
            Auto-Reply &amp; Templates ({templates.length})
          </button>
        </div>

        <div className="text-xs font-mono text-slate-500 dark:text-sky-200/75">
          {activeAutoReplyRulesCount}/3 sentiment rules active · {templates.length} saved templates
        </div>
      </div>

      {activeSubView === 'auto_reply' ? (
        <ReputationAutoReplyPanel
          tenantProfile={tenantProfile}
          businessTitle={businessTitle}
          reviews={locationScopedReviews}
          templates={templates}
          rules={rules}
          hasGoogleToken={hasGoogleToken}
          onDataUpdated={(next) =>
            setOverview((prev) =>
              prev
                ? {
                    ...prev,
                    reviews: next.reviews ?? prev.reviews,
                    templates: next.templates ?? prev.templates,
                    rules: next.rules ?? prev.rules,
                    analytics: next.analytics ?? prev.analytics,
                  }
                : prev
            )
          }
          onReloadOverview={loadWorkspaceOverview}
          onNotice={setNotice}
        />
      ) : (
        <>
          {/* D3 Visual Sentiment Analysis Trend Chart */}
          <ReputationSentimentD3Chart
            reviews={locationScopedReviews}
            selectedBucketKey={selectedBucket?.key || null}
            onSelectBucket={setSelectedBucket}
            isDarkMode={isDarkMode}
          />

      {/* Client Reviews Feed & Direct Reply Desk */}
      <section className={`${PANEL_CLS} overflow-hidden`}>
        <div className="p-4 border-b border-blue-100/80 dark:border-sky-300/15 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              Client Reviews &amp; Direct Owner Replies ({filteredReviews.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-sky-200/70">
              {selectedBucket
                ? `Showing reviews from ${selectedBucket.label} · Click "Clear" on the chart to view all dates.`
                : 'Read fetched Google Business Profile reviews, generate brand-aligned drafts, and publish replies.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reviewer or text..."
                className={`${INPUT_CLS} pl-8 w-48`}
              />
            </div>

            <div className="inline-flex items-center p-0.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-blue-50/70 dark:bg-[#071636]/80">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'positive', label: 'Positive' },
                  { id: 'neutral', label: 'Neutral' },
                  { id: 'negative', label: 'Negative' },
                ] as const
              ).map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setSentimentFilter(seg.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    sentimentFilter === seg.id
                      ? 'bg-white dark:bg-[#143373] text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-sky-100/75'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by reply status"
              value={replyFilter}
              onChange={(e) => setReplyFilter(e.target.value as any)}
              className={INPUT_CLS}
            >
              <option value="all">All Replies</option>
              <option value="unreplied">Needs Reply</option>
              <option value="replied">Replied</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-sky-200/70">
            Loading Google Business Profile reviews...
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800 dark:text-white">
              No reviews match the current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSentimentFilter('all');
                setReplyFilter('all');
                setSelectedBucket(null);
              }}
              className="text-xs font-semibold text-[#FF6B1A] dark:text-[#FF8542] hover:underline cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-blue-100/80 dark:divide-sky-300/15">
            {filteredReviews.map((review) => {
              const draftText =
                replyDrafts[review.id] !== undefined
                  ? replyDrafts[review.id]
                  : review.publishedReply || review.aiDraftReply || '';
              const isBusy = submittingId === review.id;
              const isDrafting = draftingAiId === review.id;
              const isPositive = review.starRating >= 4;
              const isNegative = review.starRating <= 2;

              return (
                <article key={review.id} className="p-5 space-y-3">
                  {/* Review Header Metadata (Clean unboxed typography, zero static pills) */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-950 dark:text-white">
                          {review.reviewerName}
                        </span>
                        <span
                          className="inline-flex items-center gap-0.5 text-amber-500"
                          aria-label={`${review.starRating} out of 5 stars`}
                        >
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`w-3.5 h-3.5 ${
                                idx < review.starRating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-sky-200/20'
                              }`}
                            />
                          ))}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isPositive
                              ? 'text-teal-600 dark:text-teal-300'
                              : isNegative
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-300'
                          }`}
                        >
                          {isPositive ? 'Positive' : isNegative ? 'Negative' : 'Neutral'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-sky-200/70 font-mono">
                        <span>{review.locationName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{review.platformSource}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatReviewDate(review.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {review.sourceSyncType === 'google_api_live'
                            ? 'Live Google API'
                            : 'Workspace Synced'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCrossModuleHandoff(review, 'link_crm')}
                        className="inline-flex items-center gap-1 text-slate-600 dark:text-sky-200 hover:text-[#FF6B1A] font-medium cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {review.linkedEntities?.crmRecordId ? 'Linked to CRM' : 'Link CRM'}
                      </button>
                      {isNegative && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleCrossModuleHandoff(review, 'escalate_support')}
                          className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline font-medium cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {review.linkedEntities?.supportTicketId ? 'Escalated' : 'Escalate Support'}
                        </button>
                      )}
                      {onNavigateModule && review.linkedEntities?.supportTicketId && (
                        <button
                          type="button"
                          onClick={() => onNavigateModule('support')}
                          className="text-[#FF6B1A] dark:text-[#FF8542] hover:underline font-semibold cursor-pointer"
                        >
                          View Ticket
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Review Comment */}
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-sky-50/90 max-w-4xl">
                    {review.comment || 'Rating-only review (no written comment provided).'}
                  </p>

                  {/* Published Owner Reply Preview */}
                  {review.publishedReply && (
                    <div className="pt-2 pl-3 border-t border-blue-100/70 dark:border-sky-300/10 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-sky-200/70">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300">
                          <MessageSquareReply className="w-3.5 h-3.5" />
                          Published Owner Reply · {review.repliedBy || 'Owner'}
                          {review.repliedAt ? ` · ${formatReviewDate(review.repliedAt)}` : ''}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setPendingConfirm({ kind: 'delete', review })}
                          className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Reply
                        </button>
                      </div>
                      <p className="text-slate-700 dark:text-sky-100/85">{review.publishedReply}</p>
                    </div>
                  )}

                  {/* Inline Direct Reply Composer */}
                  {(() => {
                    const replyCharCount = draftText.trim().length;
                    const replyTooLong = replyCharCount > GBP_REPLY_MAX_CHARS;
                    return (
                      <div className="pt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={draftText}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                          }
                          placeholder={
                            review.publishedReply
                              ? 'Edit your published Google Business Profile reply...'
                              : `Write a direct reply to ${review.reviewerName}...`
                          }
                          className={`${INPUT_CLS} w-full resize-y ${
                            replyTooLong ? 'border-red-400 dark:border-red-400/70' : ''
                          }`}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isDrafting || isBusy}
                              onClick={() => void handleDraftAiReply(review)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-blue-50/70 dark:bg-[#071636] text-slate-800 dark:text-sky-100 text-xs font-semibold hover:border-[#FF6B1A] cursor-pointer whitespace-nowrap"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-[#FF6B1A]" />
                              {isDrafting ? 'Drafting...' : 'Draft Smart Reply'}
                            </button>

                            {templates.length > 0 && (
                              <div className="inline-flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <select
                                  aria-label={`Apply reply template to ${review.reviewerName}`}
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleApplyTemplateToReview(review, e.target.value);
                                    }
                                  }}
                                  className={`${INPUT_CLS} py-1.5 max-w-[210px]`}
                                >
                                  <option value="">Insert sentiment template...</option>
                                  {templates
                                    .slice()
                                    .sort((a, b) => {
                                      const revSent = isPositive
                                        ? 'positive'
                                        : isNegative
                                          ? 'negative'
                                          : 'neutral';
                                      const aMatch = a.sentimentTarget === revSent ? 0 : 1;
                                      const bMatch = b.sentimentTarget === revSent ? 0 : 1;
                                      return aMatch - bMatch;
                                    })
                                    .map((tpl: GbpReplyTemplateDto) => (
                                      <option key={tpl.id} value={tpl.id}>
                                        [{tpl.sentimentTarget.toUpperCase()}] {tpl.name}
                                      </option>
                                    ))}
                                </select>
                              </div>
                            )}

                            {review.replyStatus === 'queued_approval' && !review.publishedReply && (
                              <span className="text-[11px] font-mono text-amber-600 dark:text-amber-300">
                                Auto-Reply draft awaiting approval
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span
                              className={`text-[11px] font-mono tabular-nums ${
                                replyTooLong
                                  ? 'text-red-600 dark:text-red-400 font-semibold'
                                  : 'text-slate-500 dark:text-sky-200/70'
                              }`}
                            >
                              {replyCharCount.toLocaleString()} / {GBP_REPLY_MAX_CHARS.toLocaleString()} chars
                            </span>

                            <button
                              type="button"
                              disabled={isBusy || !draftText.trim() || replyTooLong}
                              onClick={() =>
                                setPendingConfirm({
                                  kind: 'publish',
                                  review,
                                  replyText: draftText.trim(),
                                })
                              }
                              className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3.5 h-3.5" />
                              {isBusy
                                ? 'Saving...'
                                : review.publishedReply
                                  ? 'Update Reply'
                                  : 'Publish Reply'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </article>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}

      {/* Explicit Confirmation Modal for Publishing / Updating / Deleting Reviews */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gbp-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] p-5 space-y-4 shadow-2xl text-slate-900 dark:text-sky-50">
            <div className="space-y-1">
              <h4 id="gbp-confirm-title" className="text-base font-bold text-slate-950 dark:text-white">
                {pendingConfirm.kind === 'delete'
                  ? `Delete owner reply for ${pendingConfirm.review.reviewerName}?`
                  : pendingConfirm.review.publishedReply
                    ? `Update published reply for ${pendingConfirm.review.reviewerName}?`
                    : `Publish public reply to ${pendingConfirm.review.reviewerName}?`}
              </h4>
              <p className="text-xs text-slate-600 dark:text-sky-100/75">
                {pendingConfirm.kind === 'delete'
                  ? hasGoogleToken && pendingConfirm.review.googleReviewName
                    ? 'This will remove your owner reply from Google Business Profile and revert the review to pending.'
                    : 'This will remove the saved owner reply and revert the review back to pending.'
                  : hasGoogleToken && pendingConfirm.review.googleReviewName
                    ? 'This reply will be posted live to your Google Business Profile listing via the Google Business Profile API.'
                    : 'This reply will be published and logged in your Reputation Management ledger.'}
              </p>
            </div>

            {pendingConfirm.kind === 'publish' && (
              <div className="p-3 rounded-lg border border-blue-100 dark:border-sky-300/20 bg-blue-50/50 dark:bg-[#071636]/80 text-xs text-slate-800 dark:text-sky-100 max-h-40 overflow-y-auto">
                {pendingConfirm.replyText}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 rounded-lg border border-blue-200 dark:border-sky-300/25 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-slate-50 dark:hover:bg-[#12316f] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmedReplyAction()}
                className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  pendingConfirm.kind === 'delete'
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'sz-btn-corenge'
                }`}
              >
                {pendingConfirm.kind === 'delete' ? 'Confirm Delete' : 'Confirm & Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
