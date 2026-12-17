import React, { useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  Calendar as CalendarIcon,
  Send,
  Sparkles,
  Share2,
  TrendingUp,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  Heart,
  MessageCircle,
  Eye,
  Plus,
  RefreshCw,
  Layers,
  Smile,
  Camera as Instagram,
  BriefcaseBusiness as Linkedin,
  AtSign as Twitter,
  ExternalLink,
} from 'lucide-react';
import { SocialPostItem } from '../types';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson, pickList, pickNumber, pickString } from '../utils/dataPortability';

interface SocialMediaManagerProps {
  posts: SocialPostItem[];
  onAddPost: (post: SocialPostItem) => void;
  accentColor: string;
}

export const SocialMediaManager: React.FC<SocialMediaManagerProps> = ({
  posts,
  onAddPost,
  accentColor,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'calendar' | 'composer' | 'analytics'>('calendar');
  const [composerContent, setComposerContent] = useState(
    'Succezo Business OS launches unified GST billing, WhatsApp CRM workflows, and LMS training workspaces across India.'
  );
  const [composerTitle, setComposerTitle] = useState('Succezo Platform Release');
  const [composerDate, setComposerDate] = useState('2026-11-12 15:00');
  const [composerMedia, setComposerMedia] = useState(
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80'
  );
  const [selectedPlatforms, setSelectedPlatforms] = useState<
    ('instagram' | 'linkedin' | 'twitter' | 'whatsapp')[]
  >(['instagram', 'linkedin', 'twitter']);
  const [previewPlatform, setPreviewPlatform] = useState<
    'instagram' | 'linkedin' | 'twitter' | 'whatsapp'
  >('instagram');
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishSuccessNotice, setPublishSuccessNotice] = useState<string | null>(null);
  const [selectedPostIds, setSelectedPostIds] = useState<string[]>([]);

  // Toggle platform
  const togglePlatform = (p: 'instagram' | 'linkedin' | 'twitter' | 'whatsapp') => {
    setSelectedPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((item) => item !== p) : prev) : [...prev, p]
    );
  };

  // Submit Post
  const handlePublish = async (status: 'published' | 'scheduled') => {
    if (!composerTitle || !composerContent) return;
    setIsPublishing(true);

    try {
      const newPost: SocialPostItem = {
        id: `soc-${Date.now()}`,
        title: composerTitle,
        platforms: selectedPlatforms,
        content: composerContent,
        mediaUrl: composerMedia,
        scheduledDate: composerDate,
        status,
        engagement: {
          impressions: status === 'published' ? 2400 : 0,
          likes: status === 'published' ? 180 : 0,
          shares: status === 'published' ? 34 : 0,
          comments: status === 'published' ? 12 : 0,
        },
        sentiment: 'Luxury Affinity',
      };

      const res = await authorizedFetch('/api/social/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ post: newPost }),
      });
      await res.json();

      onAddPost(newPost);
      setPublishSuccessNotice(
        `Post '${composerTitle}' successfully ${status === 'published' ? 'published' : 'scheduled'} across ${selectedPlatforms.join(', ')}!`
      );
      setTimeout(() => setPublishSuccessNotice(null), 5000);
      setComposerTitle('');
    } catch (err) {
      console.error('Publish error:', err);
    } finally {
      setIsPublishing(false);
    }
  };

  // Curated Assets
  const CURATED_ASSETS = [
    {
      title: 'Workspace Commerce Suite',
      url: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    },
    {
      title: 'Retail & Partner Hub',
      url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
    },
    {
      title: 'Edge Cloud Infrastructure',
      url: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Sub-Nav Bar */}
      <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
        <div className="flex items-center gap-1 text-xs font-medium">
          {[
            { id: 'calendar', label: `Social Calendar (${posts.length})`, icon: CalendarIcon },
            { id: 'composer', label: 'Cross-Platform Composer', icon: Send },
            { id: 'analytics', label: 'Engagement & Sentiment', icon: TrendingUp },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-300 font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DataPortabilityBar
            label="Broadcasts"
            count={posts.length}
            onImport={(rows, format) => {
              let imported = 0;
              rows.forEach((r, idx) => {
                const title = pickString(r, ['title', 'Title'], '');
                const content = pickString(r, ['content', 'Content'], '');
                if (!title || !content) return;
                const pltList = pickList(r, ['platforms', 'Platforms'], ['instagram', 'linkedin'])
                  .filter((p): p is SocialPostItem['platforms'][number] =>
                    ['instagram', 'linkedin', 'twitter', 'whatsapp'].includes(p)
                  );
                onAddPost({
                  id: pickString(r, ['id', 'ID'], `soc-imp-${Date.now().toString(36)}-${idx}`),
                  title,
                  platforms: pltList.length > 0 ? pltList : ['instagram'],
                  content,
                  mediaUrl: pickString(r, ['mediaUrl', 'Media URL'], composerMedia),
                  scheduledDate: pickString(r, ['scheduledDate', 'Scheduled Date'], '2026-11-20 12:00'),
                  status: pickString(r, ['status', 'Status'], 'scheduled') === 'published' ? 'published' : 'scheduled',
                  engagement: {
                    impressions: pickNumber(r, ['impressions', 'Impressions'], 0),
                    likes: pickNumber(r, ['likes', 'Likes'], 0),
                    shares: pickNumber(r, ['shares', 'Shares'], 0),
                    comments: pickNumber(r, ['comments', 'Comments'], 0),
                  },
                  sentiment: (['Luxury Affinity', 'High Interest', 'Informational'].includes(
                    pickString(r, ['sentiment', 'Sentiment'], 'Luxury Affinity')
                  )
                    ? pickString(r, ['sentiment', 'Sentiment'], 'Luxury Affinity')
                    : 'Luxury Affinity') as SocialPostItem['sentiment'],
                });
                imported += 1;
              });
              setPublishSuccessNotice(`Imported ${imported} social broadcast(s) from ${format.toUpperCase()}.`);
              setTimeout(() => setPublishSuccessNotice(null), 5000);
            }}
            onExportCsv={() => {
              exportToCsv('succezo-social-broadcasts', posts, [
                { key: 'id', header: 'ID' },
                { key: 'title', header: 'Title' },
                { key: 'platforms', header: 'Platforms' },
                { key: 'scheduledDate', header: 'Scheduled Date' },
                { key: 'status', header: 'Status' },
                { key: 'content', header: 'Content' },
                { key: 'sentiment', header: 'Sentiment' },
              ]);
            }}
            onExportJson={() => exportToJson('succezo-social-broadcasts', posts)}
          />
          <button
            onClick={() => setActiveSubTab('composer')}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Social Broadcast</span>
          </button>
        </div>
      </div>

      {publishSuccessNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{publishSuccessNotice}</span>
        </div>
      )}

      {/* 1. SOCIAL CONTENT CALENDAR VIEW */}
      {activeSubTab === 'calendar' && (
        <div className="space-y-4">
          <BulkActionBar
            selectedCount={selectedPostIds.length}
            totalCount={posts.length}
            onClear={() => setSelectedPostIds([])}
            actions={[
              {
                label: 'Export Selected CSV',
                tone: 'primary',
                onClick: () => {
                  const sel = posts.filter((p) => selectedPostIds.includes(p.id));
                  exportToCsv('succezo-social-broadcasts-selected', sel, [
                    { key: 'title', header: 'Title' },
                    { key: 'platforms', header: 'Platforms' },
                    { key: 'scheduledDate', header: 'Scheduled Date' },
                    { key: 'status', header: 'Status' },
                    { key: 'content', header: 'Content' },
                  ]);
                },
              },
              {
                label: 'Export Selected JSON',
                onClick: () => {
                  const sel = posts.filter((p) => selectedPostIds.includes(p.id));
                  exportToJson('succezo-social-broadcasts-selected', sel);
                },
              },
            ]}
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {posts.map((post) => (
              <div
                key={post.id}
                className={`p-4 bg-white dark:bg-neutral-900/60 border rounded-lg flex flex-col justify-between space-y-3 ${
                  selectedPostIds.includes(post.id)
                    ? 'border-amber-500 dark:border-amber-400 ring-1 ring-amber-400/30'
                    : 'border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <div>
                  {/* Media Thumbnail */}
                  {post.mediaUrl && (
                    <div className="w-full h-36 rounded-md overflow-hidden mb-3 bg-neutral-100 dark:bg-neutral-950">
                      <img
                        src={post.mediaUrl}
                        alt={post.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-1">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedPostIds.includes(post.id)}
                        onChange={() =>
                          setSelectedPostIds((prev) =>
                            prev.includes(post.id) ? prev.filter((x) => x !== post.id) : [...prev, post.id]
                          )
                        }
                        aria-label={`Select post ${post.title}`}
                        className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                      />
                      <span className="text-[10px] font-mono uppercase text-amber-700 dark:text-amber-400/90 font-bold">
                        {post.status}
                      </span>
                    </label>
                    <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                      {post.scheduledDate}
                    </span>
                  </div>

                  <h5 className="text-xs font-semibold text-neutral-950 dark:text-neutral-200 mb-1">{post.title}</h5>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-3">
                    {post.content}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-neutral-200 dark:border-neutral-800/80">
                  <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                    <span>{post.platforms.join(' · ')}</span>
                    {post.engagement && (
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {post.engagement.likes.toLocaleString()} likes
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. CROSS-PLATFORM COMPOSER & PREVIEW TAB */}
      {activeSubTab === 'composer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Form & Channels */}
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3 text-xs">
              <h4 className="font-semibold text-neutral-900 dark:text-neutral-200 uppercase tracking-wider text-xs">
                Universal Social Media Composer
              </h4>

              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Broadcast Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Q4 GST Billing & Retail POS Release"
                  value={composerTitle}
                  onChange={(e) => setComposerTitle(e.target.value)}
                  className="w-full px-3 py-1.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200"
                />
              </div>

              {/* Target Platforms */}
              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Target Networks</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'instagram', label: 'Instagram', icon: Instagram },
                    { id: 'linkedin', label: 'LinkedIn', icon: Linkedin },
                    { id: 'twitter', label: 'X / Twitter', icon: Twitter },
                  ].map((plt) => {
                    const Icon = plt.icon;
                    const isSelected = selectedPlatforms.includes(plt.id as any);
                    return (
                      <button
                        key={plt.id}
                        type="button"
                        onClick={() => togglePlatform(plt.id as any)}
                        className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border cursor-pointer transition-colors text-xs ${
                          isSelected
                            ? 'bg-amber-50 dark:bg-amber-400/10 border-amber-500 dark:border-amber-400 text-amber-800 dark:text-amber-300 font-semibold'
                            : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{plt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Post Caption Body */}
              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Post Caption & Body</label>
                <textarea
                  rows={4}
                  required
                  value={composerContent}
                  onChange={(e) => setComposerContent(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 leading-relaxed text-xs"
                />
              </div>

              {/* Asset Vault Attachment */}
              <div>
                <label className="text-[11px] text-neutral-600 dark:text-neutral-400 block mb-1">Brand Asset Vault</label>
                <div className="grid grid-cols-3 gap-2">
                  {CURATED_ASSETS.map((asset) => (
                    <button
                      key={asset.title}
                      type="button"
                      onClick={() => setComposerMedia(asset.url)}
                      className={`p-1 rounded border text-left cursor-pointer transition-all ${
                        composerMedia === asset.url
                          ? 'border-amber-500 dark:border-amber-400 ring-1 ring-amber-400'
                          : 'border-neutral-200 dark:border-neutral-800 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={asset.url} alt={asset.title} className="w-full h-12 object-cover rounded" />
                      <div className="text-[10px] text-neutral-700 dark:text-neutral-300 truncate mt-1">{asset.title}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={() => handlePublish('scheduled')}
                  className="flex-1 py-2 font-medium text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-transparent rounded cursor-pointer transition-colors"
                >
                  Schedule Post
                </button>
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={() => handlePublish('published')}
                  className="flex-1 py-2 font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer transition-colors"
                >
                  {isPublishing ? 'Publishing...' : 'Publish Instantly'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Live Mockup Preview */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider text-xs">
                Live Channel Preview
              </h4>

              <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded p-0.5 text-xs">
                {(['instagram', 'linkedin', 'twitter'] as const).map((plat) => (
                  <button
                    key={plat}
                    onClick={() => setPreviewPlatform(plat)}
                    className={`px-2 py-0.5 rounded cursor-pointer transition-colors capitalize ${
                      previewPlatform === plat
                        ? 'bg-neutral-900 dark:bg-neutral-800 text-amber-300 font-semibold'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                    }`}
                  >
                    {plat}
                  </button>
                ))}
              </div>
            </div>

            {/* Realistic Preview Device Card */}
            <div className="p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-lg max-w-sm mx-auto space-y-3 font-sans">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-neutral-950 border border-amber-400/60 flex items-center justify-center text-amber-400 font-serif font-bold text-xs">
                  S
                </div>
                <div>
                  <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-1">
                    <span>Succezo Business OS</span>
                    <span className="text-[10px] text-amber-600 dark:text-amber-400">Verified</span>
                  </div>
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">@succezo.os · 1m</div>
                </div>
              </div>

              {composerMedia && (
                <div className="w-full h-48 rounded-md overflow-hidden bg-black">
                  <img src={composerMedia} alt="Preview" className="w-full h-full object-cover" />
                </div>
              )}

              <p className="text-xs text-neutral-800 dark:text-neutral-200 leading-relaxed">{composerContent}</p>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-xs">
                <div className="flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                  <span>342</span>
                </div>
                <div className="flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5 text-neutral-400" />
                  <span>28</span>
                </div>
                <div className="flex items-center gap-1">
                  <Share2 className="w-3.5 h-3.5 text-neutral-400" />
                  <span>45</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. ENGAGEMENT ANALYTICS & SENTIMENT TAB */}
      {activeSubTab === 'analytics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <div className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Total Impressions</div>
              <div className="text-xl font-bold text-neutral-950 dark:text-neutral-100 font-mono mt-1">59,900</div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">+28% vs previous period</div>
            </div>

            <div className="p-3.5 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <div className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Likes & Saves</div>
              <div className="text-xl font-bold text-amber-700 dark:text-amber-400 font-mono mt-1">6,170</div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">High engagement rate</div>
            </div>

            <div className="p-3.5 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <div className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Inbound Client DMs</div>
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400 font-mono mt-1">142</div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">Direct client inquiries</div>
            </div>

            <div className="p-3.5 bg-white dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <div className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400">Brand Sentiment</div>
              <div className="text-xl font-bold text-purple-700 dark:text-purple-400 font-mono mt-1">94% Positive</div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">Audience affinity analysis</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
