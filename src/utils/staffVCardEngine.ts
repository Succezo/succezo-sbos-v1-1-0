import type {
  CustomerProfile360,
  EmployeeProfile,
  SalesPipelineStage,
  TenantBusinessProfile,
} from '../types';
import { getDefaultSectorCustomFieldsMap } from './sectorModuleCustomization';

export type VCardTemplateId =
  | 'executive_classic'
  | 'corporate_monogram'
  | 'modern_wallet'
  | 'minimal_letterpress';

export type VCardColorSchemeId =
  | 'brand_standard'
  | 'obsidian_gold'
  | 'midnight_navy'
  | 'ivory_charcoal'
  | 'forest_slate'
  | 'royal_indigo';

export interface VCardTemplatePreset {
  id: VCardTemplateId;
  name: string;
  orientation: 'landscape' | 'portrait';
  description: string;
}

export interface VCardColorSchemePreset {
  id: VCardColorSchemeId;
  name: string;
  description: string;
  bgHex: string;
  surfaceHex: string;
  textHex: string;
  mutedHex: string;
  accentHex: string;
  borderHex: string;
  qrDarkHex: string;
  isDarkSurface: boolean;
}

export type VCardLayoutDensity = 'compact' | 'comfortable' | 'spacious';
export type VCardQrSize = 'sm' | 'md' | 'lg';
export type VCardQrCornerStyle = 'square' | 'rounded' | 'dots';

export interface BusinessVCardStandardConfig {
  id: string;
  tenantId: string;
  templateId: VCardTemplateId;
  colorSchemeId: VCardColorSchemeId;
  customAccentHex?: string;
  layoutDensity: VCardLayoutDensity;
  qrSize: VCardQrSize;
  companyTagline: string;
  showEmployeeCode: boolean;
  showBranchAddress: boolean;
  showWebsite: boolean;
  showSocialLinks: boolean;
  showProfileBadges: boolean;
  qrLogoDataUrl?: string;
  qrCornerStyle: VCardQrCornerStyle;
  lockStandardAcrossStaff: boolean;
  updatedAt: string;
}

export interface VCardNamedTemplatePreset {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  config: Pick<
    BusinessVCardStandardConfig,
    | 'templateId'
    | 'colorSchemeId'
    | 'customAccentHex'
    | 'layoutDensity'
    | 'qrSize'
    | 'companyTagline'
    | 'showEmployeeCode'
    | 'showBranchAddress'
    | 'showWebsite'
    | 'showSocialLinks'
    | 'showProfileBadges'
    | 'qrLogoDataUrl'
    | 'qrCornerStyle'
  >;
  updatedAt: string;
}

export interface StaffVCardProfile {
  id: string;
  tenantId: string;
  employeeId?: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  department: string;
  email: string;
  phone: string;
  whatsappNumber?: string;
  branchCity?: string;
  officeAddress?: string;
  websiteUrl?: string;
  linkedinUrl?: string;
  isActive: boolean;
  shareSlug: string;
  updatedAt: string;
}

export interface PublicVCardSharePayload {
  v: 1;
  id: string;
  fullName: string;
  designation: string;
  department: string;
  employeeCode: string;
  email: string;
  phone: string;
  whatsappNumber?: string;
  branchCity?: string;
  officeAddress?: string;
  websiteUrl?: string;
  linkedinUrl?: string;
  businessName: string;
  businessTagline: string;
  brandAccentHex: string;
  templateId: VCardTemplateId;
  colorSchemeId: VCardColorSchemeId;
  customAccentHex?: string;
  layoutDensity?: VCardLayoutDensity;
  qrSize?: VCardQrSize;
  showEmployeeCode: boolean;
  showBranchAddress: boolean;
  showWebsite: boolean;
  showSocialLinks?: boolean;
  showProfileBadges?: boolean;
  qrCornerStyle?: VCardQrCornerStyle;
}

export const VCARD_TEMPLATE_PRESETS: VCardTemplatePreset[] = [
  {
    id: 'executive_classic',
    name: 'Executive Classic',
    orientation: 'landscape',
    description: 'Clean corporate letterhead alignment with top accent bar and right QR contact seal.',
  },
  {
    id: 'corporate_monogram',
    name: 'Corporate Emblem Split',
    orientation: 'landscape',
    description: 'Structured two-column monogram crest panel paired with executive directory details.',
  },
  {
    id: 'modern_wallet',
    name: 'Mobile Pass Vertical',
    orientation: 'portrait',
    description: 'Portrait digital pass proportioned for smartphone screens and messaging apps.',
  },
  {
    id: 'minimal_letterpress',
    name: 'Minimal Studio Frame',
    orientation: 'landscape',
    description: 'Generous whitespace, crisp hairline border, and refined editorial type hierarchy.',
  },
];

export const VCARD_COLOR_SCHEMES: VCardColorSchemePreset[] = [
  {
    id: 'brand_standard',
    name: 'Company Brand Standard',
    description: 'Crisp white corporate card paired cleanly with your organization brand accent.',
    bgHex: '#ffffff',
    surfaceHex: '#f8fafc',
    textHex: '#0f172a',
    mutedHex: '#475569',
    accentHex: '#d97706',
    borderHex: '#cbd5e1',
    qrDarkHex: '#0f172a',
    isDarkSurface: false,
  },
  {
    id: 'obsidian_gold',
    name: 'Obsidian & Sovereign Gold',
    description: 'High-contrast deep matte black canvas paired with subtle sovereign gold accents.',
    bgHex: '#0a0a0a',
    surfaceHex: '#171717',
    textHex: '#f5f5f5',
    mutedHex: '#a3a3a3',
    accentHex: '#d97706',
    borderHex: '#262626',
    qrDarkHex: '#171717',
    isDarkSurface: true,
  },
  {
    id: 'midnight_navy',
    name: 'Midnight Navy & Silver',
    description: 'Institutional navy backdrop with crisp white typography and sky-silver highlights.',
    bgHex: '#0f172a',
    surfaceHex: '#1e293b',
    textHex: '#f8fafc',
    mutedHex: '#94a3b8',
    accentHex: '#38bdf8',
    borderHex: '#334155',
    qrDarkHex: '#0f172a',
    isDarkSurface: true,
  },
  {
    id: 'ivory_charcoal',
    name: 'Ivory Cotton & Charcoal',
    description: 'Warm archival ivory finish engineered for clean contrast and print parity.',
    bgHex: '#fafaf9',
    surfaceHex: '#f5f5f4',
    textHex: '#171717',
    mutedHex: '#57534e',
    accentHex: '#292524',
    borderHex: '#d6d3d1',
    qrDarkHex: '#171717',
    isDarkSurface: false,
  },
  {
    id: 'forest_slate',
    name: 'Forest Emerald & Chalk',
    description: 'Deep botanical emerald card stock with balanced chalk typography.',
    bgHex: '#064e3b',
    surfaceHex: '#065f46',
    textHex: '#ecfdf5',
    mutedHex: '#a7f3d0',
    accentHex: '#34d399',
    borderHex: '#047857',
    qrDarkHex: '#064e3b',
    isDarkSurface: true,
  },
  {
    id: 'royal_indigo',
    name: 'Royal Indigo & Pearl',
    description: 'Deep indigo surface accented with pearl ink for consulting & technology firms.',
    bgHex: '#1e1b4b',
    surfaceHex: '#312e81',
    textHex: '#eef2ff',
    mutedHex: '#c7d2fe',
    accentHex: '#818cf8',
    borderHex: '#3730a3',
    qrDarkHex: '#1e1b4b',
    isDarkSurface: true,
  },
];

