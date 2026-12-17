import React, { useEffect, useMemo, useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import { sanitizeExternalUrl } from '../utils/urlSecurity';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Copy,
  Link2,
  MessageCircle,
  Plus,
  Send,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Video,
  X,
  Zap,
  List,
  Grid,
  GripVertical,
  ArrowUp,
  ArrowDown,
  BarChart3,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import { SocialPerformanceTracker } from './SocialPerformanceTracker';
import {
  GrowthChannelConnection,
  KeywordAutomationRule,
  OmnichannelSocialPost,
  ProductItem,
  SocialContentFormat,
  SocialInboxThread,
  SocialNetworkId,
  SocialSurface,
} from '../types';
import {
  DEFAULT_CHANNEL_CONNECTIONS,
  DEFAULT_GROWTH_POSTS,
  DEFAULT_KEYWORD_RULES,
  DEFAULT_SOCIAL_INBOX,
} from '../data/defaultGrowthData';
import {
  deleteGrowthSocialPostFromFirestore,
  deleteKeywordRuleFromFirestore,
  fetchUserRoleFromFirestore,
  saveGrowthChannelToFirestore,
  saveGrowthSocialPostToFirestore,
  saveKeywordRuleToFirestore,
  saveSocialInboxThreadToFirestore,
  subscribeGrowthChannels,
  subscribeGrowthSocialPosts,
  subscribeKeywordRules,
  subscribeSocialInbox,
} from '../firebase/firestoreService';
import { useCurrency } from '../utils/currencyFormatter';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import {
  exportToCsv,
  exportToJson,
  pickBoolean,
  pickList,
  pickNumber,
  pickString,
} from '../utils/dataPortability';

export interface OmnichannelSocialSuiteProps {
  accentColor: string;
  products: ProductItem[];
  onConvertLeadToCrm?: (leadData: {
    patronName: string;
    patronHandle: string;
    platform: SocialNetworkId;
    messageText: string;
    sourcePostTitle: string;
  }) => void;
}

type SuiteSection = 'calendar' | 'automation' | 'accounts' | 'performance';

const STORAGE_KEYS = {
  posts: 'sest_growth_social_posts_v1',
  keywordRules: 'sest_growth_keyword_rules_v1',
  inbox: 'sest_growth_social_inbox_v1',
  channels: 'sest_growth_channels_v1',
};

const SOCIAL_NETWORKS: SocialNetworkId[] = ['facebook', 'instagram', 'twitter', 'linkedin', 'youtube'];

const PLATFORM_META: Record<
  SocialNetworkId,
  { label: string; short: string; colorClass: string; borderClass: string }
> = {
  facebook: {
    label: 'Facebook',
    short: 'FB',
    colorClass: 'text-blue-700 dark:text-blue-400',
    borderClass: 'border-blue-300 dark:border-blue-800/60',
  },
  instagram: {
    label: 'Instagram',
    short: 'IG',
    colorClass: 'text-pink-700 dark:text-pink-400',
    borderClass: 'border-pink-300 dark:border-pink-800/60',
  },
  twitter: {
    label: 'X (Twitter)',
    short: 'X',
    colorClass: 'text-neutral-900 dark:text-neutral-100',
    borderClass: 'border-neutral-400 dark:border-neutral-700',
  },
  linkedin: {
    label: 'LinkedIn',
    short: 'IN',
    colorClass: 'text-sky-700 dark:text-sky-400',
    borderClass: 'border-sky-300 dark:border-sky-800/60',
  },
  youtube: {
    label: 'YouTube',
    short: 'YT',
    colorClass: 'text-red-700 dark:text-red-400',
    borderClass: 'border-red-300 dark:border-red-800/60',
  },
};

const SURFACE_LABELS: Record<SocialSurface, string> = {
  direct_message: 'Direct Message',
  post_comment: 'Post Comment',
  reel_comment: 'Reel Comment',
  youtube_short: 'YouTube Short',
};

const FORMAT_LABELS: Record<SocialContentFormat, string> = {
  feed_post: 'Feed Post',
  reel_short: 'Reel / YouTube Short',
  carousel: 'Carousel',
  story: 'Story',
  thread: 'X Thread',
  video: 'Long-Form Video',
};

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

export const OmnichannelSocialSuite: React.FC<OmnichannelSocialSuiteProps> = ({
  products,
  onConvertLeadToCrm,
}) => {
  const { formatPrice } = useCurrency();

  const [activeSection, setActiveSection] = useState<SuiteSection>('accounts');
  const [notice, setNotice] = useState<string | null>(null);

  // Core Persisted State
  const [channels, setChannels] = useState<GrowthChannelConnection[]>(() =>
    loadStored(STORAGE_KEYS.channels, DEFAULT_CHANNEL_CONNECTIONS)
  );
  const [socialPosts, setSocialPosts] = useState<OmnichannelSocialPost[]>(() =>
    loadStored(STORAGE_KEYS.posts, DEFAULT_GROWTH_POSTS)
  );
  const [keywordRules, setKeywordRules] = useState<KeywordAutomationRule[]>(() =>
    loadStored(STORAGE_KEYS.keywordRules, DEFAULT_KEYWORD_RULES)
  );
  const [inboxThreads, setInboxThreads] = useState<SocialInboxThread[]>(() =>
    loadStored(STORAGE_KEYS.inbox, DEFAULT_SOCIAL_INBOX)
  );

  // Persist locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.channels, JSON.stringify(channels));
    } catch {}
  }, [channels]);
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

  // Firestore Realtime Sync guarded by auth + staff role check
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
        subscribeGrowthChannels((items) => {
          if (items.length > 0) setChannels(items);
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
      ];
    });

    return () => {
      active = false;
      unsubs.forEach((fn) => fn());
    };
  }, []);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4200);
  };

  // ====================================================================
  // OAuth Popup Bridge Listener (/auth/callback postMessage)
  // ====================================================================
  const [configuringChannelId, setConfiguringChannelId] = useState<SocialNetworkId | null>(null);
  const [channelConfigDraft, setChannelConfigDraft] = useState({
    handleOrAccount: '',
    pageOrChannelId: '',
  });
  const [pendingOAuthLink, setPendingOAuthLink] = useState<{ label: string; url: string } | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        const prov = event.data.provider as SocialNetworkId;
        if (!SOCIAL_NETWORKS.includes(prov)) return;
        setChannels((prev) =>
          prev.map((ch) =>
            ch.id === prov
              ? {
                  ...ch,
                  connected: true,
                  connectionMode: 'oauth_live',
                  lastSyncAt: 'Connected via OAuth 2.0 just now',
                }
              : ch
          )
        );
        showToast(`${PLATFORM_META[prov].label} connected via live OAuth 2.0.`);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const handleConnectOAuth = async (channel: GrowthChannelConnection) => {
    const providerKey = channel.id === 'google_gbp' ? 'google_gbp' : channel.id;
    try {
      const res = await authorizedFetch(`/api/oauth/${providerKey}/url`);
      const data = await res.json();
      if (data.configured && data.url) {
        setPendingOAuthLink({ label: channel.displayName, url: data.url });
        showToast(`OAuth link generated for ${channel.displayName}. Click "Authorize OAuth" below to continue.`);
        return;
      }
    } catch {}

    // YouTube uses Google OAuth scope via Firebase GoogleAuthProvider when direct OAuth client isn't provisioned
    if (channel.id === 'youtube') {
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const updated: GrowthChannelConnection = {
          ...channel,
          connected: true,
          connectionMode: 'oauth_live',
          handleOrAccount: result.user.displayName || result.user.email || channel.handleOrAccount,
          lastSyncAt: 'Google / YouTube OAuth active just now',
        };
        setChannels((prev) => prev.map((c) => (c.id === channel.id ? updated : c)));
        if (auth.currentUser) saveGrowthChannelToFirestore(updated).catch(() => {});
        showToast(`Connected YouTube Studio via Google OAuth (${updated.handleOrAccount}).`);
        return;
      } catch {}
    }

    // Otherwise open inline token/Page ID config for Sandbox / Access Token mode
    setConfiguringChannelId(channel.id as SocialNetworkId);
    setChannelConfigDraft({
      handleOrAccount: channel.handleOrAccount,
      pageOrChannelId: channel.pageOrChannelId || '',
    });
    showToast(
      `OAuth client env vars not set for ${channel.displayName} — configure Page/Channel ID & Token inline.`
    );
  };

  const handleSaveChannelConfig = (channelId: SocialNetworkId) => {
    const updatedList = channels.map((c) => {
      if (c.id !== channelId) return c;
      const next: GrowthChannelConnection = {
        ...c,
        connected: true,
        connectionMode: 'token_configured',
        handleOrAccount: channelConfigDraft.handleOrAccount.trim() || c.handleOrAccount,
        pageOrChannelId: channelConfigDraft.pageOrChannelId.trim() || c.pageOrChannelId,
        lastSyncAt: 'Synced just now',
      };
      if (auth.currentUser) saveGrowthChannelToFirestore(next).catch(() => {});
      return next;
    });
    setChannels(updatedList);
    setConfiguringChannelId(null);
    showToast(`Saved ${PLATFORM_META[channelId].label} account configuration.`);
  };

  const handleToggleDisconnectChannel = (channel: GrowthChannelConnection) => {
    const updated: GrowthChannelConnection = {
      ...channel,
      connected: !channel.connected,
      lastSyncAt: !channel.connected ? 'Reconnected just now' : 'Disconnected',
    };
    setChannels((prev) => prev.map((c) => (c.id === channel.id ? updated : c)));
    if (auth.currentUser) saveGrowthChannelToFirestore(updated).catch(() => {});
    showToast(
      updated.connected
        ? `Reconnected ${channel.displayName}.`
        : `Disconnected ${channel.displayName}.`
    );
  };

  const handleToggleWebhookAutoReply = (channel: GrowthChannelConnection) => {
    const updated: GrowthChannelConnection = {
      ...channel,
      webhookAutoReplyEnabled: !channel.webhookAutoReplyEnabled,
    };
    setChannels((prev) => prev.map((c) => (c.id === channel.id ? updated : c)));
    if (auth.currentUser) saveGrowthChannelToFirestore(updated).catch(() => {});
    showToast(
      `${channel.displayName} webhook auto-reply ${
        updated.webhookAutoReplyEnabled ? 'enabled' : 'paused'
      }.`
    );
  };

  // ====================================================================
  // Calendar Grid & Omnichannel Post Composer State
  // ====================================================================
  const [calendarViewMode, setCalendarViewMode] = useState<'calendar' | 'timeline'>('calendar');
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>({
    year: 2026,
    month: 10, // 0-indexed -> 10 = November 2026
  });
  const [networkFilter, setNetworkFilter] = useState<SocialNetworkId | 'all'>('all');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [isAiWritingPost, setIsAiWritingPost] = useState(false);

  const [postDraft, setPostDraft] = useState<{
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
    hashtags: '#SuccezoBusinessOS #IndiaBusiness #DigitalCommerce',
    firstCommentCta: 'Comment "PRICE" for transparent INR pricing and availability.',
    reelScriptHook: '',
    youtubeTags: 'Succezo Business OS, Digital Commerce, India Business',
    youtubePrivacy: 'public',
    mediaLabel: 'Vertical 9:16 Studio Master',
    productTagId: '',
    scheduledDate: '2026-11-18 19:00',
  });

  const socialChannels = useMemo(
    () => channels.filter((c) => SOCIAL_NETWORKS.includes(c.id as SocialNetworkId)),
    [channels]
  );

  const filteredPosts = useMemo(() => {
    if (networkFilter === 'all') return socialPosts;
    return socialPosts.filter((p) => p.platforms.includes(networkFilter));
  }, [socialPosts, networkFilter]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calendarMonth.year, calendarMonth.month, 1).getDay();
    const daysInMonth = new Date(calendarMonth.year, calendarMonth.month + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr: string }> = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, dateStr: `pad-${i}` });
    }
    const mm = String(calendarMonth.month + 1).padStart(2, '0');
    for (let d = 1; d <= daysInMonth; d++) {
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, dateStr: `${calendarMonth.year}-${mm}-${dd}` });
    }
    return cells;
  }, [calendarMonth]);

  const monthLabel = useMemo(() => {
    return new Date(calendarMonth.year, calendarMonth.month, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }, [calendarMonth]);

  const handleGenerateAiPostCopy = async () => {
    const taggedProduct = products.find((p) => p.id === postDraft.productTagId);
    const topic =
      postDraft.title.trim() ||
      taggedProduct?.title ||
      'Succezo POS Pro & GST Billing Suite Launch in Mumbai & Bengaluru';
    setIsAiWritingPost(true);
    try {
      const res = await authorizedFetch('/api/growth/ai/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskType: 'social_caption',
          brandName: 'Succezo Business OS',
          inputText: `${topic}${
            taggedProduct ? ` (INR Price: ${formatPrice(taggedProduct.price)})` : ''
          } for ${postDraft.platforms.join(', ')} (${FORMAT_LABELS[postDraft.format]})`,
          tone: 'Executive Modern',
        }),
      });
      const data = await res.json();
      if (data.success && data.reply) {
        setPostDraft((prev) => ({
          ...prev,
          title: prev.title || topic,
          caption: data.reply,
          reelScriptHook:
            prev.format === 'reel_short' || prev.format === 'video'
              ? `0–3s Feature showcase of ${topic.slice(0, 32)} + "Comment PRICE for confidential INR quote."`
              : prev.reelScriptHook,
        }));
        showToast('AI crafted omnichannel copy tailored to your selected networks.');
      }
    } catch {
      setPostDraft((prev) => ({
        ...prev,
        title: prev.title || topic,
        caption: `Introducing ${topic}. Built with verified GST invoicing, offline resilience, and nationwide insured fulfillment across India. Comment "PRICE" to receive our INR catalog quote directly in DM.`,
      }));
    } finally {
      setIsAiWritingPost(false);
    }
  };

  const handleSubmitSocialPost = async (publishNow: boolean) => {
    if (!postDraft.title.trim() || !postDraft.caption.trim() || postDraft.platforms.length === 0) {
      showToast('Select at least 1 social network and provide a title and caption.');
      return;
    }
    const newPost: OmnichannelSocialPost = {
      id: `gpost-${Date.now().toString(36)}`,
      title: postDraft.title.trim(),
      platforms: postDraft.platforms,
      format: postDraft.format,
      caption: postDraft.caption.trim(),
      hashtags: postDraft.hashtags.trim(),
      firstCommentCta: postDraft.firstCommentCta.trim() || undefined,
      reelScriptHook: postDraft.reelScriptHook.trim() || undefined,
      youtubeTags: postDraft.platforms.includes('youtube') ? postDraft.youtubeTags : undefined,
      youtubePrivacy: postDraft.platforms.includes('youtube') ? postDraft.youtubePrivacy : undefined,
      mediaLabel: postDraft.mediaLabel.trim() || 'Studio Visual',
      productTagId: postDraft.productTagId || undefined,
      scheduledDate: publishNow
        ? new Date().toISOString().slice(0, 16).replace('T', ' ')
        : postDraft.scheduledDate,
      status: publishNow ? 'published' : 'scheduled',
      metrics: publishNow
        ? { impressions: 420, likes: 38, comments: 6, shares: 4, saves: 12 }
        : { impressions: 0, likes: 0, comments: 0, shares: 0, saves: 0 },
      createdAt: new Date().toISOString().slice(0, 10),
    };

    try {
      await authorizedFetch('/api/growth/social/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newPost),
      });
    } catch {}

    setSocialPosts((prev) => [newPost, ...prev]);
    if (auth.currentUser) {
      saveGrowthSocialPostToFirestore(newPost).catch(() => {});
    }
    setPostDraft((prev) => ({
      ...prev,
      title: '',
      caption: '',
      reelScriptHook: '',
    }));
    showToast(
      publishNow
        ? `Published immediately across ${newPost.platforms.map((p) => PLATFORM_META[p].short).join(' · ')}.`
        : `Scheduled "${newPost.title}" on Calendar (${newPost.scheduledDate}).`
    );
  };

  const handlePublishScheduledNow = async (post: OmnichannelSocialPost) => {
    const updated: OmnichannelSocialPost = {
      ...post,
      status: 'published',
      metrics: {
        impressions: Math.max(post.metrics.impressions, 540),
        likes: Math.max(post.metrics.likes, 44),
        comments: Math.max(post.metrics.comments, 9),
        shares: Math.max(post.metrics.shares, 5),
        saves: Math.max(post.metrics.saves, 14),
      },
    };
    try {
      await authorizedFetch('/api/growth/social/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated),
      });
    } catch {}
    setSocialPosts((prev) => prev.map((p) => (p.id === post.id ? updated : p)));
    if (auth.currentUser) saveGrowthSocialPostToFirestore(updated).catch(() => {});
    showToast(`Dispatched "${post.title}" across ${post.platforms.join(', ')}.`);
  };

  const handleDeleteSocialPost = (postId: string) => {
    setSocialPosts((prev) => prev.filter((p) => p.id !== postId));
    if (selectedPostId === postId) setSelectedPostId(null);
    if (auth.currentUser) deleteGrowthSocialPostFromFirestore(postId).catch(() => {});
    showToast('Removed post from omnichannel calendar.');
  };

  // Drag-and-Drop Calendar Rescheduling & Queue Reordering State
  const [draggedPostId, setDraggedPostId] = useState<string | null>(null);
  const [dragOverDateStr, setDragOverDateStr] = useState<string | null>(null);
  const [dragOverPostId, setDragOverPostId] = useState<string | null>(null);

  const handleDropPostOnDate = (targetDateStr: string) => {
    if (!draggedPostId) return;
    const dragged = socialPosts.find((p) => p.id === draggedPostId);
    setDraggedPostId(null);
    setDragOverDateStr(null);
    setDragOverPostId(null);
    if (!dragged) return;
    if (dragged.status === 'published') {
      showToast('Published posts are locked. Only scheduled or draft posts can be moved.');
      return;
    }
    const existingTime = dragged.scheduledDate.split(' ')[1] || '19:00';
    const nextDateTime = `${targetDateStr} ${existingTime}`;
    if (nextDateTime === dragged.scheduledDate) return;

    const updated: OmnichannelSocialPost = { ...dragged, scheduledDate: nextDateTime };
    setSocialPosts((prev) => prev.map((p) => (p.id === dragged.id ? updated : p)));
    if (auth.currentUser) {
      saveGrowthSocialPostToFirestore(updated).catch(() => {});
    }
    showToast(`Rescheduled "${dragged.title}" to ${nextDateTime}.`);
  };

  const handleReorderPendingPosts = (sourceId: string, targetId: string) => {
    setDraggedPostId(null);
    setDragOverDateStr(null);
    setDragOverPostId(null);
    if (!sourceId || !targetId || sourceId === targetId) return;

    const sourceIdx = socialPosts.findIndex((p) => p.id === sourceId);
    const targetIdx = socialPosts.findIndex((p) => p.id === targetId);
    if (sourceIdx === -1 || targetIdx === -1) return;

    const sourcePost = socialPosts[sourceIdx];
    const targetPost = socialPosts[targetIdx];
    if (sourcePost.status === 'published' || targetPost.status === 'published') {
      showToast('Only pending (scheduled or draft) posts can be reordered.');
      return;
    }

    const reordered = [...socialPosts];
    const [removed] = reordered.splice(sourceIdx, 1);
    reordered.splice(targetIdx, 0, removed);

    // Swap scheduled slots between pending items so timeline & calendar reflect priority order cleanly
    const swappedSource: OmnichannelSocialPost = {
      ...removed,
      scheduledDate: targetPost.scheduledDate,
    };
    const swappedTarget: OmnichannelSocialPost = {
      ...targetPost,
      scheduledDate: sourcePost.scheduledDate,
    };
    const finalPosts = reordered.map((p) =>
      p.id === swappedSource.id
        ? swappedSource
        : p.id === swappedTarget.id
        ? swappedTarget
        : p
    );

    setSocialPosts(finalPosts);
    if (auth.currentUser) {
      saveGrowthSocialPostToFirestore(swappedSource).catch(() => {});
      saveGrowthSocialPostToFirestore(swappedTarget).catch(() => {});
    }
    showToast(
      `Reordered queue: "${swappedSource.title}" moved to slot ${swappedSource.scheduledDate}.`
    );
  };

  const handleMovePendingPostStep = (postId: string, direction: -1 | 1) => {
    const pendingList = filteredPosts.filter((p) => p.status !== 'published');
    const idx = pendingList.findIndex((p) => p.id === postId);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= pendingList.length) return;
    handleReorderPendingPosts(postId, pendingList[swapIdx].id);
  };

  // ====================================================================
  // Multi-Select & Data Portability (Import / Export / Bulk Actions)
  // ====================================================================
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>([]);
  const [selectedQueuePostIds, setSelectedQueuePostIds] = useState<string[]>([]);
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>([]);
  const [selectedInboxIds, setSelectedInboxIds] = useState<string[]>([]);

  const handleBulkToggleChannels = (connect: boolean) => {
    if (selectedChannelIds.length === 0) return;
    setChannels((prev) =>
      prev.map((ch) => {
        if (!selectedChannelIds.includes(ch.id)) return ch;
        const next: GrowthChannelConnection = {
          ...ch,
          connected: connect,
          lastSyncAt: connect ? 'Bulk synced just now' : 'Disconnected',
        };
        if (auth.currentUser) saveGrowthChannelToFirestore(next).catch(() => {});
        return next;
      })
    );
    showToast(`${connect ? 'Connected' : 'Disconnected'} ${selectedChannelIds.length} channels.`);
    setSelectedChannelIds([]);
  };

  const handleBulkToggleChannelWebhooks = (enable: boolean) => {
    if (selectedChannelIds.length === 0) return;
    setChannels((prev) =>
      prev.map((ch) => {
        if (!selectedChannelIds.includes(ch.id)) return ch;
        const next: GrowthChannelConnection = { ...ch, webhookAutoReplyEnabled: enable };
        if (auth.currentUser) saveGrowthChannelToFirestore(next).catch(() => {});
        return next;
      })
    );
    showToast(`${enable ? 'Enabled' : 'Paused'} webhooks on ${selectedChannelIds.length} channels.`);
    setSelectedChannelIds([]);
  };

  const handleImportChannels = (rows: Record<string, any>[]) => {
    const importedIds = new Set<string>();
    setChannels((prev) => {
      const updated = prev.map((ch) => {
        const match = rows.find(
          (r) =>
            pickString(r, ['id', 'platform', 'network']).toLowerCase() === ch.id.toLowerCase() ||
            pickString(r, ['displayName', 'name']).toLowerCase() === ch.displayName.toLowerCase()
        );
        if (!match) return ch;
        importedIds.add(ch.id);
        const next: GrowthChannelConnection = {
          ...ch,
          handleOrAccount: pickString(match, ['handleOrAccount', 'handle', 'account'], ch.handleOrAccount),
          pageOrChannelId: pickString(match, ['pageOrChannelId', 'pageId', 'channelId'], ch.pageOrChannelId || ''),
          connected: pickBoolean(match, ['connected', 'active'], ch.connected),
          webhookAutoReplyEnabled: pickBoolean(match, ['webhookAutoReplyEnabled', 'webhook'], ch.webhookAutoReplyEnabled),
          lastSyncAt: 'Imported configuration',
        };
        if (auth.currentUser) saveGrowthChannelToFirestore(next).catch(() => {});
        return next;
      });
      return updated;
    });
    showToast(`Imported configuration updates for ${importedIds.size} social channel(s).`);
  };

  const handleImportSocialPosts = (rows: Record<string, any>[]) => {
    const parsed: OmnichannelSocialPost[] = rows
      .map((r, i) => {
        const title = pickString(r, ['title', 'campaign', 'subject', 'headline']);
        const caption = pickString(r, ['caption', 'body', 'content', 'text']);
        if (!title && !caption) return null;
        const rawPlatforms = pickList(r, ['platforms', 'networks', 'channels']).map((p) =>
          p.toLowerCase() as SocialNetworkId
        );
        const validPlatforms = rawPlatforms.filter((p) => SOCIAL_NETWORKS.includes(p));
        const formatRaw = pickString(r, ['format', 'type'], 'feed_post') as SocialContentFormat;
        const validFormats: SocialContentFormat[] = [
          'feed_post',
          'reel_short',
          'carousel',
          'story',
          'thread',
          'video',
        ];
        const statusRaw = pickString(r, ['status'], 'scheduled');
        const status: OmnichannelSocialPost['status'] =
          statusRaw === 'published' || statusRaw === 'draft' ? statusRaw : 'scheduled';
        const post: OmnichannelSocialPost = {
          id: pickString(r, ['id'], `gpost-imp-${Date.now().toString(36)}-${i}`),
          title: title || caption.slice(0, 48),
          platforms: validPlatforms.length > 0 ? validPlatforms : ['instagram', 'facebook'],
          format: validFormats.includes(formatRaw) ? formatRaw : 'feed_post',
          caption: caption || title,
          hashtags: pickString(r, ['hashtags', 'tags'], '#MaisonSEST #HauteHorlogerie'),
          firstCommentCta: pickString(r, ['firstCommentCta', 'cta']) || undefined,
          reelScriptHook: pickString(r, ['reelScriptHook', 'hook']) || undefined,
          mediaLabel: pickString(r, ['mediaLabel', 'media'], 'Studio Visual'),
          scheduledDate: pickString(r, ['scheduledDate', 'schedule', 'date'], '2026-11-22 19:00'),
          status,
          metrics: {
            impressions: pickNumber(r, ['impressions', 'reach'], 0),
            likes: pickNumber(r, ['likes'], 0),
            comments: pickNumber(r, ['comments'], 0),
            shares: pickNumber(r, ['shares'], 0),
            saves: pickNumber(r, ['saves'], 0),
          },
          createdAt: pickString(r, ['createdAt'], new Date().toISOString().slice(0, 10)),
        };
        if (auth.currentUser) saveGrowthSocialPostToFirestore(post).catch(() => {});
        return post;
      })
      .filter((p): p is OmnichannelSocialPost => p !== null);

    if (parsed.length === 0) {
      showToast('No valid posts found in imported file (needs title or caption).');
      return;
    }
    setSocialPosts((prev) => [...parsed, ...prev]);
    showToast(`Imported ${parsed.length} post(s) into Omnichannel Calendar.`);
  };

  const handleBulkPublishPosts = async () => {
    if (selectedQueuePostIds.length === 0) return;
    const targets = socialPosts.filter((p) => selectedQueuePostIds.includes(p.id) && p.status !== 'published');
    for (const post of targets) {
      await handlePublishScheduledNow(post);
    }
    showToast(`Dispatched ${targets.length} selected post(s) immediately.`);
    setSelectedQueuePostIds([]);
  };

  const handleBulkShiftPostsDay = (daysDelta: number) => {
    if (selectedQueuePostIds.length === 0) return;
    setSocialPosts((prev) =>
      prev.map((p) => {
        if (!selectedQueuePostIds.includes(p.id) || p.status === 'published') return p;
        const [datePart, timePart = '19:00'] = p.scheduledDate.split(' ');
        const dt = new Date(`${datePart}T00:00:00`);
        if (Number.isNaN(dt.getTime())) return p;
        dt.setDate(dt.getDate() + daysDelta);
        const nextDate = `${dt.toISOString().slice(0, 10)} ${timePart}`;
        const updated = { ...p, scheduledDate: nextDate };
        if (auth.currentUser) saveGrowthSocialPostToFirestore(updated).catch(() => {});
        return updated;
      })
    );
    showToast(`Shifted ${selectedQueuePostIds.length} scheduled post(s) by +${daysDelta} day.`);
    setSelectedQueuePostIds([]);
  };

  const handleBulkDeletePosts = () => {
    if (selectedQueuePostIds.length === 0) return;
    const count = selectedQueuePostIds.length;
    selectedQueuePostIds.forEach((id) => {
      if (auth.currentUser) deleteGrowthSocialPostFromFirestore(id).catch(() => {});
    });
    setSocialPosts((prev) => prev.filter((p) => !selectedQueuePostIds.includes(p.id)));
    if (selectedPostId && selectedQueuePostIds.includes(selectedPostId)) setSelectedPostId(null);
    setSelectedQueuePostIds([]);
    showToast(`Deleted ${count} post(s) from omnichannel calendar.`);
  };

  const handleImportKeywordRules = (rows: Record<string, any>[]) => {
    const parsed: KeywordAutomationRule[] = rows
      .map((r, i) => {
        const name = pickString(r, ['name', 'ruleName', 'title']);
        const keywords = pickList(r, ['keywords', 'triggers', 'terms']).map((k) => k.toLowerCase());
        if (!name && keywords.length === 0) return null;
        const platformsRaw = pickList(r, ['platforms', 'networks']).map((p) => p.toLowerCase() as SocialNetworkId);
        const platforms = platformsRaw.filter((p) => SOCIAL_NETWORKS.includes(p));
        const surfacesRaw = pickList(r, ['surfaces']).map((s) => s.toLowerCase() as SocialSurface);
        const validSurfaces: SocialSurface[] = ['direct_message', 'post_comment', 'reel_comment', 'youtube_short'];
        const surfaces = surfacesRaw.filter((s) => validSurfaces.includes(s));
        const rule: KeywordAutomationRule = {
          id: pickString(r, ['id'], `kw-imp-${Date.now().toString(36)}-${i}`),
          name: name || `Imported Trigger ${i + 1}`,
          enabled: pickBoolean(r, ['enabled', 'active'], true),
          platforms: platforms.length > 0 ? platforms : ['instagram', 'facebook'],
          surfaces: surfaces.length > 0 ? surfaces : ['reel_comment', 'direct_message'],
          matchMode: (['contains', 'exact', 'regex'].includes(pickString(r, ['matchMode']))
            ? pickString(r, ['matchMode'])
            : 'contains') as KeywordAutomationRule['matchMode'],
          keywords: keywords.length > 0 ? keywords : ['price'],
          actionMode:
            pickString(r, ['actionMode']) === 'approval_queue' ? 'approval_queue' : 'auto_send',
          useGeminiAi: pickBoolean(r, ['useGeminiAi', 'aiEnabled'], true),
          tone: (pickString(r, ['tone'], 'Executive Luxury') as KeywordAutomationRule['tone']),
          publicReplyTemplate: pickString(
            r,
            ['publicReplyTemplate', 'publicReply'],
            'Thank you @{{handle}} — please check your DM for private details.'
          ),
          dmFollowUpTemplate: pickString(
            r,
            ['dmFollowUpTemplate', 'dmReply'],
            'Namaste {{name}}, thank you for connecting with Succezo Business OS!'
          ),
          ctaUrl: pickString(r, ['ctaUrl']) || undefined,
          triggeredCount: pickNumber(r, ['triggeredCount', 'triggers'], 0),
        };
        if (auth.currentUser) saveKeywordRuleToFirestore(rule).catch(() => {});
        return rule;
      })
      .filter((x): x is KeywordAutomationRule => x !== null);

    if (parsed.length === 0) {
      showToast('No valid keyword rules found in file.');
      return;
    }
    setKeywordRules((prev) => [...parsed, ...prev]);
    showToast(`Imported ${parsed.length} keyword automation rule(s).`);
  };

  const handleBulkToggleRules = (enable: boolean) => {
    if (selectedRuleIds.length === 0) return;
    setKeywordRules((prev) =>
      prev.map((r) => {
        if (!selectedRuleIds.includes(r.id)) return r;
        const updated = { ...r, enabled: enable };
        if (auth.currentUser) saveKeywordRuleToFirestore(updated).catch(() => {});
        return updated;
      })
    );
    showToast(`${enable ? 'Enabled' : 'Paused'} ${selectedRuleIds.length} keyword rule(s).`);
    setSelectedRuleIds([]);
  };

  const handleBulkDeleteRules = () => {
    if (selectedRuleIds.length === 0) return;
    const count = selectedRuleIds.length;
    selectedRuleIds.forEach((id) => {
      if (auth.currentUser) deleteKeywordRuleFromFirestore(id).catch(() => {});
    });
    setKeywordRules((prev) => prev.filter((r) => !selectedRuleIds.includes(r.id)));
    setSelectedRuleIds([]);
    showToast(`Deleted ${count} keyword rule(s).`);
  };

  const handleImportInboxThreads = (rows: Record<string, any>[]) => {
    const parsed: SocialInboxThread[] = rows
      .map((r, i) => {
        const patronName = pickString(r, ['patronName', 'name', 'author', 'customer']);
        const messageText = pickString(r, ['message', 'text', 'comment', 'body', 'sourcePostTitle']);
        if (!patronName && !messageText) return null;
        const platRaw = pickString(r, ['platform', 'network'], 'instagram').toLowerCase() as SocialNetworkId;
        const platform = SOCIAL_NETWORKS.includes(platRaw) ? platRaw : 'instagram';
        const surfRaw = pickString(r, ['surface'], 'direct_message').toLowerCase() as SocialSurface;
        const validSurfaces: SocialSurface[] = ['direct_message', 'post_comment', 'reel_comment', 'youtube_short'];
        const surface = validSurfaces.includes(surfRaw) ? surfRaw : 'direct_message';
        const thread: SocialInboxThread = {
          id: pickString(r, ['id'], `th-imp-${Date.now().toString(36)}-${i}`),
          platform,
          surface,
          patronName: patronName || `Patron ${i + 1}`,
          patronHandle: pickString(r, ['patronHandle', 'handle'], '@patron'),
          sourcePostTitle: pickString(r, ['sourcePostTitle', 'postTitle'], 'Imported Social Inquiry'),
          status: (['unread', 'auto_replied', 'queued_approval', 'resolved'].includes(pickString(r, ['status']))
            ? pickString(r, ['status'])
            : 'unread') as SocialInboxThread['status'],
          matchedRuleName: pickString(r, ['matchedRuleName']) || undefined,
          messages: Array.isArray(r.messages) && r.messages.length > 0
            ? r.messages
            : [
                {
                  id: `m-imp-${Date.now().toString(36)}-${i}`,
                  sender: 'patron',
                  authorName: patronName || 'Patron',
                  text: messageText || 'Requesting allocation details',
                  timestamp: 'Imported',
                  deliveryChannel: surface === 'direct_message' ? 'direct_message' : 'public_comment',
                },
              ],
          updatedAt: pickString(r, ['updatedAt'], 'Imported just now'),
        };
        if (auth.currentUser) saveSocialInboxThreadToFirestore(thread).catch(() => {});
        return thread;
      })
      .filter((t): t is SocialInboxThread => t !== null);

    if (parsed.length === 0) {
      showToast('No valid inbox threads found in imported file.');
      return;
    }
    setInboxThreads((prev) => [...parsed, ...prev]);
    showToast(`Imported ${parsed.length} thread(s) into Unified Inbox.`);
  };

  const handleBulkApproveInbox = () => {
    const targets = inboxThreads.filter(
      (t) => selectedInboxIds.includes(t.id) && t.status === 'queued_approval'
    );
    targets.forEach((t) => handleApproveQueuedInboxThread(t));
    showToast(`Approved ${targets.length} queued inbox thread(s).`);
    setSelectedInboxIds([]);
  };

  const handleBulkResolveInbox = () => {
    if (selectedInboxIds.length === 0) return;
    setInboxThreads((prev) =>
      prev.map((t) => {
        if (!selectedInboxIds.includes(t.id)) return t;
        const updated: SocialInboxThread = { ...t, status: 'resolved', updatedAt: 'Resolved via bulk' };
        if (auth.currentUser) saveSocialInboxThreadToFirestore(updated).catch(() => {});
        return updated;
      })
    );
    showToast(`Marked ${selectedInboxIds.length} thread(s) resolved.`);
    setSelectedInboxIds([]);
  };

  const handleBulkConvertInboxToCrm = () => {
    if (!onConvertLeadToCrm || selectedInboxIds.length === 0) return;
    const targets = inboxThreads.filter((t) => selectedInboxIds.includes(t.id) && !t.leadCaptured);
    targets.forEach((thread) => {
      onConvertLeadToCrm({
        patronName: thread.patronName,
        patronHandle: thread.patronHandle,
        platform: thread.platform,
        messageText: thread.messages[0]?.text || thread.sourcePostTitle,
        sourcePostTitle: thread.sourcePostTitle,
      });
    });
    setInboxThreads((prev) =>
      prev.map((t) => {
        if (!selectedInboxIds.includes(t.id)) return t;
        const updated = { ...t, leadCaptured: true };
        if (auth.currentUser) saveSocialInboxThreadToFirestore(updated).catch(() => {});
        return updated;
      })
    );
    showToast(`Converted ${targets.length} social thread(s) to CRM Leads.`);
    setSelectedInboxIds([]);
  };

  const handleBulkDeleteInbox = () => {
    if (selectedInboxIds.length === 0) return;
    const count = selectedInboxIds.length;
    setInboxThreads((prev) => prev.filter((t) => !selectedInboxIds.includes(t.id)));
    setSelectedInboxIds([]);
    showToast(`Removed ${count} thread(s) from Unified Inbox view.`);
  };

  // ====================================================================
  // Keyword-Based DM & Comment Automation + Inbox Simulator State
  // ====================================================================
  const [newRule, setNewRule] = useState<{
    name: string;
    platforms: SocialNetworkId[];
    surfaces: SocialSurface[];
    matchMode: 'contains' | 'exact' | 'regex';
    keywordsCsv: string;
    actionMode: 'auto_send' | 'approval_queue';
    useGeminiAi: boolean;
    tone: KeywordAutomationRule['tone'];
    publicReplyTemplate: string;
    dmFollowUpTemplate: string;
    ctaUrl: string;
  }>({
    name: '',
    platforms: ['instagram', 'facebook', 'youtube'],
    surfaces: ['reel_comment', 'post_comment', 'direct_message'],
    matchMode: 'contains',
    keywordsCsv: 'vip, pricing, demo',
    actionMode: 'auto_send',
    useGeminiAi: true,
    tone: 'Concierge Helpful',
    publicReplyTemplate: 'Thank you, @{{handle}}! We sent the pricing & details to your inbox.',
    dmFollowUpTemplate:
      'Namaste {{name}}, thank you for messaging us! Our Mumbai & Bengaluru teams can host your product demo this week.',
    ctaUrl: 'https://succezo.app/book',
  });

  const [inboxFilter, setInboxFilter] = useState<'all' | 'queued_approval' | 'auto_replied' | 'unread'>('all');
  const [manualDmReply, setManualDmReply] = useState<Record<string, string>>({});
  const [simulator, setSimulator] = useState({
    platform: 'instagram' as SocialNetworkId,
    surface: 'reel_comment' as SocialSurface,
    patronName: 'Ishaan Verma',
    patronHandle: '@ishaan.v',
    text: 'Can you share the PRICE in INR for the Succezo POS Pro Terminal?',
  });
  const [isSimulatingKw, setIsSimulatingKw] = useState(false);

  const handleCreateKeywordRule = (e: React.FormEvent) => {
    e.preventDefault();
    const kwList = newRule.keywordsCsv
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (!newRule.name.trim() || kwList.length === 0 || newRule.platforms.length === 0) {
      showToast('Provide rule name, target platforms, and at least one keyword.');
      return;
    }
    const created: KeywordAutomationRule = {
      id: `kw-${Date.now().toString(36)}`,
      name: newRule.name.trim(),
      enabled: true,
      platforms: newRule.platforms,
      surfaces: newRule.surfaces,
      matchMode: newRule.matchMode,
      keywords: kwList,
      actionMode: newRule.actionMode,
      useGeminiAi: newRule.useGeminiAi,
      tone: newRule.tone,
      publicReplyTemplate: newRule.publicReplyTemplate.trim(),
      dmFollowUpTemplate: newRule.dmFollowUpTemplate.trim(),
      ctaUrl: newRule.ctaUrl.trim() || undefined,
      triggeredCount: 0,
    };
    setKeywordRules((prev) => [created, ...prev]);
    if (auth.currentUser) saveKeywordRuleToFirestore(created).catch(() => {});
    setNewRule((prev) => ({ ...prev, name: '' }));
    showToast(`Created keyword automation rule "${created.name}".`);
  };

  const handleToggleRuleEnabled = (rule: KeywordAutomationRule) => {
    const updated = { ...rule, enabled: !rule.enabled };
    setKeywordRules((prev) => prev.map((r) => (r.id === rule.id ? updated : r)));
    if (auth.currentUser) saveKeywordRuleToFirestore(updated).catch(() => {});
  };

  const handleDeleteRule = (ruleId: string) => {
    setKeywordRules((prev) => prev.filter((r) => r.id !== ruleId));
    if (auth.currentUser) deleteKeywordRuleFromFirestore(ruleId).catch(() => {});
    showToast('Deleted keyword automation rule.');
  };

  const handleSimulateKeywordTrigger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simulator.text.trim()) return;
    setIsSimulatingKw(true);

    let matchedRule: KeywordAutomationRule | undefined;
    let matchedKeyword = '';

    for (const rule of keywordRules) {
      if (!rule.enabled) continue;
      if (!rule.platforms.includes(simulator.platform)) continue;
      if (!rule.surfaces.includes(simulator.surface)) continue;

      const lowerMsg = simulator.text.toLowerCase();
      for (const kw of rule.keywords) {
        if (rule.matchMode === 'exact' && lowerMsg.trim() === kw.toLowerCase()) {
          matchedRule = rule;
          matchedKeyword = kw;
          break;
        } else if (rule.matchMode === 'regex') {
          try {
            if (new RegExp(kw, 'i').test(simulator.text)) {
              matchedRule = rule;
              matchedKeyword = kw;
              break;
            }
          } catch {}
        } else if (lowerMsg.includes(kw.toLowerCase())) {
          matchedRule = rule;
          matchedKeyword = kw;
          break;
        }
      }
      if (matchedRule) break;
    }

    let publicReply = '';
    let dmReply = '';
    if (matchedRule) {
      publicReply = matchedRule.publicReplyTemplate
        .replace(/\{\{handle\}\}/g, simulator.patronHandle.replace(/^@/, ''))
        .replace(/\{\{name\}\}/g, simulator.patronName);
      dmReply = matchedRule.dmFollowUpTemplate
        .replace(/\{\{handle\}\}/g, simulator.patronHandle.replace(/^@/, ''))
        .replace(/\{\{name\}\}/g, simulator.patronName);

      try {
        const res = await authorizedFetch('/api/growth/automation/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platform: simulator.platform,
            surface: simulator.surface,
            patronName: simulator.patronName,
            patronHandle: simulator.patronHandle,
            inboundText: simulator.text,
            matchedRule,
            matchedKeyword,
          }),
        });
        const data = await res.json();
        if (data.publicReply) publicReply = data.publicReply;
        if (data.dmReply) dmReply = data.dmReply;
      } catch {}
    }

    const threadId = `th-${Date.now().toString(36)}`;
    const isCommentSurface = simulator.surface !== 'direct_message';
    const baseMsgId = `m-${Date.now().toString(36)}`;

    const messages: SocialInboxThread['messages'] = [
      {
        id: `${baseMsgId}-in`,
        sender: 'patron',
        authorName: simulator.patronName,
        text: simulator.text,
        timestamp: 'Just now',
        deliveryChannel: isCommentSurface ? 'public_comment' : 'direct_message',
        matchedKeyword: matchedKeyword || undefined,
      },
    ];

    let status: SocialInboxThread['status'] = 'unread';
    if (matchedRule && matchedRule.actionMode === 'auto_send') {
      status = 'auto_replied';
      if (isCommentSurface && publicReply) {
        messages.push({
          id: `${baseMsgId}-pub`,
          sender: 'brand_auto',
          authorName: 'Social Suite Auto-Pilot',
          text: publicReply,
          timestamp: 'Just now',
          deliveryChannel: 'public_comment',
          matchedKeyword,
        });
      }
      if (dmReply) {
        messages.push({
          id: `${baseMsgId}-dm`,
          sender: 'brand_auto',
          authorName: matchedRule.useGeminiAi
            ? 'Social Suite (Gemini Personalized)'
            : 'Social Suite Template DM',
          text: dmReply,
          timestamp: 'Just now',
          deliveryChannel: 'direct_message',
          matchedKeyword,
        });
      }
    } else if (matchedRule && matchedRule.actionMode === 'approval_queue') {
      status = 'queued_approval';
    }

    const newThread: SocialInboxThread = {
      id: threadId,
      platform: simulator.platform,
      surface: simulator.surface,
      patronName: simulator.patronName,
      patronHandle: simulator.patronHandle,
      sourcePostTitle: `Live ${PLATFORM_META[simulator.platform].label} ${SURFACE_LABELS[simulator.surface]}`,
      status,
      matchedRuleId: matchedRule?.id,
      matchedRuleName: matchedRule?.name,
      queuedPublicReply: status === 'queued_approval' ? publicReply : undefined,
      queuedDmReply: status === 'queued_approval' ? dmReply : undefined,
      messages,
      updatedAt: 'Just now',
    };

    setInboxThreads((prev) => [newThread, ...prev]);
    if (matchedRule) {
      const updatedRule = {
        ...matchedRule,
        triggeredCount: matchedRule.triggeredCount + 1,
        lastTriggeredAt: 'Just now',
      };
      setKeywordRules((prev) => prev.map((r) => (r.id === updatedRule.id ? updatedRule : r)));
      if (auth.currentUser) saveKeywordRuleToFirestore(updatedRule).catch(() => {});
    }
    if (auth.currentUser) saveSocialInboxThreadToFirestore(newThread).catch(() => {});
    setIsSimulatingKw(false);

    showToast(
      matchedRule
        ? `Matched "${matchedKeyword}" -> ${
            status === 'auto_replied'
              ? 'Auto-dispatched Comment + DM.'
              : 'Queued personalized draft for approval.'
          }`
        : 'Logged to Unified Inbox (no keyword rule matched).'
    );
  };

  const handleApproveQueuedInboxThread = (thread: SocialInboxThread) => {
    const newMsgs = [...thread.messages];
    if (thread.queuedPublicReply && thread.surface !== 'direct_message') {
      newMsgs.push({
        id: `m-${Date.now()}-pub`,
        sender: 'brand_manual',
        authorName: 'Social Suite Approved Reply',
        text: thread.queuedPublicReply,
        timestamp: 'Just now',
        deliveryChannel: 'public_comment',
      });
    }
    if (thread.queuedDmReply) {
      newMsgs.push({
        id: `m-${Date.now()}-dm`,
        sender: 'brand_manual',
        authorName: 'Social Suite Approved DM',
        text: thread.queuedDmReply,
        timestamp: 'Just now',
        deliveryChannel: 'direct_message',
      });
    }
    const updated: SocialInboxThread = {
      ...thread,
      status: 'auto_replied',
      queuedPublicReply: undefined,
      queuedDmReply: undefined,
      messages: newMsgs,
      updatedAt: 'Just now',
    };
    setInboxThreads((prev) => prev.map((t) => (t.id === thread.id ? updated : t)));
    if (auth.currentUser) saveSocialInboxThreadToFirestore(updated).catch(() => {});
    showToast(`Approved and dispatched DM/comment to ${thread.patronName}.`);
  };

  const handleSendManualInboxReply = (thread: SocialInboxThread) => {
    const txt = (manualDmReply[thread.id] || '').trim();
    if (!txt) return;
    const updated: SocialInboxThread = {
      ...thread,
      status: 'resolved',
      messages: [
        ...thread.messages,
        {
          id: `m-${Date.now()}`,
          sender: 'brand_manual',
          authorName: 'Admin Concierge',
          text: txt,
          timestamp: 'Just now',
          deliveryChannel: 'direct_message',
        },
      ],
      updatedAt: 'Just now',
    };
    setInboxThreads((prev) => prev.map((t) => (t.id === thread.id ? updated : t)));
    setManualDmReply((prev) => ({ ...prev, [thread.id]: '' }));
    if (auth.currentUser) saveSocialInboxThreadToFirestore(updated).catch(() => {});
    showToast(`Sent direct message to ${thread.patronName}.`);
  };

  const filteredInbox = useMemo(() => {
    if (inboxFilter === 'all') return inboxThreads;
    return inboxThreads.filter((t) => t.status === inboxFilter);
  }, [inboxThreads, inboxFilter]);

  const connectedCount = useMemo(
    () => socialChannels.filter((c) => c.connected).length,
    [socialChannels]
  );
  const selectedCalendarPost = useMemo(
    () => socialPosts.find((p) => p.id === selectedPostId) || null,
    [socialPosts, selectedPostId]
  );

  return (
    <div className="space-y-6">
      {/* Top Workspace Header & Omnichannel Summary Metrics */}
      <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-pink-700 dark:text-pink-400">
              <span>OMNICHANNEL SOCIAL SUITE</span>
              <span>·</span>
              <span>FACEBOOK · INSTAGRAM · X · LINKEDIN · YOUTUBE</span>
            </div>
            <h2 className="text-2xl font-serif font-bold text-neutral-950 dark:text-white mt-1">
              Social Accounts, Post Calendar & Keyword DM Automation
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 max-w-2xl">
              Connect all 5 enterprise social channels via OAuth 2.0 or tokens, plan posts/Reels/Shorts on a unified calendar, and convert post/Reel keywords into instant DMs.
            </p>
          </div>
        </div>

        {/* 4-Card KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <span className="text-[11px] font-mono uppercase text-neutral-500 block">Connected Accounts</span>
            <span className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1 block">
              {connectedCount} / 5
            </span>
            <span className="text-[11px] text-neutral-500 font-mono">FB · IG · X · IN · YT</span>
          </div>
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <span className="text-[11px] font-mono uppercase text-neutral-500 block">Calendar Queue</span>
            <span className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1 block">
              {socialPosts.length} Posts
            </span>
            <span className="text-[11px] text-neutral-500 font-mono">
              {socialPosts.filter((p) => p.status === 'scheduled').length} Scheduled ·{' '}
              {socialPosts.filter((p) => p.status === 'published').length} Published
            </span>
          </div>
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <span className="text-[11px] font-mono uppercase text-neutral-500 block">Keyword Triggers</span>
            <span className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1 block">
              {keywordRules.filter((r) => r.enabled).length} Active
            </span>
            <span className="text-[11px] text-neutral-500 font-mono tabular-nums">
              {keywordRules.reduce((acc, r) => acc + r.triggeredCount, 0)} DMs Dispatched
            </span>
          </div>
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            <span className="text-[11px] font-mono uppercase text-neutral-500 block">Unified Inbox</span>
            <span className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1 block">
              {inboxThreads.length} Threads
            </span>
            <span className="text-[11px] text-neutral-500 font-mono">
              {inboxThreads.filter((t) => t.status === 'queued_approval').length} Queued ·{' '}
              {inboxThreads.filter((t) => t.leadCaptured).length} CRM Leads
            </span>
          </div>
        </div>

        {/* Sub-Workspace Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pt-1 border-t border-neutral-200 dark:border-neutral-800">
          {[
            {
              id: 'accounts' as const,
              label: `Connect Accounts (${connectedCount}/5)`,
              icon: <Link2 className="w-3.5 h-3.5" />,
            },
            {
              id: 'performance' as const,
              label: 'Social Performance Tracker',
              icon: <BarChart3 className="w-3.5 h-3.5" />,
            },
            {
              id: 'calendar' as const,
              label: `Post-Scheduling Calendar (${socialPosts.length})`,
              icon: <CalendarIcon className="w-3.5 h-3.5" />,
            },
            {
              id: 'automation' as const,
              label: `Keyword DM Automation & Inbox (${keywordRules.length})`,
              icon: <Zap className="w-3.5 h-3.5" />,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSection(tab.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                activeSection === tab.id
                  ? 'bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {(notice || pendingOAuthLink) && (
        <div className="px-4 py-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice || `Authorize ${pendingOAuthLink?.label}`}</span>
          </div>
          <div className="flex items-center gap-2">
            {pendingOAuthLink && sanitizeExternalUrl(pendingOAuthLink.url) && (
              <a
                href={sanitizeExternalUrl(pendingOAuthLink.url)!}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPendingOAuthLink(null)}
                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-500"
              >
                Authorize OAuth
              </a>
            )}
            <button onClick={() => { setNotice(null); setPendingOAuthLink(null); }} className="cursor-pointer opacity-75 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 1: ACCOUNT CONNECTIONS (FACEBOOK, INSTAGRAM, X, LINKEDIN, YOUTUBE)
         ==================================================================== */}
      {activeSection === 'accounts' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl">
            <div className="text-xs">
              <span className="font-bold text-neutral-950 dark:text-white">
                Channel Roster Portability & Bulk Operations
              </span>
              <span className="text-neutral-500 ml-2">
                Select cards below to bulk sync, pause webhooks, or export/import channel configs
              </span>
            </div>
            <DataPortabilityBar
              entityLabel="channels"
              onImportRows={handleImportChannels}
              onExportCsv={() =>
                exportToCsv(
                  'sest-social-channels',
                  socialChannels,
                  [
                    { key: 'id', header: 'id' },
                    { key: 'displayName', header: 'displayName' },
                    { key: 'handleOrAccount', header: 'handleOrAccount' },
                    { key: 'pageOrChannelId', header: 'pageOrChannelId' },
                    { key: 'connected', header: 'connected' },
                    { key: 'connectionMode', header: 'connectionMode' },
                    { key: 'webhookAutoReplyEnabled', header: 'webhookAutoReplyEnabled' },
                    { key: 'lastSyncAt', header: 'lastSyncAt' },
                  ]
                )
              }
              onExportJson={() => exportToJson('sest-social-channels', socialChannels)}
            />
          </div>

          <BulkActionBar
            selectedCount={selectedChannelIds.length}
            totalCount={socialChannels.length}
            onSelectAll={() => setSelectedChannelIds(socialChannels.map((c) => c.id))}
            onClearSelection={() => setSelectedChannelIds([])}
            actions={[
              { label: 'Connect / Sync', onClick: () => handleBulkToggleChannels(true), variant: 'primary' },
              { label: 'Enable Webhooks', onClick: () => handleBulkToggleChannelWebhooks(true) },
              { label: 'Pause Webhooks', onClick: () => handleBulkToggleChannelWebhooks(false) },
              { label: 'Disconnect', onClick: () => handleBulkToggleChannels(false), variant: 'danger' },
            ]}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {socialChannels.map((ch) => {
              const netId = ch.id as SocialNetworkId;
              const meta = PLATFORM_META[netId];
              const isEditing = configuringChannelId === netId;
              const isSelected = selectedChannelIds.includes(ch.id);

              return (
                <div
                  key={ch.id}
                  className={`p-5 bg-white dark:bg-neutral-950 border rounded-xl flex flex-col justify-between gap-4 transition-colors ${
                    isSelected
                      ? 'border-amber-500 ring-1 ring-amber-500/40'
                      : 'border-neutral-200 dark:border-neutral-800'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() =>
                            setSelectedChannelIds((prev) =>
                              prev.includes(ch.id) ? prev.filter((id) => id !== ch.id) : [...prev, ch.id]
                            )
                          }
                          className="mt-1 accent-amber-500 cursor-pointer"
                          title={`Select ${ch.displayName}`}
                        />
                        <div>
                          <span className={`text-[11px] font-mono font-bold uppercase ${meta.colorClass}`}>
                            {meta.short} · {meta.label}
                          </span>
                          <h3 className="text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                            {ch.displayName}
                          </h3>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-semibold ${
                          ch.connected
                            ? ch.connectionMode === 'oauth_live'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                            : 'text-neutral-500'
                        }`}
                      >
                        {!ch.connected
                          ? 'Disconnected'
                          : ch.connectionMode === 'oauth_live'
                          ? 'OAuth Live'
                          : ch.connectionMode === 'token_configured'
                          ? 'Token Active'
                          : 'Sandbox Active'}
                      </span>
                    </div>

                    <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs space-y-1">
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {ch.handleOrAccount}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 truncate">
                        ID: {ch.pageOrChannelId || 'Not set'}
                      </div>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        {ch.followerOrLocationLabel}
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-neutral-500">
                      Scopes: {ch.scopes.slice(0, 3).join(', ')}
                    </div>

                    <label className="flex items-center justify-between text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer pt-1">
                      <span>Webhook Comment & DM Auto-Reply</span>
                      <input
                        type="checkbox"
                        checked={ch.webhookAutoReplyEnabled}
                        onChange={() => handleToggleWebhookAutoReply(ch)}
                      />
                    </label>
                  </div>

                  {isEditing ? (
                    <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg space-y-2 text-xs">
                      <input
                        placeholder="Handle / Page Name"
                        value={channelConfigDraft.handleOrAccount}
                        onChange={(e) =>
                          setChannelConfigDraft((prev) => ({ ...prev, handleOrAccount: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-white"
                      />
                      <input
                        placeholder="Page ID / Channel ID / URN"
                        value={channelConfigDraft.pageOrChannelId}
                        onChange={(e) =>
                          setChannelConfigDraft((prev) => ({ ...prev, pageOrChannelId: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded font-mono text-neutral-950 dark:text-white"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleSaveChannelConfig(netId)}
                          className="flex-1 py-1.5 bg-amber-500 text-neutral-950 font-bold rounded cursor-pointer"
                        >
                          Save ID
                        </button>
                        <button
                          onClick={() => setConfiguringChannelId(null)}
                          className="px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 rounded cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800 text-xs">
                      <button
                        onClick={() => handleConnectOAuth(ch)}
                        className="flex-1 py-2 px-3 bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer"
                      >
                        Connect via OAuth
                      </button>
                      <button
                        onClick={() => {
                          setConfiguringChannelId(netId);
                          setChannelConfigDraft({
                            handleOrAccount: ch.handleOrAccount,
                            pageOrChannelId: ch.pageOrChannelId || '',
                          });
                        }}
                        className="py-2 px-3 bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 font-semibold rounded-lg cursor-pointer"
                      >
                        Configure ID
                      </button>
                      <button
                        onClick={() => handleToggleDisconnectChannel(ch)}
                        className="py-2 px-2.5 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      >
                        {ch.connected ? 'Disconnect' : 'Reconnect'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* OAuth Redirect Callback Reference */}
          <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 text-xs">
            <div className="font-bold text-neutral-950 dark:text-white">
              OAuth 2.0 Redirect Callback URLs (Meta, X, LinkedIn & YouTube Cloud Console)
            </div>
            <p className="text-neutral-500">
              Register both callback URIs below in your developer console apps to activate live OAuth 2.0 token exchange:
            </p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 font-mono text-[11px]">
              {[
                { label: 'Dev Callback URL', url: DEV_OAUTH_CALLBACK },
                { label: 'Shared App Callback URL', url: SHARED_OAUTH_CALLBACK },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center justify-between gap-2"
                >
                  <div className="truncate">
                    <span className="text-neutral-500 block">{item.label}</span>
                    <span className="text-neutral-900 dark:text-neutral-200">{item.url}</span>
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(item.url);
                      showToast(`Copied ${item.label}.`);
                    }}
                    className="p-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded cursor-pointer shrink-0"
                    title="Copy URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
          {/* Embedded Social Performance Tracker (FB, IG, LinkedIn Engagement & Growth %) */}
          <SocialPerformanceTracker posts={socialPosts} channels={channels} />
        </div>
      )}

      {/* ====================================================================
          TAB 1B: DEDICATED SOCIAL PERFORMANCE TRACKER VIEW
         ==================================================================== */}
      {activeSection === 'performance' && (
        <SocialPerformanceTracker posts={socialPosts} channels={channels} />
      )}

      {/* ====================================================================
          TAB 2: UNIFIED POST-SCHEDULING CALENDAR & MULTI-FORMAT COMPOSER
         ==================================================================== */}
      {activeSection === 'calendar' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left 7 Cols: Monthly Calendar Grid & Queue */}
          <div className="xl:col-span-7 p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    setCalendarMonth((prev) =>
                      prev.month === 0
                        ? { year: prev.year - 1, month: 11 }
                        : { year: prev.year, month: prev.month - 1 }
                    )
                  }
                  className="p-1.5 border border-neutral-300 dark:border-neutral-700 rounded-lg cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold text-neutral-950 dark:text-white min-w-[130px] text-center">
                  {monthLabel}
                </span>
                <button
                  onClick={() =>
                    setCalendarMonth((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { year: prev.year, month: prev.month + 1 }
                    )
                  }
                  className="p-1.5 border border-neutral-300 dark:border-neutral-700 rounded-lg cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={networkFilter}
                  onChange={(e) => setNetworkFilter(e.target.value as SocialNetworkId | 'all')}
                  className="px-2.5 py-1.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                >
                  <option value="all">All 5 Networks</option>
                  {SOCIAL_NETWORKS.map((net) => (
                    <option key={net} value={net}>
                      {PLATFORM_META[net].label}
                    </option>
                  ))}
                </select>
                <div className="flex border border-neutral-300 dark:border-neutral-700 rounded-lg overflow-hidden">
                  <button
                    onClick={() => setCalendarViewMode('calendar')}
                    className={`flex items-center gap-1 px-2.5 py-1.5 cursor-pointer ${
                      calendarViewMode === 'calendar'
                        ? 'bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-semibold'
                        : 'bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5" />
                    <span>Calendar</span>
                  </button>
                  <button
                    onClick={() => setCalendarViewMode('timeline')}
                    className={`flex items-center gap-1 px-2.5 py-1.5 cursor-pointer ${
                      calendarViewMode === 'timeline'
                        ? 'bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-semibold'
                        : 'bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Timeline</span>
                  </button>
                </div>
                <DataPortabilityBar
                  entityLabel="posts"
                  onImportRows={handleImportSocialPosts}
                  onExportCsv={() =>
                    exportToCsv(
                      'sest-social-posts',
                      filteredPosts,
                      [
                        { key: 'id', header: 'id' },
                        { key: 'title', header: 'title' },
                        { key: 'platforms', header: 'platforms', accessor: (r) => r.platforms.join(';') },
                        { key: 'format', header: 'format' },
                        { key: 'status', header: 'status' },
                        { key: 'scheduledDate', header: 'scheduledDate' },
                        { key: 'caption', header: 'caption' },
                        { key: 'hashtags', header: 'hashtags' },
                        { key: 'impressions', header: 'impressions', accessor: (r) => r.metrics.impressions },
                        { key: 'likes', header: 'likes', accessor: (r) => r.metrics.likes },
                        { key: 'comments', header: 'comments', accessor: (r) => r.metrics.comments },
                      ]
                    )
                  }
                  onExportJson={() => exportToJson('sest-social-posts', filteredPosts)}
                />
              </div>
            </div>

            <BulkActionBar
              selectedCount={selectedQueuePostIds.length}
              totalCount={filteredPosts.length}
              onSelectAll={() => setSelectedQueuePostIds(filteredPosts.map((p) => p.id))}
              onClearSelection={() => setSelectedQueuePostIds([])}
              actions={[
                { label: 'Publish Selected', onClick: handleBulkPublishPosts, variant: 'primary' },
                { label: 'Shift +1 Day', onClick: () => handleBulkShiftPostsDay(1) },
                {
                  label: 'Export Selected CSV',
                  onClick: () => {
                    const sel = socialPosts.filter((p) => selectedQueuePostIds.includes(p.id));
                    exportToCsv('sest-selected-posts', sel, [
                      { key: 'id', header: 'id' },
                      { key: 'title', header: 'title' },
                      { key: 'platforms', header: 'platforms', accessor: (r) => r.platforms.join(';') },
                      { key: 'format', header: 'format' },
                      { key: 'status', header: 'status' },
                      { key: 'scheduledDate', header: 'scheduledDate' },
                      { key: 'caption', header: 'caption' },
                    ]);
                  },
                },
                { label: 'Delete Selected', onClick: handleBulkDeletePosts, variant: 'danger' },
              ]}
            />

            {calendarViewMode === 'calendar' ? (
              <div>
                <div className="grid grid-cols-7 gap-1 text-[11px] font-mono uppercase text-neutral-500 text-center pb-2">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {calendarCells.map((cell) => {
                    if (!cell.day) {
                      return (
                        <div
                          key={cell.dateStr}
                          className="min-h-[82px] bg-neutral-50/40 dark:bg-neutral-900/20 rounded-lg border border-transparent"
                        />
                      );
                    }
                    const dayPosts = filteredPosts.filter((p) =>
                      p.scheduledDate.startsWith(cell.dateStr)
                    );
                    const isActiveTargetDate = postDraft.scheduledDate.startsWith(cell.dateStr);
                    const isDragTarget = dragOverDateStr === cell.dateStr;
                    return (
                      <div
                        key={cell.dateStr}
                        onDragOver={(e) => {
                          if (!draggedPostId) return;
                          e.preventDefault();
                          if (dragOverDateStr !== cell.dateStr) setDragOverDateStr(cell.dateStr);
                        }}
                        onDragLeave={() => {
                          if (dragOverDateStr === cell.dateStr) setDragOverDateStr(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropPostOnDate(cell.dateStr);
                        }}
                        onClick={() =>
                          setPostDraft((prev) => ({
                            ...prev,
                            scheduledDate: `${cell.dateStr} 19:00`,
                          }))
                        }
                        className={`min-h-[86px] p-1.5 rounded-lg border cursor-pointer transition-colors flex flex-col gap-1 ${
                          isDragTarget
                            ? 'border-amber-500 bg-amber-100/70 dark:bg-amber-950/40 ring-1 ring-amber-500/50'
                            : isActiveTargetDate
                            ? 'border-amber-500 bg-amber-50/40 dark:bg-neutral-900'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 hover:border-neutral-400'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="font-bold text-neutral-800 dark:text-neutral-200">
                            {cell.day}
                          </span>
                          {dayPosts.length > 0 && (
                            <span className="text-[10px] text-amber-700 dark:text-amber-400">
                              {dayPosts.length}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 overflow-hidden">
                          {dayPosts.map((p) => {
                            const isPending = p.status !== 'published';
                            return (
                              <button
                                type="button"
                                key={p.id}
                                draggable={isPending}
                                onDragStart={(e) => {
                                  if (!isPending) return;
                                  e.stopPropagation();
                                  setDraggedPostId(p.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragEnd={() => {
                                  setDraggedPostId(null);
                                  setDragOverDateStr(null);
                                  setDragOverPostId(null);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedPostId(selectedPostId === p.id ? null : p.id);
                                }}
                                title={
                                  isPending
                                    ? 'Drag onto another date cell to reschedule, or click to inspect'
                                    : 'Published post (locked)'
                                }
                                className={`w-full text-left px-1.5 py-1 rounded text-[10px] truncate border flex items-center gap-1 transition-opacity ${
                                  draggedPostId === p.id ? 'opacity-45' : 'opacity-100'
                                } ${
                                  isPending ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                                } ${
                                  p.status === 'published'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100'
                                }`}
                              >
                                {isPending && (
                                  <GripVertical className="w-2.5 h-2.5 text-neutral-400 shrink-0" />
                                )}
                                <span className="font-mono font-bold shrink-0">
                                  {p.platforms.map((n) => PLATFORM_META[n].short).join('/')}
                                </span>
                                <span className="truncate">{p.title}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Drag-and-Drop Pending Queue Reorder Widget (All 5 Platforms) */}
                <div className="mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-neutral-950 dark:text-white">
                        Pending Post Queue · Drag & Drop to Reorder or Move to Calendar Day
                      </span>
                      <span className="block text-[11px] text-neutral-500">
                        Reorder scheduled Facebook, Instagram, X, LinkedIn, and YouTube posts or drop onto any calendar date above
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                      {filteredPosts.filter((p) => p.status !== 'published').length} Pending
                    </span>
                  </div>

                  <div className="space-y-2">
                    {filteredPosts
                      .filter((p) => p.status !== 'published')
                      .map((post, idx, arr) => (
                        <div
                          key={post.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggedPostId(post.id);
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragOver={(e) => {
                            if (!draggedPostId || draggedPostId === post.id) return;
                            e.preventDefault();
                            if (dragOverPostId !== post.id) setDragOverPostId(post.id);
                          }}
                          onDragLeave={() => {
                            if (dragOverPostId === post.id) setDragOverPostId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggedPostId) handleReorderPendingPosts(draggedPostId, post.id);
                          }}
                          onDragEnd={() => {
                            setDraggedPostId(null);
                            setDragOverPostId(null);
                            setDragOverDateStr(null);
                          }}
                          className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 cursor-grab active:cursor-grabbing transition-colors ${
                            dragOverPostId === post.id
                              ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                              : draggedPostId === post.id
                              ? 'opacity-50 border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900'
                              : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 hover:border-neutral-400'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={selectedQueuePostIds.includes(post.id)}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() =>
                                setSelectedQueuePostIds((prev) =>
                                  prev.includes(post.id)
                                    ? prev.filter((id) => id !== post.id)
                                    : [...prev, post.id]
                                )
                              }
                              className="accent-amber-500 cursor-pointer shrink-0"
                            />
                            <GripVertical className="w-4 h-4 text-neutral-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold text-neutral-950 dark:text-white truncate">
                                {post.title}
                              </div>
                              <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                                {post.platforms.map((n) => PLATFORM_META[n].short).join(' · ')} ·{' '}
                                {FORMAT_LABELS[post.format]} · {post.scheduledDate}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMovePendingPostStep(post.id, -1)}
                              disabled={idx === 0}
                              title="Move earlier in queue"
                              className="p-1.5 border border-neutral-300 dark:border-neutral-700 rounded text-neutral-600 dark:text-neutral-300 disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMovePendingPostStep(post.id, 1)}
                              disabled={idx === arr.length - 1}
                              title="Move later in queue"
                              className="p-1.5 border border-neutral-300 dark:border-neutral-700 rounded text-neutral-600 dark:text-neutral-300 disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePublishScheduledNow(post)}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold rounded cursor-pointer"
                            >
                              Publish Now
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSocialPost(post.id)}
                              className="p-1.5 text-neutral-400 hover:text-red-500 cursor-pointer"
                              title="Delete scheduled post"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}

                    {filteredPosts.filter((p) => p.status !== 'published').length === 0 && (
                      <div className="p-3 text-center text-xs text-neutral-500 border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg">
                        No pending posts for this filter. Schedule a new post from the composer to reorder it here.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPosts.map((post) => {
                  const isPending = post.status !== 'published';
                  return (
                    <div
                      key={post.id}
                      draggable={isPending}
                      onDragStart={() => isPending && setDraggedPostId(post.id)}
                      onDragOver={(e) => {
                        if (!isPending || !draggedPostId || draggedPostId === post.id) return;
                        e.preventDefault();
                        if (dragOverPostId !== post.id) setDragOverPostId(post.id);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (isPending && draggedPostId) handleReorderPendingPosts(draggedPostId, post.id);
                      }}
                      onDragEnd={() => {
                        setDraggedPostId(null);
                        setDragOverPostId(null);
                      }}
                      className={`p-3.5 bg-neutral-50 dark:bg-neutral-900 border rounded-lg space-y-2 text-xs ${
                        isPending ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${
                        dragOverPostId === post.id
                          ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={selectedQueuePostIds.includes(post.id)}
                            onChange={() =>
                              setSelectedQueuePostIds((prev) =>
                                prev.includes(post.id)
                                  ? prev.filter((id) => id !== post.id)
                                  : [...prev, post.id]
                              )
                            }
                            className="accent-amber-500 cursor-pointer shrink-0"
                          />
                          {isPending && <GripVertical className="w-3.5 h-3.5 text-neutral-400" />}
                          <span>{post.title}</span>
                        </div>
                        <span
                          className={`text-[11px] font-mono tabular-nums ${
                            post.status === 'published'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {post.status === 'published' ? 'Published' : `Scheduled · ${post.scheduledDate}`}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500">
                        {post.platforms.map((n) => PLATFORM_META[n].label).join(' · ')} ·{' '}
                        {FORMAT_LABELS[post.format]}
                      </div>
                      <p className="text-neutral-700 dark:text-neutral-300">{post.caption}</p>
                      <div className="flex items-center justify-between pt-2 border-t border-neutral-200 dark:border-neutral-800">
                        <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                          {post.metrics.impressions.toLocaleString('en-IN')} reach · {post.metrics.comments} comments
                        </span>
                        <div className="flex items-center gap-2">
                          {isPending && (
                            <button
                              onClick={() => handlePublishScheduledNow(post)}
                              className="px-2.5 py-1 bg-amber-500 text-neutral-950 font-bold rounded cursor-pointer"
                            >
                              Publish Now
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteSocialPost(post.id)}
                            className="text-neutral-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Selected Calendar Post Inspector Drawer */}
            {selectedCalendarPost && (
              <div className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-amber-400/50 rounded-xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-neutral-950 dark:text-white">
                    {selectedCalendarPost.title}
                  </span>
                  <button
                    onClick={() => setSelectedPostId(null)}
                    className="text-neutral-500 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[11px] font-mono text-neutral-500">
                  {selectedCalendarPost.platforms.map((n) => PLATFORM_META[n].label).join(' · ')} ·{' '}
                  {selectedCalendarPost.scheduledDate} · {FORMAT_LABELS[selectedCalendarPost.format]}
                </div>
                <p className="text-neutral-700 dark:text-neutral-300">{selectedCalendarPost.caption}</p>
                <div className="flex items-center justify-end gap-2 pt-2">
                  {selectedCalendarPost.status !== 'published' && (
                    <button
                      onClick={() => handlePublishScheduledNow(selectedCalendarPost)}
                      className="px-3 py-1.5 bg-amber-500 text-neutral-950 font-bold rounded-lg cursor-pointer"
                    >
                      Publish Now
                    </button>
                  )}
                  <button
                    onClick={() => handleDeleteSocialPost(selectedCalendarPost.id)}
                    className="px-3 py-1.5 border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 rounded-lg cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right 5 Cols: Multi-Network Omnichannel Composer */}
          <div className="xl:col-span-5 p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Multi-Network Post, Reel & Short Composer
              </h3>
              <button
                type="button"
                onClick={() => setShowPreview(!showPreview)}
                className="text-[11px] font-mono text-amber-700 dark:text-amber-400 cursor-pointer"
              >
                {showPreview ? 'Hide Preview' : 'Live Preview'}
              </button>
            </div>

            {/* Target Platforms */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-mono uppercase text-neutral-500 block">
                Target Networks
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SOCIAL_NETWORKS.map((net) => {
                  const selected = postDraft.platforms.includes(net);
                  return (
                    <button
                      type="button"
                      key={net}
                      onClick={() =>
                        setPostDraft((prev) => ({
                          ...prev,
                          platforms: selected
                            ? prev.platforms.filter((p) => p !== net)
                            : [...prev.platforms, net],
                        }))
                      }
                      className={`px-2.5 py-1.5 rounded-lg border font-mono font-semibold cursor-pointer transition-colors ${
                        selected
                          ? `bg-neutral-900 dark:bg-neutral-800 text-white ${PLATFORM_META[net].borderClass}`
                          : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-500 border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      {PLATFORM_META[net].short} · {PLATFORM_META[net].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-mono text-neutral-500 block mb-1">Content Format</label>
                <select
                  value={postDraft.format}
                  onChange={(e) =>
                    setPostDraft({ ...postDraft, format: e.target.value as SocialContentFormat })
                  }
                  className="w-full px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                >
                  {Object.entries(FORMAT_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-mono text-neutral-500 block mb-1">
                  Schedule Date & Time
                </label>
                <input
                  value={postDraft.scheduledDate}
                  onChange={(e) => setPostDraft({ ...postDraft, scheduledDate: e.target.value })}
                  placeholder="2026-11-18 19:00"
                  className="w-full px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                />
              </div>
            </div>

            <input
              placeholder="Campaign / Post Title (e.g. Q4 Retail POS Pro Launch Reel)"
              value={postDraft.title}
              onChange={(e) => setPostDraft({ ...postDraft, title: e.target.value })}
              className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
            />

            <div>
              <label className="text-[11px] font-mono text-neutral-500 block mb-1">
                Tag Catalog Edition (INR Pricing Context)
              </label>
              <select
                value={postDraft.productTagId}
                onChange={(e) => setPostDraft({ ...postDraft, productTagId: e.target.value })}
                className="w-full px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
              >
                <option value="">No product tagged</option>
                {products.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {prod.title} ({formatPrice(prod.price)})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-mono text-neutral-500">
                  Caption & Comment-to-DM Hook
                </label>
                <div className="flex items-center gap-2">
                  {postDraft.platforms.includes('twitter') && (
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        postDraft.caption.length > 280 ? 'text-rose-500 font-bold' : 'text-neutral-500'
                      }`}
                    >
                      X: {postDraft.caption.length}/280
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleGenerateAiPostCopy}
                    disabled={isAiWritingPost}
                    className="flex items-center gap-1 px-2.5 py-1 bg-neutral-900 dark:bg-neutral-800 text-amber-400 rounded font-semibold cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{isAiWritingPost ? 'Generating...' : 'Generate with Gemini AI'}</span>
                  </button>
                </div>
              </div>
              <textarea
                rows={4}
                placeholder='Write caption... Include CTA like Comment "PRICE" to trigger instant DM.'
                value={postDraft.caption}
                onChange={(e) => setPostDraft({ ...postDraft, caption: e.target.value })}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
              />
            </div>

            {(postDraft.format === 'reel_short' || postDraft.format === 'video') && (
              <div>
                <label className="text-[11px] font-mono text-neutral-500 flex items-center gap-1 mb-1">
                  <Video className="w-3 h-3 text-pink-500" />
                  <span>Reel / YouTube Short 3-Second Hook</span>
                </label>
                <input
                  placeholder="0–3s visual & verbal hook..."
                  value={postDraft.reelScriptHook}
                  onChange={(e) => setPostDraft({ ...postDraft, reelScriptHook: e.target.value })}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                />
              </div>
            )}

            {postDraft.platforms.includes('youtube') && (
              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="YouTube SEO tags"
                  value={postDraft.youtubeTags}
                  onChange={(e) => setPostDraft({ ...postDraft, youtubeTags: e.target.value })}
                  className="col-span-2 px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                />
                <select
                  value={postDraft.youtubePrivacy}
                  onChange={(e) =>
                    setPostDraft({ ...postDraft, youtubePrivacy: e.target.value as any })
                  }
                  className="px-2 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                >
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="private">Private</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Hashtags"
                value={postDraft.hashtags}
                onChange={(e) => setPostDraft({ ...postDraft, hashtags: e.target.value })}
                className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
              />
              <input
                placeholder="Media asset label"
                value={postDraft.mediaLabel}
                onChange={(e) => setPostDraft({ ...postDraft, mediaLabel: e.target.value })}
                className="px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
              />
            </div>

            {showPreview && (
              <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg space-y-1.5">
                <div className="text-[11px] font-mono text-neutral-500">
                  Preview · {postDraft.platforms.map((n) => PLATFORM_META[n].short).join(' / ')} ·{' '}
                  {FORMAT_LABELS[postDraft.format]}
                </div>
                <div className="font-bold text-neutral-950 dark:text-white">
                  {postDraft.title || 'Post Preview Headline'}
                </div>
                <p className="text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                  {postDraft.caption || 'Generated caption preview appears here...'}
                </p>
                <div className="text-[11px] font-mono text-sky-700 dark:text-sky-400">
                  {postDraft.hashtags}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSubmitSocialPost(false)}
                className="flex-1 py-2.5 bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 text-white font-bold rounded-lg cursor-pointer"
              >
                Schedule to Calendar
              </button>
              <button
                type="button"
                onClick={() => handleSubmitSocialPost(true)}
                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold rounded-lg cursor-pointer"
              >
                Publish Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: KEYWORD-BASED DM & COMMENT AUTOMATION + UNIFIED INBOX
         ==================================================================== */}
      {activeSection === 'automation' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left 6 Cols: Keyword Automation Rules Builder & List */}
          <div className="xl:col-span-6 space-y-5">
            <form
              onSubmit={handleCreateKeywordRule}
              className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Create Keyword-to-DM & Comment Automation Rule
                </h3>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  Hybrid + Gemini AI
                </span>
              </div>

              <input
                placeholder="Rule Name (e.g. Reel Keyword VIP -> Private Salon Invite DM)"
                value={newRule.name}
                onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                required
              />

              {/* Platform Checkboxes */}
              <div className="space-y-1">
                <span className="text-[11px] font-mono text-neutral-500 block">Target Platforms</span>
                <div className="flex flex-wrap gap-1.5">
                  {SOCIAL_NETWORKS.map((net) => {
                    const active = newRule.platforms.includes(net);
                    return (
                      <button
                        type="button"
                        key={net}
                        onClick={() =>
                          setNewRule((prev) => ({
                            ...prev,
                            platforms: active
                              ? prev.platforms.filter((p) => p !== net)
                              : [...prev.platforms, net],
                          }))
                        }
                        className={`px-2.5 py-1 rounded border font-mono cursor-pointer ${
                          active
                            ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-400 border-amber-500/60'
                            : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-500 border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        {PLATFORM_META[net].short} · {PLATFORM_META[net].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Surface Checkboxes */}
              <div className="space-y-1">
                <span className="text-[11px] font-mono text-neutral-500 block">Trigger Surfaces</span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(SURFACE_LABELS) as SocialSurface[]).map((surf) => {
                    const active = newRule.surfaces.includes(surf);
                    return (
                      <button
                        type="button"
                        key={surf}
                        onClick={() =>
                          setNewRule((prev) => ({
                            ...prev,
                            surfaces: active
                              ? prev.surfaces.filter((s) => s !== surf)
                              : [...prev.surfaces, surf],
                          }))
                        }
                        className={`px-2.5 py-1 rounded border cursor-pointer ${
                          active
                            ? 'bg-neutral-900 dark:bg-neutral-800 text-white border-neutral-500'
                            : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-500 border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        {SURFACE_LABELS[surf]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  placeholder="Keywords (comma separated)"
                  value={newRule.keywordsCsv}
                  onChange={(e) => setNewRule({ ...newRule, keywordsCsv: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                  required
                />
                <select
                  value={newRule.matchMode}
                  onChange={(e) => setNewRule({ ...newRule, matchMode: e.target.value as any })}
                  className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                >
                  <option value="contains">Match: Contains</option>
                  <option value="exact">Match: Exact</option>
                  <option value="regex">Match: Regex</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <select
                  value={newRule.actionMode}
                  onChange={(e) => setNewRule({ ...newRule, actionMode: e.target.value as any })}
                  className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                >
                  <option value="auto_send">Auto-Send Immediately</option>
                  <option value="approval_queue">Queue for Approval</option>
                </select>
                <select
                  value={newRule.tone}
                  onChange={(e) => setNewRule({ ...newRule, tone: e.target.value as any })}
                  className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                >
                  <option value="Executive Luxury">Tone: Executive Luxury</option>
                  <option value="Concierge Helpful">Tone: Concierge Helpful</option>
                  <option value="Direct Sales">Tone: Direct Sales</option>
                </select>
                <label className="flex items-center gap-1.5 font-mono cursor-pointer text-neutral-800 dark:text-neutral-200">
                  <input
                    type="checkbox"
                    checked={newRule.useGeminiAi}
                    onChange={(e) => setNewRule({ ...newRule, useGeminiAi: e.target.checked })}
                  />
                  <span>Gemini AI Personalization</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-mono text-neutral-500 block mb-1">
                    Public Comment Reply Template
                  </label>
                  <textarea
                    rows={2}
                    value={newRule.publicReplyTemplate}
                    onChange={(e) =>
                      setNewRule({ ...newRule, publicReplyTemplate: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-mono text-neutral-500 block mb-1">
                    Private DM Follow-Up Template
                  </label>
                  <textarea
                    rows={2}
                    value={newRule.dmFollowUpTemplate}
                    onChange={(e) =>
                      setNewRule({ ...newRule, dmFollowUpTemplate: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold rounded-lg cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Activate Keyword Automation Rule</span>
                </span>
              </button>
            </form>

            {/* Active Rules List */}
            <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Active Keyword Triggers ({keywordRules.length})
                </h3>
                <DataPortabilityBar
                  entityLabel="rules"
                  onImportRows={handleImportKeywordRules}
                  onExportCsv={() =>
                    exportToCsv(
                      'sest-keyword-rules',
                      keywordRules,
                      [
                        { key: 'id', header: 'id' },
                        { key: 'name', header: 'name' },
                        { key: 'enabled', header: 'enabled' },
                        { key: 'platforms', header: 'platforms', accessor: (r) => r.platforms.join(';') },
                        { key: 'surfaces', header: 'surfaces', accessor: (r) => r.surfaces.join(';') },
                        { key: 'matchMode', header: 'matchMode' },
                        { key: 'keywords', header: 'keywords', accessor: (r) => r.keywords.join(';') },
                        { key: 'actionMode', header: 'actionMode' },
                        { key: 'publicReplyTemplate', header: 'publicReplyTemplate' },
                        { key: 'dmFollowUpTemplate', header: 'dmFollowUpTemplate' },
                        { key: 'triggeredCount', header: 'triggeredCount' },
                      ]
                    )
                  }
                  onExportJson={() => exportToJson('sest-keyword-rules', keywordRules)}
                />
              </div>

              <BulkActionBar
                selectedCount={selectedRuleIds.length}
                totalCount={keywordRules.length}
                onSelectAll={() => setSelectedRuleIds(keywordRules.map((r) => r.id))}
                onClearSelection={() => setSelectedRuleIds([])}
                actions={[
                  { label: 'Enable Selected', onClick: () => handleBulkToggleRules(true), variant: 'primary' },
                  { label: 'Pause Selected', onClick: () => handleBulkToggleRules(false) },
                  { label: 'Delete Selected', onClick: handleBulkDeleteRules, variant: 'danger' },
                ]}
              />

              {keywordRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={selectedRuleIds.includes(rule.id)}
                        onChange={() =>
                          setSelectedRuleIds((prev) =>
                            prev.includes(rule.id) ? prev.filter((id) => id !== rule.id) : [...prev, rule.id]
                          )
                        }
                        className="mt-1 accent-amber-500 cursor-pointer shrink-0"
                      />
                      <div>
                        <div className="font-bold text-neutral-950 dark:text-white">{rule.name}</div>
                        <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                          {rule.platforms.map((p) => PLATFORM_META[p].short).join(' · ')} |{' '}
                          {rule.surfaces.map((s) => SURFACE_LABELS[s]).join(', ')}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="flex items-center gap-1 font-mono cursor-pointer text-neutral-700 dark:text-neutral-300">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={() => handleToggleRuleEnabled(rule)}
                        />
                        <span>{rule.enabled ? 'On' : 'Off'}</span>
                      </label>
                      <button
                        onClick={() => handleDeleteRule(rule.id)}
                        className="text-neutral-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                    Keywords ({rule.matchMode}): {rule.keywords.join(', ')} ·{' '}
                    <span className="tabular-nums">{rule.triggeredCount} triggers</span>
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                    DM: “{rule.dmFollowUpTemplate}”
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right 6 Cols: Live Keyword Simulator & Unified Social Inbox */}
          <div className="xl:col-span-6 space-y-5">
            {/* Keyword Trigger Simulator */}
            <form
              onSubmit={handleSimulateKeywordTrigger}
              className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-neutral-950 dark:text-white text-sm">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Live Keyword Comment & DM Simulator</span>
                </div>
                <span className="text-[11px] font-mono text-neutral-500">Tests Rules + Gemini AI</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select
                  value={simulator.platform}
                  onChange={(e) =>
                    setSimulator({ ...simulator, platform: e.target.value as SocialNetworkId })
                  }
                  className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                >
                  {SOCIAL_NETWORKS.map((net) => (
                    <option key={net} value={net}>
                      {PLATFORM_META[net].label}
                    </option>
                  ))}
                </select>
                <select
                  value={simulator.surface}
                  onChange={(e) =>
                    setSimulator({ ...simulator, surface: e.target.value as SocialSurface })
                  }
                  className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                >
                  {(Object.keys(SURFACE_LABELS) as SocialSurface[]).map((surf) => (
                    <option key={surf} value={surf}>
                      {SURFACE_LABELS[surf]}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Patron Name"
                  value={simulator.patronName}
                  onChange={(e) => setSimulator({ ...simulator, patronName: e.target.value })}
                  className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                />
                <input
                  placeholder="@handle"
                  value={simulator.patronHandle}
                  onChange={(e) => setSimulator({ ...simulator, patronHandle: e.target.value })}
                  className="px-2.5 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white font-mono"
                />
              </div>
              <div className="flex gap-2">
                <input
                  placeholder='Incoming comment or DM (e.g. "Share PRICE and BOOK details")'
                  value={simulator.text}
                  onChange={(e) => setSimulator({ ...simulator, text: e.target.value })}
                  className="flex-1 px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded-lg text-neutral-950 dark:text-white"
                  required
                />
                <button
                  type="submit"
                  disabled={isSimulatingKw}
                  className="px-4 py-2 bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-bold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {isSimulatingKw ? 'Running...' : 'Simulate Trigger'}
                </button>
              </div>
            </form>

            {/* Unified Social Inbox */}
            <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 text-pink-500" />
                  <span>Unified Omnichannel Inbox ({filteredInbox.length})</span>
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'queued_approval', label: 'Queued' },
                        { id: 'auto_replied', label: 'Auto-Replied' },
                        { id: 'unread', label: 'Unread' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setInboxFilter(f.id)}
                        className={`px-2.5 py-1 rounded cursor-pointer ${
                          inboxFilter === f.id
                            ? 'bg-neutral-900 dark:bg-amber-500 text-white dark:text-neutral-950 font-bold'
                            : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <DataPortabilityBar
                    entityLabel="threads"
                    onImportRows={handleImportInboxThreads}
                    onExportCsv={() =>
                      exportToCsv(
                        'sest-social-inbox',
                        filteredInbox,
                        [
                          { key: 'id', header: 'id' },
                          { key: 'platform', header: 'platform' },
                          { key: 'surface', header: 'surface' },
                          { key: 'patronName', header: 'patronName' },
                          { key: 'patronHandle', header: 'patronHandle' },
                          { key: 'status', header: 'status' },
                          { key: 'sourcePostTitle', header: 'sourcePostTitle' },
                          { key: 'message', header: 'message', accessor: (r) => r.messages[0]?.text || '' },
                          { key: 'updatedAt', header: 'updatedAt' },
                        ]
                      )
                    }
                    onExportJson={() => exportToJson('sest-social-inbox', filteredInbox)}
                  />
                </div>
              </div>

              <BulkActionBar
                selectedCount={selectedInboxIds.length}
                totalCount={filteredInbox.length}
                onSelectAll={() => setSelectedInboxIds(filteredInbox.map((t) => t.id))}
                onClearSelection={() => setSelectedInboxIds([])}
                actions={[
                  { label: 'Approve Queued', onClick: handleBulkApproveInbox, variant: 'primary' },
                  { label: 'Mark Resolved', onClick: handleBulkResolveInbox },
                  ...(onConvertLeadToCrm
                    ? [{ label: 'Convert to CRM', onClick: handleBulkConvertInboxToCrm }]
                    : []),
                  {
                    label: 'Export CSV',
                    onClick: () => {
                      const sel = inboxThreads.filter((t) => selectedInboxIds.includes(t.id));
                      exportToCsv('sest-selected-inbox', sel, [
                        { key: 'id', header: 'id' },
                        { key: 'platform', header: 'platform' },
                        { key: 'patronName', header: 'patronName' },
                        { key: 'patronHandle', header: 'patronHandle' },
                        { key: 'status', header: 'status' },
                        { key: 'message', header: 'message', accessor: (r) => r.messages[0]?.text || '' },
                      ]);
                    },
                  },
                  { label: 'Delete Selected', onClick: handleBulkDeleteInbox, variant: 'danger' },
                ]}
              />

              <div className="space-y-3">
                {filteredInbox.map((thread) => (
                  <div
                    key={thread.id}
                    className="p-4 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedInboxIds.includes(thread.id)}
                          onChange={() =>
                            setSelectedInboxIds((prev) =>
                              prev.includes(thread.id)
                                ? prev.filter((id) => id !== thread.id)
                                : [...prev, thread.id]
                            )
                          }
                          className="accent-amber-500 cursor-pointer shrink-0"
                        />
                        <div>
                          <span className={`font-mono font-bold mr-2 ${PLATFORM_META[thread.platform].colorClass}`}>
                            {PLATFORM_META[thread.platform].short}
                          </span>
                          <span className="font-bold text-neutral-950 dark:text-white">
                            {thread.patronName}
                          </span>
                          <span className="text-neutral-500 font-mono ml-1.5">{thread.patronHandle}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span
                          className={
                            thread.status === 'auto_replied' || thread.status === 'resolved'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : thread.status === 'queued_approval'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {thread.status}
                        </span>
                        {onConvertLeadToCrm && (
                          <button
                            onClick={() => {
                              onConvertLeadToCrm({
                                patronName: thread.patronName,
                                patronHandle: thread.patronHandle,
                                platform: thread.platform,
                                messageText: thread.messages[0]?.text || thread.sourcePostTitle,
                                sourcePostTitle: thread.sourcePostTitle,
                              });
                              const updated = { ...thread, leadCaptured: true };
                              setInboxThreads((prev) =>
                                prev.map((t) => (t.id === thread.id ? updated : t))
                              );
                              if (auth.currentUser) {
                                saveSocialInboxThreadToFirestore(updated).catch(() => {});
                              }
                              showToast(`Converted ${thread.patronName} into CRM Pipeline Lead.`);
                            }}
                            disabled={thread.leadCaptured}
                            className="flex items-center gap-1 px-2 py-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded cursor-pointer disabled:opacity-50"
                          >
                            <UserPlus className="w-3 h-3 text-amber-500" />
                            <span>{thread.leadCaptured ? 'In CRM' : 'Convert to Lead'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-neutral-500">
                      {SURFACE_LABELS[thread.surface]} · {thread.sourcePostTitle}
                      {thread.matchedRuleName ? ` · Rule: ${thread.matchedRuleName}` : ''}
                    </div>

                    <div className="space-y-1.5">
                      {thread.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-2.5 rounded border ${
                            m.sender === 'patron'
                              ? 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800'
                              : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 mb-0.5">
                            <span>
                              {m.authorName} · {m.deliveryChannel === 'direct_message' ? 'DM' : 'Public Comment'}
                            </span>
                            <span>{m.timestamp}</span>
                          </div>
                          <div className="text-neutral-900 dark:text-neutral-100">{m.text}</div>
                        </div>
                      ))}
                    </div>

                    {thread.status === 'queued_approval' && (thread.queuedPublicReply || thread.queuedDmReply) && (
                      <div className="p-3 bg-white dark:bg-neutral-950 border border-amber-400/50 rounded-lg space-y-1.5">
                        <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                          Awaiting Executive Approval:
                        </div>
                        {thread.queuedDmReply && (
                          <div className="text-neutral-700 dark:text-neutral-300">
                            DM Draft: {thread.queuedDmReply}
                          </div>
                        )}
                        <button
                          onClick={() => handleApproveQueuedInboxThread(thread)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded cursor-pointer"
                        >
                          Approve & Dispatch Reply
                        </button>
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      <input
                        placeholder={`Send manual DM to ${thread.patronName}...`}
                        value={manualDmReply[thread.id] || ''}
                        onChange={(e) =>
                          setManualDmReply((prev) => ({ ...prev, [thread.id]: e.target.value }))
                        }
                        className="flex-1 px-2.5 py-1.5 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-white"
                      />
                      <button
                        onClick={() => handleSendManualInboxReply(thread)}
                        className="px-3 py-1.5 bg-neutral-900 dark:bg-neutral-800 text-white font-semibold rounded cursor-pointer flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" />
                        <span>Send</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
