import { DEFAULT_BLOG_POSTS } from '../data/defaultBlogPosts';
import { DEFAULT_MARKETING_CONFIG } from '../data/defaultCrm';
import {
  DEFAULT_DYNAMIC_UI_STATE,
  DEFAULT_IMAGE_COMPRESSION_SETTINGS,
} from '../data/defaultDynamicUi';
import { DEFAULT_TEMPLATES } from '../data/defaultTemplates';
import {
  deleteBlogPostFromFirestore,
  saveBlogPostToFirestore,
  saveSiteConfigToFirestore,
  subscribeBlogPosts,
  subscribeSiteConfig,
} from '../firebase/firestoreService';
import { landingClient } from '../platform/experienceClients';
import type {
  BlogPost,
  BrandingConfig,
  DynamicUiElementsState,
  MarketingIntegrationConfig,
  ProductItem,
  SectionVisibility,
  SiteTemplateConfig,
  TenantBusinessProfile,
} from '../types';
import {
  decodePublicProductShareToken,
  deriveEan13FromSku,
  type PublicProductSharePayload,
} from '../utils/barcodeQrEngine';
import {
  extractSectionStylesRecord,
  hydrateSectionsWithTemplateStyles,
} from '../utils/landingBlockEngine';
import type { OfflineOutboxItem } from '../utils/offlineOutbox';
import {
  decodePublicVCardShareToken,
  type PublicVCardSharePayload,
} from '../utils/staffVCardEngine';
import type { IPersistencePort, ISiteCmsService } from './contracts';

const TEMPLATES_KEY = 'sest_custom_templates_v1';
const SECTIONS_KEY = 'sest_sections_order_v3';
const DYNAMIC_UI_KEY = 'sest_dynamic_ui_v1';
const BLOG_POSTS_KEY = 'sest_blog_posts_v1';
const MARKETING_CONFIG_KEY = 'sest_marketing_config_v1';
const AI_CHAT_ENABLED_KEY = 'sest_ai_chat_assistant_enabled';
const AUTO_SYNC_CLOUD_KEY = 'sest_auto_sync_cloud_enabled';

const DEFAULT_SECTIONS: SectionVisibility[] = [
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
];

/**
 * Site Templates, Landing CMS, Design Customization & Editorial Blog Service Container.
 */
export class SiteCmsService implements ISiteCmsService {
  readonly serviceId = 'site-cms' as const;

  constructor(private readonly persistence: IPersistencePort) {}

  getDefaultSections(): SectionVisibility[] {
    return DEFAULT_SECTIONS.map((s) => ({ ...s }));
  }

  loadInitialTemplates(): Record<string, SiteTemplateConfig> {
    const parsed = this.persistence.readLocal<Record<string, SiteTemplateConfig> | null>(
      TEMPLATES_KEY,
      null
    );
    if (!parsed) return DEFAULT_TEMPLATES;

    const merged: Record<string, SiteTemplateConfig> = { ...DEFAULT_TEMPLATES, ...parsed };
    for (const key of Object.keys(merged)) {
      const item = merged[key];
      const canonical = DEFAULT_TEMPLATES[key] || DEFAULT_TEMPLATES.saas;
      if (!item?.branding) continue;
      const isLegacyPreset =
        !item.branding.designSystem ||
        (item.branding.accentColor === '#3B82F6' && item.branding.accentName === 'Cobalt') ||
        (item.branding.accentName === 'SZ Glassed' &&
          (item.branding.accentColor === '#F97316' || item.branding.fontFamily === 'sans'));
      if (isLegacyPreset) {
        merged[key] = {
          ...item,
          branding: {
            ...item.branding,
            ...canonical.branding,
          },
        };
      }
    }
    return merged;
  }

