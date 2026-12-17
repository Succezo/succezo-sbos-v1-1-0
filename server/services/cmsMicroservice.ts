import crypto from 'crypto';
import { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  buildSearchIndex,
  CmsApprovedSegment,
  CmsBlock,
  CmsCacheInvalidationEvent,
  CmsContentEntry,
  CmsContentType,
  CmsEntryStatus,
  CmsMediaAsset,
  CmsNavigationMenu,
  CmsPreviewToken,
  CmsPublishStage,
  CmsReusableComponent,
  CmsSeoRedirect,
  CmsTaxonomyTerm,
  computeCmsEditorialAnalytics,
  findComponentDependencies,
  findContentTypeDependencies,
  generatePreviewToken,
  isSafeCmsUrl,
  normalizeSlug,
  resolveComposableEntry,
  runCmsHealthAudit,
  searchCmsEntries,
} from './cmsIntelligenceEngine';

// ============================================================================
// CMS (#19) — Isolated Microservice Router (`/api/services/cms/*`)
// Single-owner bucket: `cmsData` (owned by `landing-experience` manifest)
// ============================================================================

export const CMS_SUPPORTED_LOCALES = ['en', 'es', 'hi', 'de'];

function listCmsKind<T extends { id: string; tenantId: string; kind: string }>(
  tenantId: string,
  kind: string
): T[] {
  return persistence
    .listByTenant<T>('cmsData', tenantId)
    .filter((rec) => rec.kind === kind);
}

function getCmsRecord<T extends { id: string; tenantId: string }>(
  tenantId: string,
  id: string
): T | null {
  const rec = persistence.getInTenant<T>('cmsData', tenantId, id);
  if (!rec || rec.tenantId !== tenantId) return null;
  return rec;
}

