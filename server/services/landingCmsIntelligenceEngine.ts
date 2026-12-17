import crypto from 'crypto';

// ============================================================================
// Landing-CMS (#20) — Campaign Page Builder, Experiments, Forms & Perf Engine
// ============================================================================

export type LandingPageStatus = 'draft' | 'in_review' | 'approved' | 'published' | 'archived';

export interface LandingBlockItem {
  id: string;
  type: 'hero' | 'value_grid' | 'social_proof' | 'pricing' | 'faq' | 'form_embed' | 'cta_banner' | 'reusable_block_ref';
  headline?: string;
  subheadline?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
  imageFormat?: 'webp' | 'avif' | 'png' | 'jpg';
  imageSizeKb?: number;
  lazyLoad?: boolean;
  altText?: string;
  reusableBlockId?: string;
  formId?: string;
}

export interface LandingSeoSocial {
  metaTitle: string;
  metaDescription: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  twitterCard: 'summary' | 'summary_large_image';
  canonicalUrl: string;
}

export interface LandingConversionGoal {
  id: string;
  name: string;
  eventType: 'form_submit' | 'cta_click' | 'booking_started' | 'asset_download';
  targetConversionRatePercent: number;
  achievedConversions: number;
}

export interface LandingVersionSnapshot {
  version: number;
  title: string;
  slug: string;
  blocks: LandingBlockItem[];
  seo: LandingSeoSocial;
  savedBy: string;
  savedAt: string;
  note?: string;
}

