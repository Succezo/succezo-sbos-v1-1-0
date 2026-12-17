import React, { useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  Sparkles,
  RefreshCw,
  Check,
  Copy,
  ArrowRight,
  BookOpen,
  Quote,
  Layout,
  Sliders,
  CheckCircle2,
  AlertCircle,
  FileText,
  Clock,
  User,
  ExternalLink,
  ChevronRight,
  Send,
} from 'lucide-react';
import { HeroConfig, TestimonialItem, BlogPost, ModelType } from '../types';

interface AiCopyAssistantProps {
  templateId?: string;
  industryLabel?: string;
  siteName?: string;
  accentColor?: string;
  currentHero?: HeroConfig;
  currentTestimonials?: TestimonialItem[];
  onApplyHero?: (hero: HeroConfig) => void;
  onApplyTestimonials?: (testimonials: TestimonialItem[]) => void;
  onAddBlogPost?: (post: BlogPost) => void;
}

export const AiCopyAssistant: React.FC<AiCopyAssistantProps> = ({
  templateId = 'saas',
  industryLabel = 'Unified Business OS',
  siteName = 'Succezo Business OS',
  accentColor = '#f59e0b',
  currentHero,
  currentTestimonials,
  onApplyHero,
  onApplyTestimonials,
  onAddBlogPost,
}) => {
  const [copyType, setCopyType] = useState<'hero' | 'testimonials' | 'blog'>('hero');
  const [tone, setTone] = useState<'ultra_luxury' | 'avant_garde' | 'chronometric' | 'minimalist'>('ultra_luxury');
  const [customDirectives, setCustomDirectives] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Stored generation results
  const [generatedHero, setGeneratedHero] = useState<HeroConfig | null>(null);
  const [generatedTestimonials, setGeneratedTestimonials] = useState<TestimonialItem[] | null>(null);
  const [generatedBlog, setGeneratedBlog] = useState<{
    title: string;
    category: string;
    excerpt: string;
    readTime: string;
    author: string;
    authorRole: string;
    content: string;
  } | null>(null);

  const [aiSource, setAiSource] = useState<string | null>(null);

  const handleGenerate = async () => {
    setIsLoading(true);
    setErrorNotice(null);
    setAppliedNotice(null);

    try {
      const response = await authorizedFetch('/api/ai/generate-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: copyType,
          templateId,
          industryLabel,
          siteName,
          tone,
          customDirectives: customDirectives.trim() || undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(`Generation failed with HTTP ${response.status}`);
      }

      const result = await response.json();
      if (!result.success || !result.data) {
        throw new Error(result.error || 'Invalid copy response structure');
      }

      setAiSource(result.source || 'gemini-4-hydrogen');

      if (copyType === 'hero') {
        const h = result.data;
        const formattedHero: HeroConfig = {
          eyebrow: h.eyebrow || 'Succezo Business OS · Unified Cloud Suite',
          headline: h.headline || 'Operate Every Department From One Reliable Command Center',
          subheadline: h.subheadline || 'Unify GST invoicing, POS inventory, CRM pipelines, HRMS, and multi-channel operations.',
          primaryCtaText: h.primaryCtaText || 'Launch Workspace',
          primaryCtaAction: h.primaryCtaAction || 'contact',
          secondaryCtaText: h.secondaryCtaText || 'Explore Modules',
          stats: Array.isArray(h.stats)
            ? h.stats.map((s: any) => ({
                value: s.value || '99.9%',
                label: s.label || 'Ledger Parity',
                context: s.context || 'Double-Entry Validated',
              }))
            : [
                { value: '14+', label: 'OS Modules', context: 'GST, POS, CRM & HRMS' },
                { value: '23', label: 'Regional Languages', context: 'Localized Interface' },
                { value: '100%', label: 'Offline Ready', context: 'IndexedDB & Sync Queue' },
              ],
        };
        setGeneratedHero(formattedHero);
      } else if (copyType === 'testimonials') {
        const rawList = result.data.testimonials || [];
        const formattedTestimonials: TestimonialItem[] = rawList.map((t: any, idx: number) => ({
          id: `ai-test-${Date.now()}-${idx}`,
          quote: t.quote || 'Consolidating POS, GST billing, and team workflows saved our operations team 18 hours weekly.',
          author: t.author || 'Aarav Sharma',
          role: t.role || 'VP of Operations',
          company: t.company || 'Meridian Manufacturing Pvt. Ltd.',
          metricHighlight: t.metricHighlight || 'Verified Rollout',
        }));
        setGeneratedTestimonials(formattedTestimonials);
      } else if (copyType === 'blog') {
        setGeneratedBlog(result.data);
      }
    } catch (err: any) {
      setErrorNotice(err.message || 'Unable to generate copy. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleApplyHeroToSite = () => {
    if (!generatedHero || !onApplyHero) return;
    onApplyHero(generatedHero);
    setAppliedNotice('Hero section copy updated and applied to live site!');
    setTimeout(() => setAppliedNotice(null), 4000);
  };

  const handleApplyTestimonialsToSite = () => {
    if (!generatedTestimonials || !onApplyTestimonials) return;
    onApplyTestimonials(generatedTestimonials);
    setAppliedNotice('Patron testimonials updated and applied to live site!');
    setTimeout(() => setAppliedNotice(null), 4000);
  };

  const handlePublishBlog = () => {
    if (!generatedBlog || !onAddBlogPost) return;
    const slug = generatedBlog.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    const newPost: BlogPost = {
      id: `ai-monograph-${Date.now().toString(36)}`,
      title: generatedBlog.title,
      slug: slug || `monograph-${Date.now().toString(36)}`,
      category: generatedBlog.category || 'Editorial Monograph',
      excerpt: generatedBlog.excerpt || 'Curatorial inquiry into timeless craftsmanship.',
      content: generatedBlog.content,
      author: generatedBlog.author || 'Elena Vance-Moreau',
      authorRole: generatedBlog.authorRole || 'Principal Horological Conservator',
      publishedAt: 'Today, Just Now',
      readTime: generatedBlog.readTime || '6 min read',
      coverGraphic: 'chronometer' as ModelType,
      featured: true,
    };

    onAddBlogPost(newPost);
    setAppliedNotice(`"${generatedBlog.title}" published live to Editorial CMS!`);
    setTimeout(() => setAppliedNotice(null), 5000);
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-gradient-to-r from-neutral-50 via-white to-amber-50/60 dark:from-neutral-900 dark:via-neutral-900 dark:to-neutral-950 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 blur-3xl pointer-events-none rounded-full" />
        <div className="flex items-start justify-between relative z-10">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-mono uppercase tracking-widest mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              Gemini AI Copy Assistant
            </div>
            <h3 className="text-base font-serif font-medium text-neutral-950 dark:text-neutral-100 tracking-wide">
              Luxury Copywriting & Editorial Studio
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 max-w-xl font-light">
              Generate sovereign-grade marketing copy for hero sections, verified patron testimonials, and intellectual editorial monographs powered by Google Gemini.
            </p>
          </div>
          {aiSource && (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-[10px] font-mono text-neutral-600 dark:text-neutral-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
              Engine: {aiSource}
            </span>
          )}
        </div>
      </div>

      {/* Control Panel: Copy Type & Tone */}
      <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 space-y-4">
        {/* Modality Tabs */}
        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 mb-2">
            Copy Modality
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'hero', label: 'Hero Section', icon: Layout },
              { id: 'testimonials', label: 'Patron Testimonials', icon: Quote },
              { id: 'blog', label: 'Editorial Monograph', icon: BookOpen },
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = copyType === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setCopyType(tab.id as any);
                    setAppliedNotice(null);
                  }}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-all ${
                    isSelected
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 shadow-sm font-semibold'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tone Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 mb-2">
              Linguistic Tone & Cadence
            </label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as any)}
              className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-900 dark:text-neutral-200 focus:outline-none focus:border-amber-500 font-mono"
            >
              <option value="minimalist">Executive Modern (Succinct Impact)</option>
              <option value="avant_garde">Architectural Technical (Geometric Rigor)</option>
              <option value="chronometric">Precision Engineering (Technical Accuracy)</option>
              <option value="ultra_luxury">Heritage Luxury Pack (High-Touch Editorial)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 mb-2">
              Domain Context
            </label>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300 font-mono">
              <span className="text-neutral-500">Industry:</span>
              <span className="text-amber-700 dark:text-amber-300 font-medium">{industryLabel}</span>
              <span className="text-neutral-400 dark:text-neutral-600">·</span>
              <span className="text-neutral-500">Brand:</span>
              <span className="text-neutral-900 dark:text-neutral-200 truncate">{siteName}</span>
            </div>
          </div>
        </div>

        {/* Custom Directives / Creative Angle */}
        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 mb-2 flex items-center justify-between">
            <span>Bespoke Creative Directives & Focus Areas (Optional)</span>
            <span className="text-[10px] text-neutral-500 lowercase">e.g. titanium tourbillon, alpine acoustics</span>
          </label>
          <input
            type="text"
            value={customDirectives}
            onChange={(e) => setCustomDirectives(e.target.value)}
            placeholder="e.g. Emphasize bilateral Swiss escrow covenants, 900 hours hand anglage, and generational provenance..."
            className="w-full bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-900 dark:text-neutral-200 placeholder-neutral-400 dark:placeholder-neutral-600 focus:outline-none focus:border-amber-500 font-mono"
          />
        </div>

        {/* Generate Button */}
        <div className="pt-2 flex items-center justify-between">
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400 font-mono flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
            Zero-pill aesthetic · Production-grade copy
          </div>
          <button
            onClick={handleGenerate}
            disabled={isLoading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs tracking-wider uppercase transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Crafting with Gemini...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Luxury Copy
              </>
            )}
          </button>
        </div>
      </div>

      {/* Feedback Notices */}
      {errorNotice && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
          <span>{errorNotice}</span>
        </div>
      )}

      {appliedNotice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 text-xs flex items-center justify-between animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{appliedNotice}</span>
          </div>
        </div>
      )}

      {/* Generated Copy Previews & 1-Click Apply */}
      {copyType === 'hero' && (
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40 space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              <Layout className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                Hero Section Master Copy Draft
              </h4>
            </div>
            {generatedHero && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyToClipboard(JSON.stringify(generatedHero, null, 2), 'hero-json')}
                  className="px-2.5 py-1 rounded bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700 text-[11px] font-mono text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 flex items-center gap-1.5 transition-colors"
                >
                  {copiedKey === 'hero-json' ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  Copy JSON
                </button>
                <button
                  onClick={handleApplyHeroToSite}
                  className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-semibold tracking-wide flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all"
                >
                  <Check className="w-3.5 h-3.5" />
                  Apply to Live Hero
                </button>
              </div>
            )}
          </div>

          {generatedHero ? (
            <div className="space-y-4 font-sans">
              <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 space-y-2">
                <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 uppercase tracking-widest block">
                  {generatedHero.eyebrow}
                </span>
                <h2 className="text-lg md:text-xl font-serif text-neutral-950 dark:text-neutral-100 font-medium leading-snug">
                  {generatedHero.headline}
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-2xl font-light">
                  {generatedHero.subheadline}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <span className="px-3 py-1.5 rounded bg-neutral-900 text-white dark:bg-neutral-900 border border-neutral-700 dark:text-neutral-200 text-xs font-mono font-medium">
                    {generatedHero.primaryCtaText} →
                  </span>
                  <span className="px-3 py-1.5 rounded bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-700 dark:text-neutral-400 text-xs font-mono">
                    {generatedHero.secondaryCtaText}
                  </span>
                </div>
              </div>

              {/* Stats Grid Preview */}
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 block mb-2">
                  Chronometric / Craft Specifications
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {generatedHero.stats.map((stat, i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/70">
                      <div className="text-base font-serif font-semibold text-amber-700 dark:text-amber-300">{stat.value}</div>
                      <div className="text-xs text-neutral-800 dark:text-neutral-300 font-medium">{stat.label}</div>
                      <div className="text-[10px] text-neutral-500 font-mono mt-0.5">{stat.context}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-neutral-500 text-xs font-mono">
              Click &quot;Generate Luxury Copy&quot; above to compose the sovereign hero section with Gemini.
            </div>
          )}
        </div>
      )}

      {copyType === 'testimonials' && (
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40 space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              <Quote className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                Verified Patron Testimonials ({generatedTestimonials?.length || 0})
              </h4>
            </div>
            {generatedTestimonials && (
              <button
                onClick={handleApplyTestimonialsToSite}
                className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-semibold tracking-wide flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all"
              >
                <Check className="w-3.5 h-3.5" />
                Apply to Live Testimonials
              </button>
            )}
          </div>

          {generatedTestimonials ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {generatedTestimonials.map((t, idx) => (
                <div key={t.id || idx} className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 flex flex-col justify-between space-y-3">
                  <p className="text-xs text-neutral-700 dark:text-neutral-300 italic font-serif leading-relaxed">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                  <div className="border-t border-neutral-200 dark:border-neutral-900 pt-2.5">
                    <div className="text-xs font-medium text-neutral-900 dark:text-neutral-200">{t.author}</div>
                    <div className="text-[10px] text-neutral-600 dark:text-neutral-400">{t.role}</div>
                    <div className="text-[10px] text-neutral-500 font-mono">{t.company}</div>
                    <div className="mt-1.5 inline-block px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/20 text-[9px] font-mono text-amber-800 dark:text-amber-300">
                      {t.metricHighlight}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-neutral-500 text-xs font-mono">
              Click &quot;Generate Luxury Copy&quot; to formulate authentic testimonials from sovereign patrons.
            </div>
          )}
        </div>
      )}

      {copyType === 'blog' && (
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40 space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-900 dark:text-neutral-200">
                Editorial Monograph & Curatorial Article
              </h4>
            </div>
            {generatedBlog && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyToClipboard(generatedBlog.content, 'blog-text')}
                  className="px-2.5 py-1 rounded bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700 text-[11px] font-mono text-neutral-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200 flex items-center gap-1.5 transition-colors"
                >
                  {copiedKey === 'blog-text' ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  Copy Article Text
                </button>
                <button
                  onClick={handlePublishBlog}
                  className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-semibold tracking-wide flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  Publish to Blog CMS
                </button>
              </div>
            )}
          </div>

          {generatedBlog ? (
            <div className="space-y-4 p-4 rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-mono uppercase">
                  {generatedBlog.category}
                </span>
                <span className="text-[10px] text-neutral-500 font-mono flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {generatedBlog.readTime}
                </span>
              </div>

              <div>
                <h3 className="text-xl font-serif text-neutral-950 dark:text-neutral-100 font-medium">
                  {generatedBlog.title}
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-200/80 italic mt-1 font-serif">
                  {generatedBlog.excerpt}
                </p>
              </div>

              <div className="flex items-center gap-2 py-2 border-y border-neutral-200 dark:border-neutral-900 text-xs text-neutral-600 dark:text-neutral-400 font-mono">
                <User className="w-3.5 h-3.5 text-neutral-500" />
                <span className="text-neutral-900 dark:text-neutral-200">{generatedBlog.author}</span>
                <span className="text-neutral-400 dark:text-neutral-600">·</span>
                <span className="text-neutral-600 dark:text-neutral-400">{generatedBlog.authorRole}</span>
              </div>

              <div className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed font-serif whitespace-pre-line max-h-72 overflow-y-auto pr-2 border border-neutral-200 dark:border-neutral-900 rounded p-3 bg-white dark:bg-neutral-900/30">
                {generatedBlog.content}
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-neutral-500 text-xs font-mono">
              Click &quot;Generate Luxury Copy&quot; to synthesize a comprehensive curatorial monograph.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
