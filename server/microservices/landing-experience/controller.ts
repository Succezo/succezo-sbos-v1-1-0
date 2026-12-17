import crypto from 'crypto';
import { Router } from 'express';
import { persistence } from '../../persistence';
import { crossModuleEventBus } from '../../services/crossModuleEventBus';
import { isValidEmail, sanitizeTrimmedString } from '../../../src/utils/fieldValidation';
import type { ModuleRuntimeContext } from '../../platform/registry/types';
import { createLandingExperienceService } from './service';

export interface LandingNavLink {
  id: string;
  label: string;
  href: string;
  external?: boolean;
}

export interface LandingSectionConfig {
  id: string;
  name: string;
  enabled: boolean;
  customization?: Record<string, unknown>;
}

export interface LandingExperienceConfig {
  id: string;
  tenantId: string;
  brandName: string;
  tagline: string;
  accentColor: string;
  secondaryColor: string;
  themeMode: 'dark' | 'light';
  announcementBar: {
    enabled: boolean;
    text: string;
    ctaLabel: string;
    ctaHref: string;
  };
  seo: {
    title: string;
    description: string;
    keywords: string[];
    canonicalUrl: string;
  };
  navigationLinks: LandingNavLink[];
  footerLinks: LandingNavLink[];
  heroOverrides: {
    kicker: string;
    headline: string;
    subheadline: string;
    primaryCtaLabel: string;
    secondaryCtaLabel: string;
  };
  sections: LandingSectionConfig[];
  designSystemOverrides?: Record<string, unknown>;
  customCssTokens?: Record<string, string>;
  versionNumber: number;
  publishedVersionId?: string;
  updatedBy: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface LandingSnapshotVersion {
  id: string;
  tenantId: string;
  versionNumber: number;
  label: string;
  notes: string;
  snapshot: LandingExperienceConfig;
  publishedBy: string;
  publishedAt: string;
  [key: string]: unknown;
}

export function buildDefaultLandingConfig(tenantId: string): LandingExperienceConfig {
  return {
    id: `landing-cfg-${tenantId}`,
    tenantId,
    brandName: 'Succezo Business OS',
    tagline: 'Modular Enterprise Operating System for Every Industry',
    accentColor: '#FF6B1A',
    secondaryColor: '#0D9488',
    themeMode: 'dark',
    announcementBar: {
      enabled: false,
      text: 'All 32 Enterprise Modules + Online Storefront & Live Booking Ready',
      ctaLabel: 'Book Demo',
      ctaHref: '#booking',
    },
    seo: {
      title: 'Succezo Business OS — Unified Enterprise Platform',
      description:
        'Modular microservices platform combining landing page builder, ecommerce storefront, online booking, and 32 enterprise business modules.',
      keywords: ['business os', 'ecommerce', 'booking', 'erp', 'crm', 'microservices'],
      canonicalUrl: '',
    },
    navigationLinks: [
      { id: 'nav-capabilities', label: 'Capabilities', href: '#capabilities' },
      { id: 'nav-storefront', label: 'Storefront', href: '#storefront' },
      { id: 'nav-booking', label: 'Book Now', href: '#booking' },
      { id: 'nav-pricing', label: 'Pricing', href: '#pricing' },
      { id: 'nav-contact', label: 'Contact', href: '#contact' },
    ],
    footerLinks: [
      { id: 'ftr-privacy', label: 'Privacy Policy', href: '#contact' },
      { id: 'ftr-terms', label: 'Terms of Service', href: '#contact' },
      { id: 'ftr-booking', label: 'Schedule Consultation', href: '#booking' },
    ],
    heroOverrides: {
      kicker: '',
      headline: '',
      subheadline: '',
      primaryCtaLabel: 'Start Consultation',
      secondaryCtaLabel: 'Explore Catalog',
    },
    sections: [
      { id: 'hero', name: 'Hero & Value Proposition', enabled: true },
      { id: 'capabilities', name: 'Capabilities Bento Grid', enabled: true },
      { id: 'comparison_slider', name: 'Before/After Case Study Slider', enabled: true },
      { id: 'storefront', name: 'Catalog & Digital Storefront', enabled: true },
      { id: 'booking', name: 'Online Booking & Slot Scheduler', enabled: true },
      { id: 'parallax_banner', name: 'Parallax Monograph Scroll Banner', enabled: true },
      { id: 'journal', name: 'Editorial Journal & Archive', enabled: true },
      { id: 'proof', name: 'Case Studies & Quantified Impact', enabled: true },
      { id: 'countdown_timer', name: 'Limited Cohort / Release Timer', enabled: true },
      { id: 'pricing', name: 'Deployment & Pricing Tiers', enabled: true },
      { id: 'testimonials', name: 'Verifiable Endorsements', enabled: true },
      { id: 'contact', name: 'Confidential Inquiry Form', enabled: true },
    ],
    designSystemOverrides: {},
    customCssTokens: {},
    versionNumber: 1,
    updatedBy: 'system-default',
    updatedAt: new Date().toISOString(),
  };
}

function getTenantLandingConfig(ctx: ModuleRuntimeContext, tenantId: string): LandingExperienceConfig {
  const existing = ctx.repository.get<LandingExperienceConfig>(
    'landingConfigs',
    tenantId,
    `landing-cfg-${tenantId}`
  );
  const defaults = buildDefaultLandingConfig(tenantId);
  if (!existing) return defaults;
  return {
    ...defaults,
    ...existing,
    announcementBar: { ...defaults.announcementBar, ...(existing.announcementBar || {}) },
    seo: { ...defaults.seo, ...(existing.seo || {}) },
    heroOverrides: { ...defaults.heroOverrides, ...(existing.heroOverrides || {}) },
    sections:
      Array.isArray(existing.sections) && existing.sections.length > 0
        ? existing.sections
        : defaults.sections,
  };
}

export function createLandingExperienceController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createLandingExperienceService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });

  router.get('/landing/config', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const config = getTenantLandingConfig(ctx, tenantId);
    return res.json({ ok: true, tenantId, config });
  });

  router.put('/landing/config', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actor = req.auth?.email || req.auth?.uid || 'operator';
    const current = getTenantLandingConfig(ctx, tenantId);
    const body = req.body || {};

    const nextSections: LandingSectionConfig[] = Array.isArray(body.sections)
      ? body.sections
          .filter((s: any) => s && typeof s.id === 'string')
          .slice(0, 30)
          .map((s: any) => ({
            id: sanitizeTrimmedString(s.id, 60),
            name: sanitizeTrimmedString(s.name || s.id, 100),
            enabled: Boolean(s.enabled),
            customization:
              s.customization && typeof s.customization === 'object' ? s.customization : undefined,
          }))
      : current.sections;

    const nextNavLinks: LandingNavLink[] = Array.isArray(body.navigationLinks)
      ? body.navigationLinks
          .filter((l: any) => l && typeof l.label === 'string' && typeof l.href === 'string')
          .slice(0, 10)
          .map((l: any, idx: number) => ({
            id: sanitizeTrimmedString(l.id || `nav-${idx}`, 48),
            label: sanitizeTrimmedString(l.label, 48),
            href: sanitizeTrimmedString(l.href, 240),
            external: Boolean(l.external),
          }))
      : current.navigationLinks;

    const nextFooterLinks: LandingNavLink[] = Array.isArray(body.footerLinks)
      ? body.footerLinks
          .filter((l: any) => l && typeof l.label === 'string' && typeof l.href === 'string')
          .slice(0, 15)
          .map((l: any, idx: number) => ({
            id: sanitizeTrimmedString(l.id || `ftr-${idx}`, 48),
            label: sanitizeTrimmedString(l.label, 48),
            href: sanitizeTrimmedString(l.href, 240),
            external: Boolean(l.external),
          }))
      : current.footerLinks;

    const saved: LandingExperienceConfig = {
      ...current,
      brandName:
        typeof body.brandName === 'string' && body.brandName.trim()
          ? sanitizeTrimmedString(body.brandName, 100)
          : current.brandName,
      tagline:
        typeof body.tagline === 'string'
          ? sanitizeTrimmedString(body.tagline, 220)
          : current.tagline,
      accentColor:
        typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor.trim())
          ? body.accentColor.trim()
          : current.accentColor,
      secondaryColor:
        typeof body.secondaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.secondaryColor.trim())
          ? body.secondaryColor.trim()
          : current.secondaryColor,
      themeMode:
        body.themeMode === 'light' || body.themeMode === 'dark'
          ? body.themeMode
          : current.themeMode,
      announcementBar: {
        enabled:
          typeof body.announcementBar?.enabled === 'boolean'
            ? body.announcementBar.enabled
            : current.announcementBar.enabled,
        text:
          typeof body.announcementBar?.text === 'string'
            ? sanitizeTrimmedString(body.announcementBar.text, 180)
            : current.announcementBar.text,
        ctaLabel:
          typeof body.announcementBar?.ctaLabel === 'string'
            ? sanitizeTrimmedString(body.announcementBar.ctaLabel, 40)
            : current.announcementBar.ctaLabel,
        ctaHref:
          typeof body.announcementBar?.ctaHref === 'string'
            ? sanitizeTrimmedString(body.announcementBar.ctaHref, 240)
            : current.announcementBar.ctaHref,
      },
      seo: {
        title:
          typeof body.seo?.title === 'string'
            ? sanitizeTrimmedString(body.seo.title, 140)
            : current.seo.title,
        description:
          typeof body.seo?.description === 'string'
            ? sanitizeTrimmedString(body.seo.description, 320)
            : current.seo.description,
        keywords: Array.isArray(body.seo?.keywords)
          ? body.seo.keywords.map((k: unknown) => sanitizeTrimmedString(String(k), 40)).filter(Boolean).slice(0, 20)
          : current.seo.keywords,
        canonicalUrl:
          typeof body.seo?.canonicalUrl === 'string'
            ? sanitizeTrimmedString(body.seo.canonicalUrl, 240)
            : current.seo.canonicalUrl,
      },
      heroOverrides: {
        kicker:
          typeof body.heroOverrides?.kicker === 'string'
            ? sanitizeTrimmedString(body.heroOverrides.kicker, 100)
            : current.heroOverrides.kicker,
        headline:
          typeof body.heroOverrides?.headline === 'string'
            ? sanitizeTrimmedString(body.heroOverrides.headline, 160)
            : current.heroOverrides.headline,
        subheadline:
          typeof body.heroOverrides?.subheadline === 'string'
            ? sanitizeTrimmedString(body.heroOverrides.subheadline, 360)
            : current.heroOverrides.subheadline,
        primaryCtaLabel:
          typeof body.heroOverrides?.primaryCtaLabel === 'string'
            ? sanitizeTrimmedString(body.heroOverrides.primaryCtaLabel, 50)
            : current.heroOverrides.primaryCtaLabel,
        secondaryCtaLabel:
          typeof body.heroOverrides?.secondaryCtaLabel === 'string'
            ? sanitizeTrimmedString(body.heroOverrides.secondaryCtaLabel, 50)
            : current.heroOverrides.secondaryCtaLabel,
      },
      navigationLinks: nextNavLinks,
      footerLinks: nextFooterLinks,
      sections: nextSections.length > 0 ? nextSections : current.sections,
      designSystemOverrides:
        body.designSystemOverrides && typeof body.designSystemOverrides === 'object'
          ? body.designSystemOverrides
          : current.designSystemOverrides,
      customCssTokens:
        body.customCssTokens && typeof body.customCssTokens === 'object'
          ? body.customCssTokens
          : current.customCssTokens,
      versionNumber: current.versionNumber + 1,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };

    ctx.repository.upsert('landingConfigs', saved as any);
    ctx.logger.info('Landing page customization updated', {
      tenantId,
      versionNumber: saved.versionNumber,
      sectionCount: saved.sections.length,
    });

    return res.json({ ok: true, config: saved });
  });

  router.post('/landing/config/reset', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actor = req.auth?.email || req.auth?.uid || 'operator';
    const fresh: LandingExperienceConfig = {
      ...buildDefaultLandingConfig(tenantId),
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    ctx.repository.upsert('landingConfigs', fresh as any);
    return res.json({ ok: true, config: fresh });
  });

  router.get('/landing/versions', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const versions = ctx.repository
      .list<LandingSnapshotVersion>('landingVersions', tenantId)
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
    return res.json({ ok: true, versions });
  });

  router.post('/landing/versions/publish', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actor = req.auth?.email || req.auth?.uid || 'operator';
    const config = getTenantLandingConfig(ctx, tenantId);
    const label = sanitizeTrimmedString(req.body?.label || `Release v${config.versionNumber}`, 80);
    const notes = sanitizeTrimmedString(req.body?.notes || 'Published from Landing Customization Studio', 240);
    const versionId = `lver-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;

    const snapshot: LandingSnapshotVersion = {
      id: versionId,
      tenantId,
      versionNumber: config.versionNumber,
      label,
      notes,
      snapshot: config,
      publishedBy: actor,
      publishedAt: new Date().toISOString(),
    };

    ctx.repository.upsert('landingVersions', snapshot as any);
    ctx.repository.upsert('landingConfigs', {
      ...config,
      publishedVersionId: versionId,
      updatedAt: new Date().toISOString(),
    } as any);

    // Prune oldest snapshots beyond configured maxSavedVersions
    const maxSaved = Math.max(5, Number(ctx.getConfig().maxSavedVersions || 25));
    const allVersions = ctx.repository
      .list<LandingSnapshotVersion>('landingVersions', tenantId)
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
    for (const stale of allVersions.slice(maxSaved)) {
      ctx.repository.delete('landingVersions', tenantId, stale.id);
    }

    return res.status(201).json({ ok: true, version: snapshot });
  });

  router.post('/landing/versions/:versionId/restore', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    const actor = req.auth?.email || req.auth?.uid || 'operator';
    const version = ctx.repository.get<LandingSnapshotVersion>(
      'landingVersions',
      tenantId,
      String(req.params.versionId || '')
    );
    if (!version) {
      return res.status(404).json({ ok: false, error: 'Landing snapshot version not found.' });
    }
    const restored: LandingExperienceConfig = {
      ...version.snapshot,
      id: `landing-cfg-${tenantId}`,
      tenantId,
      publishedVersionId: version.id,
      versionNumber: (getTenantLandingConfig(ctx, tenantId).versionNumber || 1) + 1,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
    };
    ctx.repository.upsert('landingConfigs', restored as any);
    return res.json({ ok: true, config: restored, restoredFromVersionId: version.id });
  });

  router.post('/landing/lead-capture', async (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    if (ctx.getConfig().enablePublicLeadCapture === false) {
      return res.status(403).json({ ok: false, error: 'Public lead capture is disabled for this workspace.' });
    }

    const name = sanitizeTrimmedString(req.body?.name || '', 120);
    const email = sanitizeTrimmedString(req.body?.email || '', 160);
    const phone = sanitizeTrimmedString(req.body?.phone || '', 40);
    const interest = sanitizeTrimmedString(req.body?.interest || 'Landing Inquiry', 160);
    const message = sanitizeTrimmedString(req.body?.message || '', 800);
    const utmSource = sanitizeTrimmedString(req.body?.utmSource || 'direct', 60);
    const utmCampaign = sanitizeTrimmedString(req.body?.utmCampaign || 'landing', 80);

    if (!name || !isValidEmail(email)) {
      return res.status(400).json({ ok: false, error: 'Valid name and email are required.' });
    }

    const leadId = `lead-lp-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
    const eventRes = await crossModuleEventBus.publish({
      tenantId,
      sourceModule: 'landing-cms',
      targetModule: 'crm',
      eventType: 'landing-cms.lead.captured',
      summary: `Landing lead captured: ${name} (${interest}) via ${utmSource}/${utmCampaign}`,
      payload: { leadId, name, email, phone, interest, message, utmSource, utmCampaign },
      actorUid: 'public-landing-visitor',
    });

    persistence.appendAuditLog({
      tenantId,
      actorUid: email,
      actorRole: 'public',
      actorType: 'human',
      capabilityId: 'landing.leads.capture',
      riskTier: 'tier_1_read',
      resourceType: 'LandingLead',
      resourceId: leadId,
      outcome: 'allowed',
      detail: { utmSource, utmCampaign, eventDelivered: eventRes.ok },
    });

    return res.status(201).json({
      ok: true,
      leadId,
      crmHandoffDelivered: eventRes.ok,
    });
  });

  return router;
}
