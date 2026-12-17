import React, { useState } from 'react';
import {
  BookOpen,
  Image as ImageIcon,
  ArrowRight,
  Clock,
  User,
  Shield,
  Layers,
  Sparkles,
  Eye,
  X,
  ExternalLink,
} from 'lucide-react';
import { BlogPost, GalleryItem, BrandingConfig, LandingBlockCustomization } from '../types';
import { Tilt3DCard } from './Spatial3DPrimitives';
import { resolveDesignSystem, resolveHeadingColorCss } from '../utils/designSystemEngine';
import {
  getBlockGridClass,
  getBlockHeaderAlignment,
  getCardItemElevation,
  resolveBlockCustomization,
} from '../utils/landingBlockEngine';

interface BlogGallerySectionProps {
  posts: BlogPost[];
  galleryItems: GalleryItem[];
  branding: BrandingConfig;
  blockCustomization?: LandingBlockCustomization;
}

export const BlogGallerySection: React.FC<BlogGallerySectionProps> = ({
  posts,
  galleryItems,
  branding,
  blockCustomization,
}) => {
  const [activeTab, setActiveTab] = useState<'journal' | 'gallery'>('journal');
  const [readingPost, setReadingPost] = useState<BlogPost | null>(null);
  const [inspectingGallery, setInspectingGallery] = useState<GalleryItem | null>(null);

  const getHeaderFont = () => {
    switch (branding.fontFamily) {
      case 'cinzel':
        return 'font-cinzel tracking-wider';
      case 'cormorant':
        return 'font-cormorant';
      case 'serif':
        return 'font-serif-luxury';
      case 'sans':
      default:
        return 'font-sans-modern font-bold tracking-tight';
    }
  };

  const ds = resolveDesignSystem(branding);
  const blockResolved = resolveBlockCustomization(
    'journal',
    blockCustomization,
    branding,
    branding.themeMode || 'dark'
  );
  const blockCfg = blockResolved.config;
  const headerAlign = getBlockHeaderAlignment(blockCfg.textAlign);
  const isSplitBlock = blockCfg.layoutVariant === 'split';
  const h2ColorMeta = resolveHeadingColorCss(
    ds.headings.h2.colorMode,
    ds.fontColors,
    branding.themeMode || 'dark'
  );
  const useHeadingGradient = h2ColorMeta.isGradient || blockCfg.typography.headingGradient;
  const headingGradImg = h2ColorMeta.isGradient
    ? h2ColorMeta.backgroundImage
    : `linear-gradient(120deg, ${blockResolved.cssVars['--block-heading']}, ${blockResolved.cssVars['--block-accent']})`;

  const journalGridClass =
    blockCfg.layoutVariant === 'bento' || blockCfg.layoutVariant === 'asymmetric'
      ? `grid grid-cols-1 ${blockCfg.columns === 1 ? 'md:grid-cols-1' : blockCfg.columns === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-6 sm:gap-8`
      : getBlockGridClass(blockCfg.layoutVariant, blockCfg.columns, 2);

  const galleryGridClass = getBlockGridClass(
    blockCfg.layoutVariant,
    blockCfg.columns === 'auto' ? 4 : blockCfg.columns,
    4
  );

  return (
    <section
      id="journal"
      className={`${blockResolved.paddingClass} border-b border-blue-200/70 dark:border-sky-300/15 bg-transparent relative transition-colors`}
    >
      <div className={`${blockResolved.containerClass} relative z-10`}>
        {/* Header & View Switcher */}
        <div
          className={
            isSplitBlock
              ? 'flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-12'
              : 'flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14'
          }
        >
          <div className={blockCfg.textAlign === 'center' ? headerAlign.wrapper : ''}>
            <div
              className={`text-xs font-mono font-bold uppercase mb-2.5 flex items-center gap-1.5 sz-kicker ${
                blockCfg.textAlign === 'center'
                  ? 'justify-center'
                  : blockCfg.textAlign === 'right'
                  ? 'justify-end'
                  : ''
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{blockCfg.typography.kickerOverride || 'Editorial Journal & Archive Gallery'}</span>
            </div>
            <h2
              className={`ds-block-heading-override text-3xl sm:text-4xl lg:text-[2.65rem] text-slate-950 dark:text-white font-bold leading-tight ${getHeaderFont()} ${
                useHeadingGradient ? 'ds-gradient-heading' : ''
              }`}
              style={{
                textWrap: 'balance',
                ...(useHeadingGradient ? { backgroundImage: headingGradImg } : {}),
              }}
            >
              Knowledge, Metiers & Spatial Form
            </h2>
            <p className={`text-slate-700 dark:text-sky-100/80 text-sm sm:text-base mt-2 max-w-xl ${headerAlign.subtitle}`}>
              Monographic explorations into micro-mechanical horology, sovereign systems code, and private architectural sanctuaries.
            </p>
          </div>

          {/* Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-white/75 dark:bg-[#091c42]/80 border border-blue-200 dark:border-sky-300/25 rounded-xl shrink-0 self-start md:self-auto backdrop-blur-md">
            <button
              onClick={() => setActiveTab('journal')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'journal'
                  ? 'sz-btn-corenge font-bold'
                  : 'text-slate-700 dark:text-sky-100/80 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Editorial Journal</span>
            </button>
            <button
              onClick={() => setActiveTab('gallery')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'gallery'
                  ? 'sz-btn-corenge font-bold'
                  : 'text-slate-700 dark:text-sky-100/80 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Masterwork Gallery</span>
            </button>
          </div>
        </div>

        {/* TAB 1: EDITORIAL JOURNAL */}
        {activeTab === 'journal' && (
          <div className={journalGridClass}>
            {posts.map((post, idx) => {
              const isFeatured =
                (blockCfg.layoutVariant === 'bento' || blockCfg.layoutVariant === 'asymmetric') &&
                idx === 0 &&
                posts.length > 2;
              return (
                <Tilt3DCard
                  key={post.id}
                  enableTilt={blockResolved.tiltEnabled}
                  tiltDepthDeg={blockResolved.tiltDepthDeg}
                  elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, 'soft_3d')}
                  className={`${blockResolved.cardClass} ${
                    isFeatured ? 'md:col-span-2' : ''
                  } p-8 rounded-2xl border transition-all flex flex-col justify-between group`}
                >
                  <div>
                    {/* Category & Read Time (Clean unboxed text) */}
                    <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-sky-200/75 mb-4">
                      <span className="sz-metric-corenge font-bold">{post.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.readTime}</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.publishedAt}</span>
                    </div>

                    <h3 className="text-xl sm:text-2xl font-bold text-neutral-950 dark:text-neutral-100 group-hover:text-amber-700 dark:group-hover:text-amber-200 transition-colors mb-3 leading-snug">
                      {post.title}
                    </h3>

                    <p className="text-neutral-700 dark:text-neutral-400 text-sm leading-relaxed mb-6 font-normal">
                      {post.excerpt}
                    </p>
                  </div>

                  <div className="pt-6 border-t border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                      <User className="w-3.5 h-3.5 text-neutral-500" />
                      <div>
                        <span className="text-neutral-900 dark:text-neutral-200 font-medium block">{post.author}</span>
                        <span className="text-[10px] text-neutral-600 dark:text-neutral-500">{post.authorRole}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => setReadingPost(post)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-300 hover:text-amber-700 dark:hover:text-white cursor-pointer transition-colors"
                    >
                      <span>Read Monograph</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Tilt3DCard>
              );
            })}
          </div>
        )}

        {/* TAB 2: MASTERWORK GALLERY */}
        {activeTab === 'gallery' && (
          <div className={galleryGridClass}>
            {galleryItems.map((item) => (
              <Tilt3DCard
                key={item.id}
                enableTilt={blockResolved.tiltEnabled}
                tiltDepthDeg={blockResolved.tiltDepthDeg}
                elevation={getCardItemElevation(blockCfg.cardAndBorder.cardStyle, 'soft_3d')}
                className={`${blockResolved.cardClass} group rounded-xl bg-white dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700 cursor-pointer overflow-hidden transition-all duration-300 flex flex-col justify-between shadow-sm dark:shadow-none`}
              >
                <div onClick={() => setInspectingGallery(item)} className="flex flex-col h-full justify-between">
                  <div className="h-52 bg-gradient-to-b from-neutral-100 to-neutral-200/70 dark:from-neutral-950 dark:to-neutral-900 flex flex-col items-center justify-center p-6 relative border-b border-neutral-200 dark:border-neutral-800">
                    <div className="w-20 h-20 rounded-full bg-white dark:bg-transparent border border-neutral-300 dark:border-neutral-800 flex items-center justify-center text-xs font-mono uppercase text-neutral-700 dark:text-neutral-400 shadow-inner group-hover:scale-110 transition-transform">
                      {item.type}
                    </div>
                    <span className="absolute top-3 left-3 text-[10px] font-mono text-amber-700 dark:text-amber-400/90 font-semibold">
                      {item.category}
                    </span>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-200 group-hover:text-amber-700 dark:group-hover:text-amber-200 transition-colors">
                        {item.title}
                      </h4>
                      <p className="text-xs text-neutral-700 dark:text-neutral-400 mt-1 line-clamp-2 leading-relaxed">
                        {item.caption}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800/60 mt-4 text-[11px] font-mono text-neutral-600 dark:text-neutral-500 flex justify-between items-center">
                      <span className="truncate max-w-[140px]">{item.provenance}</span>
                      <Eye className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-400 shrink-0" />
                    </div>
                  </div>
                </div>
              </Tilt3DCard>
            ))}
          </div>
        )}
      </div>

      {/* Monograph Full Reading Modal */}
      {readingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-2xl max-h-[85vh] bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-8 shadow-2xl overflow-y-auto relative">
            <button
              onClick={() => setReadingPost(null)}
              className="absolute top-6 right-6 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400 mb-3 font-semibold">
              <span>{readingPost.category}</span>
              <span aria-hidden="true">·</span>
              <span>{readingPost.readTime}</span>
              <span aria-hidden="true">·</span>
              <span>{readingPost.publishedAt}</span>
            </div>

            <h3 className={`text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-neutral-100 mb-4 ${getHeaderFont()}`}>
              {readingPost.title}
            </h3>

            <div className="flex items-center gap-3 pb-6 border-b border-neutral-200 dark:border-neutral-800 mb-6 text-xs text-neutral-600 dark:text-neutral-400">
              <User className="w-4 h-4 text-neutral-500" />
              <div>
                <span className="text-neutral-900 dark:text-neutral-200 font-semibold">{readingPost.author}</span>
                <span className="text-neutral-600 dark:text-neutral-500 ml-2">({readingPost.authorRole})</span>
              </div>
            </div>

            <div className="prose dark:prose-invert text-sm text-neutral-800 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
              {readingPost.content}
            </div>

            <div className="mt-8 pt-6 border-t border-neutral-200 dark:border-neutral-800 flex justify-between items-center text-xs">
              <span className="text-neutral-600 dark:text-neutral-500 font-mono">SEST Monograph Archive</span>
              <button
                onClick={() => setReadingPost(null)}
                className="px-4 py-2 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-neutral-200 rounded-md cursor-pointer transition-colors font-medium"
              >
                Close Monograph
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gallery Zoom Modal */}
      {inspectingGallery && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 shadow-2xl relative">
            <button
              onClick={() => setInspectingGallery(null)}
              className="absolute top-4 right-4 text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-xs font-mono uppercase text-amber-700 dark:text-amber-400 mb-1 font-semibold">
              {inspectingGallery.category} · Provenance Archive
            </div>
            <h3 className="text-xl font-bold text-neutral-950 dark:text-neutral-100 mb-2">
              {inspectingGallery.title}
            </h3>
            <p className="text-xs text-neutral-700 dark:text-neutral-400 mb-6 leading-relaxed">
              {inspectingGallery.caption}
            </p>

            <div className="p-4 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-2 text-xs mb-6">
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">Provenance Location:</span>
                <span className="text-neutral-950 dark:text-neutral-200 font-medium">{inspectingGallery.provenance}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">Technical Specifications:</span>
                <span className="text-neutral-950 dark:text-neutral-200 font-mono">{inspectingGallery.spec}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">3D Archetype:</span>
                <span className="text-amber-700 dark:text-amber-400 font-mono uppercase font-semibold">{inspectingGallery.type}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setInspectingGallery(null)}
                className="px-5 py-2 bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white dark:text-neutral-200 rounded-md text-xs font-semibold cursor-pointer"
              >
                Close Inspection
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