const VALID_TEMPLATE_IDS = new Set<VCardTemplateId>(
  VCARD_TEMPLATE_PRESETS.map((t) => t.id)
);

const VALID_COLOR_SCHEME_IDS = new Set<VCardColorSchemeId>(
  VCARD_COLOR_SCHEMES.map((s) => s.id)
);

export function sanitizeHexColor(candidate?: string, fallback: string = '#d97706'): string {
  const val = String(candidate || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(val)) return val;
  return fallback;
}

const VALID_DENSITIES = new Set<VCardLayoutDensity>(['compact', 'comfortable', 'spacious']);
const VALID_QR_SIZES = new Set<VCardQrSize>(['sm', 'md', 'lg']);
const VALID_QR_CORNERS = new Set<VCardQrCornerStyle>(['square', 'rounded', 'dots']);

export function resolveVCardColorPalette(
  schemeId: VCardColorSchemeId,
  brandAccentHex?: string,
  customAccentOverrideHex?: string
): VCardColorSchemePreset {
  const found =
    VCARD_COLOR_SCHEMES.find((s) => s.id === schemeId) || VCARD_COLOR_SCHEMES[0];
  const hasOverride =
    typeof customAccentOverrideHex === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(customAccentOverrideHex.trim());
  if (hasOverride) {
    return {
      ...found,
      accentHex: customAccentOverrideHex!.trim(),
    };
  }
  if (found.id === 'brand_standard') {
    const cleanAccent = sanitizeHexColor(brandAccentHex, '#d97706');
    return {
      ...found,
      accentHex: cleanAccent,
    };
  }
  return found;
}

export function buildDefaultBusinessVCardStandard(
  tenantId: string = 'default-workspace',
  companyTagline: string = 'Official Staff Business Card'
): BusinessVCardStandardConfig {
  return {
    id: 'default-vcard-standard',
    tenantId,
    templateId: 'executive_classic',
    colorSchemeId: 'brand_standard',
    customAccentHex: '',
    layoutDensity: 'comfortable',
    qrSize: 'md',
    companyTagline,
    showEmployeeCode: true,
    showBranchAddress: true,
    showWebsite: true,
    showSocialLinks: true,
    showProfileBadges: true,
    qrLogoDataUrl: '',
    qrCornerStyle: 'rounded',
    lockStandardAcrossStaff: true,
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeBusinessVCardStandardConfig(
  input: Partial<BusinessVCardStandardConfig> | null | undefined,
  tenantId: string = 'default-workspace'
): BusinessVCardStandardConfig {
  const defaults = buildDefaultBusinessVCardStandard(tenantId);
  if (!input || typeof input !== 'object') return defaults;

  const templateId = VALID_TEMPLATE_IDS.has(input.templateId as VCardTemplateId)
    ? (input.templateId as VCardTemplateId)
    : defaults.templateId;

  const colorSchemeId = VALID_COLOR_SCHEME_IDS.has(input.colorSchemeId as VCardColorSchemeId)
    ? (input.colorSchemeId as VCardColorSchemeId)
    : defaults.colorSchemeId;

  const customAccentHex =
    typeof input.customAccentHex === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(input.customAccentHex.trim())
      ? input.customAccentHex.trim()
      : '';

  const layoutDensity = VALID_DENSITIES.has(input.layoutDensity as VCardLayoutDensity)
    ? (input.layoutDensity as VCardLayoutDensity)
    : defaults.layoutDensity;

  const qrSize = VALID_QR_SIZES.has(input.qrSize as VCardQrSize)
    ? (input.qrSize as VCardQrSize)
    : defaults.qrSize;

  const qrCornerStyle = VALID_QR_CORNERS.has(input.qrCornerStyle as VCardQrCornerStyle)
    ? (input.qrCornerStyle as VCardQrCornerStyle)
    : defaults.qrCornerStyle;

  return {
    id: 'default-vcard-standard',
    tenantId,
    templateId,
    colorSchemeId,
    customAccentHex,
    layoutDensity,
    qrSize,
    companyTagline:
      typeof input.companyTagline === 'string' && input.companyTagline.trim().length > 0
        ? input.companyTagline.trim().slice(0, 80)
        : defaults.companyTagline,
    showEmployeeCode:
      typeof input.showEmployeeCode === 'boolean'
        ? input.showEmployeeCode
        : defaults.showEmployeeCode,
    showBranchAddress:
      typeof input.showBranchAddress === 'boolean'
        ? input.showBranchAddress
        : defaults.showBranchAddress,
    showWebsite:
      typeof input.showWebsite === 'boolean' ? input.showWebsite : defaults.showWebsite,
    showSocialLinks:
      typeof input.showSocialLinks === 'boolean'
        ? input.showSocialLinks
        : defaults.showSocialLinks,
    showProfileBadges:
      typeof input.showProfileBadges === 'boolean'
        ? input.showProfileBadges
        : defaults.showProfileBadges,
    qrLogoDataUrl: typeof input.qrLogoDataUrl === 'string' ? input.qrLogoDataUrl : '',
    qrCornerStyle,
    lockStandardAcrossStaff:
      typeof input.lockStandardAcrossStaff === 'boolean'
        ? input.lockStandardAcrossStaff
        : defaults.lockStandardAcrossStaff,
    updatedAt: new Date().toISOString(),
  };
}

export function buildDefaultNamedVCardPresets(
  tenantId: string = 'default-workspace'
): VCardNamedTemplatePreset[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'preset-exec-compact',
      tenantId,
      name: 'Executive Field Compact',
      description: 'Dense obsidian card optimized for rapid tradeshow QR scans.',
      config: {
        templateId: 'executive_classic',
        colorSchemeId: 'obsidian_gold',
        customAccentHex: '#d97706',
        layoutDensity: 'compact',
        qrSize: 'lg',
        companyTagline: 'Verified Enterprise Director',
        showEmployeeCode: true,
        showBranchAddress: false,
        showWebsite: true,
        showSocialLinks: true,
        showProfileBadges: true,
        qrCornerStyle: 'rounded',
      },
      updatedAt: now,
    },
    {
      id: 'preset-atelier-editorial',
      tenantId,
      name: 'Minimal Ivory Presentation',
      description: 'Generous whitespace letterpress edition for private client meetings.',
      config: {
        templateId: 'minimal_letterpress',
        colorSchemeId: 'ivory_charcoal',
        customAccentHex: '#0f172a',
        layoutDensity: 'spacious',
        qrSize: 'md',
        companyTagline: 'Private Client Concierge',
        showEmployeeCode: false,
        showBranchAddress: true,
        showWebsite: true,
        showSocialLinks: true,
        showProfileBadges: true,
        qrCornerStyle: 'square',
      },
      updatedAt: now,
    },
    {
      id: 'preset-corporate-emblem',
      tenantId,
      name: 'Corporate Emblem Navy',
      description: 'Two-column crest card styled for enterprise advisory outreach.',
      config: {
        templateId: 'corporate_monogram',
        colorSchemeId: 'midnight_navy',
        customAccentHex: '#38bdf8',
        layoutDensity: 'comfortable',
        qrSize: 'md',
        companyTagline: 'Institutional Advisory Desk',
        showEmployeeCode: true,
        showBranchAddress: true,
        showWebsite: true,
        showSocialLinks: true,
        showProfileBadges: true,
        qrCornerStyle: 'rounded',
      },
      updatedAt: now,
    },
  ];
}

