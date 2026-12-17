import crypto from 'crypto';

// ============================================================================
// CMS (#19) — Deterministic Content Governance, Health & Delivery Engine
// ============================================================================

export type CmsEntryStatus =
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'archived';

export type CmsPublishStage = 'preview' | 'staging' | 'production';

export interface CmsFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'richtext' | 'number' | 'boolean' | 'date' | 'media' | 'reference' | 'select';
  required: boolean;
  options?: string[];
}

export interface CmsContentType {
  id: string;
  tenantId: string;
  kind: 'content_type';
  key: string;
  name: string;
  description: string;
  fields: CmsFieldDefinition[];
  isSystem?: boolean;
  updatedAt: string;
  [key: string]: unknown;
}

export interface CmsBlock {
  id: string;
  type: 'heading' | 'paragraph' | 'image' | 'callout' | 'quote' | 'code' | 'cta' | 'component_ref';
  text?: string;
  level?: 1 | 2 | 3;
  mediaId?: string;
  imageUrl?: string;
  altText?: string;
  href?: string;
  label?: string;
  componentId?: string;
}

export interface CmsSeoMeta {
  title: string;
  description: string;
  canonicalUrl?: string;
  ogImageUrl?: string;
  noIndex?: boolean;
}

export interface CmsSegmentOverride {
  segmentKey: string;
  headlineOverride?: string;
  summaryOverride?: string;
  ctaLabelOverride?: string;
  ctaHrefOverride?: string;
}

export interface CmsEntryVersion {
  version: number;
  title: string;
  summary: string;
  blocks: CmsBlock[];
  seo: CmsSeoMeta;
  status: CmsEntryStatus;
  savedBy: string;
  savedAt: string;
  note?: string;
}

