import { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  computeLandingFunnelAnalytics,
  evaluateLandingExperiment,
  generateLandingId,
  isSafeLandingUrl,
  LandingBlockItem,
  LandingCampaignPage,
  LandingExperiment,
  LandingFormSubmission,
  LandingLeadForm,
  LandingPageStatus,
  LandingPageTemplate,
  LandingReusableBlock,
  resolveProgressiveProfileFields,
  scanLandingPagePerformance,
  validateLeadFormAccessible,
} from './landingCmsIntelligenceEngine';

// ============================================================================
// Landing-CMS (#20) — Isolated Microservice Router (`/api/services/landing-cms/*`)
// Single-owner bucket: `landingCmsData` (owned by `landing-experience` manifest)
// ============================================================================

const formRateLimitBuckets = new Map<string, number[]>();

function checkSlidingRateLimit(key: string, maxPerMinute: number): { allowed: boolean; count: number } {
  const now = Date.now();
  const windowStart = now - 60_000;
  const existing = (formRateLimitBuckets.get(key) || []).filter((ts) => ts >= windowStart);
  if (existing.length >= maxPerMinute) {
    formRateLimitBuckets.set(key, existing);
    return { allowed: false, count: existing.length };
  }
  existing.push(now);
  formRateLimitBuckets.set(key, existing);
  return { allowed: true, count: existing.length };
}

function listLandingKind<T extends { id: string; tenantId: string; kind: string }>(
  tenantId: string,
  kind: string
): T[] {
  return persistence
    .listByTenant<T>('landingCmsData', tenantId)
    .filter((r) => r.kind === kind);
}

function getLandingRecord<T extends { id: string; tenantId: string }>(
  tenantId: string,
  id: string
): T | null {
  const rec = persistence.getInTenant<T>('landingCmsData', tenantId, id);
  if (!rec || rec.tenantId !== tenantId) return null;
  return rec;
}