function getNamedPresetsStorageKey(tenantId: string): string {
  return `succezo_vcard_named_presets_v1_${tenantId || 'default-workspace'}`;
}

function getWorkspaceStandardStorageKey(tenantId: string): string {
  return `succezo_vcard_standard_${tenantId || 'default-workspace'}`;
}

export function loadWorkspaceVCardStandard(tenantId: string): BusinessVCardStandardConfig {
  if (typeof localStorage === 'undefined') return buildDefaultBusinessVCardStandard(tenantId);
  try {
    const raw = localStorage.getItem(getWorkspaceStandardStorageKey(tenantId));
    if (raw) return sanitizeBusinessVCardStandardConfig(JSON.parse(raw), tenantId);
  } catch {
    // Ignore storage error
  }
  return buildDefaultBusinessVCardStandard(tenantId);
}

export function saveWorkspaceVCardStandard(
  tenantId: string,
  config: BusinessVCardStandardConfig
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getWorkspaceStandardStorageKey(tenantId), JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}

export function loadVCardNamedPresets(tenantId: string): VCardNamedTemplatePreset[] {
  if (typeof localStorage === 'undefined') return buildDefaultNamedVCardPresets(tenantId);
  try {
    const raw = localStorage.getItem(getNamedPresetsStorageKey(tenantId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as VCardNamedTemplatePreset[];
    }
  } catch {
    // Ignore storage read failure
  }
  const defaults = buildDefaultNamedVCardPresets(tenantId);
  saveVCardNamedPresets(tenantId, defaults);
  return defaults;
}

export function saveVCardNamedPresets(
  tenantId: string,
  presets: VCardNamedTemplatePreset[]
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getNamedPresetsStorageKey(tenantId), JSON.stringify(presets));
  } catch {
    // Ignore
  }
}