  loadInitialSections(): SectionVisibility[] {
    const parsed = this.persistence.readLocal<SectionVisibility[] | null>(SECTIONS_KEY, null);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return this.getDefaultSections();
    }
    if (!parsed.some((s) => s.id === 'booking')) {
      const idx = parsed.findIndex((s) => s.id === 'storefront');
      const copy = [...parsed];
      copy.splice(idx >= 0 ? idx + 1 : 4, 0, {
        id: 'booking',
        name: 'Online Booking & Slot Scheduler',
        enabled: true,
      });
      return copy;
    }
    return parsed;
  }

  loadInitialDynamicUi(): DynamicUiElementsState {
    const parsed = this.persistence.readLocal<Partial<DynamicUiElementsState> | null>(
      DYNAMIC_UI_KEY,
      null
    );
    if (!parsed) return DEFAULT_DYNAMIC_UI_STATE;
    return {
      ...DEFAULT_DYNAMIC_UI_STATE,
      ...parsed,
      imageCompression: {
        ...DEFAULT_IMAGE_COMPRESSION_SETTINGS,
        ...(parsed.imageCompression || {}),
      },
    };
  }

  loadInitialBlogPosts(): BlogPost[] {
    return this.persistence.readLocal<BlogPost[]>(BLOG_POSTS_KEY, DEFAULT_BLOG_POSTS);
  }

  loadInitialMarketingConfig(): MarketingIntegrationConfig {
    const parsed = this.persistence.readLocal<Partial<MarketingIntegrationConfig> | null>(
      MARKETING_CONFIG_KEY,
      null
    );
    if (!parsed) return DEFAULT_MARKETING_CONFIG;
    return {
      ...DEFAULT_MARKETING_CONFIG,
      ...parsed,
      paymentGateways: {
        ...DEFAULT_MARKETING_CONFIG.paymentGateways,
        ...(parsed.paymentGateways || {}),
        indianGateways: {
          ...DEFAULT_MARKETING_CONFIG.paymentGateways.indianGateways,
          ...(parsed.paymentGateways?.indianGateways || {}),
        },
      },
      workspace: {
        ...DEFAULT_MARKETING_CONFIG.workspace,
        ...(parsed.workspace || {}),
      },
    };
  }

  loadInitialAiChatEnabled(): boolean {
    return this.persistence.readLocal<boolean>(AI_CHAT_ENABLED_KEY, true);
  }

  saveAiChatEnabled(enabled: boolean): void {
    this.persistence.writeLocal(AI_CHAT_ENABLED_KEY, enabled);
  }

  loadInitialAutoSyncCloudEnabled(): boolean {
    return this.persistence.readLocal<boolean>(AUTO_SYNC_CLOUD_KEY, false);
  }

  saveAutoSyncCloudEnabled(enabled: boolean): void {
    this.persistence.writeLocal(AUTO_SYNC_CLOUD_KEY, enabled);
  }

  resolveInitialUrlQuery(
    products: ProductItem[],
    templates: Record<string, SiteTemplateConfig>,
    templateId: string,
    tenantProfile: TenantBusinessProfile
  ): {
    prefilledInterest: string;
    sharedPublicVCard: PublicVCardSharePayload | null;
    sharedPublicProduct: PublicProductSharePayload | null;
  } {
    if (typeof window === 'undefined') {
      return { prefilledInterest: '', sharedPublicVCard: null, sharedPublicProduct: null };
    }

    const params = new URLSearchParams(window.location.search);
    const prefilledInterest = params.get('interest') || '';
    const sharedPublicVCard = decodePublicVCardShareToken(params.get('vcard'));

    let sharedPublicProduct = decodePublicProductShareToken(params.get('ptoken'));
    if (!sharedPublicProduct) {
      const prodParam = params.get('product');
      const skuParam = params.get('sku');
      if (prodParam || skuParam) {
        const matched = products.find(
          (p) =>
            (prodParam && p.id === prodParam) ||
            (skuParam && p.sku?.toLowerCase() === skuParam.toLowerCase())
        );
        if (matched) {
          const fallbackConfig = templates[templateId] || DEFAULT_TEMPLATES.saas;
          sharedPublicProduct = {
            v: 1,
            productId: matched.id,
            sku: matched.sku,
            ean13: deriveEan13FromSku(matched.sku),
            title: matched.title,
            subtitle: matched.subtitle,
            description: matched.description,
            price: matched.price,
            stock: matched.stock,
            category: matched.category,
            businessName: tenantProfile.businessName || fallbackConfig.branding.brandName,
            brandAccentHex: tenantProfile.accentColor || fallbackConfig.branding.accentColor,
            attributes: matched.attributes,
          };
        }
      }
    }

    return { prefilledInterest, sharedPublicVCard, sharedPublicProduct };
  }

  clearUrlSearchParams(keys: string[]): void {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    let changed = false;
    keys.forEach((k) => {
      if (url.searchParams.has(k)) {
        url.searchParams.delete(k);
        changed = true;
      }
    });
    if (changed) {
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  }

  async hydrateFromSnapshots(
    templateId: string,
    outbox: OfflineOutboxItem[]
  ): Promise<{
    templates?: Record<string, SiteTemplateConfig>;
    sections?: SectionVisibility[];
    dynamicUiState?: DynamicUiElementsState;
    blogPosts?: BlogPost[];
    marketingConfig?: MarketingIntegrationConfig;
  }> {
    const [snapTemplates, snapSections, snapDynUi, snapBlogs, snapMarketing] = await Promise.all([
      this.persistence.loadSnapshot<Record<string, SiteTemplateConfig>>('global', 'templates'),
      this.persistence.loadSnapshot<SectionVisibility[]>('global', 'sections'),
      this.persistence.loadSnapshot<DynamicUiElementsState>('global', 'dynamic_ui'),
      this.persistence.loadSnapshot<BlogPost[]>('global', 'blog_posts'),
      this.persistence.loadSnapshot<MarketingIntegrationConfig>('global', 'marketing_config'),
    ]);

    const result: {
      templates?: Record<string, SiteTemplateConfig>;
      sections?: SectionVisibility[];
      dynamicUiState?: DynamicUiElementsState;
      blogPosts?: BlogPost[];
      marketingConfig?: MarketingIntegrationConfig;
    } = {};

    if (snapTemplates?.data) {
      const mergedTemplates = { ...DEFAULT_TEMPLATES, ...snapTemplates.data };
      for (const mut of outbox) {
        if (mut.collectionPath === 'site_configs' && mut.opType === 'upsert' && mut.payload) {
          mergedTemplates[mut.docId] = mut.payload;
        }
      }
      result.templates = mergedTemplates;
    }

    if (snapSections?.data) {
      const targetTemplate = result.templates?.[templateId] || snapTemplates?.data?.[templateId];
      result.sections = targetTemplate?.sectionStyles
        ? hydrateSectionsWithTemplateStyles(snapSections.data, targetTemplate)
        : snapSections.data;
    }

    if (snapDynUi?.data) {
      result.dynamicUiState = {
        ...DEFAULT_DYNAMIC_UI_STATE,
        ...snapDynUi.data,
        imageCompression: {
          ...DEFAULT_IMAGE_COMPRESSION_SETTINGS,
          ...(snapDynUi.data.imageCompression || {}),
        },
      };
    }

    if (snapBlogs?.data) {
      result.blogPosts = await this.persistence.reconcileWithOutbox(
        'blog_posts',
        snapBlogs.data,
        outbox
      );
    }

    if (snapMarketing?.data) {
      result.marketingConfig = snapMarketing.data;
    }

    return result;
  }

  persistSiteState(
    tenantId: string,
    isIdbReady: boolean,
    state: {
      templates: Record<string, SiteTemplateConfig>;
      sections: SectionVisibility[];
      dynamicUiState: DynamicUiElementsState;
      blogPosts: BlogPost[];
      marketingConfig: MarketingIntegrationConfig;
    }
  ): void {
    this.persistence.writeLocal(TEMPLATES_KEY, state.templates);
    this.persistence.writeLocal(SECTIONS_KEY, state.sections);
    this.persistence.writeLocal(DYNAMIC_UI_KEY, state.dynamicUiState);
    this.persistence.writeLocal(BLOG_POSTS_KEY, state.blogPosts);
    this.persistence.writeLocal(MARKETING_CONFIG_KEY, state.marketingConfig);

    if (isIdbReady) {
      void this.persistence.saveSnapshot('global', 'templates', state.templates);
      void this.persistence.saveSnapshot('global', 'sections', state.sections);
      void this.persistence.saveSnapshot('global', 'dynamic_ui', state.dynamicUiState);
      void this.persistence.saveSnapshot('global', 'blog_posts', state.blogPosts);
      void this.persistence.saveSnapshot('global', 'marketing_config', state.marketingConfig);
      void tenantId;
    }
  }

  async syncSiteConfig(
    tenantId: string,
    templateId: string,
    config: SiteTemplateConfig
  ): Promise<void> {
    await this.persistence.persistWithOutbox({
      collectionPath: 'site_configs',
      docId: templateId,
      tenantId,
      payload: config,
      remoteFn: () => saveSiteConfigToFirestore(templateId, config),
    });
  }

  async publishSiteConfigWithSections(
    tenantId: string,
    templateId: string,
    config: SiteTemplateConfig,
    sections: SectionVisibility[]
  ): Promise<void> {
    const mergedSectionStyles = {
      ...(config.sectionStyles || {}),
      ...extractSectionStylesRecord(sections),
    };
    const syncedConfig: SiteTemplateConfig = {
      ...config,
      ...(Object.keys(mergedSectionStyles).length > 0
        ? { sectionStyles: mergedSectionStyles }
        : {}),
    };
    await this.syncSiteConfig(tenantId, templateId, syncedConfig);
    await this.persistence.flushOutbox();
  }

  async syncLandingBranding(
    isAdminLoggedIn: boolean,
    branding: BrandingConfig,
    themeMode: 'dark' | 'light'
  ): Promise<void> {
    if (!isAdminLoggedIn) return;
    try {
      await landingClient.saveConfig({
        brandName: branding.brandName,
        tagline: branding.tagline,
        accentColor: branding.accentColor,
        themeMode,
      });
    } catch {
      // non-blocking remote landing microservice sync
    }
  }

  async syncLandingSections(
    isAdminLoggedIn: boolean,
    sections: SectionVisibility[]
  ): Promise<void> {
    if (!isAdminLoggedIn) return;
    try {
      await landingClient.saveConfig({
        sections: sections.map((s) => ({
          id: s.id,
          name: s.name,
          enabled: s.enabled,
          customization: s.customization as Record<string, unknown> | undefined,
        })),
      });
    } catch {
      // non-blocking remote landing microservice sync
    }
  }

  addBlogPost(tenantId: string, post: BlogPost): void {
    void this.persistence.persistWithOutbox({
      collectionPath: 'blog_posts',
      docId: post.id,
      tenantId,
      payload: post,
      remoteFn: () => saveBlogPostToFirestore(post),
    });
  }

  deleteBlogPost(tenantId: string, id: string): void {
    void this.persistence.deleteWithOutbox({
      collectionPath: 'blog_posts',
      docId: id,
      tenantId,
      remoteFn: () => deleteBlogPostFromFirestore(id),
    });
  }

  subscribePublicContent(
    templateId: string,
    isCleanProduction: boolean,
    callbacks: {
      onBlogPosts: (items: BlogPost[]) => void;
      onSiteConfig: (config: SiteTemplateConfig) => void;
    }
  ): () => void {
    const unsubBlogs = subscribeBlogPosts(
      (items) => {
        this.persistence.listOutbox().then((outbox) => {
          const hasOutboxBlogs = outbox.some((o) => o.collectionPath === 'blog_posts');
          if (items.length > 0 || hasOutboxBlogs || isCleanProduction) {
            void this.persistence
              .reconcileWithOutbox('blog_posts', items, outbox)
              .then(callbacks.onBlogPosts);
          }
        });
      },
      (err) => console.warn('Blog posts sync note:', err.message)
    );

    const unsubConfig = subscribeSiteConfig(templateId, (remoteConfig) => {
      if (!remoteConfig) return;
      this.persistence.listOutbox().then((outbox) => {
        const hasPendingConfig = outbox.some(
          (o) => o.collectionPath === 'site_configs' && o.docId === templateId
        );
        if (!hasPendingConfig) {
          callbacks.onSiteConfig(remoteConfig);
        }
      });
    });

    return () => {
      unsubBlogs();
      unsubConfig();
    };
  }
}