function ensureSeededCmsData(tenantId: string): void {
  const existingTypes = listCmsKind<CmsContentType>(tenantId, 'content_type');
  if (existingTypes.length > 0) return;

  const nowIso = new Date().toISOString();
  const staleIso = new Date(Date.now() - 125 * 24 * 3600 * 1000).toISOString();

  // 1. Content Types
  const types: CmsContentType[] = [
    {
      id: `cmst-${tenantId}-article`,
      tenantId,
      kind: 'content_type',
      key: 'article',
      name: 'Editorial Article',
      description: 'Long-form thought leadership, release notes, and company blog posts.',
      isSystem: true,
      fields: [
        { key: 'title', label: 'Headline', type: 'text', required: true },
        { key: 'summary', label: 'Executive Summary', type: 'richtext', required: true },
        { key: 'heroMedia', label: 'Hero Image', type: 'media', required: false },
        { key: 'readTime', label: 'Estimated Read Time (min)', type: 'number', required: false },
      ],
      updatedAt: nowIso,
    },
    {
      id: `cmst-${tenantId}-help`,
      tenantId,
      kind: 'content_type',
      key: 'help_guide',
      name: 'Help Center Guide',
      description: 'Structured troubleshooting, onboarding, and API reference documentation.',
      isSystem: true,
      fields: [
        { key: 'title', label: 'Guide Title', type: 'text', required: true },
        { key: 'productArea', label: 'Product Area', type: 'select', required: true, options: ['Platform', 'Billing', 'Integrations', 'Security'] },
        { key: 'steps', label: 'Structured Steps', type: 'richtext', required: true },
      ],
      updatedAt: nowIso,
    },
    {
      id: `cmst-${tenantId}-page`,
      tenantId,
      kind: 'content_type',
      key: 'reusable_page',
      name: 'Modular Website Page',
      description: 'Composable marketing, legal, and regional company website pages.',
      fields: [
        { key: 'title', label: 'Page Title', type: 'text', required: true },
        { key: 'heroBanner', label: 'Banner Component', type: 'reference', required: false },
      ],
      updatedAt: nowIso,
    },
  ];
  for (const t of types) persistence.upsertInTenant('cmsData', t);

  // 2. Reusable Components
  const compBanner: CmsReusableComponent = {
    id: `cmsc-${tenantId}-cta`,
    tenantId,
    kind: 'reusable_component',
    key: 'enterprise-cta-banner',
    name: 'Enterprise Consultation CTA Strip',
    category: 'Conversion',
    status: 'active',
    blocks: [
      {
        id: 'cb-1',
        type: 'callout',
        text: 'Need tailored multi-region deployment guidance? Connect with our solution architects.',
        label: 'Schedule Architecture Review',
        href: '/help/getting-started',
      },
    ],
    updatedAt: nowIso,
  };
  const compCompliance: CmsReusableComponent = {
    id: `cmsc-${tenantId}-trust`,
    tenantId,
    kind: 'reusable_component',
    key: 'security-trust-notice',
    name: 'SOC2 & ISO Compliance Footnote',
    category: 'Governance',
    status: 'active',
    blocks: [
      {
        id: 'cb-2',
        type: 'paragraph',
        text: 'All tenant records are encrypted in transit (TLS 1.3) and at rest with strict logical tenant isolation.',
      },
    ],
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('cmsData', compBanner);
  persistence.upsertInTenant('cmsData', compCompliance);

  // 3. Taxonomy (Categories & Tags)
  const terms: CmsTaxonomyTerm[] = [
    { id: `cmstax-${tenantId}-cat-guides`, tenantId, kind: 'taxonomy_term', taxonomy: 'category', name: 'Product Guides', slug: 'product-guides', description: 'Operational manuals and onboarding guides' },
    { id: `cmstax-${tenantId}-cat-insights`, tenantId, kind: 'taxonomy_term', taxonomy: 'category', name: 'Industry Insights', slug: 'industry-insights', description: 'Research reports and executive essays' },
    { id: `cmstax-${tenantId}-cat-releases`, tenantId, kind: 'taxonomy_term', taxonomy: 'category', name: 'Release Notes', slug: 'release-notes', description: 'Platform changelog and quarterly updates' },
    { id: `cmstax-${tenantId}-tag-api`, tenantId, kind: 'taxonomy_term', taxonomy: 'tag', name: 'Headless API', slug: 'headless-api' },
    { id: `cmstax-${tenantId}-tag-security`, tenantId, kind: 'taxonomy_term', taxonomy: 'tag', name: 'Security', slug: 'security' },
    { id: `cmstax-${tenantId}-tag-onboarding`, tenantId, kind: 'taxonomy_term', taxonomy: 'tag', name: 'Onboarding', slug: 'onboarding' },
  ];
  for (const term of terms) persistence.upsertInTenant('cmsData', term);

  // 4. Approved Personalization Segments
  const segments: CmsApprovedSegment[] = [
    { id: `cmsseg-${tenantId}-ent`, tenantId, kind: 'approved_segment', key: 'enterprise_buyers', name: 'Enterprise Buyers', description: 'Approved B2B accounts with >250 seats', approved: true, approvedBy: 'governance@workspace' },
    { id: `cmsseg-${tenantId}-ret`, tenantId, kind: 'approved_segment', key: 'returning_customers', name: 'Returning Customers', description: 'Active subscribed workspace operators', approved: true, approvedBy: 'governance@workspace' },
    { id: `cmsseg-${tenantId}-eu`, tenantId, kind: 'approved_segment', key: 'eu_gdpr_region', name: 'EU / GDPR Region', description: 'European visitors with localized compliance copy', approved: true, approvedBy: 'governance@workspace' },
  ];
  for (const seg of segments) persistence.upsertInTenant('cmsData', seg);

  // 5. Media Library Metadata
  const media: CmsMediaAsset[] = [
    {
      id: `cmsm-${tenantId}-hero1`,
      tenantId,
      kind: 'media_asset',
      filename: 'composable-architecture-diagram.webp',
      url: '/assets/composable-architecture-diagram.webp',
      mimeType: 'image/webp',
      sizeKb: 142,
      width: 1600,
      height: 900,
      altText: 'Diagram showing headless content delivery across web, mobile, and help center channels',
      caption: 'Multi-channel headless delivery topology',
      focalPoint: { x: 50, y: 45 },
      tags: ['architecture', 'headless'],
      uploadedBy: 'editorial-lead',
      uploadedAt: nowIso,
    },
    {
      id: `cmsm-${tenantId}-help2`,
      tenantId,
      kind: 'media_asset',
      filename: 'workspace-role-matrix.png',
      url: '/assets/workspace-role-matrix.png',
      mimeType: 'image/png',
      sizeKb: 218,
      width: 1280,
      height: 720,
      altText: '',
      caption: 'Pending accessibility review',
      focalPoint: { x: 50, y: 50 },
      tags: ['help', 'security'],
      uploadedBy: 'docs-ops',
      uploadedAt: nowIso,
    },
  ];
  for (const m of media) persistence.upsertInTenant('cmsData', m);

  // 6. SEO Redirects
  const redirects: CmsSeoRedirect[] = [
    {
      id: `cmsr-${tenantId}-1`,
      tenantId,
      kind: 'seo_redirect',
      fromPath: '/docs/quickstart',
      toPath: '/help/getting-started',
      statusCode: 301,
      active: true,
      hits: 318,
      createdAt: nowIso,
    },
  ];
  for (const r of redirects) persistence.upsertInTenant('cmsData', r);

  // 7. Navigation Menus
  const navMenus: CmsNavigationMenu[] = [
    {
      id: `cmsnav-${tenantId}-header`,
      tenantId,
      kind: 'navigation_menu',
      location: 'header',
      name: 'Primary Website Header',
      locale: 'en',
      items: [
        { id: 'ni-1', label: 'Getting Started', href: '/help/getting-started', target: '_self', order: 1 },
        { id: 'ni-2', label: 'Architecture', href: '/articles/composable-content-ops', target: '_self', order: 2 },
        { id: 'ni-3', label: 'Release Notes', href: '/articles/q4-platform-release', target: '_self', order: 3 },
      ],
      updatedAt: nowIso,
    },
    {
      id: `cmsnav-${tenantId}-help`,
      tenantId,
      kind: 'navigation_menu',
      location: 'help_sidebar',
      name: 'Help Center Sidebar',
      locale: 'en',
      items: [
        { id: 'nh-1', label: 'Workspace Quickstart', href: '/help/getting-started', target: '_self', order: 1 },
        { id: 'nh-2', label: 'Security & Isolation', href: '/articles/security-governance', target: '_self', order: 2 },
      ],
      updatedAt: nowIso,
    },
  ];
  for (const nav of navMenus) persistence.upsertInTenant('cmsData', nav);

  // 8. Content Entries (covering published, in_review, scheduled, localized, outdated, and health signals)
  const entry1Blocks: CmsBlock[] = [
    { id: 'b1', type: 'heading', level: 2, text: 'Launch your workspace in under ten minutes' },
    { id: 'b2', type: 'paragraph', text: 'Configure content models, navigation trees, and localization channels from a single governed repository.' },
    { id: 'b3', type: 'image', mediaId: media[0].id, imageUrl: media[0].url, altText: media[0].altText },
    { id: 'b4', type: 'component_ref', componentId: compBanner.id },
  ];
  const entry1: CmsContentEntry = {
    id: `cmse-${tenantId}-quickstart-en`,
    tenantId,
    kind: 'content_entry',
    contentTypeId: types[1].id,
    contentTypeKey: 'help_guide',
    title: 'Getting Started with Multi-Channel Content Governance',
    slug: '/help/getting-started',
    locale: 'en',
    translationGroupId: `tg-${tenantId}-quickstart`,
    summary: 'Step-by-step onboarding guide for structuring content types, editorial reviews, and headless delivery.',
    blocks: entry1Blocks,
    status: 'published',
    stage: 'production',
    author: 'Priya Menon',
    reviewer: 'Arjun Nair',
    approvedAt: nowIso,
    publishedAt: nowIso,
    categoryIds: [terms[0].id],
    tags: ['onboarding', 'headless-api'],
    seo: {
      title: 'Getting Started Guide | Content Governance Hub',
      description: 'Learn how to configure structured content types, review gates, and headless delivery APIs.',
      canonicalUrl: '/help/getting-started',
    },
    segmentOverrides: [
      {
        segmentKey: 'enterprise_buyers',
        headlineOverride: 'Enterprise Multi-Region Content Governance Quickstart',
        summaryOverride: 'Deploy governed multi-brand content pipelines with role-based approvals and SSO.',
      },
    ],
    viewsCount: 2840,
    avgReadTimeSec: 215,
    currentVersion: 2,
    versions: [
      {
        version: 1,
        title: 'Getting Started Draft',
        summary: 'Initial onboarding draft.',
        blocks: [{ id: 'b1', type: 'paragraph', text: 'Initial onboarding content.' }],
        seo: { title: 'Getting Started', description: 'Initial draft.' },
        status: 'draft',
        savedBy: 'Priya Menon',
        savedAt: staleIso,
        note: 'Initial outline',
      },
      {
        version: 2,
        title: 'Getting Started with Multi-Channel Content Governance',
        summary: 'Step-by-step onboarding guide for structuring content types, editorial reviews, and headless delivery.',
        blocks: entry1Blocks,
        seo: {
          title: 'Getting Started Guide | Content Governance Hub',
          description: 'Learn how to configure structured content types, review gates, and headless delivery APIs.',
          canonicalUrl: '/help/getting-started',
        },
        status: 'published',
        savedBy: 'Arjun Nair',
        savedAt: nowIso,
        note: 'Approved & published to production',
      },
    ],
    createdAt: staleIso,
    updatedAt: nowIso,
  };

  const entry1Es: CmsContentEntry = {
    ...entry1,
    id: `cmse-${tenantId}-quickstart-es`,
    locale: 'es',
    title: 'Guía de Inicio para Gobernanza de Contenido Multicanal',
    summary: 'Guía paso a paso para estructurar tipos de contenido, revisiones editoriales y entrega headless.',
    viewsCount: 910,
    currentVersion: 1,
    versions: [
      {
        version: 1,
        title: 'Guía de Inicio para Gobernanza de Contenido Multicanal',
        summary: 'Guía paso a paso para estructurar tipos de contenido, revisiones editoriales y entrega headless.',
        blocks: entry1Blocks,
        seo: {
          title: 'Guía de Inicio | Centro de Contenido',
          description: 'Configura modelos de contenido estructurado y APIs headless.',
        },
        status: 'published',
        savedBy: 'Elena Ruiz',
        savedAt: nowIso,
        note: 'Spanish localization release',
      },
    ],
  };

  const entry2: CmsContentEntry = {
    id: `cmse-${tenantId}-composable`,
    tenantId,
    kind: 'content_entry',
    contentTypeId: types[0].id,
    contentTypeKey: 'article',
    title: 'Composable Content Operations for Modern Digital Teams',
    slug: '/articles/composable-content-ops',
    locale: 'en',
    translationGroupId: `tg-${tenantId}-composable`,
    summary: 'How structured blocks and reusable components eliminate copy drift across web and help centers.',
    blocks: [
      { id: 'b2-1', type: 'heading', level: 2, text: 'Separating structure from channel presentation' },
      { id: 'b2-2', type: 'paragraph', text: 'Define once in typed schemas, review in staging previews, and distribute everywhere via composable APIs.' },
      { id: 'b2-3', type: 'cta', label: 'Read Legacy Migration Guide', href: '/docs/retired-v1-guide' },
      { id: 'b2-4', type: 'component_ref', componentId: compCompliance.id },
    ],
    status: 'in_review',
    stage: 'staging',
    author: 'Rohan Kulkarni',
    categoryIds: [terms[1].id],
    tags: ['headless-api'],
    seo: {
      title: 'Composable Content Operations',
      description: '',
    },
    segmentOverrides: [],
    viewsCount: 1420,
    avgReadTimeSec: 290,
    currentVersion: 1,
    versions: [
      {
        version: 1,
        title: 'Composable Content Operations for Modern Digital Teams',
        summary: 'How structured blocks and reusable components eliminate copy drift across web and help centers.',
        blocks: [
          { id: 'b2-1', type: 'heading', level: 2, text: 'Separating structure from channel presentation' },
        ],
        seo: { title: 'Composable Content Operations', description: '' },
        status: 'in_review',
        savedBy: 'Rohan Kulkarni',
        savedAt: nowIso,
        note: 'Submitted for editorial review',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const entry3Outdated: CmsContentEntry = {
    id: `cmse-${tenantId}-security`,
    tenantId,
    kind: 'content_entry',
    contentTypeId: types[0].id,
    contentTypeKey: 'article',
    title: 'Enterprise Security & Data Governance Handbook',
    slug: '/articles/security-governance',
    locale: 'en',
    translationGroupId: `tg-${tenantId}-security`,
    summary: 'Annual compliance overview covering encryption, audit trails, and role-based publishing.',
    blocks: [
      { id: 'b3-1', type: 'paragraph', text: 'Review quarterly to maintain accurate SOC2 and ISO 27001 documentation.' },
      { id: 'b3-2', type: 'image', mediaId: media[1].id, imageUrl: media[1].url, altText: '' },
    ],
    status: 'published',
    stage: 'production',
    author: 'Compliance Desk',
    reviewer: 'Security Officer',
    approvedAt: staleIso,
    publishedAt: staleIso,
    categoryIds: [terms[0].id],
    tags: ['security'],
    seo: {
      title: 'Enterprise Security Handbook',
      description: 'Encryption, isolation, and editorial governance standards.',
    },
    segmentOverrides: [],
    viewsCount: 1875,
    avgReadTimeSec: 340,
    currentVersion: 1,
    versions: [
      {
        version: 1,
        title: 'Enterprise Security & Data Governance Handbook',
        summary: 'Annual compliance overview covering encryption, audit trails, and role-based publishing.',
        blocks: [
          { id: 'b3-1', type: 'paragraph', text: 'Review quarterly to maintain accurate SOC2 and ISO 27001 documentation.' },
        ],
        seo: {
          title: 'Enterprise Security Handbook',
          description: 'Encryption, isolation, and editorial governance standards.',
        },
        status: 'published',
        savedBy: 'Compliance Desk',
        savedAt: staleIso,
      },
    ],
    reviewDeadlineDays: 90,
    lastReviewedAt: staleIso,
    createdAt: staleIso,
    updatedAt: staleIso,
  };

  for (const e of [entry1, entry1Es, entry2, entry3Outdated]) {
    persistence.upsertInTenant('cmsData', e);
  }
}

export function attachCmsMicroserviceRoutes(router: Router): void {
  // Unified CMS Overview Snapshot
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededCmsData(tenantId);

    const contentTypes = listCmsKind<CmsContentType>(tenantId, 'content_type');
    const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
    const components = listCmsKind<CmsReusableComponent>(tenantId, 'reusable_component');
    const menus = listCmsKind<CmsNavigationMenu>(tenantId, 'navigation_menu');
    const taxonomy = listCmsKind<CmsTaxonomyTerm>(tenantId, 'taxonomy_term');
    const media = listCmsKind<CmsMediaAsset>(tenantId, 'media_asset');
    const redirects = listCmsKind<CmsSeoRedirect>(tenantId, 'seo_redirect');
    const segments = listCmsKind<CmsApprovedSegment>(tenantId, 'approved_segment');
    const previewTokens = listCmsKind<CmsPreviewToken>(tenantId, 'preview_token');
    const cachePurges = listCmsKind<CmsCacheInvalidationEvent>(tenantId, 'cache_invalidation')
      .sort((a, b) => b.triggeredAt.localeCompare(a.triggeredAt))
      .slice(0, 20);

    const health = runCmsHealthAudit({
      entries,
      mediaAssets: media,
      redirects,
      supportedLocales: CMS_SUPPORTED_LOCALES,
    });
    const analytics = computeCmsEditorialAnalytics({
      entries,
      categories: taxonomy,
      supportedLocales: CMS_SUPPORTED_LOCALES,
    });

    return res.json({
      ok: true,
      tenantId,
      supportedLocales: CMS_SUPPORTED_LOCALES,
      contentTypes,
      entries,
      components,
      menus,
      taxonomy,
      media,
      redirects,
      segments,
      previewTokens,
      cachePurges,
      health,
      analytics,
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `cms.models_entries` — Content Types, Entries, Blocks, Versions, Components
  // ==========================================================================

  router.get(
    '/entries/content-types',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      return res.json({
        ok: true,
        contentTypes: listCmsKind<CmsContentType>(tenantId, 'content_type'),
      });
    }
  );

  router.post(
    '/entries/content-types',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const { name, key, description, fields } = req.body || {};
      if (!name || !String(name).trim()) {
        return res.status(400).json({ error: 'Content type name is required.' });
      }
      const cleanKey = normalizeSlug(key || name).replace(/\//g, '_');
      const existing = listCmsKind<CmsContentType>(tenantId, 'content_type').find(
        (t) => t.key === cleanKey
      );
      if (existing) {
        return res.status(409).json({ error: `Content type key "${cleanKey}" already exists.` });
      }
      const record: CmsContentType = {
        id: `cmst-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'content_type',
        key: cleanKey,
        name: String(name).trim(),
        description: String(description || '').trim(),
        fields: Array.isArray(fields) && fields.length > 0
          ? fields.map((f: any) => ({
              key: normalizeSlug(f.key || f.label || 'field').replace(/\//g, '_'),
              label: String(f.label || f.key || 'Field').trim(),
              type: f.type || 'text',
              required: Boolean(f.required),
              options: Array.isArray(f.options) ? f.options.map(String) : undefined,
            }))
          : [{ key: 'title', label: 'Title', type: 'text', required: true }],
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('cmsData', record);
      return res.status(201).json({ ok: true, contentType: record });
    }
  );

  router.delete(
    '/entries/content-types/:typeId',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const typeId = String(req.params.typeId || '');
      const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
      const deps = findContentTypeDependencies(typeId, entries);
      if (deps.length > 0) {
        return res.status(409).json({
          code: 'DEPENDENCY_CONFLICT',
          error: `Cannot delete content type: ${deps.length} active content entries depend on it.`,
          dependencies: deps,
        });
      }
      persistence.deleteInTenant('cmsData', tenantId, typeId);
      return res.json({ ok: true, deletedId: typeId });
    }
  );

  router.get(
    '/entries',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
      return res.json({ ok: true, entries });
    }
  );

  router.post(
    '/entries',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const body = req.body || {};
      const title = String(body.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Entry title is required.' });

      const types = listCmsKind<CmsContentType>(tenantId, 'content_type');
      const typeRec =
        types.find((t) => t.id === body.contentTypeId || t.key === body.contentTypeKey) || types[0];
      const rawSlug = String(body.slug || `/${normalizeSlug(title)}`);
      const slug = rawSlug.startsWith('/') ? rawSlug : `/${normalizeSlug(rawSlug)}`;
      const locale = String(body.locale || 'en').trim().toLowerCase();
      const blocks: CmsBlock[] = Array.isArray(body.blocks)
        ? body.blocks.map((b: any, i: number) => ({
            id: String(b.id || `blk-${i + 1}`),
            type: b.type || 'paragraph',
            text: typeof b.text === 'string' ? b.text : undefined,
            level: b.level,
            mediaId: b.mediaId,
            imageUrl: isSafeCmsUrl(b.imageUrl) ? b.imageUrl : undefined,
            altText: typeof b.altText === 'string' ? b.altText : undefined,
            href: isSafeCmsUrl(b.href) ? b.href : undefined,
            label: typeof b.label === 'string' ? b.label : undefined,
            componentId: b.componentId,
          }))
        : [{ id: 'blk-1', type: 'paragraph', text: String(body.summary || title) }];

      const nowIso = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'cms-editor';
      const seo = {
        title: String(body.seo?.title || title),
        description: String(body.seo?.description || body.summary || ''),
        canonicalUrl: String(body.seo?.canonicalUrl || slug),
        ogImageUrl: isSafeCmsUrl(body.seo?.ogImageUrl) ? body.seo?.ogImageUrl : undefined,
        noIndex: Boolean(body.seo?.noIndex),
      };

      const entry: CmsContentEntry = {
        id: `cmse-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'content_entry',
        contentTypeId: typeRec.id,
        contentTypeKey: typeRec.key,
        title,
        slug,
        locale,
        translationGroupId: String(body.translationGroupId || `tg-${crypto.randomBytes(4).toString('hex')}`),
        summary: String(body.summary || '').trim(),
        blocks,
        status: 'draft',
        stage: 'preview',
        author: String(body.author || actor),
        categoryIds: Array.isArray(body.categoryIds) ? body.categoryIds.map(String) : [],
        tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
        seo,
        segmentOverrides: Array.isArray(body.segmentOverrides) ? body.segmentOverrides : [],
        viewsCount: 0,
        avgReadTimeSec: Math.max(30, blocks.length * 45),
        currentVersion: 1,
        versions: [
          {
            version: 1,
            title,
            summary: String(body.summary || '').trim(),
            blocks,
            seo,
            status: 'draft',
            savedBy: actor,
            savedAt: nowIso,
            note: 'Initial draft created',
          },
        ],
        reviewDeadlineDays: Number(body.reviewDeadlineDays || 90),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('cmsData', entry);
      return res.status(201).json({ ok: true, entry });
    }
  );

  router.patch(
    '/entries/:entryId',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const existing = getCmsRecord<CmsContentEntry>(tenantId, String(req.params.entryId || ''));
      if (!existing || existing.kind !== 'content_entry') {
        return res.status(404).json({ error: 'Content entry not found.' });
      }
      const body = req.body || {};
      const nowIso = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'cms-editor';

      const nextTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
      const nextSummary = typeof body.summary === 'string' ? body.summary : existing.summary;
      const nextBlocks: CmsBlock[] = Array.isArray(body.blocks)
        ? body.blocks.map((b: any, idx: number) => ({
            id: String(b.id || `blk-${idx + 1}`),
            type: b.type || 'paragraph',
            text: typeof b.text === 'string' ? b.text : undefined,
            level: b.level,
            mediaId: b.mediaId,
            imageUrl: isSafeCmsUrl(b.imageUrl) ? b.imageUrl : undefined,
            altText: typeof b.altText === 'string' ? b.altText : undefined,
            href: isSafeCmsUrl(b.href) ? b.href : undefined,
            label: typeof b.label === 'string' ? b.label : undefined,
            componentId: b.componentId,
          }))
        : existing.blocks;
      const nextSeo = body.seo ? { ...existing.seo, ...body.seo } : existing.seo;
      const nextVersion = (existing.currentVersion || 1) + 1;

      const updated: CmsContentEntry = {
        ...existing,
        title: nextTitle,
        slug: typeof body.slug === 'string' && body.slug.trim()
          ? (body.slug.trim().startsWith('/') ? body.slug.trim() : `/${normalizeSlug(body.slug)}`)
          : existing.slug,
        locale: typeof body.locale === 'string' && body.locale.trim() ? body.locale.trim().toLowerCase() : existing.locale,
        summary: nextSummary,
        blocks: nextBlocks,
        categoryIds: Array.isArray(body.categoryIds) ? body.categoryIds.map(String) : existing.categoryIds,
        tags: Array.isArray(body.tags) ? body.tags.map(String) : existing.tags,
        seo: nextSeo,
        segmentOverrides: Array.isArray(body.segmentOverrides) ? body.segmentOverrides : existing.segmentOverrides,
        currentVersion: nextVersion,
        versions: [
          ...(existing.versions || []),
          {
            version: nextVersion,
            title: nextTitle,
            summary: nextSummary,
            blocks: nextBlocks,
            seo: nextSeo,
            status: existing.status,
            savedBy: actor,
            savedAt: nowIso,
            note: typeof body.versionNote === 'string' ? body.versionNote : `Revision v${nextVersion}`,
          },
        ],
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('cmsData', updated);
      return res.json({ ok: true, entry: updated });
    }
  );

  // Version Restore
  router.post(
    '/entries/:entryId/restore-version',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const existing = getCmsRecord<CmsContentEntry>(tenantId, String(req.params.entryId || ''));
      if (!existing || existing.kind !== 'content_entry') {
        return res.status(404).json({ error: 'Content entry not found.' });
      }
      const targetVersion = Number(req.body?.version);
      const snap = (existing.versions || []).find((v) => v.version === targetVersion);
      if (!snap) {
        return res.status(404).json({ error: `Version v${targetVersion} not found.` });
      }
      const nowIso = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'cms-editor';
      const nextVersion = (existing.currentVersion || 1) + 1;
      const restored: CmsContentEntry = {
        ...existing,
        title: snap.title,
        summary: snap.summary,
        blocks: JSON.parse(JSON.stringify(snap.blocks)),
        seo: { ...snap.seo },
        currentVersion: nextVersion,
        versions: [
          ...(existing.versions || []),
          {
            version: nextVersion,
            title: snap.title,
            summary: snap.summary,
            blocks: JSON.parse(JSON.stringify(snap.blocks)),
            seo: { ...snap.seo },
            status: existing.status,
            savedBy: actor,
            savedAt: nowIso,
            note: `Restored from v${targetVersion}`,
          },
        ],
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('cmsData', restored);
      return res.json({ ok: true, entry: restored, restoredFromVersion: targetVersion });
    }
  );

  // Reusable Components CRUD with Dependency Check on Archive/Delete
  router.post(
    '/entries/components',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const { name, key, category, blocks } = req.body || {};
      if (!name || !String(name).trim()) {
        return res.status(400).json({ error: 'Component name is required.' });
      }
      const comp: CmsReusableComponent = {
        id: `cmsc-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'reusable_component',
        key: normalizeSlug(key || name).replace(/\//g, '-'),
        name: String(name).trim(),
        category: String(category || 'General').trim(),
        status: 'active',
        blocks: Array.isArray(blocks) && blocks.length > 0
          ? blocks
          : [{ id: 'cb-1', type: 'callout', text: String(name).trim() }],
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('cmsData', comp);
      return res.status(201).json({ ok: true, component: comp });
    }
  );

  router.delete(
    '/entries/components/:componentId',
    requireModuleEntitlement('cms', 'cms.models_entries'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const componentId = String(req.params.componentId || '');
      const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
      const deps = findComponentDependencies(componentId, entries);
      if (deps.length > 0) {
        return res.status(409).json({
          code: 'DEPENDENCY_CONFLICT',
          error: `Cannot delete reusable component: ${deps.length} active entries reference it.`,
          dependencies: deps,
        });
      }
      persistence.deleteInTenant('cmsData', tenantId, componentId);
      return res.json({ ok: true, deletedId: componentId });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `cms.editorial` — Review, Approvals, Staged & Scheduled Publishing, Archiving, Preview Tokens
  // ==========================================================================

  router.post(
    '/editorial/:entryId/transition',
    requireModuleEntitlement('cms', 'cms.editorial'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const existing = getCmsRecord<CmsContentEntry>(tenantId, String(req.params.entryId || ''));
      if (!existing || existing.kind !== 'content_entry') {
        return res.status(404).json({ error: 'Content entry not found.' });
      }
      const action = String(req.body?.action || '').trim();
      const actor = req.auth?.email || req.auth?.uid || 'editorial-reviewer';
      const nowIso = new Date().toISOString();

      let nextStatus: CmsEntryStatus = existing.status;
      let nextStage: CmsPublishStage = existing.stage;
      let scheduledPublishAt = existing.scheduledPublishAt;
      let approvedAt = existing.approvedAt;
      let publishedAt = existing.publishedAt;
      let archivedAt = existing.archivedAt;
      let reviewer = existing.reviewer;

      if (action === 'submit_review') {
        nextStatus = 'in_review';
        nextStage = 'staging';
      } else if (action === 'approve') {
        nextStatus = 'approved';
        nextStage = 'staging';
        approvedAt = nowIso;
        reviewer = actor;
      } else if (action === 'schedule') {
        const targetTime = String(req.body?.scheduledPublishAt || '').trim();
        if (!targetTime || Number.isNaN(Date.parse(targetTime))) {
          return res.status(400).json({ error: 'Valid ISO scheduledPublishAt timestamp is required.' });
        }
        nextStatus = 'scheduled';
        nextStage = 'staging';
        scheduledPublishAt = targetTime;
      } else if (action === 'publish_staging') {
        nextStatus = 'approved';
        nextStage = 'staging';
        approvedAt = approvedAt || nowIso;
      } else if (action === 'publish' || action === 'promote_production') {
        nextStatus = 'published';
        nextStage = 'production';
        approvedAt = approvedAt || nowIso;
        publishedAt = nowIso;
        reviewer = reviewer || actor;
      } else if (action === 'archive') {
        nextStatus = 'archived';
        archivedAt = nowIso;
      } else if (action === 'revert_draft') {
        nextStatus = 'draft';
        nextStage = 'preview';
      } else {
        return res.status(400).json({
          error: 'Unsupported editorial action. Use submit_review, approve, schedule, publish_staging, publish, promote_production, archive, or revert_draft.',
        });
      }

      const updated: CmsContentEntry = {
        ...existing,
        status: nextStatus,
        stage: nextStage,
        scheduledPublishAt,
        approvedAt,
        publishedAt,
        archivedAt,
        reviewer,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('cmsData', updated);

      if (nextStatus === 'published' && nextStage === 'production') {
        await crossModuleEventBus.publish({
          tenantId,
          sourceModule: 'cms',
          targetModule: 'landing-cms',
          eventType: 'cms.content.published',
          summary: `CMS published "${updated.title}" (${updated.locale}) to production`,
          payload: {
            entryId: updated.id,
            slug: updated.slug,
            locale: updated.locale,
            contentTypeKey: updated.contentTypeKey,
          },
          idempotencyKey: `cms-pub-${tenantId}-${updated.id}-v${updated.currentVersion}`,
          actorUid: actor,
        });
      }

      return res.json({ ok: true, entry: updated });
    }
  );

  // Release Due Scheduled Entries
  router.post(
    '/editorial/process-scheduled',
    requireModuleEntitlement('cms', 'cms.editorial'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
      const nowMs = Date.now();
      const force = Boolean(req.body?.force);
      const released: CmsContentEntry[] = [];

      for (const e of entries) {
        if (e.status === 'scheduled' && e.scheduledPublishAt) {
          const schedMs = Date.parse(e.scheduledPublishAt);
          if (force || (!Number.isNaN(schedMs) && schedMs <= nowMs)) {
            const pub: CmsContentEntry = {
              ...e,
              status: 'published',
              stage: 'production',
              publishedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            persistence.upsertInTenant('cmsData', pub);
            released.push(pub);
          }
        }
      }
      return res.json({ ok: true, releasedCount: released.length, released });
    }
  );

  // Create Signed Preview Environment Token
  router.post(
    '/editorial/:entryId/preview-token',
    requireModuleEntitlement('cms', 'cms.editorial'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const entry = getCmsRecord<CmsContentEntry>(tenantId, String(req.params.entryId || ''));
      if (!entry || entry.kind !== 'content_entry') {
        return res.status(404).json({ error: 'Content entry not found.' });
      }
      const ttlHours = Math.max(1, Math.min(168, Number(req.body?.ttlHours || 24)));
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();
      const stage: CmsPublishStage =
        req.body?.stage === 'staging' || req.body?.stage === 'production' ? req.body.stage : 'preview';

      const previewToken: CmsPreviewToken = {
        id: `cmspt-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'preview_token',
        token: generatePreviewToken(),
        entryId: entry.id,
        stage,
        expiresAt,
        createdBy: req.auth?.email || req.auth?.uid || 'editor',
        createdAt: nowIso,
      };
      persistence.upsertInTenant('cmsData', previewToken);
      return res.status(201).json({
        ok: true,
        previewToken,
        previewUrl: `/api/services/cms/health/headless/content?slug=${encodeURIComponent(entry.slug)}&locale=${encodeURIComponent(entry.locale)}&stage=${stage}&previewToken=${previewToken.token}`,
      });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `cms.taxonomy_i18n` — Navigation, Categories/Tags, Localization, Media, Search Indexing
  // ==========================================================================

  router.post(
    '/taxonomy/terms',
    requireModuleEntitlement('cms', 'cms.taxonomy_i18n'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const { taxonomy, name, description } = req.body || {};
      if (!name || !String(name).trim()) return res.status(400).json({ error: 'Term name is required.' });
      const rec: CmsTaxonomyTerm = {
        id: `cmstax-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'taxonomy_term',
        taxonomy: taxonomy === 'tag' ? 'tag' : 'category',
        name: String(name).trim(),
        slug: normalizeSlug(name).replace(/\//g, '-'),
        description: typeof description === 'string' ? description.trim() : undefined,
      };
      persistence.upsertInTenant('cmsData', rec);
      return res.status(201).json({ ok: true, term: rec });
    }
  );

  router.put(
    '/taxonomy/navigation/:menuId',
    requireModuleEntitlement('cms', 'cms.taxonomy_i18n'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const menuId = String(req.params.menuId || '');
      const existing = getCmsRecord<CmsNavigationMenu>(tenantId, menuId);
      const body = req.body || {};
      const items = Array.isArray(body.items)
        ? body.items.map((item: any, idx: number) => ({
            id: String(item.id || `ni-${idx + 1}`),
            label: String(item.label || 'Link').trim(),
            href: isSafeCmsUrl(item.href) ? String(item.href || '/').trim() : '/',
            target: item.target === '_blank' ? ('_blank' as const) : ('_self' as const),
            order: Number(item.order ?? idx + 1),
          }))
        : existing?.items || [];

      const menu: CmsNavigationMenu = {
        id: existing ? existing.id : `cmsnav-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        kind: 'navigation_menu',
        location: body.location || existing?.location || 'header',
        name: String(body.name || existing?.name || 'Custom Navigation').trim(),
        locale: String(body.locale || existing?.locale || 'en').trim().toLowerCase(),
        items,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('cmsData', menu);
      return res.json({ ok: true, menu });
    }
  );

  router.post(
    '/taxonomy/media',
    requireModuleEntitlement('cms', 'cms.taxonomy_i18n'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const body = req.body || {};
      const filename = String(body.filename || '').trim();
      const url = String(body.url || '').trim();
      if (!filename || !url || !isSafeCmsUrl(url)) {
        return res.status(400).json({ error: 'Valid filename and safe URL are required.' });
      }
      const asset: CmsMediaAsset = {
        id: `cmsm-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'media_asset',
        filename,
        url,
        mimeType: String(body.mimeType || 'image/webp'),
        sizeKb: Math.max(1, Number(body.sizeKb || 120)),
        width: Math.max(1, Number(body.width || 1200)),
        height: Math.max(1, Number(body.height || 675)),
        altText: String(body.altText || '').trim(),
        caption: typeof body.caption === 'string' ? body.caption.trim() : undefined,
        focalPoint: body.focalPoint || { x: 50, y: 50 },
        tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
        uploadedBy: req.auth?.email || req.auth?.uid || 'media-manager',
        uploadedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('cmsData', asset);
      return res.status(201).json({ ok: true, asset });
    }
  );

  router.patch(
    '/taxonomy/media/:mediaId',
    requireModuleEntitlement('cms', 'cms.taxonomy_i18n'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const existing = getCmsRecord<CmsMediaAsset>(tenantId, String(req.params.mediaId || ''));
      if (!existing || existing.kind !== 'media_asset') {
        return res.status(404).json({ error: 'Media asset not found.' });
      }
      const updated: CmsMediaAsset = {
        ...existing,
        altText: typeof req.body?.altText === 'string' ? req.body.altText.trim() : existing.altText,
        caption: typeof req.body?.caption === 'string' ? req.body.caption.trim() : existing.caption,
        tags: Array.isArray(req.body?.tags) ? req.body.tags.map(String) : existing.tags,
      };
      persistence.upsertInTenant('cmsData', updated);
      return res.json({ ok: true, asset: updated });
    }
  );

  // Clone entry into a target locale (Localization workflow)
  router.post(
    '/taxonomy/localize/:entryId',
    requireModuleEntitlement('cms', 'cms.taxonomy_i18n'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const source = getCmsRecord<CmsContentEntry>(tenantId, String(req.params.entryId || ''));
      if (!source || source.kind !== 'content_entry') {
        return res.status(404).json({ error: 'Source entry not found.' });
      }
      const targetLocale = String(req.body?.targetLocale || '').trim().toLowerCase();
      if (!targetLocale) return res.status(400).json({ error: 'targetLocale is required.' });

      const nowIso = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'translator';
      const localizedTitle = String(req.body?.title || `[${targetLocale.toUpperCase()}] ${source.title}`).trim();
      const localizedSummary = String(req.body?.summary || source.summary).trim();

      const localized: CmsContentEntry = {
        ...source,
        id: `cmse-${crypto.randomBytes(5).toString('hex')}`,
        locale: targetLocale,
        title: localizedTitle,
        summary: localizedSummary,
        status: 'draft',
        stage: 'preview',
        publishedAt: undefined,
        approvedAt: undefined,
        viewsCount: 0,
        currentVersion: 1,
        versions: [
          {
            version: 1,
            title: localizedTitle,
            summary: localizedSummary,
            blocks: JSON.parse(JSON.stringify(source.blocks)),
            seo: { ...source.seo, title: localizedTitle },
            status: 'draft',
            savedBy: actor,
            savedAt: nowIso,
            note: `Localized from ${source.locale} (${source.id})`,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('cmsData', localized);
      return res.status(201).json({ ok: true, entry: localized });
    }
  );

  // Search Indexing & Live Search
  router.post(
    '/taxonomy/search/reindex',
    requireModuleEntitlement('cms', 'cms.taxonomy_i18n'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
      const index = buildSearchIndex(entries);
      return res.json({
        ok: true,
        indexedDocuments: index.length,
        indexedAt: new Date().toISOString(),
        sample: index.slice(0, 5),
      });
    }
  );

  router.get(
    '/taxonomy/search',
    requireModuleEntitlement('cms', 'cms.taxonomy_i18n'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
      const results = searchCmsEntries({
        entries,
        query: String(req.query.q || ''),
        locale: typeof req.query.locale === 'string' && req.query.locale ? req.query.locale : undefined,
        contentTypeKey:
          typeof req.query.contentType === 'string' && req.query.contentType
            ? req.query.contentType
            : undefined,
        status:
          typeof req.query.status === 'string' && req.query.status
            ? (req.query.status as CmsEntryStatus)
            : undefined,
      });
      return res.json({ ok: true, total: results.length, results });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `cms.quality_apis` — Health Audit, SEO Redirects, Cache Invalidation, Approved Segments & Headless API
  // ==========================================================================

  router.get(
    '/health/audit',
    requireModuleEntitlement('cms', 'cms.quality_apis'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
      const media = listCmsKind<CmsMediaAsset>(tenantId, 'media_asset');
      const redirects = listCmsKind<CmsSeoRedirect>(tenantId, 'seo_redirect');
      const staleDays = Number(req.query.staleDays || 90);
      const report = runCmsHealthAudit({
        entries,
        mediaAssets: media,
        redirects,
        supportedLocales: CMS_SUPPORTED_LOCALES,
        staleThresholdDays: staleDays,
      });
      return res.json({ ok: true, report });
    }
  );

  router.post(
    '/health/redirects',
    requireModuleEntitlement('cms', 'cms.quality_apis'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const fromPath = String(req.body?.fromPath || '').trim();
      const toPath = String(req.body?.toPath || '').trim();
      if (!fromPath.startsWith('/') || !toPath || !isSafeCmsUrl(toPath)) {
        return res.status(400).json({ error: 'fromPath (starting with /) and safe toPath are required.' });
      }
      const redirect: CmsSeoRedirect = {
        id: `cmsr-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'seo_redirect',
        fromPath,
        toPath,
        statusCode: Number(req.body?.statusCode) === 302 ? 302 : 301,
        active: true,
        hits: 0,
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('cmsData', redirect);
      return res.status(201).json({ ok: true, redirect });
    }
  );

  router.post(
    '/health/cache-invalidate',
    requireModuleEntitlement('cms', 'cms.quality_apis'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const surrogateKeys = Array.isArray(req.body?.surrogateKeys)
        ? req.body.surrogateKeys.map(String)
        : ['cms:all'];
      const paths = Array.isArray(req.body?.paths) ? req.body.paths.map(String) : ['/*'];
      const event: CmsCacheInvalidationEvent = {
        id: `cmspurge-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'cache_invalidation',
        surrogateKeys,
        paths,
        reason: String(req.body?.reason || 'Manual editorial cache purge'),
        triggeredBy: req.auth?.email || req.auth?.uid || 'cms-admin',
        triggeredAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('cmsData', event);
      return res.status(201).json({ ok: true, invalidation: event });
    }
  );

  router.post(
    '/health/segments',
    requireModuleEntitlement('cms', 'cms.quality_apis'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const { name, key, description, approved } = req.body || {};
      if (!name || !String(name).trim()) return res.status(400).json({ error: 'Segment name is required.' });
      const seg: CmsApprovedSegment = {
        id: `cmsseg-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'approved_segment',
        key: normalizeSlug(key || name).replace(/\//g, '_'),
        name: String(name).trim(),
        description: String(description || '').trim(),
        approved: approved !== false,
        approvedBy: approved !== false ? req.auth?.email || req.auth?.uid || 'governance' : undefined,
      };
      persistence.upsertInTenant('cmsData', seg);
      return res.status(201).json({ ok: true, segment: seg });
    }
  );

  // Headless & Composable Content Delivery API
  router.get(
    '/health/headless/content',
    requireModuleEntitlement('cms', 'cms.quality_apis'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededCmsData(tenantId);
      const slug = typeof req.query.slug === 'string' ? req.query.slug.trim() : '';
      const locale = typeof req.query.locale === 'string' && req.query.locale.trim() ? req.query.locale.trim() : 'en';
      const segment = typeof req.query.segment === 'string' && req.query.segment.trim() ? req.query.segment.trim() : undefined;
      const stage = typeof req.query.stage === 'string' ? req.query.stage.trim() : 'production';
      const previewTokenStr = typeof req.query.previewToken === 'string' ? req.query.previewToken.trim() : '';

      const entries = listCmsKind<CmsContentEntry>(tenantId, 'content_entry');
      const components = listCmsKind<CmsReusableComponent>(tenantId, 'reusable_component');
      const approvedSegments = listCmsKind<CmsApprovedSegment>(tenantId, 'approved_segment');
      const redirects = listCmsKind<CmsSeoRedirect>(tenantId, 'seo_redirect');

      // Verify redirect first
      if (slug) {
        const redir = redirects.find((r) => r.active && r.fromPath === slug);
        if (redir) {
          return res.json({
            ok: true,
            redirect: { fromPath: redir.fromPath, toPath: redir.toPath, statusCode: redir.statusCode },
          });
        }
      }

      // Check preview token if requesting non-production stage
      let previewAuthorizedEntryId: string | null = null;
      if (stage !== 'production' && previewTokenStr) {
        const tokenRec = listCmsKind<CmsPreviewToken>(tenantId, 'preview_token').find(
          (t) => t.token === previewTokenStr
        );
        if (!tokenRec || Date.parse(tokenRec.expiresAt) < Date.now()) {
          return res.status(401).json({ code: 'INVALID_PREVIEW_TOKEN', error: 'Preview token is invalid or expired.' });
        }
        previewAuthorizedEntryId = tokenRec.entryId;
      }

      const eligible = entries.filter((e) => {
        if (previewAuthorizedEntryId && e.id === previewAuthorizedEntryId) return true;
        if (stage === 'production') return e.status === 'published' && e.stage === 'production';
        if (stage === 'staging') return e.status !== 'archived';
        return e.status !== 'archived';
      });

      if (slug) {
        const match =
          eligible.find((e) => e.slug === slug && e.locale === locale) ||
          eligible.find((e) => e.slug === slug);
        if (!match) {
          return res.status(404).json({ error: `No ${stage} content found for slug "${slug}" (${locale}).` });
        }
        const resolved = resolveComposableEntry({
          entry: match,
          components,
          approvedSegments,
          requestedSegment: segment,
        });
        return res.json({
          ok: true,
          stage,
          cacheControl: stage === 'production' ? 'public, s-maxage=300, stale-while-revalidate=600' : 'no-store',
          surrogateKey: `cms:${tenantId}:${match.id}`,
          ...resolved,
        });
      }

      const items = eligible
        .filter((e) => !req.query.locale || e.locale === locale)
        .map((e) =>
          resolveComposableEntry({
            entry: e,
            components,
            approvedSegments,
            requestedSegment: segment,
          })
        );

      return res.json({
        ok: true,
        stage,
        locale,
        count: items.length,
        cacheControl: stage === 'production' ? 'public, s-maxage=180, stale-while-revalidate=300' : 'no-store',
        items,
      });
    }
  );
}