export function buildStaffInitials(fullName: string): string {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function buildStaffShareSlug(fullName: string, employeeCode: string): string {
  const slugName = String(fullName || 'staff')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const slugCode = String(employeeCode || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  return [slugName, slugCode].filter(Boolean).join('-') || 'staff-card';
}

export function escapeVCardField(value?: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function buildRfcVCardPayload(params: {
  card: Pick<
    StaffVCardProfile,
    | 'fullName'
    | 'designation'
    | 'department'
    | 'employeeCode'
    | 'email'
    | 'phone'
    | 'branchCity'
    | 'officeAddress'
    | 'websiteUrl'
    | 'linkedinUrl'
  >;
  businessName: string;
  standard?: Pick<
    BusinessVCardStandardConfig,
    'showEmployeeCode' | 'showBranchAddress' | 'showWebsite' | 'companyTagline'
  >;
}): string {
  const { card, businessName } = params;
  const std = params.standard || {
    showEmployeeCode: true,
    showBranchAddress: true,
    showWebsite: true,
    companyTagline: '',
  };

  const parts = String(card.fullName || '').trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] || '';
  const lastName = parts.length > 1 ? parts.slice(1).join(' ') : '';
  const cleanPhone = String(card.phone || '').replace(/[^\d+]/g, '');

  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCardField(card.fullName)}`,
    `N:${escapeVCardField(lastName)};${escapeVCardField(firstName)};;;`,
    `ORG:${escapeVCardField(businessName)}${card.department ? `;${escapeVCardField(card.department)}` : ''}`,
    `TITLE:${escapeVCardField(card.designation)}`,
  ];

  if (cleanPhone) {
    lines.push(`TEL;TYPE=WORK,VOICE:${cleanPhone}`);
  }
  if (card.email) {
    lines.push(`EMAIL;TYPE=WORK,INTERNET:${card.email.trim()}`);
  }
  if (std.showBranchAddress && (card.officeAddress || card.branchCity)) {
    const street = card.officeAddress || '';
    const city = card.branchCity || '';
    lines.push(`ADR;TYPE=WORK:;;${escapeVCardField(street)};${escapeVCardField(city)};;;India`);
  }
  if (std.showWebsite && card.websiteUrl) {
    lines.push(`URL:${card.websiteUrl.trim()}`);
  }

  const noteBits: string[] = [];
  if (std.showEmployeeCode && card.employeeCode) {
    noteBits.push(`Staff ID: ${card.employeeCode}`);
  }
  if (card.linkedinUrl) {
    noteBits.push(`LinkedIn: ${card.linkedinUrl.trim()}`);
  }
  if (std.companyTagline) {
    noteBits.push(std.companyTagline);
  }
  if (noteBits.length > 0) {
    lines.push(`NOTE:${escapeVCardField(noteBits.join(' | '))}`);
  }

  lines.push(`REV:${new Date().toISOString()}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

function encodeBase64Utf8(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf-8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
  }
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Utf8(token: string): string {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf-8');
  }
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodePublicVCardShareToken(payload: PublicVCardSharePayload): string {
  return encodeBase64Utf8(JSON.stringify(payload));
}

export function decodePublicVCardShareToken(token?: string | null): PublicVCardSharePayload | null {
  if (!token || typeof token !== 'string' || token.trim().length === 0) return null;
  try {
    const raw = JSON.parse(decodeBase64Utf8(token.trim())) as Partial<PublicVCardSharePayload>;
    if (!raw || typeof raw.fullName !== 'string' || !raw.fullName.trim()) return null;
    const templateId = VALID_TEMPLATE_IDS.has(raw.templateId as VCardTemplateId)
      ? (raw.templateId as VCardTemplateId)
      : 'executive_classic';
    const colorSchemeId = VALID_COLOR_SCHEME_IDS.has(raw.colorSchemeId as VCardColorSchemeId)
      ? (raw.colorSchemeId as VCardColorSchemeId)
      : 'brand_standard';

    return {
      v: 1,
      id: String(raw.id || 'shared-vcard'),
      fullName: raw.fullName.trim(),
      designation: String(raw.designation || 'Team Member'),
      department: String(raw.department || ''),
      employeeCode: String(raw.employeeCode || ''),
      email: String(raw.email || ''),
      phone: String(raw.phone || ''),
      whatsappNumber: raw.whatsappNumber ? String(raw.whatsappNumber) : undefined,
      branchCity: raw.branchCity ? String(raw.branchCity) : undefined,
      officeAddress: raw.officeAddress ? String(raw.officeAddress) : undefined,
      websiteUrl: raw.websiteUrl ? String(raw.websiteUrl) : undefined,
      linkedinUrl: raw.linkedinUrl ? String(raw.linkedinUrl) : undefined,
      businessName: String(raw.businessName || 'Succezo Business'),
      businessTagline: String(raw.businessTagline || 'Official Staff Business Card'),
      brandAccentHex: sanitizeHexColor(raw.brandAccentHex, '#d97706'),
      templateId,
      colorSchemeId,
      customAccentHex:
        typeof raw.customAccentHex === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(raw.customAccentHex.trim())
          ? raw.customAccentHex.trim()
          : undefined,
      layoutDensity: VALID_DENSITIES.has(raw.layoutDensity as VCardLayoutDensity)
        ? (raw.layoutDensity as VCardLayoutDensity)
        : 'comfortable',
      qrSize: VALID_QR_SIZES.has(raw.qrSize as VCardQrSize) ? (raw.qrSize as VCardQrSize) : 'md',
      showEmployeeCode: raw.showEmployeeCode !== false,
      showBranchAddress: raw.showBranchAddress !== false,
      showWebsite: raw.showWebsite !== false,
      showSocialLinks: raw.showSocialLinks !== false,
      showProfileBadges: raw.showProfileBadges !== false,
      qrCornerStyle: VALID_QR_CORNERS.has(raw.qrCornerStyle as VCardQrCornerStyle)
        ? (raw.qrCornerStyle as VCardQrCornerStyle)
        : 'rounded',
    };
  } catch {
    return null;
  }
}

export function buildPublicVCardPayload(params: {
  card: StaffVCardProfile;
  standard: BusinessVCardStandardConfig;
  businessName: string;
  brandAccentHex: string;
}): PublicVCardSharePayload {
  const { card, standard, businessName, brandAccentHex } = params;
  return {
    v: 1,
    id: card.id,
    fullName: card.fullName,
    designation: card.designation,
    department: card.department,
    employeeCode: card.employeeCode,
    email: card.email,
    phone: card.phone,
    whatsappNumber: card.whatsappNumber,
    branchCity: card.branchCity,
    officeAddress: card.officeAddress,
    websiteUrl: card.websiteUrl,
    linkedinUrl: card.linkedinUrl,
    businessName,
    businessTagline: standard.companyTagline || 'Official Staff Business Card',
    brandAccentHex: sanitizeHexColor(standard.customAccentHex || brandAccentHex, '#d97706'),
    templateId: standard.templateId,
    colorSchemeId: standard.colorSchemeId,
    customAccentHex: standard.customAccentHex,
    layoutDensity: standard.layoutDensity,
    qrSize: standard.qrSize,
    showEmployeeCode: standard.showEmployeeCode,
    showBranchAddress: standard.showBranchAddress,
    showWebsite: standard.showWebsite,
    showSocialLinks: standard.showSocialLinks,
    showProfileBadges: standard.showProfileBadges,
    qrCornerStyle: standard.qrCornerStyle,
  };
}

export function buildStaffVCardShareUrl(params: {
  origin: string;
  card: StaffVCardProfile;
  standard: BusinessVCardStandardConfig;
  businessName: string;
  brandAccentHex: string;
}): string {
  const cleanOrigin = String(params.origin || 'https://app.succezo.internal').replace(/\/+$/, '');
  const payload = buildPublicVCardPayload(params);
  const token = encodePublicVCardShareToken(payload);
  return `${cleanOrigin}/?vcard=${encodeURIComponent(token)}`;
}

export function buildVCardWhatsAppUrl(params: {
  card: Pick<StaffVCardProfile, 'fullName' | 'designation' | 'phone' | 'email'>;
  businessName: string;
  shareUrl: string;
}): string {
  const text = `${params.card.fullName} — ${params.card.designation} at ${params.businessName}\nPhone: ${params.card.phone}\nEmail: ${params.card.email}\nDigital vCard: ${params.shareUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildVCardEmailUrl(params: {
  card: Pick<StaffVCardProfile, 'fullName' | 'designation' | 'phone' | 'email'>;
  businessName: string;
  shareUrl: string;
}): string {
  const subject = `Digital Business Card — ${params.card.fullName} (${params.businessName})`;
  const body = `Hello,\n\nPlease find ${params.card.fullName}'s digital business card for ${params.businessName}:\n\nRole: ${params.card.designation}\nPhone: ${params.card.phone}\nEmail: ${params.card.email}\nInteractive vCard: ${params.shareUrl}\n`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function mergeEmployeesIntoStaffVCards(params: {
  employees: EmployeeProfile[];
  savedCards: StaffVCardProfile[];
  tenantProfile: Pick<
    TenantBusinessProfile,
    'tenantId' | 'addressLine' | 'city' | 'state' | 'pincode' | 'websiteUrl'
  >;
}): StaffVCardProfile[] {
  const { employees, savedCards, tenantProfile } = params;
  const fullOfficeAddress = [tenantProfile.addressLine, tenantProfile.city, tenantProfile.state, tenantProfile.pincode]
    .filter(Boolean)
    .join(', ');

  const savedByEmployeeId = new Map<string, StaffVCardProfile>();
  const savedById = new Map<string, StaffVCardProfile>();
  for (const c of savedCards) {
    if (c.employeeId) savedByEmployeeId.set(c.employeeId, c);
    savedById.set(c.id, c);
  }

  const merged: StaffVCardProfile[] = [];
  const usedIds = new Set<string>();

  for (const emp of employees) {
    if (emp.status === 'resigned') continue;
    const existing = savedByEmployeeId.get(emp.id) || savedById.get(`vcard-${emp.id}`);
    if (existing) {
      merged.push(existing);
      usedIds.add(existing.id);
    } else {
      const cardId = `vcard-${emp.id}`;
      usedIds.add(cardId);
      merged.push({
        id: cardId,
        tenantId: tenantProfile.tenantId,
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.name,
        designation: emp.designation,
        department: emp.department,
        email: emp.email,
        phone: emp.phone,
        whatsappNumber: emp.phone,
        branchCity: tenantProfile.city || emp.stateForPT || 'India',
        officeAddress: fullOfficeAddress || `${emp.stateForPT}, India`,
        websiteUrl: tenantProfile.websiteUrl || '',
        isActive: emp.status === 'active',
        shareSlug: buildStaffShareSlug(emp.name, emp.employeeCode),
        updatedAt: new Date().toISOString(),
      });
    }
  }

  for (const extra of savedCards) {
    if (!usedIds.has(extra.id)) {
      merged.push(extra);
    }
  }

  return merged;
}

// -----------------------------------------------------------------------------
// Client vCard QR Scanner Parser & Instant CRM Lead Importer
// -----------------------------------------------------------------------------

export interface ParsedClientVCardContact {
  fullName: string;
  company: string;
  designation: string;
  phone: string;
  email: string;
  address: string;
  websiteUrl: string;
  notes: string;
  sourceFormat: 'rfc_vcard' | 'share_url_token' | 'mecard';
}

function unescapeVCardValue(val: string): string {
  return String(val || '')
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function parseClientVCardQrPayload(rawText?: string | null): ParsedClientVCardContact | null {
  const input = String(rawText || '').trim();
  if (!input) return null;

  // 1. Digital Share URL carrying ?vcard=<token>
  if (/^https?:\/\//i.test(input) || input.includes('vcard=')) {
    try {
      const urlObj = new URL(input.startsWith('http') ? input : `https://local.invalid/?${input.replace(/^[?]+/, '')}`);
      const token = urlObj.searchParams.get('vcard');
      if (token) {
        const decoded = decodePublicVCardShareToken(token);
        if (decoded) {
          return {
            fullName: decoded.fullName,
            company: decoded.businessName,
            designation: decoded.designation,
            phone: decoded.phone,
            email: decoded.email,
            address: decoded.officeAddress || decoded.branchCity || '',
            websiteUrl: decoded.websiteUrl || '',
            notes: [decoded.department ? `Dept: ${decoded.department}` : '', decoded.businessTagline]
              .filter(Boolean)
              .join(' | '),
            sourceFormat: 'share_url_token',
          };
        }
      }
    } catch {
      // Fallback to pattern match below
    }
  }

  // 2. MECARD format (MECARD:N:Doe,John;ORG:Acme;TEL:+91...;EMAIL:a@b.com;; )
  if (/^MECARD:/i.test(input)) {
    const body = input.replace(/^MECARD:/i, '').replace(/;;\s*$/, '');
    const segments = body.split(';');
    const fields: Record<string, string> = {};
    for (const seg of segments) {
      const idx = seg.indexOf(':');
      if (idx > 0) {
        const key = seg.slice(0, idx).toUpperCase().trim();
        const val = seg.slice(idx + 1).trim();
        if (key && val) fields[key] = val;
      }
    }
    const rawName = (fields.N || '').split(',').reverse().map((s) => s.trim()).filter(Boolean).join(' ');
    const fullName = rawName || fields.FN || '';
    if (!fullName && !fields.EMAIL && !fields.TEL) return null;
    return {
      fullName: fullName || fields.ORG || 'Scanned Client Lead',
      company: fields.ORG || '',
      designation: fields.TITLE || '',
      phone: fields.TEL || '',
      email: fields.EMAIL || '',
      address: fields.ADR || '',
      websiteUrl: fields.URL || '',
      notes: fields.NOTE || '',
      sourceFormat: 'mecard',
    };
  }

  // 3. RFC 2426 / 6350 vCard (BEGIN:VCARD ... END:VCARD)
  if (/BEGIN:VCARD/i.test(input)) {
    // Unfold RFC 6350 folded lines
    const normalized = input.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
    const rawLines = normalized.split(/\r?\n/);

    let fullName = '';
    let structuredName = '';
    let company = '';
    let department = '';
    let designation = '';
    let phone = '';
    let email = '';
    let address = '';
    let websiteUrl = '';
    let notes = '';

    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line || /^BEGIN:VCARD$/i.test(line) || /^END:VCARD$/i.test(line)) continue;
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;

      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const propName = keyPart.split(';')[0].trim();
      const rawValue = line.slice(colonIdx + 1).trim();
      if (!rawValue) continue;

      if (propName === 'FN' && !fullName) {
        fullName = unescapeVCardValue(rawValue);
      } else if (propName === 'N' && !structuredName) {
        const parts = rawValue.split(';').map(unescapeVCardValue);
        // N:Last;First;Middle;Prefix;Suffix
        const reconstructed = [parts[3], parts[1], parts[2], parts[0], parts[4]]
          .filter(Boolean)
          .join(' ')
          .trim();
        structuredName = reconstructed;
      } else if (propName === 'ORG' && !company) {
        const orgParts = rawValue.split(';').map(unescapeVCardValue).filter(Boolean);
        company = orgParts[0] || '';
        department = orgParts[1] || '';
      } else if (propName === 'TITLE' && !designation) {
        designation = unescapeVCardValue(rawValue);
      } else if (propName === 'TEL' && !phone) {
        phone = unescapeVCardValue(rawValue);
      } else if (propName === 'EMAIL' && !email) {
        email = unescapeVCardValue(rawValue);
      } else if (propName === 'ADR' && !address) {
        const adrParts = rawValue.split(';').map(unescapeVCardValue).filter(Boolean);
        address = adrParts.join(', ');
      } else if (propName === 'URL' && !websiteUrl) {
        websiteUrl = unescapeVCardValue(rawValue);
      } else if (propName === 'NOTE' && !notes) {
        notes = unescapeVCardValue(rawValue);
      }
    }

    const resolvedName = fullName || structuredName || company;
    if (!resolvedName && !phone && !email) return null;

    return {
      fullName: resolvedName || 'Scanned Client Contact',
      company: company || '',
      designation: designation || '',
      phone: phone || '',
      email: email || '',
      address: address || '',
      websiteUrl: websiteUrl || '',
      notes: [department ? `Department: ${department}` : '', notes].filter(Boolean).join(' | '),
      sourceFormat: 'rfc_vcard',
    };
  }

  return null;
}