function ensureSeededLandingCmsData(tenantId: string): void {
  if (listLandingKind<LandingCampaignPage>(tenantId, 'landing_page').length > 0) return;

  const nowIso = new Date().toISOString();

  // 1. Page Templates
  const templates: LandingPageTemplate[] = [
    {
      id: `lpt-${tenantId}-launch`,
      tenantId,
      kind: 'page_template',
      name: 'SaaS Product Launch & Demo Capture',
      category: 'product_launch',
      description: 'High-contrast hero, 3-column value proof grid, customer outcomes, and progressive lead capture form.',
      defaultBlocks: [
        { id: 'tb-1', type: 'hero', headline: 'Accelerate revenue workflows in one workspace', subheadline: 'Unify lead capture, sales execution, and automated onboarding.', ctaLabel: 'Request Live Demo', ctaHref: '#lead-form', imageUrl: '/assets/launch-hero.webp', imageFormat: 'webp', imageSizeKb: 118, lazyLoad: false, altText: 'Workspace product launch preview' },
        { id: 'tb-2', type: 'value_grid', headline: 'Measurable operational lift within 30 days', subheadline: 'Built-in CRM handoff, UTM attribution, and experiment governance.' },
        { id: 'tb-3', type: 'form_embed', headline: 'Book your tailored walkthrough' },
      ],
    },
    {
      id: `lpt-${tenantId}-webinar`,
      tenantId,
      kind: 'page_template',
      name: 'Executive Webinar & Event Registration',
      category: 'webinar_event',
      description: 'Speaker spotlight, agenda breakdown, seat countdown, and instant calendar registration.',
      defaultBlocks: [
        { id: 'wb-1', type: 'hero', headline: 'Live Executive Briefing: Modern Operations', subheadline: 'Join industry leaders for a 45-minute live architecture walkthrough.', ctaLabel: 'Reserve Seat', ctaHref: '#lead-form', imageUrl: '/assets/webinar-stage.webp', imageFormat: 'webp', imageSizeKb: 145, lazyLoad: false, altText: 'Executive webinar banner' },
        { id: 'wb-2', type: 'faq', headline: 'Event details & on-demand replay access' },
      ],
    },
  ];
  for (const t of templates) persistence.upsertInTenant('landingCmsData', t);

  // 2. Reusable Page Blocks
  const reusableBlock: LandingReusableBlock = {
    id: `lrb-${tenantId}-trust`,
    tenantId,
    kind: 'reusable_block',
    name: 'Enterprise Trust & SLA Bar',
    category: 'Social Proof',
    block: {
      id: 'rb-trust-1',
      type: 'social_proof',
      headline: 'Trusted by 450+ multi-site operations teams',
      subheadline: '99.95% uptime SLA · SOC2 aligned · Zero-downtime tenant upgrades',
    },
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('landingCmsData', reusableBlock);

  // 3. Lead Capture Form (with Progressive Profiling + Consent + Anti-Bot)
  const leadForm: LandingLeadForm = {
    id: `lpf-${tenantId}-demo`,
    tenantId,
    kind: 'lead_form',
    name: 'Q4 Enterprise Launch Demo Form',
    fields: [
      { id: 'f1', name: 'fullName', label: 'Full Name', type: 'text', required: true, placeholder: 'Priya Sharma', ariaHint: 'Enter your first and last name.', minLength: 2, progressiveStep: 1 },
      { id: 'f2', name: 'email', label: 'Work Email', type: 'email', required: true, placeholder: 'priya@acme.io', ariaHint: 'Use a valid corporate email address.', progressiveStep: 1 },
      { id: 'f3', name: 'company', label: 'Company Name', type: 'text', required: false, placeholder: 'Acme Logistics', progressiveStep: 2 },
      { id: 'f4', name: 'teamSize', label: 'Team Size', type: 'select', required: false, options: ['1-25', '26-100', '101-500', '500+'], progressiveStep: 2 },
      { id: 'f5', name: 'timeline', label: 'Target Go-Live Timeline', type: 'select', required: false, options: ['Immediate', '30-60 Days', 'Next Quarter'], progressiveStep: 3 },
    ],
    consentConfig: {
      required: true,
      label: 'I consent to receive product communications and agree to the Privacy Policy.',
      privacyPolicyUrl: '/privacy-policy',
      version: 'consent-v2.1',
    },
    duplicatePolicy: 'merge_update',
    spamProtection: {
      honeypotEnabled: true,
      minSubmitMs: 1200,
      maxSubmissionsPerMinute: 12,
    },
    crmHandoff: {
      enabled: true,
      forwardToSales: true,
      defaultOwner: 'Inbound SDR Queue',
    },
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('landingCmsData', leadForm);

  // 4. Campaign Landing Pages
  const page1Blocks: LandingBlockItem[] = [
    {
      id: 'p1-hero',
      type: 'hero',
      headline: 'Launch High-Converting Campaigns in Half the Time',
      subheadline: 'Design responsive campaign pages, run multivariate tests, and route UTM-attributed leads directly to CRM & Sales.',
      ctaLabel: 'Book Architecture Demo',
      ctaHref: '#lead-form',
      imageUrl: '/assets/q4-campaign-hero.webp',
      imageFormat: 'webp',
      imageSizeKb: 132,
      lazyLoad: false,
      altText: 'Campaign conversion dashboard preview',
    },
    { id: 'p1-trust', type: 'reusable_block_ref', reusableBlockId: reusableBlock.id },
    {
      id: 'p1-proof',
      type: 'value_grid',
      headline: 'Built-in Attribution & Anti-Bot Defense',
      subheadline: 'Automatic duplicate detection, consent audit trails, and instant retry on CRM sync failures.',
      imageUrl: '/assets/funnel-metrics.png',
      imageFormat: 'png',
      imageSizeKb: 310,
      lazyLoad: false,
      altText: 'Conversion funnel metrics illustration',
    },
    { id: 'p1-form', type: 'form_embed', headline: 'Start your guided workspace tour', formId: leadForm.id },
  ];

  const page1: LandingCampaignPage = {
    id: `lpg-${tenantId}-q4-launch`,
    tenantId,
    kind: 'landing_page',
    title: 'Q4 Enterprise Suite Launch',
    slug: '/lp/q4-enterprise-launch',
    templateId: templates[0].id,
    campaignTag: 'q4-enterprise-launch',
    defaultUtm: { source: 'linkedin', medium: 'paid_social', campaign: 'q4_enterprise_launch' },
    status: 'published',
    blocks: page1Blocks,
    formId: leadForm.id,
    thankYouPage: {
      headline: 'Your tailored walkthrough is confirmed',
      message: 'Our solutions team has received your request and dispatched your lead profile to CRM.',
      ctaLabel: 'Explore Product Architecture',
      ctaHref: '/help/getting-started',
    },
    seo: {
      metaTitle: 'Q4 Enterprise Suite Launch | Request Guided Demo',
      metaDescription: 'Launch governed enterprise workflows with unified CRM handoff, A/B experimentation, and real-time analytics.',
      ogTitle: 'Q4 Enterprise Suite Launch',
      ogDescription: 'Unified campaign pages, multivariate experiments, and automated CRM lead handoff.',
      ogImageUrl: '/assets/q4-campaign-hero.webp',
      twitterCard: 'summary_large_image',
      canonicalUrl: '/lp/q4-enterprise-launch',
    },
    conversionGoals: [
      { id: 'cg-1', name: 'Demo Form Submission', eventType: 'form_submit', targetConversionRatePercent: 8.5, achievedConversions: 184 },
      { id: 'cg-2', name: 'Primary Hero CTA Click', eventType: 'cta_click', targetConversionRatePercent: 22.0, achievedConversions: 492 },
    ],
    analytics: {
      visits: 2450,
      uniqueVisitors: 1980,
      conversions: 184,
      bounceRatePercent: 31.4,
    },
    cdnConfig: {
      edgeCacheTtlSec: 300,
      staleWhileRevalidateSec: 900,
      lastPurgedAt: nowIso,
      cacheStatus: 'warm',
    },
    reviewer: 'Growth Director',
    approvedAt: nowIso,
    publishedAt: nowIso,
    currentVersion: 2,
    versions: [
      {
        version: 1,
        title: 'Q4 Launch Draft',
        slug: '/lp/q4-enterprise-launch',
        blocks: page1Blocks.slice(0, 2),
        seo: {
          metaTitle: 'Q4 Enterprise Launch',
          metaDescription: 'Draft campaign launch page.',
          ogTitle: 'Q4 Launch',
          ogDescription: 'Draft preview',
          ogImageUrl: '/assets/q4-campaign-hero.webp',
          twitterCard: 'summary_large_image',
          canonicalUrl: '/lp/q4-enterprise-launch',
        },
        savedBy: 'Campaign Ops',
        savedAt: nowIso,
        note: 'Initial draft snapshot',
      },
      {
        version: 2,
        title: 'Q4 Enterprise Suite Launch',
        slug: '/lp/q4-enterprise-launch',
        blocks: page1Blocks,
        seo: {
          metaTitle: 'Q4 Enterprise Suite Launch | Request Guided Demo',
          metaDescription: 'Launch governed enterprise workflows with unified CRM handoff, A/B experimentation, and real-time analytics.',
          ogTitle: 'Q4 Enterprise Suite Launch',
          ogDescription: 'Unified campaign pages, multivariate experiments, and automated CRM lead handoff.',
          ogImageUrl: '/assets/q4-campaign-hero.webp',
          twitterCard: 'summary_large_image',
          canonicalUrl: '/lp/q4-enterprise-launch',
        },
        savedBy: 'Growth Director',
        savedAt: nowIso,
        note: 'Approved & published release',
      },
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('landingCmsData', page1);

  // 5. Seed Submissions (including 1 delivered & 1 retry-pending to showcase retry recovery)
  const submissions: LandingFormSubmission[] = [
    {
      id: `lps-${tenantId}-1`,
      tenantId,
      kind: 'lead_submission',
      formId: leadForm.id,
      pageId: page1.id,
      email: 'meera.kapoor@northstar-ops.com',
      fullName: 'Meera Kapoor',
      fields: { fullName: 'Meera Kapoor', email: 'meera.kapoor@northstar-ops.com', company: 'Northstar Ops' },
      utm: { source: 'linkedin', medium: 'paid_social', campaign: 'q4_enterprise_launch', content: 'hero_variant_b' },
      consentGranted: true,
      consentVersion: 'consent-v2.1',
      duplicateDetected: false,
      handoffStatus: 'delivered',
      handoffAttempts: 1,
      crmEventId: 'evt-seed-crm-1',
      submittedAt: nowIso,
    },
    {
      id: `lps-${tenantId}-2`,
      tenantId,
      kind: 'lead_submission',
      formId: leadForm.id,
      pageId: page1.id,
      email: 'david.chen@apex-retail.io',
      fullName: 'David Chen',
      fields: { fullName: 'David Chen', email: 'david.chen@apex-retail.io' },
      utm: { source: 'google', medium: 'cpc', campaign: 'q4_enterprise_launch', term: 'enterprise_cms' },
      consentGranted: true,
      consentVersion: 'consent-v2.1',
      duplicateDetected: false,
      handoffStatus: 'failed_retry_pending',
      handoffAttempts: 1,
      lastHandoffError: 'Transient CRM webhook timeout (504) — ready for retry',
      submittedAt: nowIso,
    },
  ];
  for (const s of submissions) persistence.upsertInTenant('landingCmsData', s);

  // 6. Seed A/B & Multivariate Experiment
  const exp: LandingExperiment = {
    id: `lpexp-${tenantId}-hero-mv`,
    tenantId,
    kind: 'experiment',
    pageId: page1.id,
    name: 'Hero Headline × CTA Button Multivariate Test',
    experimentType: 'multivariate',
    status: 'running',
    variants: [
      {
        id: 'var-control',
        name: 'Control: Standard Hero + Book Demo',
        trafficWeightPercent: 50,
        factors: { headline: 'Launch High-Converting Campaigns in Half the Time', ctaLabel: 'Book Architecture Demo', layout: 'split_50_50' },
        impressions: 920,
        conversions: 61,
      },
      {
        id: 'var-challenger',
        name: 'Challenger: ROI Proof Headline + Interactive Tour',
        trafficWeightPercent: 50,
        factors: { headline: 'Convert 2.4x More Campaign Visitors with Governed Funnels', ctaLabel: 'Start Guided Tour', layout: 'centered_proof' },
        impressions: 940,
        conversions: 96,
      },
    ],
    stoppingRules: {
      minSampleSizePerVariant: 500,
      confidenceThresholdPercent: 95,
      maxDurationDays: 21,
    },
    startedAt: nowIso,
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('landingCmsData', exp);
}

export function attachLandingCmsMicroserviceRoutes(router: Router): void {
  // Overview Snapshot
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededLandingCmsData(tenantId);

    const pages = listLandingKind<LandingCampaignPage>(tenantId, 'landing_page');
    const templates = listLandingKind<LandingPageTemplate>(tenantId, 'page_template');
    const reusableBlocks = listLandingKind<LandingReusableBlock>(tenantId, 'reusable_block');
    const forms = listLandingKind<LandingLeadForm>(tenantId, 'lead_form');
    const submissions = listLandingKind<LandingFormSubmission>(tenantId, 'lead_submission').sort((a, b) =>
      b.submittedAt.localeCompare(a.submittedAt)
    );
    const experiments = listLandingKind<LandingExperiment>(tenantId, 'experiment').map((exp) => ({
      ...exp,
      evaluation: evaluateLandingExperiment(exp),
    }));

    const utmBreakdown: Record<string, { source: string; leads: number; delivered: number }> = {};
    for (const sub of submissions) {
      const src = sub.utm?.source || 'direct';
      if (!utmBreakdown[src]) utmBreakdown[src] = { source: src, leads: 0, delivered: 0 };
      utmBreakdown[src].leads += 1;
      if (sub.handoffStatus !== 'failed_retry_pending') utmBreakdown[src].delivered += 1;
    }

    const totalVisits = pages.reduce((s, p) => s + (p.analytics?.visits || 0), 0);
    const totalConversions = pages.reduce((s, p) => s + (p.analytics?.conversions || 0), 0);
    const funnelAnalytics = computeLandingFunnelAnalytics({ pages, submissions });

    return res.json({
      ok: true,
      tenantId,
      pages,
      templates,
      reusableBlocks,
      forms,
      submissions,
      experiments,
      funnelAnalytics,
      summary: {
        totalPages: pages.length,
        publishedPages: pages.filter((p) => p.status === 'published').length,
        totalVisits,
        totalConversions,
        conversionRatePercent: totalVisits > 0 ? Math.round((totalConversions / totalVisits) * 1000) / 10 : 0,
        visitToCrmRatePercent: funnelAnalytics.overallVisitToCrmRatePercent,
        totalLeads: submissions.length,
        pendingRetries: submissions.filter((s) => s.handoffStatus === 'failed_retry_pending').length,
        activeExperiments: experiments.filter((e) => e.status === 'running').length,
        utmSources: Object.values(utmBreakdown),
      },
    });
  });

  // Funnel Analytics Endpoint (supports filtering by `?pageId=...`)
  router.get('/analytics/funnel', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededLandingCmsData(tenantId);
    const pages = listLandingKind<LandingCampaignPage>(tenantId, 'landing_page');
    const submissions = listLandingKind<LandingFormSubmission>(tenantId, 'lead_submission');
    const pageId = typeof req.query.pageId === 'string' && req.query.pageId.trim() ? req.query.pageId.trim() : undefined;
    const funnel = computeLandingFunnelAnalytics({ pages, submissions, pageId });
    return res.json({ ok: true, tenantId, funnel });
  });

  // ==========================================================================
  // SUBMODULE 1: `landing.builder` — Pages, Templates, Reusable Blocks, Snapshots, Approval Workflow
  // ==========================================================================

  router.post(
    '/pages',
    requireModuleEntitlement('landing-cms', 'landing.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const body = req.body || {};
      const title = String(body.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Landing page title is required.' });

      const rawSlug = String(body.slug || `/lp/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`);
      const slug = rawSlug.startsWith('/') ? rawSlug : `/${rawSlug}`;
      const existing = listLandingKind<LandingCampaignPage>(tenantId, 'landing_page').find(
        (p) => p.slug === slug && p.status !== 'archived'
      );
      if (existing) {
        return res.status(409).json({ code: 'DUPLICATE_ROUTE', error: `URL route "${slug}" is already in use.` });
      }

      const templates = listLandingKind<LandingPageTemplate>(tenantId, 'page_template');
      const tpl = body.templateId ? templates.find((t) => t.id === body.templateId) : undefined;
      const blocks: LandingBlockItem[] = Array.isArray(body.blocks) && body.blocks.length > 0
        ? body.blocks
        : tpl
        ? JSON.parse(JSON.stringify(tpl.defaultBlocks))
        : [
            {
              id: 'blk-hero',
              type: 'hero',
              headline: title,
              subheadline: String(body.subheadline || 'Conversion-focused campaign landing page.'),
              ctaLabel: 'Get Started',
              ctaHref: '#lead-form',
            },
          ];

      const nowIso = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'campaign-builder';
      const seo = {
        metaTitle: String(body.seo?.metaTitle || `${title} | Campaign Page`),
        metaDescription: String(body.seo?.metaDescription || `Discover ${title} and connect with our team.`),
        ogTitle: String(body.seo?.ogTitle || title),
        ogDescription: String(body.seo?.ogDescription || `Campaign landing page for ${title}.`),
        ogImageUrl: isSafeLandingUrl(body.seo?.ogImageUrl) ? String(body.seo?.ogImageUrl || '/assets/launch-hero.webp') : '/assets/launch-hero.webp',
        twitterCard: 'summary_large_image' as const,
        canonicalUrl: slug,
      };

      const page: LandingCampaignPage = {
        id: generateLandingId('lpg'),
        tenantId,
        kind: 'landing_page',
        title,
        slug,
        templateId: tpl?.id,
        campaignTag: String(body.campaignTag || slug.replace(/^\/lp\//, '')),
        defaultUtm: {
          source: String(body.defaultUtm?.source || 'direct'),
          medium: String(body.defaultUtm?.medium || 'campaign'),
          campaign: String(body.defaultUtm?.campaign || body.campaignTag || 'launch'),
        },
        status: 'draft',
        blocks,
        formId: typeof body.formId === 'string' ? body.formId : undefined,
        thankYouPage: {
          headline: String(body.thankYouPage?.headline || 'Thank you — submission received'),
          message: String(body.thankYouPage?.message || 'Our team will follow up shortly.'),
          ctaLabel: String(body.thankYouPage?.ctaLabel || 'Return Home'),
          ctaHref: isSafeLandingUrl(body.thankYouPage?.ctaHref) ? String(body.thankYouPage?.ctaHref || '/') : '/',
        },
        seo,
        conversionGoals: Array.isArray(body.conversionGoals) && body.conversionGoals.length > 0
          ? body.conversionGoals
          : [{ id: 'cg-default', name: 'Primary Form Lead', eventType: 'form_submit', targetConversionRatePercent: 7.5, achievedConversions: 0 }],
        analytics: { visits: 0, uniqueVisitors: 0, conversions: 0, bounceRatePercent: 0 },
        cdnConfig: { edgeCacheTtlSec: 300, staleWhileRevalidateSec: 600, cacheStatus: 'warm' },
        currentVersion: 1,
        versions: [
          {
            version: 1,
            title,
            slug,
            blocks,
            seo,
            savedBy: actor,
            savedAt: nowIso,
            note: tpl ? `Created from template "${tpl.name}"` : 'Initial page created',
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('landingCmsData', page);
      return res.status(201).json({ ok: true, page });
    }
  );

  router.patch(
    '/pages/:pageId',
    requireModuleEntitlement('landing-cms', 'landing.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const existing = getLandingRecord<LandingCampaignPage>(tenantId, String(req.params.pageId || ''));
      if (!existing || existing.kind !== 'landing_page') {
        return res.status(404).json({ error: 'Landing page not found.' });
      }
      const body = req.body || {};
      const nowIso = new Date().toISOString();
      const actor = req.auth?.email || req.auth?.uid || 'campaign-builder';

      const nextTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
      const nextSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim() : existing.slug;
      const nextBlocks = Array.isArray(body.blocks) ? body.blocks : existing.blocks;
      const nextSeo = body.seo ? { ...existing.seo, ...body.seo } : existing.seo;
      const nextVersion = (existing.currentVersion || 1) + 1;

      const updated: LandingCampaignPage = {
        ...existing,
        title: nextTitle,
        slug: nextSlug,
        campaignTag: typeof body.campaignTag === 'string' ? body.campaignTag.trim() : existing.campaignTag,
        blocks: nextBlocks,
        seo: nextSeo,
        thankYouPage: body.thankYouPage ? { ...existing.thankYouPage, ...body.thankYouPage } : existing.thankYouPage,
        conversionGoals: Array.isArray(body.conversionGoals) ? body.conversionGoals : existing.conversionGoals,
        currentVersion: nextVersion,
        versions: [
          ...(existing.versions || []),
          {
            version: nextVersion,
            title: nextTitle,
            slug: nextSlug,
            blocks: nextBlocks,
            seo: nextSeo,
            savedBy: actor,
            savedAt: nowIso,
            note: typeof body.note === 'string' ? body.note : `Snapshot v${nextVersion}`,
          },
        ],
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('landingCmsData', updated);
      return res.json({ ok: true, page: updated });
    }
  );

  // Page Approval Workflow (`submit_review | approve | publish | archive`)
  router.post(
    '/pages/:pageId/transition',
    requireModuleEntitlement('landing-cms', 'landing.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const existing = getLandingRecord<LandingCampaignPage>(tenantId, String(req.params.pageId || ''));
      if (!existing || existing.kind !== 'landing_page') {
        return res.status(404).json({ error: 'Landing page not found.' });
      }
      const action = String(req.body?.action || '').trim();
      const actor = req.auth?.email || req.auth?.uid || 'growth-approver';
      const nowIso = new Date().toISOString();

      let status: LandingPageStatus = existing.status;
      if (action === 'submit_review') status = 'in_review';
      else if (action === 'approve') status = 'approved';
      else if (action === 'publish') status = 'published';
      else if (action === 'archive') status = 'archived';
      else return res.status(400).json({ error: 'Invalid transition action.' });

      const updated: LandingCampaignPage = {
        ...existing,
        status,
        reviewer: action === 'approve' || action === 'publish' ? actor : existing.reviewer,
        approvedAt: action === 'approve' || action === 'publish' ? existing.approvedAt || nowIso : existing.approvedAt,
        publishedAt: action === 'publish' ? nowIso : existing.publishedAt,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('landingCmsData', updated);
      return res.json({ ok: true, page: updated });
    }
  );

  // Restore Version Snapshot
  router.post(
    '/pages/:pageId/restore-snapshot',
    requireModuleEntitlement('landing-cms', 'landing.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const existing = getLandingRecord<LandingCampaignPage>(tenantId, String(req.params.pageId || ''));
      if (!existing || existing.kind !== 'landing_page') {
        return res.status(404).json({ error: 'Landing page not found.' });
      }
      const targetVersion = Number(req.body?.version);
      const snap = (existing.versions || []).find((v) => v.version === targetVersion);
      if (!snap) return res.status(404).json({ error: `Snapshot v${targetVersion} not found.` });

      const nowIso = new Date().toISOString();
      const nextVersion = (existing.currentVersion || 1) + 1;
      const restored: LandingCampaignPage = {
        ...existing,
        title: snap.title,
        slug: snap.slug,
        blocks: JSON.parse(JSON.stringify(snap.blocks)),
        seo: { ...snap.seo },
        currentVersion: nextVersion,
        versions: [
          ...(existing.versions || []),
          {
            version: nextVersion,
            title: snap.title,
            slug: snap.slug,
            blocks: JSON.parse(JSON.stringify(snap.blocks)),
            seo: { ...snap.seo },
            savedBy: req.auth?.email || req.auth?.uid || 'campaign-builder',
            savedAt: nowIso,
            note: `Restored from snapshot v${targetVersion}`,
          },
        ],
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('landingCmsData', restored);
      return res.json({ ok: true, page: restored, restoredFromVersion: targetVersion });
    }
  );

  // Reusable Page Blocks
  router.post(
    '/pages/reusable-blocks',
    requireModuleEntitlement('landing-cms', 'landing.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const { name, category, block } = req.body || {};
      if (!name || !String(name).trim()) return res.status(400).json({ error: 'Block name is required.' });
      const rec: LandingReusableBlock = {
        id: generateLandingId('lrb'),
        tenantId,
        kind: 'reusable_block',
        name: String(name).trim(),
        category: String(category || 'Conversion').trim(),
        block: block || { id: generateLandingId('blk'), type: 'cta_banner', headline: String(name).trim() },
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('landingCmsData', rec);
      return res.status(201).json({ ok: true, reusableBlock: rec });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `landing.forms_utm` — Forms, Consent, Anti-Bot/Rate Limit, Progressive Profiling, Duplicate Handling, CRM/Sales Handoff & Retries
  // ==========================================================================

  router.post(
    '/forms',
    requireModuleEntitlement('landing-cms', 'landing.forms_utm'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Form name is required.' });
      const form: LandingLeadForm = {
        id: generateLandingId('lpf'),
        tenantId,
        kind: 'lead_form',
        name,
        pageId: typeof body.pageId === 'string' ? body.pageId : undefined,
        fields: Array.isArray(body.fields) && body.fields.length > 0
          ? body.fields
          : [
              { id: 'f1', name: 'fullName', label: 'Full Name', type: 'text', required: true, progressiveStep: 1 },
              { id: 'f2', name: 'email', label: 'Work Email', type: 'email', required: true, progressiveStep: 1 },
            ],
        consentConfig: {
          required: body.consentConfig?.required !== false,
          label: String(body.consentConfig?.label || 'I agree to receive follow-up communications.'),
          privacyPolicyUrl: isSafeLandingUrl(body.consentConfig?.privacyPolicyUrl)
            ? String(body.consentConfig?.privacyPolicyUrl || '/privacy')
            : '/privacy',
          version: String(body.consentConfig?.version || 'consent-v2.1'),
        },
        duplicatePolicy: ['merge_update', 'skip_duplicate', 'allow_multiple'].includes(body.duplicatePolicy)
          ? body.duplicatePolicy
          : 'merge_update',
        spamProtection: {
          honeypotEnabled: body.spamProtection?.honeypotEnabled !== false,
          minSubmitMs: Math.max(0, Number(body.spamProtection?.minSubmitMs ?? 1200)),
          maxSubmissionsPerMinute: Math.max(1, Number(body.spamProtection?.maxSubmissionsPerMinute ?? 10)),
        },
        crmHandoff: {
          enabled: body.crmHandoff?.enabled !== false,
          forwardToSales: Boolean(body.crmHandoff?.forwardToSales),
          defaultOwner: String(body.crmHandoff?.defaultOwner || 'Inbound SDR'),
        },
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('landingCmsData', form);
      return res.status(201).json({ ok: true, form });
    }
  );

  // Progressive Profiling Lookup
  router.get(
    '/forms/:formId/progressive-fields',
    requireModuleEntitlement('landing-cms', 'landing.forms_utm'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const form = getLandingRecord<LandingLeadForm>(tenantId, String(req.params.formId || ''));
      if (!form || form.kind !== 'lead_form') return res.status(404).json({ error: 'Form not found.' });

      const priorSubmissions = listLandingKind<LandingFormSubmission>(tenantId, 'lead_submission');
      const visitorEmail = typeof req.query.email === 'string' ? req.query.email : undefined;
      const profile = resolveProgressiveProfileFields({ form, priorSubmissions, visitorEmail });
      return res.json({ ok: true, formId: form.id, ...profile });
    }
  );

  // Lead Submission with Anti-Bot, Rate Limiting, Accessible Validation, Duplicate Policy, UTM Attribution & CRM/Sales Handoff
  router.post(
    '/forms/:formId/submit',
    requireModuleEntitlement('landing-cms', 'landing.forms_utm'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const form = getLandingRecord<LandingLeadForm>(tenantId, String(req.params.formId || ''));
      if (!form || form.kind !== 'lead_form') return res.status(404).json({ error: 'Form not found.' });

      const body = req.body || {};

      // 1. Spam / Honeypot & Fast-Submit Bot Check
      if (form.spamProtection.honeypotEnabled && body._hp && String(body._hp).trim().length > 0) {
        return res.status(422).json({
          code: 'BOT_HONEYPOT_TRIGGERED',
          error: 'Submission rejected by spam protection.',
        });
      }
      if (
        typeof body.elapsedMs === 'number' &&
        form.spamProtection.minSubmitMs > 0 &&
        body.elapsedMs < form.spamProtection.minSubmitMs
      ) {
        return res.status(422).json({
          code: 'BOT_FAST_SUBMIT',
          error: `Submission completed too quickly (${body.elapsedMs}ms < ${form.spamProtection.minSubmitMs}ms).`,
        });
      }

      // 2. Sliding-Window Rate Limiting
      const rateKey = `${tenantId}:${form.id}:${String(body.clientFingerprint || req.ip || 'default')}`;
      const rate = checkSlidingRateLimit(rateKey, form.spamProtection.maxSubmissionsPerMinute || 10);
      if (!rate.allowed) {
        return res.status(429).json({
          code: 'RATE_LIMITED',
          error: 'Too many submissions in the last minute. Please wait before retrying.',
        });
      }

      // 3. Accessible Field Validation + Consent Gate
      const values: Record<string, unknown> =
        body.fields && typeof body.fields === 'object' ? body.fields : body;
      const consentGranted = Boolean(body.consentGranted);
      const activeStep = [1, 2, 3].includes(Number(body.activeStep))
        ? (Number(body.activeStep) as 1 | 2 | 3)
        : 1;
      const validationErrors = validateLeadFormAccessible({
        form,
        values,
        consentGranted,
        activeStep,
      });
      if (validationErrors.length > 0) {
        return res.status(422).json({
          code: 'ACCESSIBLE_VALIDATION_FAILED',
          error: validationErrors[0].message,
          validationErrors,
        });
      }

      const email = String(values.email || '').trim().toLowerCase();
      const fullName = String(values.fullName || email.split('@')[0] || 'Lead').trim();
      const cleanFields: Record<string, string> = {};
      for (const [k, v] of Object.entries(values)) {
        if (v !== undefined && v !== null && k !== '_hp') cleanFields[k] = String(v).trim();
      }

      // 4. Duplicate Lead Detection
      const prior = listLandingKind<LandingFormSubmission>(tenantId, 'lead_submission').find(
        (s) => s.formId === form.id && s.email.toLowerCase() === email
      );
      const duplicateDetected = Boolean(prior);
      let duplicateAction: LandingFormSubmission['duplicateAction'] | undefined;

      if (prior && form.duplicatePolicy === 'skip_duplicate') {
        return res.status(200).json({
          ok: true,
          duplicateDetected: true,
          duplicateAction: 'skipped',
          submission: prior,
          message: 'Duplicate lead detected and skipped per form policy.',
        });
      }

      const utm = {
        source: typeof body.utm?.source === 'string' ? body.utm.source : undefined,
        medium: typeof body.utm?.medium === 'string' ? body.utm.medium : undefined,
        campaign: typeof body.utm?.campaign === 'string' ? body.utm.campaign : undefined,
        term: typeof body.utm?.term === 'string' ? body.utm.term : undefined,
        content: typeof body.utm?.content === 'string' ? body.utm.content : undefined,
      };

      const simulateFailure = Boolean(body.simulateHandoffFailure);
      let handoffStatus: LandingFormSubmission['handoffStatus'] = 'delivered';
      let lastHandoffError: string | undefined;
      let crmEventId: string | undefined;

      if (simulateFailure) {
        handoffStatus = 'failed_retry_pending';
        lastHandoffError = 'Simulated downstream CRM handoff timeout — queued for retry';
      } else if (form.crmHandoff.enabled) {
        const busRes = await crossModuleEventBus.publish({
          tenantId,
          sourceModule: 'landing-cms',
          targetModule: 'crm',
          eventType: 'landing-cms.lead.captured',
          summary: `Landing-CMS captured lead ${fullName} (${email}) via ${utm.source || 'direct'}`,
          payload: { formId: form.id, email, fullName, utm, fields: cleanFields },
          idempotencyKey: `lp-lead-${tenantId}-${form.id}-${email}-${Date.now()}`,
          actorUid: req.auth?.email || req.auth?.uid || 'landing-form',
        });
        crmEventId = busRes.event?.id;
        if (!busRes.ok) {
          handoffStatus = 'failed_retry_pending';
          lastHandoffError = busRes.error || 'CRM event bus delivery failed';
        }
      }

      const nowIso = new Date().toISOString();
      let saved: LandingFormSubmission;

      if (prior && form.duplicatePolicy === 'merge_update') {
        duplicateAction = 'merged';
        saved = {
          ...prior,
          fullName: fullName || prior.fullName,
          fields: { ...prior.fields, ...cleanFields },
          utm: { ...prior.utm, ...utm },
          duplicateDetected: true,
          duplicateAction,
          handoffStatus,
          handoffAttempts: (prior.handoffAttempts || 1) + 1,
          lastHandoffError,
          crmEventId: crmEventId || prior.crmEventId,
          submittedAt: nowIso,
        };
      } else {
        duplicateAction = duplicateDetected ? 'allowed' : undefined;
        saved = {
          id: generateLandingId('lps'),
          tenantId,
          kind: 'lead_submission',
          formId: form.id,
          pageId: typeof body.pageId === 'string' ? body.pageId : form.pageId,
          email,
          fullName,
          fields: cleanFields,
          utm,
          consentGranted,
          consentVersion: form.consentConfig.version,
          duplicateDetected,
          duplicateAction,
          handoffStatus,
          handoffAttempts: 1,
          lastHandoffError,
          crmEventId,
          submittedAt: nowIso,
        };
      }
      persistence.upsertInTenant('landingCmsData', saved);

      // Update page conversion count if linked
      if (saved.pageId) {
        const page = getLandingRecord<LandingCampaignPage>(tenantId, saved.pageId);
        if (page) {
          persistence.upsertInTenant('landingCmsData', {
            ...page,
            analytics: {
              ...page.analytics,
              conversions: (page.analytics?.conversions || 0) + 1,
            },
            updatedAt: nowIso,
          });
        }
      }

      return res.status(201).json({
        ok: true,
        duplicateDetected,
        duplicateAction,
        submission: saved,
      });
    }
  );

  // Retry Failed CRM/Sales Lead Handoff
  router.post(
    '/forms/submissions/:submissionId/retry',
    requireModuleEntitlement('landing-cms', 'landing.forms_utm'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const sub = getLandingRecord<LandingFormSubmission>(
        tenantId,
        String(req.params.submissionId || '')
      );
      if (!sub || sub.kind !== 'lead_submission') {
        return res.status(404).json({ error: 'Submission not found.' });
      }
      const busRes = await crossModuleEventBus.publish({
        tenantId,
        sourceModule: 'landing-cms',
        targetModule: 'crm',
        eventType: 'landing-cms.lead.captured',
        summary: `Retried CRM handoff for lead ${sub.fullName} (${sub.email})`,
        payload: { submissionId: sub.id, email: sub.email, fullName: sub.fullName, utm: sub.utm },
        idempotencyKey: `lp-retry-${tenantId}-${sub.id}-${(sub.handoffAttempts || 1) + 1}`,
        actorUid: req.auth?.email || req.auth?.uid || 'landing-ops',
      });
      const updated: LandingFormSubmission = {
        ...sub,
        handoffStatus: busRes.ok ? 'retried_delivered' : 'failed_retry_pending',
        handoffAttempts: (sub.handoffAttempts || 1) + 1,
        lastHandoffError: busRes.ok ? undefined : busRes.error || 'Retry failed',
        crmEventId: busRes.event?.id || sub.crmEventId,
      };
      persistence.upsertInTenant('landingCmsData', updated);
      return res.json({ ok: true, submission: updated });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `landing.experiments` — A/B & Multivariate Experiments + Sample/Stopping Rules
  // ==========================================================================

  router.post(
    '/experiments',
    requireModuleEntitlement('landing-cms', 'landing.experiments'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const pageId = String(body.pageId || '').trim();
      if (!name || !pageId) return res.status(400).json({ error: 'name and pageId are required.' });

      const nowIso = new Date().toISOString();
      const variants =
        Array.isArray(body.variants) && body.variants.length >= 2
          ? body.variants.map((v: any, idx: number) => ({
              id: String(v.id || `var-${idx + 1}`),
              name: String(v.name || `Variant ${idx + 1}`),
              trafficWeightPercent: Number(v.trafficWeightPercent || Math.round(100 / body.variants.length)),
              factors: {
                headline: String(v.factors?.headline || v.headline || `Variant ${idx + 1} Headline`),
                ctaLabel: String(v.factors?.ctaLabel || v.ctaLabel || 'Get Started'),
                layout: String(v.factors?.layout || 'split_50_50'),
              },
              impressions: Number(v.impressions || 0),
              conversions: Number(v.conversions || 0),
            }))
          : [
              { id: 'var-a', name: 'Control (A)', trafficWeightPercent: 50, factors: { headline: 'Control Headline', ctaLabel: 'Request Demo', layout: 'split' }, impressions: 0, conversions: 0 },
              { id: 'var-b', name: 'Challenger (B)', trafficWeightPercent: 50, factors: { headline: 'Challenger Headline', ctaLabel: 'Start Free Tour', layout: 'centered' }, impressions: 0, conversions: 0 },
            ];

      const exp: LandingExperiment = {
        id: generateLandingId('lpexp'),
        tenantId,
        kind: 'experiment',
        pageId,
        name,
        experimentType: body.experimentType === 'multivariate' ? 'multivariate' : 'ab_test',
        status: 'running',
        variants,
        stoppingRules: {
          minSampleSizePerVariant: Math.max(20, Number(body.stoppingRules?.minSampleSizePerVariant || 200)),
          confidenceThresholdPercent: Math.max(80, Math.min(99.5, Number(body.stoppingRules?.confidenceThresholdPercent || 95))),
          maxDurationDays: Math.max(1, Number(body.stoppingRules?.maxDurationDays || 14)),
        },
        startedAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('landingCmsData', exp);
      return res.status(201).json({ ok: true, experiment: exp, evaluation: evaluateLandingExperiment(exp) });
    }
  );

  router.post(
    '/experiments/:expId/record',
    requireModuleEntitlement('landing-cms', 'landing.experiments'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const exp = getLandingRecord<LandingExperiment>(tenantId, String(req.params.expId || ''));
      if (!exp || exp.kind !== 'experiment') return res.status(404).json({ error: 'Experiment not found.' });

      const variantId = String(req.body?.variantId || '');
      const addImpressions = Math.max(0, Number(req.body?.impressions ?? 1));
      const addConversions = Math.max(0, Number(req.body?.conversions ?? 0));
      const autoStop = req.body?.autoStop !== false;

      const updatedVariants = exp.variants.map((v) =>
        v.id === variantId
          ? {
              ...v,
              impressions: v.impressions + addImpressions,
              conversions: v.conversions + addConversions,
            }
          : v
      );

      let updated: LandingExperiment = {
        ...exp,
        variants: updatedVariants,
        updatedAt: new Date().toISOString(),
      };
      const evaluation = evaluateLandingExperiment(updated);
      if (autoStop && evaluation.stoppingRuleTriggered && evaluation.recommendedWinnerId) {
        updated = {
          ...updated,
          status: 'stopped_winner',
          winnerVariantId: evaluation.recommendedWinnerId,
        };
      }
      persistence.upsertInTenant('landingCmsData', updated);
      return res.json({ ok: true, experiment: updated, evaluation });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `landing.seo_perf` — SEO/Social, Image Optimization, Lazy Loading, Broken Links & CDN Cache
  // ==========================================================================

  router.get(
    '/seo/:pageId/audit',
    requireModuleEntitlement('landing-cms', 'landing.seo_perf'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const page = getLandingRecord<LandingCampaignPage>(tenantId, String(req.params.pageId || ''));
      if (!page || page.kind !== 'landing_page') return res.status(404).json({ error: 'Landing page not found.' });
      const allPages = listLandingKind<LandingCampaignPage>(tenantId, 'landing_page');
      const report = scanLandingPagePerformance(page, allPages);
      return res.json({ ok: true, pageId: page.id, slug: page.slug, report });
    }
  );

  router.post(
    '/seo/:pageId/optimize-media',
    requireModuleEntitlement('landing-cms', 'landing.seo_perf'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const page = getLandingRecord<LandingCampaignPage>(tenantId, String(req.params.pageId || ''));
      if (!page || page.kind !== 'landing_page') return res.status(404).json({ error: 'Landing page not found.' });

      const optimizedBlocks = (page.blocks || []).map((b) => {
        if (!b.imageUrl) return b;
        return {
          ...b,
          imageFormat: 'webp' as const,
          imageSizeKb: Math.min(b.imageSizeKb || 140, 140),
          lazyLoad: b.type !== 'hero' ? true : false,
          altText: b.altText && b.altText.trim() ? b.altText : `${page.title} visual section`,
        };
      });
      const updated: LandingCampaignPage = {
        ...page,
        blocks: optimizedBlocks,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('landingCmsData', updated);
      const allPages = listLandingKind<LandingCampaignPage>(tenantId, 'landing_page');
      return res.json({
        ok: true,
        page: updated,
        report: scanLandingPagePerformance(updated, allPages),
      });
    }
  );

  router.post(
    '/seo/:pageId/cdn-purge',
    requireModuleEntitlement('landing-cms', 'landing.seo_perf'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededLandingCmsData(tenantId);
      const page = getLandingRecord<LandingCampaignPage>(tenantId, String(req.params.pageId || ''));
      if (!page || page.kind !== 'landing_page') return res.status(404).json({ error: 'Landing page not found.' });

      const nowIso = new Date().toISOString();
      const updated: LandingCampaignPage = {
        ...page,
        cdnConfig: {
          edgeCacheTtlSec: Number(req.body?.edgeCacheTtlSec || page.cdnConfig?.edgeCacheTtlSec || 300),
          staleWhileRevalidateSec: Number(
            req.body?.staleWhileRevalidateSec || page.cdnConfig?.staleWhileRevalidateSec || 900
          ),
          lastPurgedAt: nowIso,
          cacheStatus: 'purged',
        },
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('landingCmsData', updated);
      return res.json({ ok: true, page: updated, purgedAt: nowIso });
    }
  );
}
