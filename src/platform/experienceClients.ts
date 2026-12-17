import { apiClient } from './apiClient';
import type { ModuleServiceId } from '../modules/moduleRegistry';

// ============================================================================
// 1. Landing Experience Microservice Client (/api/v1/landing/*)
// ============================================================================
export interface LandingNavLinkDto {
  id: string;
  label: string;
  href: string;
  external?: boolean;
}

export interface LandingSectionConfigDto {
  id: string;
  name: string;
  enabled: boolean;
  customization?: Record<string, unknown>;
}

export interface LandingExperienceConfigDto {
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
  navigationLinks: LandingNavLinkDto[];
  footerLinks: LandingNavLinkDto[];
  heroOverrides: {
    kicker: string;
    headline: string;
    subheadline: string;
    primaryCtaLabel: string;
    secondaryCtaLabel: string;
  };
  sections: LandingSectionConfigDto[];
  designSystemOverrides?: Record<string, unknown>;
  customCssTokens?: Record<string, string>;
  versionNumber: number;
  publishedVersionId?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface LandingSnapshotVersionDto {
  id: string;
  tenantId: string;
  versionNumber: number;
  label: string;
  notes: string;
  snapshot: LandingExperienceConfigDto;
  publishedBy: string;
  publishedAt: string;
}

export const landingClient = {
  getConfig: () =>
    apiClient.get<{ ok: boolean; tenantId: string; config: LandingExperienceConfigDto }>(
      '/landing/config'
    ),
  saveConfig: (patch: Partial<LandingExperienceConfigDto>) =>
    apiClient.put<{ ok: boolean; config: LandingExperienceConfigDto }>('/landing/config', patch),
  resetConfig: () =>
    apiClient.post<{ ok: boolean; config: LandingExperienceConfigDto }>('/landing/config/reset'),
  listVersions: () =>
    apiClient.get<{ ok: boolean; versions: LandingSnapshotVersionDto[] }>('/landing/versions'),
  publishVersion: (label?: string, notes?: string) =>
    apiClient.post<{ ok: boolean; version: LandingSnapshotVersionDto }>(
      '/landing/versions/publish',
      { label, notes }
    ),
  restoreVersion: (versionId: string) =>
    apiClient.post<{
      ok: boolean;
      config: LandingExperienceConfigDto;
      restoredFromVersionId: string;
    }>(`/landing/versions/${encodeURIComponent(versionId)}/restore`),
  captureLead: (payload: {
    name: string;
    email: string;
    phone?: string;
    interest?: string;
    message?: string;
    utmSource?: string;
    utmCampaign?: string;
  }) =>
    apiClient.post<{ ok: boolean; leadId: string; crmHandoffDelivered: boolean }>(
      '/landing/lead-capture',
      payload
    ),
};

// ============================================================================
// 2. Ecommerce Storefront Microservice Client (/api/v1/ecommerce/*)
// ============================================================================
export interface EcommerceCategoryOptionDto {
  id: string;
  label: string;
  description?: string;
  enabled: boolean;
}

export interface EcommerceModalityTabDto {
  id: 'boutique' | 'catalog' | 'private_allocation';
  label: string;
  enabled: boolean;
}

export interface EcommerceCouponRuleDto {
  code: string;
  discountPercent: number;
  minOrderINR: number;
  active: boolean;
  description: string;
}

export interface EcommerceTaxShippingZoneDto {
  id: string;
  label: string;
  taxRatePercent: number;
  shippingFeeINR: number;
  freeShippingThresholdINR: number;
}

export interface EcommerceAttributeGroupDto {
  key: string;
  label: string;
  options: string[];
}

export interface EcommerceStorefrontConfigDto {
  id: string;
  tenantId: string;
  storefrontKicker: string;
  storefrontHeadline: string;
  storefrontSubheadline: string;
  announcementBanner: {
    enabled: boolean;
    text: string;
  };
  categories: EcommerceCategoryOptionDto[];
  modalities: EcommerceModalityTabDto[];
  enabledCurrencies: Array<'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF'>;
  defaultCurrency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CHF';
  coupons: EcommerceCouponRuleDto[];
  taxShippingZones: EcommerceTaxShippingZoneDto[];
  productCustomizerGroups: EcommerceAttributeGroupDto[];
  checkout: {
    allowGuestCheckout: boolean;
    requirePhone: boolean;
    requireShippingPincode: boolean;
    enableOrderNotes: boolean;
    enableWaitlistOnOutOfStock: boolean;
    lowStockThreshold: number;
    primaryCtaLabel: string;
    allocationCtaLabel: string;
  };
  features: {
    enableWishlist: boolean;
    enableProductCustomizer: boolean;
    enableDutyEstimator: boolean;
    enableAuthenticityChecker: boolean;
    enableStorefrontBookingCta: boolean;
  };
  updatedBy: string;
  updatedAt: string;
}

export const ecommerceClient = {
  getConfig: () =>
    apiClient.get<{ ok: boolean; tenantId: string; config: EcommerceStorefrontConfigDto }>(
      '/ecommerce/config'
    ),
  saveConfig: (patch: Partial<EcommerceStorefrontConfigDto>) =>
    apiClient.put<{ ok: boolean; config: EcommerceStorefrontConfigDto }>('/ecommerce/config', patch),
  resetConfig: () =>
    apiClient.post<{ ok: boolean; config: EcommerceStorefrontConfigDto }>(
      '/ecommerce/config/reset'
    ),
  getCatalog: (params?: { category?: string; q?: string; sort?: string }) => {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.q) qs.set('q', params.q);
    if (params?.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiClient.get<{
      ok: boolean;
      tenantId: string;
      total: number;
      lowStockThreshold: number;
      items: unknown[];
    }>(`/ecommerce/catalog${suffix}`);
  },
  validateCoupon: (code: string, subtotalINR: number) =>
    apiClient.post<{
      ok: boolean;
      coupon: EcommerceCouponRuleDto;
      discountAmountINR: number;
      finalSubtotalINR: number;
    }>('/ecommerce/coupons/validate', { code, subtotalINR }),
  getWishlist: () => apiClient.get<{ ok: boolean; productIds: string[] }>('/ecommerce/wishlists'),
  toggleWishlist: (productId: string) =>
    apiClient.post<{ ok: boolean; productIds: string[] }>('/ecommerce/wishlists', { productId }),
  getSavedCart: () => apiClient.get<{ ok: boolean; items: unknown[] }>('/ecommerce/saved-carts'),
  saveCart: (items: unknown[]) =>
    apiClient.put<{ ok: boolean; items: unknown[] }>('/ecommerce/saved-carts', { items }),
};

// ============================================================================
// 3. Booking & Scheduling Microservice Client (/api/v1/booking/*)
// ============================================================================
export interface BookingBranchConfigDto {
  id: string;
  name: string;
  city: string;
  address: string;
  timezone: string;
  active: boolean;
}

export interface BookingServiceOptionDto {
  id: string;
  title: string;
  category: string;
  description: string;
  durationMinutes: number;
  feeINR: number;
  depositPercent: number;
  mode: 'virtual' | 'in_person' | 'hybrid';
  active: boolean;
}

export interface BookingResourceHostDto {
  id: string;
  name: string;
  role: string;
  branchIds: string[];
  active: boolean;
}

export interface BookingIntakeQuestionDto {
  key: string;
  label: string;
  type: 'text' | 'select' | 'checkbox';
  required: boolean;
  options?: string[];
}

export interface BookingEngineConfigDto {
  id: string;
  tenantId: string;
  widgetKicker: string;
  widgetHeadline: string;
  widgetSubheadline: string;
  primaryCtaLabel: string;
  branches: BookingBranchConfigDto[];
  services: BookingServiceOptionDto[];
  hosts: BookingResourceHostDto[];
  schedule: {
    workingDays: number[];
    openTime: string;
    closeTime: string;
    slotIntervalMinutes: number;
    bufferMinutes: number;
    minAdvanceHours: number;
    maxBookingHorizonDays: number;
    cancellationWindowHours: number;
    autoConfirm: boolean;
    enableVirtualLinks: boolean;
    defaultMeetingPlatform: 'google_meet' | 'teams';
  };
  intakeQuestions: BookingIntakeQuestionDto[];
  updatedBy: string;
  updatedAt: string;
}

export const bookingClient = {
  getConfig: () =>
    apiClient.get<{ ok: boolean; tenantId: string; config: BookingEngineConfigDto }>(
      '/booking/config'
    ),
  saveConfig: (patch: Partial<BookingEngineConfigDto>) =>
    apiClient.put<{ ok: boolean; config: BookingEngineConfigDto }>('/booking/config', patch),
  resetConfig: () =>
    apiClient.post<{ ok: boolean; config: BookingEngineConfigDto }>('/booking/config/reset'),
  getAvailability: (params: { date: string; host?: string; serviceId?: string }) => {
    const qs = new URLSearchParams({ date: params.date });
    if (params.host) qs.set('host', params.host);
    if (params.serviceId) qs.set('serviceId', params.serviceId);
    return apiClient.get<{
      ok: boolean;
      date: string;
      isClosedOrBlocked: boolean;
      durationMinutes: number;
      slots: Array<{ time: string; available: boolean; reason?: string }>;
    }>(`/booking/availability?${qs.toString()}`);
  },
  publicReserve: (payload: {
    customerName: string;
    customerEmail?: string;
    customerPhone?: string;
    branchId?: string;
    serviceId?: string;
    serviceTitle?: string;
    hostId?: string;
    assignedStaffName?: string;
    appointmentDate: string;
    appointmentTime: string;
    meetingProvider?: 'google_meet' | 'teams' | 'in_person';
    notes?: string;
    intakeAnswers?: Record<string, string | boolean>;
  }) =>
    apiClient.post<{
      ok: boolean;
      confirmationCode: string;
      appointment: Record<string, unknown>;
    }>('/booking/public/reserve', payload),
};

// ============================================================================
// 4. All 32+7 Blueprint Modules Deep Customization Client (/api/v1/services/*)
// ============================================================================
export interface CustomModuleFieldSchemaDto {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'date' | 'boolean' | 'currency';
  required: boolean;
  options?: string[];
  placeholder?: string;
}

export interface CustomWorkflowStatusSchemaDto {
  id: string;
  label: string;
  tone: 'neutral' | 'amber' | 'teal' | 'corenge' | 'crimson';
  isTerminal?: boolean;
}

export interface BlueprintModuleCustomizationDto {
  id: string;
  tenantId: string;
  moduleId: ModuleServiceId;
  displayNameOverride: string;
  descriptionOverride: string;
  recordSingularLabel: string;
  recordPluralLabel: string;
  codePrefix: string;
  defaultCurrency: string;
  workflowStatuses: CustomWorkflowStatusSchemaDto[];
  customFields: CustomModuleFieldSchemaDto[];
  governance: {
    approvalThresholdINR: number;
    slaTargetHours: number;
    autoEmitCrossModuleEvents: boolean;
    requireOwnerAssignment: boolean;
  };
  viewPreferences: {
    defaultView: 'records' | 'features' | 'approvals' | 'handoffs';
    tableDensity: 'compact' | 'comfortable';
    showKpiStrip: boolean;
    showWorkbench: boolean;
  };
  updatedBy: string;
  updatedAt: string;
}

export const moduleCustomizationClient = {
  getCustomization: (moduleId: ModuleServiceId) =>
    apiClient.get<{ ok: boolean; moduleId: ModuleServiceId; customization: BlueprintModuleCustomizationDto }>(
      `/services/${encodeURIComponent(moduleId)}/customization`
    ),
  saveCustomization: (
    moduleId: ModuleServiceId,
    patch: Partial<BlueprintModuleCustomizationDto>
  ) =>
    apiClient.put<{ ok: boolean; moduleId: ModuleServiceId; customization: BlueprintModuleCustomizationDto }>(
      `/services/${encodeURIComponent(moduleId)}/customization`,
      patch
    ),
  resetCustomization: (moduleId: ModuleServiceId) =>
    apiClient.post<{ ok: boolean; moduleId: ModuleServiceId; customization: BlueprintModuleCustomizationDto }>(
      `/services/${encodeURIComponent(moduleId)}/customization/reset`
    ),
  listAllCustomizations: () =>
    apiClient.get<{
      ok: boolean;
      totalModules: number;
      customizations: Record<ModuleServiceId, BlueprintModuleCustomizationDto>;
    }>('/services/platform/customizations'),
};