export function buildCustomerLeadFromScannedVCard(params: {
  parsed: ParsedClientVCardContact;
  industryPackId?: string;
  assignedStaff?: string;
  stage?: SalesPipelineStage;
  estimatedDealValue?: number;
  existingCustomers?: CustomerProfile360[];
}): {
  leadCustomer: CustomerProfile360;
  duplicateMatch: CustomerProfile360 | null;
} {
  const { parsed } = params;
  const normalizedEmail = parsed.email.trim().toLowerCase();
  const normalizedPhone = parsed.phone.replace(/[^\d]/g, '');

  const duplicateMatch =
    (params.existingCustomers || []).find((c) => {
      if (normalizedEmail && c.email.trim().toLowerCase() === normalizedEmail) return true;
      if (normalizedPhone.length >= 7 && c.phone.replace(/[^\d]/g, '').endsWith(normalizedPhone.slice(-8))) {
        return true;
      }
      return false;
    }) || null;

  const dealValue = Math.max(0, Number(params.estimatedDealValue) || 150000);
  const stage: SalesPipelineStage = params.stage || 'lead';
  const slugFallback = (parsed.fullName || 'client')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '') || 'lead';

  const now = new Date().toISOString();
  const leadCustomer: CustomerProfile360 = {
    id: `cust-vcard-${Date.now().toString(36)}`,
    name: parsed.fullName.trim() || 'Scanned Client Lead',
    email: parsed.email.trim() || `${slugFallback}@prospect.local`,
    phone: parsed.phone.trim() || '+91 98000 00000',
    company: parsed.company.trim() || 'Independent Client',
    tier: 'Prospect',
    lifetimeValue: 0,
    stage,
    dealValue,
    expectedCloseDate: new Date(Date.now() + 30 * 86_400_000).toISOString().split('T')[0],
    preferredCurrency: 'INR',
    leadScore: parsed.email && parsed.phone ? 84 : 70,
    acquisitionSource: 'Client vCard QR Scan',
    address: parsed.address.trim() || 'India',
    tags: ['vCard QR Import', parsed.designation.trim()].filter(Boolean),
    assignedStaff: params.assignedStaff || 'Sales Concierge',
    notes: [
      parsed.designation ? `Role: ${parsed.designation}` : '',
      parsed.websiteUrl ? `Website: ${parsed.websiteUrl}` : '',
      parsed.notes,
    ]
      .filter(Boolean)
      .join(' | ') || 'Imported directly from client vCard QR scan.',
    lastContact: 'Just now',
    sectorCustomFields: getDefaultSectorCustomFieldsMap(params.industryPackId),
    deals: [
      {
        id: `deal-${Date.now().toString(36)}`,
        title: `${parsed.company || parsed.fullName} — Qualified Inquiry`,
        value: dealValue,
        probability: stage === 'proposal' ? 60 : stage === 'discovery' ? 35 : 20,
        stage,
        expectedClose: new Date(Date.now() + 30 * 86_400_000).toISOString().split('T')[0],
      },
    ],
    timeline: [
      {
        id: `tl-${Date.now().toString(36)}`,
        type: 'inquiry',
        title: 'Lead Imported via Client vCard QR Scan',
        detail: `Scanned contact "${parsed.fullName}" (${parsed.company || 'Direct'}) [${parsed.sourceFormat}].`,
        timestamp: now,
        actor: params.assignedStaff || 'Workspace Staff',
      },
    ],
  };

  return { leadCustomer, duplicateMatch };
}

// -----------------------------------------------------------------------------
// vCard Analytics: QR Scan Frequency, Origin Location Tracking & Heatmap Matrix
// -----------------------------------------------------------------------------

import type { CustomerTimelineEvent } from '../types';

export type VCardScanEventSource = 'qr_scan' | 'share_link_open' | 'vcf_download' | 'qr_download';
export type VCardDayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
export type VCardTimeSlot = 'Morning' | 'Afternoon' | 'Evening';

