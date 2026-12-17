import React, { useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  Send,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Share2,
  ExternalLink,
  RefreshCw,
  Eye,
  Check,
  Layers,
  Sparkles,
  MessageSquare,
  Globe,
  Radio,
  Sliders,
  Filter,
} from 'lucide-react';
import { BlogPost } from '../types';

interface OmnichannelDispatcherProps {
  blogPosts: BlogPost[];
  accentColor?: string;
}

interface DispatchResult {
  dispatchId: string;
  postTitle: string;
  dispatchMode: 'now' | 'schedule';
  platforms: Array<{
    id: string;
    name: string;
    connected: boolean;
    status: string;
    externalBroadcastId: string | null;
    deliveredAt: string | null;
  }>;
  timestamp: string;
}

const AVAILABLE_PLATFORMS = [
  {
    id: 'linkedin',
    name: 'LinkedIn Executive Network',
    badge: 'B2B & C-Suite',
    color: '#0a66c2',
    charLimit: 3000,
  },
  {
    id: 'instagram',
    name: 'Instagram & Threads',
    badge: 'Visual & HNW',
    color: '#e1306c',
    charLimit: 2200,
  },
  {
    id: 'twitter',
    name: 'X / Twitter VIP Feed',
    badge: 'Real-time & Curators',
    color: '#1d9bf0',
    charLimit: 280,
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Concierge VIP Broadcast',
    badge: 'Private Allocation',
    color: '#25d366',
    charLimit: 1024,
  },
  {
    id: 'medium',
    name: 'Medium & Substack Journal',
    badge: 'Longform Thought Leadership',
    color: '#00ab6c',
    charLimit: 10000,
  },
];