export interface CmsContentEntry {
  id: string;
  tenantId: string;
  kind: 'content_entry';
  contentTypeId: string;
  contentTypeKey: string;
  title: string;
  slug: string;
  locale: string;
  translationGroupId: string;
  summary: string;
  blocks: CmsBlock[];
  status: CmsEntryStatus;
  stage: CmsPublishStage;
  author: string;
  reviewer?: string;
  approvedAt?: string;
  scheduledPublishAt?: string;
  publishedAt?: string;
  archivedAt?: string;
  categoryIds: string[];
  tags: string[];
  seo: CmsSeoMeta;
  segmentOverrides: CmsSegmentOverride[];
  viewsCount: number;
  avgReadTimeSec: number;
  currentVersion: number;
  versions: CmsEntryVersion[];
  reviewDeadlineDays?: number;
  lastReviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface CmsReusableComponent {
  id: string;
  tenantId: string;
  kind: 'reusable_component';
  key: string;
  name: string;
  category: string;
  blocks: CmsBlock[];
  status: 'active' | 'archived';
  updatedAt: string;
  [key: string]: unknown;
}

export interface CmsNavigationItem {
  id: string;
  label: string;
  href: string;
  target: '_self' | '_blank';
  order: number;
  children?: CmsNavigationItem[];
}

export interface CmsNavigationMenu {
  id: string;
  tenantId: string;
  kind: 'navigation_menu';
  location: 'header' | 'footer' | 'help_sidebar' | 'mobile_drawer';
  name: string;
  locale: string;
  items: CmsNavigationItem[];
  updatedAt: string;
  [key: string]: unknown;
}

export interface CmsTaxonomyTerm {
  id: string;
  tenantId: string;
  kind: 'taxonomy_term';
  taxonomy: 'category' | 'tag';
  name: string;
  slug: string;
  description?: string;
  parentId?: string;
  [key: string]: unknown;
}

export interface CmsMediaAsset {
  id: string;
  tenantId: string;
  kind: 'media_asset';
  filename: string;
  url: string;
  mimeType: string;
  sizeKb: number;
  width: number;
  height: number;
  altText: string;
  caption?: string;
  focalPoint?: { x: number; y: number };
  tags: string[];
  uploadedBy: string;
  uploadedAt: string;
  [key: string]: unknown;
}

export interface CmsSeoRedirect {
  id: string;
  tenantId: string;
  kind: 'seo_redirect';
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  active: boolean;
  hits: number;
  createdAt: string;
  [key: string]: unknown;
}

export interface CmsApprovedSegment {
  id: string;
  tenantId: string;
  kind: 'approved_segment';
  key: string;
  name: string;
  description: string;
  approved: boolean;
  approvedBy?: string;
  [key: string]: unknown;
}

export interface CmsPreviewToken {
  id: string;
  tenantId: string;
  kind: 'preview_token';
  token: string;
  entryId: string;
  stage: CmsPublishStage;
  expiresAt: string;
  createdBy: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface CmsCacheInvalidationEvent {
  id: string;
  tenantId: string;
  kind: 'cache_invalidation';
  surrogateKeys: string[];
  paths: string[];
  reason: string;
  triggeredBy: string;
  triggeredAt: string;
  [key: string]: unknown;
}

export interface CmsSearchIndexRecord {
  entryId: string;
  slug: string;
  locale: string;
  title: string;
  contentTypeKey: string;
  status: CmsEntryStatus;
  tokens: string;
  indexedAt: string;
}

export interface CmsHealthAuditReport {
  generatedAt: string;
  healthScore: number;
  brokenLinks: Array<{ entryId: string; title: string; blockId: string; href: string; reason: string }>;
  missingMetadata: Array<{ entryId: string; title: string; missingFields: string[] }>;
  emptyAltText: Array<{ source: 'entry_block' | 'media_library'; id: string; title: string; detail: string }>;
  outdatedContent: Array<{ entryId: string; title: string; daysSinceUpdate: number; thresholdDays: number }>;
  duplicateSlugs: Array<{ slug: string; locale: string; entryIds: string[] }>;
  localizationGaps: Array<{ translationGroupId: string; title: string; presentLocales: string[]; missingLocales: string[] }>;
  summary: {
    totalIssues: number;
    brokenLinkCount: number;
    missingMetadataCount: number;
    emptyAltTextCount: number;
    outdatedCount: number;
    duplicateSlugCount: number;
    localizationGapCount: number;
  };
}

export interface CmsEditorialAnalytics {
  totalEntries: number;
  publishedEntries: number;
  draftEntries: number;
  inReviewEntries: number;
  scheduledEntries: number;
  archivedEntries: number;
  freshnessScorePercent: number;
  totalViews: number;
  avgReadTimeSec: number;
  topEntries: Array<{ id: string; title: string; slug: string; locale: string; viewsCount: number; avgReadTimeSec: number }>;
  localeCoverage: Array<{ locale: string; count: number; publishedCount: number }>;
  categoryGaps: Array<{ categoryId: string; categoryName: string; entryCount: number; status: 'healthy' | 'under_served' }>;
}

// ============================================================================
// Pure Utility & Security Helpers
// ============================================================================

export function isSafeCmsUrl(raw: string | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeSlug(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function generatePreviewToken(): string {
  return `cmsprev_${crypto.randomBytes(12).toString('hex')}`;
}

// ============================================================================
// Dependency Checks
// ============================================================================

export function findComponentDependencies(
  componentId: string,
  entries: CmsContentEntry[]
): Array<{ entryId: string; title: string; slug: string; status: CmsEntryStatus }> {
  return entries
    .filter(
      (e) =>
        e.status !== 'archived' &&
        (e.blocks || []).some((b) => b.type === 'component_ref' && b.componentId === componentId)
    )
    .map((e) => ({ entryId: e.id, title: e.title, slug: e.slug, status: e.status }));
}

export function findContentTypeDependencies(
  contentTypeId: string,
  entries: CmsContentEntry[]
): Array<{ entryId: string; title: string; slug: string; status: CmsEntryStatus }> {
  return entries
    .filter((e) => e.status !== 'archived' && e.contentTypeId === contentTypeId)
    .map((e) => ({ entryId: e.id, title: e.title, slug: e.slug, status: e.status }));
}

// ============================================================================
// Search Indexing & Ranked Query
// ============================================================================

export function buildSearchIndex(entries: CmsContentEntry[]): CmsSearchIndexRecord[] {
  const now = new Date().toISOString();
  return entries.map((e) => {
    const blockText = (e.blocks || [])
      .map((b) => [b.text, b.label, b.altText].filter(Boolean).join(' '))
      .join(' ');
    const tokens = [
      e.title,
      e.slug,
      e.summary,
      e.contentTypeKey,
      (e.tags || []).join(' '),
      e.seo?.title || '',
      e.seo?.description || '',
      blockText,
    ]
      .join(' ')
      .toLowerCase();
    return {
      entryId: e.id,
      slug: e.slug,
      locale: e.locale,
      title: e.title,
      contentTypeKey: e.contentTypeKey,
      status: e.status,
      tokens,
      indexedAt: now,
    };
  });
}

export function searchCmsEntries(params: {
  entries: CmsContentEntry[];
  query: string;
  locale?: string;
  contentTypeKey?: string;
  status?: CmsEntryStatus;
  tag?: string;
  categoryId?: string;
}): Array<{ entry: CmsContentEntry; score: number }> {
  const q = params.query.trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const results: Array<{ entry: CmsContentEntry; score: number }> = [];

  for (const entry of params.entries) {
    if (params.locale && entry.locale !== params.locale) continue;
    if (params.contentTypeKey && entry.contentTypeKey !== params.contentTypeKey) continue;
    if (params.status && entry.status !== params.status) continue;
    if (params.tag && !(entry.tags || []).includes(params.tag)) continue;
    if (params.categoryId && !(entry.categoryIds || []).includes(params.categoryId)) continue;

    if (terms.length === 0) {
      results.push({ entry, score: 1 });
      continue;
    }

    let score = 0;
    const titleLower = entry.title.toLowerCase();
    const slugLower = entry.slug.toLowerCase();
    const summaryLower = (entry.summary || '').toLowerCase();
    const tagsLower = (entry.tags || []).join(' ').toLowerCase();
    const blocksLower = (entry.blocks || [])
      .map((b) => `${b.text || ''} ${b.label || ''} ${b.altText || ''}`)
      .join(' ')
      .toLowerCase();

    for (const term of terms) {
      if (titleLower.includes(term)) score += 10;
      if (slugLower.includes(term)) score += 6;
      if (tagsLower.includes(term)) score += 5;
      if (summaryLower.includes(term)) score += 4;
      if (blocksLower.includes(term)) score += 2;
    }

    if (score > 0) {
      results.push({ entry, score });
    }
  }

  return results.sort((a, b) => b.score - a.score || b.entry.viewsCount - a.entry.viewsCount);
}

// ============================================================================
// Comprehensive Content Health Scanner (6 Advanced Governance Checks)
// ============================================================================

export function runCmsHealthAudit(params: {
  entries: CmsContentEntry[];
  mediaAssets: CmsMediaAsset[];
  redirects: CmsSeoRedirect[];
  supportedLocales: string[];
  staleThresholdDays?: number;
}): CmsHealthAuditReport {
  const thresholdDays = Math.max(7, params.staleThresholdDays ?? 90);
  const nowMs = Date.now();
  const activeEntries = params.entries.filter((e) => e.status !== 'archived');

  const validInternalPaths = new Set<string>();
  for (const e of activeEntries) {
    const clean = e.slug.startsWith('/') ? e.slug : `/${e.slug}`;
    validInternalPaths.add(clean);
    validInternalPaths.add(`/${e.locale}${clean}`);
  }
  for (const r of params.redirects.filter((x) => x.active)) {
    validInternalPaths.add(r.fromPath.startsWith('/') ? r.fromPath : `/${r.fromPath}`);
  }

  const brokenLinks: CmsHealthAuditReport['brokenLinks'] = [];
  const missingMetadata: CmsHealthAuditReport['missingMetadata'] = [];
  const emptyAltText: CmsHealthAuditReport['emptyAltText'] = [];
  const outdatedContent: CmsHealthAuditReport['outdatedContent'] = [];
  const duplicateSlugs: CmsHealthAuditReport['duplicateSlugs'] = [];
  const localizationGaps: CmsHealthAuditReport['localizationGaps'] = [];

  const slugLocaleMap = new Map<string, string[]>();
  const groupLocaleMap = new Map<string, { title: string; locales: Set<string> }>();

  for (const entry of activeEntries) {
    // 1. Duplicate slug tracking
    const slugKey = `${entry.locale}::${normalizeSlug(entry.slug)}`;
    const list = slugLocaleMap.get(slugKey) || [];
    list.push(entry.id);
    slugLocaleMap.set(slugKey, list);

    // 2. Localization group tracking
    const grp = groupLocaleMap.get(entry.translationGroupId) || {
      title: entry.title,
      locales: new Set<string>(),
    };
    grp.locales.add(entry.locale);
    groupLocaleMap.set(entry.translationGroupId, grp);

    // 3. Missing metadata detection
    const missingFields: string[] = [];
    if (!entry.seo?.title?.trim()) missingFields.push('seo.title');
    if (!entry.seo?.description?.trim()) missingFields.push('seo.description');
    if (!entry.summary?.trim()) missingFields.push('summary');
    if (!entry.author?.trim()) missingFields.push('author');
    if (missingFields.length > 0) {
      missingMetadata.push({ entryId: entry.id, title: entry.title, missingFields });
    }

    // 4. Outdated content review alerts
    const updatedMs = Date.parse(entry.lastReviewedAt || entry.updatedAt || entry.createdAt || '');
    if (!Number.isNaN(updatedMs)) {
      const daysSinceUpdate = Math.floor((nowMs - updatedMs) / (24 * 3600 * 1000));
      const limit = entry.reviewDeadlineDays || thresholdDays;
      if (daysSinceUpdate >= limit) {
        outdatedContent.push({
          entryId: entry.id,
          title: entry.title,
          daysSinceUpdate,
          thresholdDays: limit,
        });
      }
    }

    // 5 & 6. Block checks: broken links + empty alt text
    for (const block of entry.blocks || []) {
      if (block.type === 'image' && (!block.altText || !block.altText.trim())) {
        emptyAltText.push({
          source: 'entry_block',
          id: entry.id,
          title: entry.title,
          detail: `Image block ${block.id} has empty alt text`,
        });
      }
      if (block.href && block.href.trim()) {
        const href = block.href.trim();
        if (!isSafeCmsUrl(href)) {
          brokenLinks.push({
            entryId: entry.id,
            title: entry.title,
            blockId: block.id,
            href,
            reason: 'Unsafe or malformed URL scheme',
          });
        } else if (href.startsWith('/') && !href.startsWith('/api/') && !href.startsWith('/#')) {
          const basePath = href.split('?')[0].split('#')[0];
          if (!validInternalPaths.has(basePath)) {
            brokenLinks.push({
              entryId: entry.id,
              title: entry.title,
              blockId: block.id,
              href,
              reason: `Internal target "${basePath}" does not match any active entry or redirect`,
            });
          }
        }
      }
    }
  }

  for (const asset of params.mediaAssets) {
    if (!asset.altText || !asset.altText.trim()) {
      emptyAltText.push({
        source: 'media_library',
        id: asset.id,
        title: asset.filename,
        detail: `Media asset "${asset.filename}" is missing accessible alt text`,
      });
    }
  }

  for (const [key, ids] of slugLocaleMap.entries()) {
    if (ids.length > 1) {
      const [locale, slug] = key.split('::');
      duplicateSlugs.push({ slug, locale, entryIds: ids });
    }
  }

  for (const [translationGroupId, info] of groupLocaleMap.entries()) {
    const presentLocales = Array.from(info.locales);
    const missingLocales = params.supportedLocales.filter((loc) => !info.locales.has(loc));
    if (missingLocales.length > 0) {
      localizationGaps.push({
        translationGroupId,
        title: info.title,
        presentLocales,
        missingLocales,
      });
    }
  }

  const totalIssues =
    brokenLinks.length +
    missingMetadata.length +
    emptyAltText.length +
    outdatedContent.length +
    duplicateSlugs.length +
    localizationGaps.length;

  const penalty =
    brokenLinks.length * 10 +
    duplicateSlugs.length * 12 +
    emptyAltText.length * 6 +
    missingMetadata.length * 5 +
    outdatedContent.length * 4 +
    localizationGaps.length * 3;
  const healthScore = Math.max(0, Math.min(100, 100 - penalty));

  return {
    generatedAt: new Date().toISOString(),
    healthScore,
    brokenLinks,
    missingMetadata,
    emptyAltText,
    outdatedContent,
    duplicateSlugs,
    localizationGaps,
    summary: {
      totalIssues,
      brokenLinkCount: brokenLinks.length,
      missingMetadataCount: missingMetadata.length,
      emptyAltTextCount: emptyAltText.length,
      outdatedCount: outdatedContent.length,
      duplicateSlugCount: duplicateSlugs.length,
      localizationGapCount: localizationGaps.length,
    },
  };
}

// ============================================================================
// Approved-Segment Personalization & Composable Block Resolution
// ============================================================================

export function resolveComposableEntry(params: {
  entry: CmsContentEntry;
  components: CmsReusableComponent[];
  approvedSegments: CmsApprovedSegment[];
  requestedSegment?: string;
}): {
  entry: CmsContentEntry;
  resolvedBlocks: CmsBlock[];
  personalizationApplied: boolean;
  appliedSegmentKey: string | null;
  personalizationNote: string;
} {
  const compMap = new Map(params.components.map((c) => [c.id, c]));
  const resolvedBlocks: CmsBlock[] = [];

  for (const block of params.entry.blocks || []) {
    if (block.type === 'component_ref' && block.componentId) {
      const comp = compMap.get(block.componentId);
      if (comp && comp.status === 'active') {
        resolvedBlocks.push(...comp.blocks);
      }
    } else {
      resolvedBlocks.push(block);
    }
  }

  let personalizationApplied = false;
  let appliedSegmentKey: string | null = null;
  let personalizationNote = 'Default baseline content delivered';
  let outputEntry = { ...params.entry };

  if (params.requestedSegment) {
    const approvedSeg = params.approvedSegments.find(
      (s) => s.key === params.requestedSegment && s.approved
    );
    if (!approvedSeg) {
      personalizationNote = `Segment "${params.requestedSegment}" is not in approved segments; fell back to baseline`;
    } else {
      const override = (params.entry.segmentOverrides || []).find(
        (o) => o.segmentKey === approvedSeg.key
      );
      if (override) {
        personalizationApplied = true;
        appliedSegmentKey = approvedSeg.key;
        personalizationNote = `Personalized for approved segment "${approvedSeg.name}"`;
        outputEntry = {
          ...outputEntry,
          title: override.headlineOverride || outputEntry.title,
          summary: override.summaryOverride || outputEntry.summary,
        };
      } else {
        personalizationNote = `Approved segment "${approvedSeg.name}" has no entry override; delivered baseline`;
      }
    }
  }

  return {
    entry: outputEntry,
    resolvedBlocks,
    personalizationApplied,
    appliedSegmentKey,
    personalizationNote,
  };
}

// ============================================================================
// Editorial Analytics (Freshness, Engagement & Content Gaps)
// ============================================================================

export function computeCmsEditorialAnalytics(params: {
  entries: CmsContentEntry[];
  categories: CmsTaxonomyTerm[];
  supportedLocales: string[];
}): CmsEditorialAnalytics {
  const { entries, categories, supportedLocales } = params;
  const nowMs = Date.now();
  const active = entries.filter((e) => e.status !== 'archived');
  const freshCount = active.filter((e) => {
    const ms = Date.parse(e.lastReviewedAt || e.updatedAt || e.createdAt || '');
    return !Number.isNaN(ms) && nowMs - ms < 90 * 24 * 3600 * 1000;
  }).length;

  const totalViews = entries.reduce((sum, e) => sum + (e.viewsCount || 0), 0);
  const avgReadTimeSec =
    entries.length > 0
      ? Math.round(entries.reduce((sum, e) => sum + (e.avgReadTimeSec || 0), 0) / entries.length)
      : 0;

  const localeCoverage = supportedLocales.map((locale) => {
    const inLocale = entries.filter((e) => e.locale === locale && e.status !== 'archived');
    return {
      locale,
      count: inLocale.length,
      publishedCount: inLocale.filter((e) => e.status === 'published').length,
    };
  });

  const categoryGaps = categories
    .filter((c) => c.taxonomy === 'category')
    .map((cat) => {
      const count = active.filter((e) => (e.categoryIds || []).includes(cat.id)).length;
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        entryCount: count,
        status: count >= 2 ? ('healthy' as const) : ('under_served' as const),
      };
    });

  return {
    totalEntries: entries.length,
    publishedEntries: entries.filter((e) => e.status === 'published').length,
    draftEntries: entries.filter((e) => e.status === 'draft').length,
    inReviewEntries: entries.filter((e) => e.status === 'in_review').length,
    scheduledEntries: entries.filter((e) => e.status === 'scheduled').length,
    archivedEntries: entries.filter((e) => e.status === 'archived').length,
    freshnessScorePercent: active.length > 0 ? Math.round((freshCount / active.length) * 100) : 100,
    totalViews,
    avgReadTimeSec,
    topEntries: [...entries]
      .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
      .slice(0, 5)
      .map((e) => ({
        id: e.id,
        title: e.title,
        slug: e.slug,
        locale: e.locale,
        viewsCount: e.viewsCount || 0,
        avgReadTimeSec: e.avgReadTimeSec || 0,
      })),
    localeCoverage,
    categoryGaps,
  };
}