export interface VCardScanEvent {
  id: string;
  tenantId: string;
  cardId: string;
  staffName: string;
  employeeCode: string;
  originCity: string;
  originRegion: string;
  eventSource: VCardScanEventSource;
  dayOfWeek: VCardDayOfWeek;
  timeSlot: VCardTimeSlot;
  timestamp: string;
}

export interface VCardHeatmapCell {
  x: number; // 0..6 (Mon..Sun)
  y: number; // 0..2 (Morning, Afternoon, Evening)
  day: VCardDayOfWeek;
  timeSlot: VCardTimeSlot;
  count: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  topOriginCity: string;
}

export interface VCardOriginLocationStat {
  originCity: string;
  originRegion: string;
  count: number;
  sharePct: number;
}

export interface VCardAnalyticsSummary {
  totalEvents: number;
  qrScansCount: number;
  shareOpensCount: number;
  uniqueLocationsCount: number;
  peakSlotLabel: string;
  heatmapCells: VCardHeatmapCell[];
  locationBreakdown: VCardOriginLocationStat[];
}

const HEATMAP_DAYS: VCardDayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HEATMAP_SLOTS: VCardTimeSlot[] = ['Morning', 'Afternoon', 'Evening'];

const TIMEZONE_CITY_MAP: Record<string, { city: string; region: string }> = {
  'Asia/Kolkata': { city: 'Mumbai', region: 'MH, India' },
  'Asia/Calcutta': { city: 'Kolkata', region: 'WB, India' },
  'Asia/Dubai': { city: 'Dubai', region: 'UAE' },
  'Asia/Singapore': { city: 'Singapore', region: 'SG' },
  'Europe/London': { city: 'London', region: 'UK' },
  'Europe/Zurich': { city: 'Zurich', region: 'CH' },
  'America/New_York': { city: 'New York', region: 'US-East' },
  'America/Los_Angeles': { city: 'San Francisco', region: 'US-West' },
};

export function inferVCardOriginFromEnvironment(fallbackCity?: string): {
  originCity: string;
  originRegion: string;
} {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TIMEZONE_CITY_MAP[tz]) {
      const mapped = TIMEZONE_CITY_MAP[tz];
      return { originCity: mapped.city, originRegion: mapped.region };
    }
    if (tz && tz.includes('/')) {
      const part = tz.split('/')[1]?.replace(/_/g, ' ') || 'Mumbai';
      return { originCity: fallbackCity || part, originRegion: tz.split('/')[0] || 'Global' };
    }
  } catch {
    // Ignore Intl errors in restricted runtimes
  }
  return { originCity: fallbackCity || 'Mumbai', originRegion: 'India' };
}

function resolveDayAndSlotFromIso(iso: string): { dayOfWeek: VCardDayOfWeek; timeSlot: VCardTimeSlot } {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    return { dayOfWeek: 'Tue', timeSlot: 'Afternoon' };
  }
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const dayMap: VCardDayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hr = dt.getHours();
  const timeSlot: VCardTimeSlot = hr < 12 ? 'Morning' : hr < 17 ? 'Afternoon' : 'Evening';
  return { dayOfWeek: dayMap[jsDay] || 'Mon', timeSlot };
}

function getScanEventsStorageKey(tenantId: string): string {
  return `succezo_vcard_scan_events_v1_${tenantId || 'default-workspace'}`;
}

export function buildInitialVCardScanBaseline(
  tenantId: string,
  cards: StaffVCardProfile[]
): VCardScanEvent[] {
  const activeCards = cards.length > 0 ? cards : [
    {
      id: 'vcard-default-1',
      tenantId,
      employeeCode: 'SUC-EMP-101',
      fullName: 'Aditya Vardhan Roy',
      designation: 'Principal Architect',
      department: 'Operations',
      email: 'aditya@succezo.internal',
      phone: '+91 98201 12345',
      branchCity: 'Mumbai',
      isActive: true,
      shareSlug: 'aditya-roy',
      updatedAt: new Date().toISOString(),
    },
  ];

  const seeds: Array<{
    dayOfWeek: VCardDayOfWeek;
    timeSlot: VCardTimeSlot;
    originCity: string;
    originRegion: string;
    eventSource: VCardScanEventSource;
    cardIdx: number;
    hoursAgo: number;
  }> = [
    { dayOfWeek: 'Mon', timeSlot: 'Morning', originCity: 'Mumbai', originRegion: 'MH, India', eventSource: 'qr_scan', cardIdx: 0, hoursAgo: 96 },
    { dayOfWeek: 'Mon', timeSlot: 'Afternoon', originCity: 'Bengaluru', originRegion: 'KA, India', eventSource: 'share_link_open', cardIdx: 0, hoursAgo: 90 },
    { dayOfWeek: 'Tue', timeSlot: 'Afternoon', originCity: 'Mumbai', originRegion: 'MH, India', eventSource: 'qr_scan', cardIdx: 1, hoursAgo: 72 },
    { dayOfWeek: 'Tue', timeSlot: 'Afternoon', originCity: 'Pune', originRegion: 'MH, India', eventSource: 'qr_scan', cardIdx: 0, hoursAgo: 70 },
    { dayOfWeek: 'Wed', timeSlot: 'Morning', originCity: 'Delhi NCR', originRegion: 'DL, India', eventSource: 'vcf_download', cardIdx: 1, hoursAgo: 54 },
    { dayOfWeek: 'Wed', timeSlot: 'Evening', originCity: 'Bengaluru', originRegion: 'KA, India', eventSource: 'qr_scan', cardIdx: 0, hoursAgo: 48 },
    { dayOfWeek: 'Thu', timeSlot: 'Afternoon', originCity: 'Mumbai', originRegion: 'MH, India', eventSource: 'qr_scan', cardIdx: 0, hoursAgo: 30 },
    { dayOfWeek: 'Thu', timeSlot: 'Afternoon', originCity: 'Hyderabad', originRegion: 'TS, India', eventSource: 'qr_download', cardIdx: 2, hoursAgo: 28 },
    { dayOfWeek: 'Fri', timeSlot: 'Morning', originCity: 'Bengaluru', originRegion: 'KA, India', eventSource: 'qr_scan', cardIdx: 1, hoursAgo: 18 },
    { dayOfWeek: 'Fri', timeSlot: 'Evening', originCity: 'Chennai', originRegion: 'TN, India', eventSource: 'share_link_open', cardIdx: 0, hoursAgo: 12 },
    { dayOfWeek: 'Sat', timeSlot: 'Afternoon', originCity: 'Mumbai', originRegion: 'MH, India', eventSource: 'qr_scan', cardIdx: 0, hoursAgo: 5 },
  ];

  const nowMs = Date.now();
  return seeds.map((s, idx) => {
    const card = activeCards[s.cardIdx % activeCards.length];
    return {
      id: `vscan-seed-${idx + 1}`,
      tenantId,
      cardId: card.id,
      staffName: card.fullName,
      employeeCode: card.employeeCode,
      originCity: s.originCity,
      originRegion: s.originRegion,
      eventSource: s.eventSource,
      dayOfWeek: s.dayOfWeek,
      timeSlot: s.timeSlot,
      timestamp: new Date(nowMs - s.hoursAgo * 3_600_000).toISOString(),
    };
  });
}