export const OmnichannelDispatcher: React.FC<OmnichannelDispatcherProps> = ({
  blogPosts,
  accentColor = '#f59e0b',
}) => {
  const [selectedPostId, setSelectedPostId] = useState<string>(
    blogPosts[0]?.id || ''
  );
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([
    'linkedin',
    'instagram',
    'twitter',
    'whatsapp',
  ]);
  const [previewPlatform, setPreviewPlatform] = useState<string>('linkedin');
  const [dispatchMode, setDispatchMode] = useState<'now' | 'schedule'>('now');
  const [scheduledDateTime, setScheduledDateTime] = useState<string>('2026-11-12T10:00');
  const [customCaption, setCustomCaption] = useState<string>('');
  const [isDispatching, setIsDispatching] = useState<boolean>(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [recentDispatches, setRecentDispatches] = useState<DispatchResult[]>([]);

  const activePost = blogPosts.find((p) => p.id === selectedPostId) || blogPosts[0];

  const handleTogglePlatform = (id: string) => {
    setSelectedPlatforms((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleSelectAllPlatforms = () => {
    if (selectedPlatforms.length === AVAILABLE_PLATFORMS.length) {
      setSelectedPlatforms([]);
    } else {
      setSelectedPlatforms(AVAILABLE_PLATFORMS.map((p) => p.id));
    }
  };

  const handleExecuteDispatch = async () => {
    if (!activePost) {
      setErrorNotice('Please select an editorial monograph or blog post.');
      return;
    }
    if (selectedPlatforms.length === 0) {
      setErrorNotice('Select at least one external social network or channel.');
      return;
    }

    setIsDispatching(true);
    setErrorNotice(null);

    try {
      const response = await authorizedFetch('/api/admin/omnichannel/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId: activePost.id,
          postTitle: activePost.title,
          postExcerpt: activePost.excerpt,
          postUrl: `https://succezo.app/journal/${activePost.slug}`,
          platforms: selectedPlatforms,
          dispatchMode,
          scheduledDate: dispatchMode === 'schedule' ? scheduledDateTime : undefined,
          customCaption: customCaption.trim() || undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(`Dispatch failed with HTTP status ${response.status}`);
      }

      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to dispatch to external platforms.');
      }

      const newDispatchResult: DispatchResult = {
        dispatchId: data.dispatchId || `OMNI-DSP-${Date.now().toString(36).toUpperCase()}`,
        postTitle: activePost.title,
        dispatchMode,
        timestamp: dispatchMode === 'now' ? 'Just now' : `Scheduled for ${scheduledDateTime}`,
        platforms: Object.entries(data.platformResults || data.platforms || {}).map(([key, val]: [string, any]) => ({
          id: key,
          name: val.platformName || key,
          connected: Boolean(val.connected),
          status: val.status || 'UNKNOWN',
          externalBroadcastId: val.externalBroadcastId || null,
          deliveredAt: val.deliveredAt || null,
        })),
      };

      setRecentDispatches((prev) => [newDispatchResult, ...prev]);
    } catch (err: any) {
      setErrorNotice(err.message || 'Omnichannel dispatch encounter an error.');
    } finally {
      setIsDispatching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/90 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono uppercase tracking-widest mb-1.5">
              <Share2 className="w-3.5 h-3.5" />
              Omnichannel Blog & Monograph Dispatcher
            </div>
            <h3 className="text-base font-serif font-medium text-neutral-950 dark:text-neutral-100">
              Simultaneous Multi-Network Syndication Hub
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 font-light mt-0.5">
              Broadcast curated editorial monographs instantly or on schedule across LinkedIn, Meta Instagram, X/Twitter, WhatsApp VIP Broadcasts, and Medium.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400" />
              {AVAILABLE_PLATFORMS.length} Configured Channels
            </span>
          </div>
        </div>
      </div>

      {/* Main Grid: Post Selection & Channel Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Post Picker & Platform Targets (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Post Selection */}
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50 space-y-3">
            <label className="block text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
              1. Select Editorial Article to Broadcast
            </label>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {blogPosts.map((post) => {
                const isSelected = (activePost?.id === post.id);
                return (
                  <button
                    key={post.id}
                    onClick={() => setSelectedPostId(post.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'border-amber-500/80 bg-amber-50 dark:bg-amber-500/10 text-neutral-950 dark:text-neutral-100 shadow-sm'
                        : 'border-neutral-200 dark:border-neutral-800/80 bg-neutral-50 dark:bg-neutral-950 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-amber-700 dark:text-amber-300">
                          {post.category}
                        </span>
                        <span className="text-[10px] text-neutral-500 font-mono">
                          {post.readTime}
                        </span>
                      </div>
                      <div className="text-xs font-medium truncate text-neutral-950 dark:text-neutral-100">
                        {post.title}
                      </div>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate mt-0.5 font-light">
                        {post.excerpt}
                      </div>
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Platform Matrix */}
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                2. Target Social & Broadcast Channels ({selectedPlatforms.length}/{AVAILABLE_PLATFORMS.length})
              </label>
              <button
                onClick={handleSelectAllPlatforms}
                className="text-[11px] font-mono text-amber-700 dark:text-amber-400 hover:text-amber-600 dark:hover:text-amber-300 underline cursor-pointer"
              >
                {selectedPlatforms.length === AVAILABLE_PLATFORMS.length ? 'Deselect All' : 'Select All'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {AVAILABLE_PLATFORMS.map((plat) => {
                const isChecked = selectedPlatforms.includes(plat.id);
                return (
                  <div
                    key={plat.id}
                    onClick={() => handleTogglePlatform(plat.id)}
                    className={`p-3 rounded-lg border cursor-pointer select-none transition-all flex items-center justify-between ${
                      isChecked
                        ? 'border-amber-500/60 bg-amber-50 dark:bg-amber-500/5 text-neutral-950 dark:text-neutral-100'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: plat.color }}
                      />
                      <div>
                        <div className="text-xs font-medium text-neutral-900 dark:text-neutral-200">
                          {plat.name}
                        </div>
                        <div className="text-[10px] text-neutral-500 font-mono">
                          {plat.badge}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                        isChecked
                          ? 'bg-amber-500 border-amber-500 text-black'
                          : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dispatch Mode & Timing */}
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50 space-y-3">
            <label className="block text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
              3. Syndication Schedule & Cadence
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setDispatchMode('now')}
                className={`py-2 px-3 rounded-lg border text-xs font-mono flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  dispatchMode === 'now'
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 font-semibold'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                Dispatch Live Now
              </button>
              <button
                onClick={() => setDispatchMode('schedule')}
                className={`py-2 px-3 rounded-lg border text-xs font-mono flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  dispatchMode === 'schedule'
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 font-semibold'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Schedule for Future
              </button>
            </div>

            {dispatchMode === 'schedule' && (
              <div className="pt-2 animate-fade-in">
                <label className="block text-[11px] font-mono text-neutral-600 dark:text-neutral-400 mb-1">
                  Target Timestamp (IST / UTC+5:30)
                </label>
                <input
                  type="datetime-local"
                  value={scheduledDateTime}
                  onChange={(e) => setScheduledDateTime(e.target.value)}
                  className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg px-3 py-2 text-xs font-mono text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            {/* Custom Editorial Commentary */}
            <div className="pt-2">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 mb-1 flex items-center justify-between">
                <span>Executive Accompanying Note (Optional)</span>
                <span className="text-[10px] text-neutral-500 lowercase">Prepended to external feeds</span>
              </label>
              <textarea
                value={customCaption}
                onChange={(e) => setCustomCaption(e.target.value)}
                placeholder="e.g. Sharing our Q4 operational benchmarks, release notes, and regional rollout milestones..."
                rows={2}
                className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg p-2.5 text-xs font-mono text-neutral-900 dark:text-neutral-200 placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none focus:border-amber-500 resize-none"
              />
            </div>

            {/* Dispatch Action Button */}
            <div className="pt-2">
              <button
                onClick={handleExecuteDispatch}
                disabled={isDispatching || !activePost || selectedPlatforms.length === 0}
                className="w-full py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold text-xs tracking-wider uppercase transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 disabled:opacity-50 cursor-pointer"
              >
                {isDispatching ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Broadcasting Across {selectedPlatforms.length} Channels...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    {dispatchMode === 'now'
                      ? `Dispatch Simultaneously Now (${selectedPlatforms.length} Networks)`
                      : `Schedule Omnichannel Broadcast`}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Live Card Preview Switcher (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Live Channel Preview
              </label>
              <select
                value={previewPlatform}
                onChange={(e) => setPreviewPlatform(e.target.value)}
                className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded px-2 py-1 text-[11px] font-mono text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500"
              >
                {AVAILABLE_PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name.split(' ')[0]} Card
                  </option>
                ))}
              </select>
            </div>

            {/* Realistic Social Card Simulation */}
            {activePost ? (
              <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 p-4 space-y-3 font-sans">
                {/* Platform Header */}
                <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-900 pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-neutral-900 dark:bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xs font-serif font-bold text-amber-400">
                      SB
                    </div>
                    <div>
                      <div className="text-xs font-medium text-neutral-900 dark:text-neutral-200">Succezo Business OS</div>
                      <div className="text-[10px] text-neutral-500 font-mono">
                        {previewPlatform === 'linkedin' && 'Company Page · LinkedIn Broadcast Preview'}
                        {previewPlatform === 'instagram' && '@succezo.os · Instagram Preview'}
                        {previewPlatform === 'twitter' && '@succezo_os · X Preview'}
                        {previewPlatform === 'whatsapp' && 'WhatsApp Business Broadcast Preview'}
                        {previewPlatform === 'medium' && 'Succezo Business Journal'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-600">Just now</span>
                </div>

                {/* Caption / Note */}
                <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed font-light">
                  {customCaption ? (
                    <span className="block mb-2 text-neutral-900 dark:text-neutral-200 font-normal">
                      {customCaption}
                    </span>
                  ) : null}
                  {activePost.excerpt}
                </p>

                {/* Card Embed Graphic & Meta */}
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden">
                  <div className="h-32 bg-gradient-to-tr from-neutral-950 via-neutral-900 to-amber-950/30 relative p-3 flex flex-col justify-end">
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm border border-neutral-700 text-[9px] font-mono text-amber-300">
                      {activePost.category}
                    </div>
                    <div className="text-[10px] font-mono text-neutral-300">succezo.app/journal</div>
                    <div className="text-xs font-serif font-medium text-neutral-100 line-clamp-2">
                      {activePost.title}
                    </div>
                  </div>
                  <div className="p-2.5 bg-white dark:bg-neutral-950 flex items-center justify-between text-[10px] font-mono text-neutral-500">
                    <span>By {activePost.author}</span>
                    <span>{activePost.readTime}</span>
                  </div>
                </div>

                {/* Channel Dispatch Status */}
                <div className="flex items-center justify-between pt-2 border-t border-neutral-200 dark:border-neutral-900 text-[10px] font-mono text-neutral-500">
                  <span>Live Channel Card Preview</span>
                  <span className="text-amber-700 dark:text-amber-400">Uses Configured Provider OAuth / API</span>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-neutral-500 font-mono">
                No active article selected.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Broadcast History & Real-time Audit Ledger */}
      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50 space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Recent Omnichannel Syndication History ({recentDispatches.length})
          </label>
          <span className="text-[10px] font-mono text-neutral-500">
            Real-time multi-channel feed
          </span>
        </div>

        <div className="space-y-3">
          {recentDispatches.map((disp) => (
            <div
              key={disp.dispatchId}
              className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800/80 bg-neutral-50 dark:bg-neutral-950 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-neutral-200 dark:border-neutral-900 pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-amber-800 dark:text-amber-300">
                    {disp.dispatchId}
                  </span>
                  <span className="text-xs font-medium text-neutral-900 dark:text-neutral-200">
                    {disp.postTitle}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-neutral-500">
                  {disp.timestamp}
                </div>
              </div>

              {/* Platforms Distribution */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {disp.platforms.map((plat) => (
                  <div
                    key={plat.id}
                    className="p-2 rounded bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 text-[11px] font-mono flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-neutral-800 dark:text-neutral-300 font-medium truncate">{plat.name}</div>
                      <div className="text-[10px] text-neutral-500 truncate">
                        {plat.connected
                          ? plat.externalBroadcastId || 'Queued via Provider API'
                          : 'Not Connected (Draft Saved)'}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded border text-[9px] uppercase font-bold shrink-0 ${
                        plat.connected
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {plat.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