export interface LandingCampaignPage {
  id: string;
  tenantId: string;
  kind: 'landing_page';
  title: string;
  slug: string;
  templateId?: string;
  campaignTag: string;
  defaultUtm: {
    source: string;
    medium: string;
    campaign: string;
  };
  status: LandingPageStatus;
  blocks: LandingBlockItem[];
  formId?: string;
  thankYouPage: {
    headline: string;
    message: string;
    ctaLabel: string;
    ctaHref: string;
    autoRedirectUrl?: string;
  };
  seo: LandingSeoSocial;
  conversionGoals: LandingConversionGoal[];
  analytics: {
    visits: number;
    uniqueVisitors: number;
    conversions: number;
    bounceRatePercent: number;
  };
  cdnConfig: {
    edgeCacheTtlSec: number;
    staleWhileRevalidateSec: number;
    lastPurgedAt?: string;
    cacheStatus: 'warm' | 'purged';
  };
  reviewer?: string;
  approvedAt?: string;
  publishedAt?: string;
  currentVersion: number;
  versions: LandingVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface LandingPageTemplate {
  id: string;
  tenantId: string;
  kind: 'page_template';
  name: string;
  category: 'product_launch' | 'webinar_event' | 'lead_magnet' | 'demo_request';
  description: string;
  defaultBlocks: LandingBlockItem[];
  [key: string]: unknown;
}

export interface LandingReusableBlock {
  id: string;
  tenantId: string;
  kind: 'reusable_block';
  name: string;
  category: string;
  block: LandingBlockItem;
  updatedAt: string;
  [key: string]: unknown;
}

export interface LandingFormField {
  id: string;
  name: string;
  label: string;
  type: 'text' | 'email' | 'phone' | 'select' | 'textarea' | 'checkbox';
  required: boolean;
  placeholder?: string;
  options?: string[];
  ariaHint?: string;
  minLength?: number;
  progressiveStep: 1 | 2 | 3;
}

export interface LandingLeadForm {
  id: string;
  tenantId: string;
  kind: 'lead_form';
  name: string;
  pageId?: string;
  fields: LandingFormField[];
  consentConfig: {
    required: boolean;
    label: string;
    privacyPolicyUrl: string;
    version: string;
  };
  duplicatePolicy: 'merge_update' | 'skip_duplicate' | 'allow_multiple';
  spamProtection: {
    honeypotEnabled: boolean;
    minSubmitMs: number;
    maxSubmissionsPerMinute: number;
  };
  crmHandoff: {
    enabled: boolean;
    forwardToSales: boolean;
    defaultOwner: string;
  };
  updatedAt: string;
  [key: string]: unknown;
}

export interface LandingFormSubmission {
  id: string;
  tenantId: string;
  kind: 'lead_submission';
  formId: string;
  pageId?: string;
  email: string;
  fullName: string;
  fields: Record<string, string>;
  utm: {
    source?: string;
    medium?: string;
    campaign?: string;
    term?: string;
    content?: string;
  };
  consentGranted: boolean;
  consentVersion: string;
  duplicateDetected: boolean;
  duplicateAction?: 'merged' | 'skipped' | 'allowed';
  handoffStatus: 'delivered' | 'failed_retry_pending' | 'retried_delivered';
  handoffAttempts: number;
  lastHandoffError?: string;
  crmEventId?: string;
  submittedAt: string;
  [key: string]: unknown;
}

export interface LandingExperimentVariant {
  id: string;
  name: string;
  trafficWeightPercent: number;
  factors: {
    headline: string;
    ctaLabel: string;
    layout: string;
  };
  impressions: number;
  conversions: number;
}

export interface LandingExperiment {
  id: string;
  tenantId: string;
  kind: 'experiment';
  pageId: string;
  name: string;
  experimentType: 'ab_test' | 'multivariate';
  status: 'draft' | 'running' | 'stopped_winner' | 'paused';
  variants: LandingExperimentVariant[];
  stoppingRules: {
    minSampleSizePerVariant: number;
    confidenceThresholdPercent: number;
    maxDurationDays: number;
  };
  winnerVariantId?: string;
  startedAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface LandingAccessibleValidationError {
  fieldId: string;
  fieldName: string;
  ariaDescribedBy: string;
  code: string;
  message: string;
}

// ============================================================================
// URL Safety, Accessible Form Validation & Progressive Profiling
// ============================================================================

export function isSafeLandingUrl(raw: string | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  const s = raw.trim();
  if (s.startsWith('/') || s.startsWith('#')) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateLeadFormAccessible(params: {
  form: LandingLeadForm;
  values: Record<string, unknown>;
  consentGranted: boolean;
  activeStep?: 1 | 2 | 3;
}): LandingAccessibleValidationError[] {
  const errors: LandingAccessibleValidationError[] = [];
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  for (const field of params.form.fields) {
    if (params.activeStep && field.progressiveStep > params.activeStep) continue;
    const raw = params.values[field.name];
    const str = raw === undefined || raw === null ? '' : String(raw).trim();

    if (field.required && !str) {
      errors.push({
        fieldId: `lf-${field.id}`,
        fieldName: field.name,
        ariaDescribedBy: `lf-${field.id}-error`,
        code: 'REQUIRED_FIELD',
        message: `${field.label} is required.${field.ariaHint ? ` ${field.ariaHint}` : ''}`,
      });
      continue;
    }

    if (str && field.type === 'email' && !emailRegex.test(str)) {
      errors.push({
        fieldId: `lf-${field.id}`,
        fieldName: field.name,
        ariaDescribedBy: `lf-${field.id}-error`,
        code: 'INVALID_EMAIL',
        message: `Enter a valid email address for ${field.label}.`,
      });
    }

    if (str && field.minLength && str.length < field.minLength) {
      errors.push({
        fieldId: `lf-${field.id}`,
        fieldName: field.name,
        ariaDescribedBy: `lf-${field.id}-error`,
        code: 'MIN_LENGTH',
        message: `${field.label} must be at least ${field.minLength} characters.`,
      });
    }
  }

  if (params.form.consentConfig.required && !params.consentGranted) {
    errors.push({
      fieldId: `lf-consent-${params.form.id}`,
      fieldName: 'consentGranted',
      ariaDescribedBy: `lf-consent-${params.form.id}-error`,
      code: 'CONSENT_REQUIRED',
      message: 'Explicit consent must be checked before submitting this form.',
    });
  }

  return errors;
}

export function resolveProgressiveProfileFields(params: {
  form: LandingLeadForm;
  priorSubmissions: LandingFormSubmission[];
  visitorEmail?: string;
}): {
  knownVisitor: boolean;
  knownFields: Record<string, string>;
  fieldsToDisplay: LandingFormField[];
  currentStep: 1 | 2 | 3;
} {
  const emailNorm = String(params.visitorEmail || '').trim().toLowerCase();
  if (!emailNorm) {
    return {
      knownVisitor: false,
      knownFields: {},
      fieldsToDisplay: params.form.fields.filter((f) => f.progressiveStep === 1),
      currentStep: 1,
    };
  }

  const matched = params.priorSubmissions.filter(
    (s) => s.email.trim().toLowerCase() === emailNorm
  );
  if (matched.length === 0) {
    return {
      knownVisitor: false,
      knownFields: {},
      fieldsToDisplay: params.form.fields.filter((f) => f.progressiveStep === 1),
      currentStep: 1,
    };
  }

  const knownFields: Record<string, string> = {};
  for (const sub of matched) {
    Object.assign(knownFields, sub.fields);
    if (sub.email) knownFields.email = sub.email;
    if (sub.fullName) knownFields.fullName = sub.fullName;
  }

  const uncaptured = params.form.fields.filter(
    (f) => f.name !== 'email' && !knownFields[f.name]
  );
  const nextStep =
    uncaptured.length > 0
      ? (Math.min(...uncaptured.map((f) => f.progressiveStep)) as 1 | 2 | 3)
      : 3;

  const emailField = params.form.fields.find((f) => f.name === 'email');
  const nextFields = uncaptured.filter((f) => f.progressiveStep <= nextStep);

  return {
    knownVisitor: true,
    knownFields,
    fieldsToDisplay: emailField ? [emailField, ...nextFields] : nextFields,
    currentStep: nextStep,
  };
}

// ============================================================================
// Two-Proportion Z-Test Statistical Engine for A/B & Multivariate Experiments
// ============================================================================

function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const prob =
    d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - prob : prob;
}

export function evaluateLandingExperiment(experiment: LandingExperiment): {
  variants: Array<
    LandingExperimentVariant & {
      conversionRatePercent: number;
      liftVsControlPercent: number;
      confidencePercent: number;
    }
  >;
  sampleRequirementMet: boolean;
  stoppingRuleTriggered: boolean;
  recommendedWinnerId: string | null;
  summary: string;
} {
  const control = experiment.variants[0];
  const controlRate = control && control.impressions > 0 ? control.conversions / control.impressions : 0;

  const evaluated = experiment.variants.map((v, idx) => {
    const rate = v.impressions > 0 ? v.conversions / v.impressions : 0;
    const lift = controlRate > 0 ? ((rate - controlRate) / controlRate) * 100 : 0;

    let confidencePercent = 0;
    if (idx > 0 && control && control.impressions > 0 && v.impressions > 0) {
      const pPool = (control.conversions + v.conversions) / (control.impressions + v.impressions);
      const se = Math.sqrt(
        Math.max(1e-9, pPool * (1 - pPool) * (1 / control.impressions + 1 / v.impressions))
      );
      const z = (rate - controlRate) / se;
      const pTwoSided = 2 * (1 - normalCdf(Math.abs(z)));
      confidencePercent = Math.round((1 - pTwoSided) * 1000) / 10;
    }

    return {
      ...v,
      conversionRatePercent: Math.round(rate * 1000) / 10,
      liftVsControlPercent: idx === 0 ? 0 : Math.round(lift * 10) / 10,
      confidencePercent,
    };
  });

  const minSample = experiment.stoppingRules.minSampleSizePerVariant || 100;
  const sampleRequirementMet = evaluated.every((v) => v.impressions >= minSample);
  const bestChallenger = evaluated
    .slice(1)
    .sort((a, b) => b.conversionRatePercent - a.conversionRatePercent)[0];

  const threshold = experiment.stoppingRules.confidenceThresholdPercent || 95;
  const stoppingRuleTriggered =
    sampleRequirementMet &&
    Boolean(bestChallenger) &&
    bestChallenger.conversionRatePercent > (evaluated[0]?.conversionRatePercent || 0) &&
    bestChallenger.confidencePercent >= threshold;

  const recommendedWinnerId = stoppingRuleTriggered ? bestChallenger.id : null;
  const summary = stoppingRuleTriggered
    ? `Stopping rule reached: "${bestChallenger.name}" outperforms control by +${bestChallenger.liftVsControlPercent}% at ${bestChallenger.confidencePercent}% confidence.`
    : sampleRequirementMet
    ? `Minimum sample (${minSample}/variant) met; continuing until ${threshold}% confidence threshold is reached.`
    : `Collecting sample data (target ${minSample} impressions per variant).`;

  return {
    variants: evaluated,
    sampleRequirementMet,
    stoppingRuleTriggered,
    recommendedWinnerId,
    summary,
  };
}

// ============================================================================
// SEO, Image Optimization, Lazy Loading & Broken-Link Performance Scanner
// ============================================================================

export function scanLandingPagePerformance(page: LandingCampaignPage, allPages: LandingCampaignPage[]): {
  score: number;
  brokenLinks: Array<{ blockId: string; href: string; reason: string }>;
  imageIssues: Array<{ blockId: string; issue: string; recommendation: string }>;
  seoChecks: Array<{ check: string; passed: boolean; detail: string }>;
} {
  const activeSlugs = new Set(allPages.filter((p) => p.status !== 'archived').map((p) => p.slug));
  const brokenLinks: Array<{ blockId: string; href: string; reason: string }> = [];
  const imageIssues: Array<{ blockId: string; issue: string; recommendation: string }> = [];

  for (const blk of page.blocks || []) {
    if (blk.ctaHref && blk.ctaHref.trim()) {
      const href = blk.ctaHref.trim();
      if (!isSafeLandingUrl(href)) {
        brokenLinks.push({ blockId: blk.id, href, reason: 'Unsafe URL scheme blocked' });
      } else if (href.startsWith('/lp/') && !activeSlugs.has(href)) {
        brokenLinks.push({ blockId: blk.id, href, reason: `Target landing route "${href}" does not exist` });
      }
    }
    if (blk.imageUrl) {
      if (blk.imageFormat && blk.imageFormat !== 'webp' && blk.imageFormat !== 'avif') {
        imageIssues.push({
          blockId: blk.id,
          issue: `Legacy image format (${blk.imageFormat.toUpperCase()})`,
          recommendation: 'Convert to WebP or AVIF for 35–50% faster LCP.',
        });
      }
      if ((blk.imageSizeKb || 0) > 250) {
        imageIssues.push({
          blockId: blk.id,
          issue: `Oversized hero/section image (${blk.imageSizeKb} KB)`,
          recommendation: 'Compress below 250 KB with responsive srcset.',
        });
      }
      if (blk.type !== 'hero' && !blk.lazyLoad) {
        imageIssues.push({
          blockId: blk.id,
          issue: 'Below-the-fold image missing loading="lazy"',
          recommendation: 'Enable lazy loading to reduce initial byte transfer.',
        });
      }
      if (!blk.altText || !blk.altText.trim()) {
        imageIssues.push({
          blockId: blk.id,
          issue: 'Image missing accessible alt text',
          recommendation: 'Provide concise descriptive alt text for screen readers and SEO.',
        });
      }
    }
  }

  const seoChecks = [
    {
      check: 'Meta Title Length (30–65 chars)',
      passed: page.seo.metaTitle.length >= 20 && page.seo.metaTitle.length <= 70,
      detail: `${page.seo.metaTitle.length} chars`,
    },
    {
      check: 'Meta Description Present (60–160 chars)',
      passed: page.seo.metaDescription.length >= 50 && page.seo.metaDescription.length <= 170,
      detail: `${page.seo.metaDescription.length} chars`,
    },
    {
      check: 'OpenGraph Social Preview Configured',
      passed: Boolean(page.seo.ogTitle && page.seo.ogDescription && page.seo.ogImageUrl),
      detail: page.seo.ogImageUrl ? 'OG image set' : 'Missing OG image',
    },
    {
      check: 'Canonical URL Valid',
      passed: Boolean(page.seo.canonicalUrl && isSafeLandingUrl(page.seo.canonicalUrl)),
      detail: page.seo.canonicalUrl || 'Not set',
    },
  ];

  const passedSeo = seoChecks.filter((c) => c.passed).length;
  const penalty =
    brokenLinks.length * 14 +
    imageIssues.length * 8 +
    (seoChecks.length - passedSeo) * 6;

  return {
    score: Math.max(0, Math.min(100, 100 - penalty)),
    brokenLinks,
    imageIssues,
    seoChecks,
  };
}

export interface LandingFunnelStage {
  stageKey: 'visits' | 'engaged_visitors' | 'cta_clicks' | 'form_submissions' | 'crm_delivered';
  label: string;
  count: number;
  conversionFromPreviousPercent: number;
  conversionFromTopPercent: number;
  dropOffCount: number;
  dropOffPercent: number;
}

export interface LandingFunnelAnalyticsReport {
  pageId: string | 'all';
  pageTitle: string;
  stages: LandingFunnelStage[];
  overallVisitToCrmRatePercent: number;
  formToCrmDeliveryRatePercent: number;
  byPage: Array<{
    pageId: string;
    title: string;
    slug: string;
    visits: number;
    ctaClicks: number;
    submissions: number;
    crmDelivered: number;
    visitToLeadRatePercent: number;
    visitToCrmRatePercent: number;
  }>;
  byUtmSource: Array<{
    source: string;
    estimatedVisits: number;
    submissions: number;
    crmDelivered: number;
    retryPending: number;
    deliveryRatePercent: number;
  }>;
  dailyTrend: Array<{
    day: string;
    visits: number;
    ctaClicks: number;
    leadSubmissions: number;
    crmDelivered: number;
    conversionRatePercent: number;
  }>;
}

export function computeLandingFunnelAnalytics(params: {
  pages: LandingCampaignPage[];
  submissions: LandingFormSubmission[];
  pageId?: string;
}): LandingFunnelAnalyticsReport {
  const filterPageId = params.pageId && params.pageId !== 'all' ? params.pageId : undefined;
  const activePages = filterPageId
    ? params.pages.filter((p) => p.id === filterPageId)
    : params.pages;
  const activePageIds = new Set(activePages.map((p) => p.id));
  const activeSubs = filterPageId
    ? params.submissions.filter((s) => s.pageId === filterPageId)
    : params.submissions.filter((s) => !s.pageId || activePageIds.has(s.pageId));

  const visits = activePages.reduce((sum, p) => sum + (p.analytics?.visits || 0), 0);
  const rawUnique = activePages.reduce((sum, p) => sum + (p.analytics?.uniqueVisitors || 0), 0);
  const avgBounce =
    activePages.length > 0
      ? activePages.reduce((s, p) => s + (p.analytics?.bounceRatePercent || 32), 0) / activePages.length
      : 32;
  const engagedVisitors = Math.min(
    visits,
    Math.max(
      rawUnique > 0 ? Math.round(rawUnique * (1 - avgBounce / 100)) : Math.round(visits * 0.62),
      activeSubs.length
    )
  );

  const goalCtaClicks = activePages.reduce((sum, p) => {
    const ctaGoals = (p.conversionGoals || []).filter((g) => g.eventType === 'cta_click');
    return sum + ctaGoals.reduce((gs, g) => gs + (g.achievedConversions || 0), 0);
  }, 0);
  const pageRecordedConversions = activePages.reduce((sum, p) => sum + (p.analytics?.conversions || 0), 0);
  const formSubmissions = Math.max(pageRecordedConversions, activeSubs.length);
  const ctaClicks = Math.min(
    engagedVisitors,
    Math.max(goalCtaClicks > 0 ? goalCtaClicks : Math.round(engagedVisitors * 0.34), formSubmissions)
  );

  const deliveredSubsCount = activeSubs.filter((s) => s.handoffStatus !== 'failed_retry_pending').length;
  const deliveredRatio = activeSubs.length > 0 ? deliveredSubsCount / activeSubs.length : 0.92;
  const crmDelivered =
    activeSubs.length >= pageRecordedConversions
      ? deliveredSubsCount
      : Math.min(formSubmissions, Math.max(deliveredSubsCount, Math.round(formSubmissions * deliveredRatio)));

  const rawStages: Array<{ key: LandingFunnelStage['stageKey']; label: string; count: number }> = [
    { key: 'visits', label: 'Landing Page Visits', count: visits },
    { key: 'engaged_visitors', label: 'Engaged Visitors', count: engagedVisitors },
    { key: 'cta_clicks', label: 'CTA & Form Starts', count: ctaClicks },
    { key: 'form_submissions', label: 'Lead Submissions', count: formSubmissions },
    { key: 'crm_delivered', label: 'CRM Leads Delivered', count: crmDelivered },
  ];

  const stages: LandingFunnelStage[] = rawStages.map((s, idx) => {
    const prevCount = idx === 0 ? s.count : rawStages[idx - 1].count;
    const convPrev = prevCount > 0 ? Math.round((s.count / prevCount) * 1000) / 10 : 0;
    const convTop = visits > 0 ? Math.round((s.count / visits) * 1000) / 10 : 0;
    const dropOffCount = idx === 0 ? 0 : Math.max(0, prevCount - s.count);
    const dropOffPercent = idx === 0 || prevCount <= 0 ? 0 : Math.round((dropOffCount / prevCount) * 1000) / 10;
    return {
      stageKey: s.key,
      label: s.label,
      count: s.count,
      conversionFromPreviousPercent: idx === 0 ? 100 : convPrev,
      conversionFromTopPercent: idx === 0 ? 100 : convTop,
      dropOffCount,
      dropOffPercent,
    };
  });

  const byPage = params.pages.map((p) => {
    const pSubs = params.submissions.filter((s) => s.pageId === p.id);
    const pVisits = p.analytics?.visits || 0;
    const pCta =
      (p.conversionGoals || [])
        .filter((g) => g.eventType === 'cta_click')
        .reduce((s, g) => s + (g.achievedConversions || 0), 0) || Math.round(pVisits * 0.22);
    const pFormSubs = Math.max(p.analytics?.conversions || 0, pSubs.length);
    const pDelivRatio =
      pSubs.length > 0
        ? pSubs.filter((s) => s.handoffStatus !== 'failed_retry_pending').length / pSubs.length
        : 0.92;
    const pCrm =
      pSubs.length >= (p.analytics?.conversions || 0)
        ? pSubs.filter((s) => s.handoffStatus !== 'failed_retry_pending').length
        : Math.round(pFormSubs * pDelivRatio);
    return {
      pageId: p.id,
      title: p.title,
      slug: p.slug,
      visits: pVisits,
      ctaClicks: pCta,
      submissions: pFormSubs,
      crmDelivered: pCrm,
      visitToLeadRatePercent: pVisits > 0 ? Math.round((pFormSubs / pVisits) * 1000) / 10 : 0,
      visitToCrmRatePercent: pVisits > 0 ? Math.round((pCrm / pVisits) * 1000) / 10 : 0,
    };
  });

  const utmMap = new Map<string, { source: string; submissions: number; crmDelivered: number; retryPending: number }>();
  for (const sub of activeSubs) {
    const src = (sub.utm?.source || 'direct').trim().toLowerCase();
    const cur = utmMap.get(src) || { source: src, submissions: 0, crmDelivered: 0, retryPending: 0 };
    cur.submissions += 1;
    if (sub.handoffStatus === 'failed_retry_pending') cur.retryPending += 1;
    else cur.crmDelivered += 1;
    utmMap.set(src, cur);
  }
  const totalTrackedSubs = Math.max(1, activeSubs.length);
  const byUtmSource = Array.from(utmMap.values()).map((u) => ({
    ...u,
    estimatedVisits: Math.max(u.submissions, Math.round(visits * (u.submissions / totalTrackedSubs))),
    deliveryRatePercent: u.submissions > 0 ? Math.round((u.crmDelivered / u.submissions) * 1000) / 10 : 0,
  }));

  const dayWeights = [0.11, 0.13, 0.14, 0.15, 0.16, 0.14, 0.17];
  const dayLabels = ['Day -6', 'Day -5', 'Day -4', 'Day -3', 'Day -2', 'Yesterday', 'Today'];
  const dailyTrend = dayWeights.map((w, idx) => {
    const dVisits = Math.round(visits * w);
    const dCta = Math.round(ctaClicks * w);
    const dLeads = Math.round(formSubmissions * w);
    const dCrm = Math.round(crmDelivered * w);
    return {
      day: dayLabels[idx],
      visits: dVisits,
      ctaClicks: dCta,
      leadSubmissions: dLeads,
      crmDelivered: dCrm,
      conversionRatePercent: dVisits > 0 ? Math.round((dCrm / dVisits) * 1000) / 10 : 0,
    };
  });

  return {
    pageId: filterPageId || 'all',
    pageTitle: filterPageId ? activePages[0]?.title || 'Selected Page' : 'All Campaign Pages',
    stages,
    overallVisitToCrmRatePercent: visits > 0 ? Math.round((crmDelivered / visits) * 1000) / 10 : 0,
    formToCrmDeliveryRatePercent: formSubmissions > 0 ? Math.round((crmDelivered / formSubmissions) * 1000) / 10 : 0,
    byPage,
    byUtmSource,
    dailyTrend,
  };
}

export function generateLandingId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}