export function loadVCardScanEvents(
  tenantId: string,
  cards: StaffVCardProfile[] = []
): VCardScanEvent[] {
  if (typeof localStorage === 'undefined') {
    return buildInitialVCardScanBaseline(tenantId, cards);
  }
  try {
    const raw = localStorage.getItem(getScanEventsStorageKey(tenantId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as VCardScanEvent[];
    }
  } catch {
    // Ignore storage read failures
  }
  const baseline = buildInitialVCardScanBaseline(tenantId, cards);
  saveVCardScanEvents(tenantId, baseline);
  return baseline;
}

export function saveVCardScanEvents(tenantId: string, events: VCardScanEvent[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getScanEventsStorageKey(tenantId), JSON.stringify(events.slice(0, 250)));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordVCardScanEvent(params: {
  tenantId: string;
  cardId: string;
  staffName: string;
  employeeCode?: string;
  eventSource: VCardScanEventSource;
  originCity?: string;
  originRegion?: string;
  dayOfWeek?: VCardDayOfWeek;
  timeSlot?: VCardTimeSlot;
  timestamp?: string;
  existingEvents?: VCardScanEvent[];
}): { event: VCardScanEvent; updatedEvents: VCardScanEvent[] } {
  const ts = params.timestamp || new Date().toISOString();
  const inferredLoc = inferVCardOriginFromEnvironment(params.originCity);
  const resolvedPeriod = resolveDayAndSlotFromIso(ts);

  const event: VCardScanEvent = {
    id: `vscan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId: params.tenantId || 'default-workspace',
    cardId: params.cardId,
    staffName: params.staffName,
    employeeCode: params.employeeCode || 'STAFF',
    originCity: params.originCity || inferredLoc.originCity,
    originRegion: params.originRegion || inferredLoc.originRegion,
    eventSource: params.eventSource,
    dayOfWeek: params.dayOfWeek || resolvedPeriod.dayOfWeek,
    timeSlot: params.timeSlot || resolvedPeriod.timeSlot,
    timestamp: ts,
  };

  const baseList = params.existingEvents ?? loadVCardScanEvents(params.tenantId);
  const updatedEvents = [event, ...baseList].slice(0, 250);
  saveVCardScanEvents(params.tenantId, updatedEvents);

  return { event, updatedEvents };
}

export function buildVCardScanHeatmapData(
  events: VCardScanEvent[],
  filterCardId: string = 'all'
): VCardAnalyticsSummary {
  const scoped =
    filterCardId === 'all' ? events : events.filter((ev) => ev.cardId === filterCardId);

  const cityCounts = new Map<string, { city: string; region: string; count: number }>();
  const cellBuckets = new Map<string, { count: number; cityFreq: Map<string, number> }>();

  let qrScansCount = 0;
  let shareOpensCount = 0;

  for (const ev of scoped) {
    if (ev.eventSource === 'qr_scan' || ev.eventSource === 'qr_download') qrScansCount++;
    if (ev.eventSource === 'share_link_open' || ev.eventSource === 'vcf_download') shareOpensCount++;

    const cityKey = ev.originCity.trim().toLowerCase() || 'unknown';
    const existingCity = cityCounts.get(cityKey) || {
      city: ev.originCity || 'Unknown',
      region: ev.originRegion || 'Global',
      count: 0,
    };
    existingCity.count += 1;
    cityCounts.set(cityKey, existingCity);

    const bucketKey = `${ev.dayOfWeek}__${ev.timeSlot}`;
    const bucket = cellBuckets.get(bucketKey) || { count: 0, cityFreq: new Map<string, number>() };
    bucket.count += 1;
    bucket.cityFreq.set(ev.originCity, (bucket.cityFreq.get(ev.originCity) || 0) + 1);
    cellBuckets.set(bucketKey, bucket);
  }

  let maxCount = 0;
  let peakSlotLabel = 'Tue · Afternoon';
  let peakCount = -1;

  for (const day of HEATMAP_DAYS) {
    for (const slot of HEATMAP_SLOTS) {
      const count = cellBuckets.get(`${day}__${slot}`)?.count || 0;
      if (count > maxCount) maxCount = count;
      if (count > peakCount) {
        peakCount = count;
        peakSlotLabel = `${day} · ${slot}`;
      }
    }
  }

  const heatmapCells: VCardHeatmapCell[] = [];
  HEATMAP_DAYS.forEach((day, x) => {
    HEATMAP_SLOTS.forEach((timeSlot, y) => {
      const bucket = cellBuckets.get(`${day}__${timeSlot}`);
      const count = bucket?.count || 0;
      let topOriginCity = 'No scans';
      let bestCityCount = 0;
      if (bucket) {
        bucket.cityFreq.forEach((cVal, cName) => {
          if (cVal > bestCityCount) {
            bestCityCount = cVal;
            topOriginCity = cName;
          }
        });
      }

      const ratio = maxCount > 0 ? count / maxCount : 0;
      const intensity: 0 | 1 | 2 | 3 | 4 =
        count === 0 ? 0 : ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1;

      heatmapCells.push({
        x,
        y,
        day,
        timeSlot,
        count,
        intensity,
        topOriginCity,
      });
    });
  });

  const totalEvents = scoped.length;
  const locationBreakdown: VCardOriginLocationStat[] = Array.from(cityCounts.values())
    .sort((a, b) => b.count - a.count)
    .map((entry) => ({
      originCity: entry.city,
      originRegion: entry.region,
      count: entry.count,
      sharePct: totalEvents > 0 ? Math.round((entry.count / totalEvents) * 100) : 0,
    }));

  return {
    totalEvents,
    qrScansCount,
    shareOpensCount,
    uniqueLocationsCount: cityCounts.size,
    peakSlotLabel: totalEvents > 0 ? peakSlotLabel : 'Awaiting scans',
    heatmapCells,
    locationBreakdown,
  };
}

// -----------------------------------------------------------------------------
// CRM VCard Workflow Automation Rules & CustomerTimelineEvent Logging
// -----------------------------------------------------------------------------

export type VCardDeliveryChannel = 'email' | 'whatsapp' | 'email_and_whatsapp';

export interface VCardWorkflowRule {
  id: string;
  tenantId: string;
  name: string;
  triggerStage: SalesPipelineStage;
  triggerStatusLabel: string;
  deliveryChannel: VCardDeliveryChannel;
  targetStaffCardId: string; // 'assigned_curator' or specific StaffVCardProfile id
  templatePresetId?: string; // 'workspace_standard' or saved VCardNamedTemplatePreset id
  enabled: boolean;
  triggerCount: number;
  lastTriggeredAt?: string;
}

export interface VCardWorkflowExecutionRecord {
  id: string;
  ruleId: string;
  ruleName: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  triggerStatusLabel: string;
  staffName: string;
  channel: VCardDeliveryChannel;
  shareUrl: string;
  triggeredAt: string;
  timelineEvent: CustomerTimelineEvent;
}

export const CRM_STATUS_STAGE_OPTIONS: Array<{
  stage: SalesPipelineStage;
  label: string;
}> = [
  { stage: 'lead', label: 'Lead Intake' },
  { stage: 'discovery', label: 'Meeting Scheduled' },
  { stage: 'proposal', label: 'Proposal Sent' },
  { stage: 'negotiation', label: 'Negotiation Active' },
  { stage: 'won', label: 'Deal Won / Onboarded' },
];

export function buildDefaultVCardWorkflowRules(
  tenantId: string = 'default-workspace'
): VCardWorkflowRule[] {
  return [
    {
      id: 'vc-wf-meeting-scheduled',
      tenantId,
      name: 'Send digital VCard to lead on status change to Meeting Scheduled',
      triggerStage: 'discovery',
      triggerStatusLabel: 'Meeting Scheduled',
      deliveryChannel: 'email_and_whatsapp',
      targetStaffCardId: 'assigned_curator',
      enabled: true,
      triggerCount: 0,
    },
    {
      id: 'vc-wf-proposal-sent',
      tenantId,
      name: 'Attach Executive VCard when stage advances to Proposal Sent',
      triggerStage: 'proposal',
      triggerStatusLabel: 'Proposal Sent',
      deliveryChannel: 'email',
      targetStaffCardId: 'assigned_curator',
      enabled: false,
      triggerCount: 0,
    },
  ];
}

function getWorkflowRulesStorageKey(tenantId: string): string {
  return `succezo_vcard_crm_workflows_v1_${tenantId || 'default-workspace'}`;
}

function getWorkflowLogsStorageKey(tenantId: string): string {
  return `succezo_vcard_crm_workflow_logs_v1_${tenantId || 'default-workspace'}`;
}

export function loadVCardWorkflowRules(tenantId: string): VCardWorkflowRule[] {
  if (typeof localStorage === 'undefined') {
    return buildDefaultVCardWorkflowRules(tenantId);
  }
  try {
    const raw = localStorage.getItem(getWorkflowRulesStorageKey(tenantId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as VCardWorkflowRule[];
    }
  } catch {
    // Ignore storage read failure
  }
  const defaults = buildDefaultVCardWorkflowRules(tenantId);
  saveVCardWorkflowRules(tenantId, defaults);
  return defaults;
}

export function saveVCardWorkflowRules(tenantId: string, rules: VCardWorkflowRule[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getWorkflowRulesStorageKey(tenantId), JSON.stringify(rules));
  } catch {
    // Ignore
  }
}

export function loadVCardWorkflowLogs(tenantId: string): VCardWorkflowExecutionRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getWorkflowLogsStorageKey(tenantId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as VCardWorkflowExecutionRecord[];
    }
  } catch {
    // Ignore
  }
  return [];
}

export function saveVCardWorkflowLogs(
  tenantId: string,
  logs: VCardWorkflowExecutionRecord[]
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getWorkflowLogsStorageKey(tenantId), JSON.stringify(logs.slice(0, 100)));
  } catch {
    // Ignore
  }
}

export function resolveStaffCardForWorkflow(
  cards: StaffVCardProfile[],
  targetStaffCardId: string,
  assignedStaffName?: string
): StaffVCardProfile {
  if (cards.length > 0) {
    if (targetStaffCardId && targetStaffCardId !== 'assigned_curator') {
      const exact = cards.find((c) => c.id === targetStaffCardId);
      if (exact) return exact;
    }
    if (assignedStaffName) {
      const lower = assignedStaffName.toLowerCase();
      const matched = cards.find(
        (c) =>
          lower.includes(c.fullName.toLowerCase()) ||
          c.fullName.toLowerCase().includes(lower.split('(')[0].trim())
      );
      if (matched) return matched;
    }
    return cards[0];
  }

  return {
    id: 'vcard-auto-default',
    tenantId: 'default-workspace',
    employeeCode: 'EXEC-01',
    fullName: assignedStaffName?.split('(')[0]?.trim() || 'Account Executive',
    designation: 'Client Success Lead',
    department: 'Client Relations',
    email: 'concierge@succezo.internal',
    phone: '+91 98201 12345',
    branchCity: 'Mumbai',
    isActive: true,
    shareSlug: 'account-executive',
    updatedAt: new Date().toISOString(),
  };
}

export function executeVCardWorkflowsForStatusChange(params: {
  tenantId: string;
  customer: CustomerProfile360;
  newStage: SalesPipelineStage;
  explicitStatusLabel?: string;
  rules: VCardWorkflowRule[];
  staffCards: StaffVCardProfile[];
  businessName?: string;
  brandAccentHex?: string;
  origin?: string;
  standard?: Partial<BusinessVCardStandardConfig>;
}): {
  executions: VCardWorkflowExecutionRecord[];
  updatedRules: VCardWorkflowRule[];
} {
  const {
    tenantId,
    customer,
    newStage,
    explicitStatusLabel,
    rules,
    staffCards,
    businessName = 'Succezo Enterprise',
    brandAccentHex = '#d97706',
    origin = 'https://app.succezo.internal',
    standard,
  } = params;

  const matchingRules = rules.filter((r) => {
    if (!r.enabled) return false;
    if (r.triggerStage === newStage) return true;
    if (
      explicitStatusLabel &&
      r.triggerStatusLabel.trim().toLowerCase() === explicitStatusLabel.trim().toLowerCase()
    ) {
      return true;
    }
    return false;
  });

  if (matchingRules.length === 0) {
    return { executions: [], updatedRules: rules };
  }

  const resolvedStd = sanitizeBusinessVCardStandardConfig(standard || {}, tenantId);
  const loadedPresets = loadVCardNamedPresets(tenantId);
  const nowIso = new Date().toISOString();
  const executions: VCardWorkflowExecutionRecord[] = [];
  const triggeredRuleIds = new Set<string>();

  for (const rule of matchingRules) {
    const staffCard = resolveStaffCardForWorkflow(
      staffCards,
      rule.targetStaffCardId,
      customer.assignedStaff
    );
    const matchedPreset =
      rule.templatePresetId && rule.templatePresetId !== 'workspace_standard'
        ? loadedPresets.find((p) => p.id === rule.templatePresetId)
        : undefined;
    const effectiveStd = matchedPreset
      ? sanitizeBusinessVCardStandardConfig({ ...resolvedStd, ...matchedPreset.config }, tenantId)
      : resolvedStd;
    const shareUrl = buildStaffVCardShareUrl({
      origin,
      card: staffCard,
      standard: effectiveStd,
      businessName,
      brandAccentHex: effectiveStd.customAccentHex || brandAccentHex,
    });

    const channelText =
      rule.deliveryChannel === 'email_and_whatsapp'
        ? 'Email & WhatsApp'
        : rule.deliveryChannel === 'whatsapp'
        ? 'WhatsApp'
        : 'Email';

    const timelineEvent: CustomerTimelineEvent = {
      id: `evt-vcwf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      type: rule.deliveryChannel === 'whatsapp' ? 'whatsapp' : 'email',
      title: `Auto-Sent Digital VCard (${rule.triggerStatusLabel})`,
      detail: `Rule "${rule.name}" dispatched ${staffCard.fullName}'s (${staffCard.designation}) digital VCard to ${customer.name} via ${channelText}. Card link: ${shareUrl}`,
      timestamp: nowIso,
      actor: 'VCard Workflow Automation',
    };

    triggeredRuleIds.add(rule.id);
    executions.push({
      id: `vcwf-exec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      ruleId: rule.id,
      ruleName: rule.name,
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      triggerStatusLabel: rule.triggerStatusLabel,
      staffName: staffCard.fullName,
      channel: rule.deliveryChannel,
      shareUrl,
      triggeredAt: nowIso,
      timelineEvent,
    });
  }

  const updatedRules = rules.map((r) =>
    triggeredRuleIds.has(r.id)
      ? { ...r, triggerCount: (r.triggerCount || 0) + 1, lastTriggeredAt: nowIso }
      : r
  );

  return { executions, updatedRules };
}


