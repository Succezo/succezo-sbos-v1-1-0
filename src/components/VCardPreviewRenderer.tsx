import React from 'react';
import {
  Download,
  Globe,
  Mail,
  MapPin,
  Phone,
  Building2,
  UserCheck,
  ShieldCheck,
  BriefcaseBusiness as Linkedin,
  MessageSquare,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import QRCode from 'qrcode';
import {
  buildRfcVCardPayload,
  buildStaffInitials,
  buildStaffShareSlug,
  BusinessVCardStandardConfig,
  resolveVCardColorPalette,
  StaffVCardProfile,
} from '../utils/staffVCardEngine';

interface VCardPreviewRendererProps {
  card: Pick<
    StaffVCardProfile,
    | 'id'
    | 'fullName'
    | 'designation'
    | 'department'
    | 'employeeCode'
    | 'email'
    | 'phone'
    | 'whatsappNumber'
    | 'branchCity'
    | 'officeAddress'
    | 'websiteUrl'
    | 'linkedinUrl'
  >;
  standard: Pick<
    BusinessVCardStandardConfig,
    | 'templateId'
    | 'colorSchemeId'
    | 'companyTagline'
    | 'showEmployeeCode'
    | 'showBranchAddress'
    | 'showWebsite'
  > &
    Partial<
      Pick<
        BusinessVCardStandardConfig,
        | 'customAccentHex'
        | 'layoutDensity'
        | 'qrSize'
        | 'showSocialLinks'
        | 'showProfileBadges'
        | 'qrLogoDataUrl'
        | 'qrCornerStyle'
      >
    >;
  businessName: string;
  brandAccentHex: string;
  qrValue: string;
  qrModeLabel: string;
  showDownloadQrButton?: boolean;
  onQrCodeDownloaded?: () => void;
}

export const VCardPreviewRenderer: React.FC<VCardPreviewRendererProps> = ({
  card,
  standard,
  businessName,
  brandAccentHex,
  qrValue,
  qrModeLabel,
  showDownloadQrButton = true,
  onQrCodeDownloaded,
}) => {
  const palette = resolveVCardColorPalette(
    standard.colorSchemeId,
    brandAccentHex,
    standard.customAccentHex
  );
  const initials = buildStaffInitials(card.fullName);
  const locationText = card.officeAddress || card.branchCity || '';

  const density = standard.layoutDensity || 'comfortable';
  const qrSizeMode = standard.qrSize || 'md';
  const showSocialLinks = standard.showSocialLinks ?? true;
  const showProfileBadges = standard.showProfileBadges ?? true;
  const qrCornerStyle = standard.qrCornerStyle || 'rounded';
  const qrLogoDataUrl = standard.qrLogoDataUrl || '';

  const padClass =
    density === 'compact'
      ? 'p-4 space-y-3'
      : density === 'spacious'
      ? 'p-7 space-y-6'
      : 'p-6 space-y-5';

  const qrPx =
    standard.templateId === 'modern_wallet'
      ? qrSizeMode === 'sm'
        ? 104
        : qrSizeMode === 'lg'
        ? 160
        : 132
      : standard.templateId === 'corporate_monogram'
      ? qrSizeMode === 'sm'
        ? 82
        : qrSizeMode === 'lg'
        ? 118
        : 96
      : qrSizeMode === 'sm'
      ? 88
      : qrSizeMode === 'lg'
      ? 144
      : 112;

  const qrPlateClass =
    qrCornerStyle === 'square'
      ? 'rounded-none'
      : qrCornerStyle === 'dots'
      ? 'rounded-2xl'
      : 'rounded-xl';

  const whatsappTarget = card.whatsappNumber || card.phone;
  const hasSocialLinks = showSocialLinks && Boolean(card.linkedinUrl || whatsappTarget);

  const renderQrCodeBox = (sizePx: number) => (
    <div className="relative inline-flex items-center justify-center">
      <QRCodeSVG
        value={qrValue}
        size={sizePx}
        level={qrLogoDataUrl ? 'H' : 'M'}
        fgColor={palette.qrDarkHex}
        bgColor="#ffffff"
      />
      {qrLogoDataUrl && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <div
            className="bg-white p-0.5 rounded-md border border-neutral-200 shadow-xs overflow-hidden flex items-center justify-center"
            style={{
              width: Math.max(18, Math.round(sizePx * 0.24)),
              height: Math.max(18, Math.round(sizePx * 0.24)),
            }}
          >
            <img
              src={qrLogoDataUrl}
              alt=""
              className="w-full h-full object-contain rounded-xs"
            />
          </div>
        </div>
      )}
    </div>
  );

  const renderSocialRow = (centered = false) =>
    hasSocialLinks ? (
      <div
        data-testid="vcard-preview-social-links"
        className={`flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono ${
          centered ? 'justify-center' : ''
        }`}
      >
        {card.linkedinUrl && (
          <span className="inline-flex items-center gap-1" style={{ color: palette.accentHex }}>
            <Linkedin className="w-3 h-3 shrink-0" />
            <span className="truncate max-w-[140px]">
              {card.linkedinUrl.replace(/^https?:\/\/(www\.)?/i, '')}
            </span>
          </span>
        )}
        {whatsappTarget && (
          <span className="inline-flex items-center gap-1" style={{ color: palette.mutedHex }}>
            <MessageSquare className="w-3 h-3 shrink-0" style={{ color: palette.accentHex }} />
            <span className="tabular-nums">WhatsApp {whatsappTarget}</span>
          </span>
        )}
      </div>
    ) : null;

  const renderProfileBadgeBar = (centered = false) =>
    showProfileBadges ? (
      <div
        data-testid="vcard-preview-profile-badges"
        className={`flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-wider ${
          centered ? 'justify-center' : ''
        }`}
      >
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold"
          style={{
            borderColor: palette.borderHex,
            backgroundColor: palette.surfaceHex,
            color: palette.accentHex,
          }}
        >
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span>Verified Staff</span>
        </span>
        {card.department && (
          <span
            className="inline-flex items-center px-1.5 py-0.5 rounded border"
            style={{
              borderColor: palette.borderHex,
              color: palette.mutedHex,
            }}
          >
            {card.department}
          </span>
        )}
      </div>
    ) : null;

  const handleDownloadBrandedQr = () => {
    void downloadBrandedStaffQrCodePng({
      card,
      standard,
      businessName,
      brandAccentHex: palette.accentHex,
      qrValue,
      qrModeLabel,
    }).then(() => {
      onQrCodeDownloaded?.();
    });
  };

  if (standard.templateId === 'modern_wallet') {
    return (
      <div
        data-testid="staff-vcard-preview-card"
        data-template={standard.templateId}
        data-color-scheme={standard.colorSchemeId}
        data-density={density}
        data-qr-size={qrSizeMode}
        style={{
          backgroundColor: palette.bgHex,
          color: palette.textHex,
          borderColor: palette.borderHex,
        }}
        className="w-full max-w-[360px] mx-auto rounded-2xl border overflow-hidden shadow-lg transition-colors"
      >
        <div className="h-2 w-full" style={{ backgroundColor: palette.accentHex }} />
        <div className={`${padClass} text-center`}>
          <div className="space-y-1">
            <div
              className="text-[11px] font-mono uppercase tracking-[0.2em] font-semibold"
              style={{ color: palette.accentHex }}
            >
              {businessName}
            </div>
            {standard.companyTagline && (
              <div className="text-[11px]" style={{ color: palette.mutedHex }}>
                {standard.companyTagline}
              </div>
            )}
          </div>

          <div
            className="w-16 h-16 mx-auto rounded-xl border flex items-center justify-center text-xl font-bold tracking-wider"
            style={{
              backgroundColor: palette.surfaceHex,
              borderColor: palette.borderHex,
              color: palette.accentHex,
            }}
          >
            {initials}
          </div>

          <div className="space-y-1">
            <h3 className="text-xl font-bold tracking-tight" style={{ color: palette.textHex }}>
              {card.fullName}
            </h3>
            <p className="text-xs font-medium" style={{ color: palette.mutedHex }}>
              {card.designation}
            </p>
            {(card.department || (standard.showEmployeeCode && card.employeeCode)) && (
              <div className="text-[11px] font-mono tabular-nums" style={{ color: palette.mutedHex }}>
                {[
                  card.department,
                  standard.showEmployeeCode && card.employeeCode ? card.employeeCode : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
            <div className="pt-1">{renderProfileBadgeBar(true)}</div>
          </div>

          <div className="flex flex-col items-center gap-2">
            <div
              className={`p-3 bg-white ${qrPlateClass} border border-neutral-200 inline-flex flex-col items-center gap-1.5 shadow-sm`}
            >
              {renderQrCodeBox(qrPx)}
              <span className="text-[9px] font-mono uppercase tracking-wider text-neutral-600">
                {qrModeLabel}
              </span>
            </div>
            {showDownloadQrButton && (
              <button
                type="button"
                data-testid="download-vcard-qr-code-btn"
                onClick={handleDownloadBrandedQr}
                style={{ borderColor: palette.borderHex, color: palette.textHex }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border text-[11px] font-mono font-semibold cursor-pointer hover:opacity-85 whitespace-nowrap"
              >
                <Download className="w-3 h-3 shrink-0" style={{ color: palette.accentHex }} />
                <span>Download QR Code</span>
              </button>
            )}
          </div>

          <div
            className="pt-4 border-t text-left space-y-2 text-xs"
            style={{ borderColor: palette.borderHex }}
          >
            {card.phone && (
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                <span className="truncate">{card.phone}</span>
              </div>
            )}
            {card.email && (
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                <span className="truncate">{card.email}</span>
              </div>
            )}
            {standard.showBranchAddress && locationText && (
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: palette.accentHex }} />
                <span className="line-clamp-2">{locationText}</span>
              </div>
            )}
            {standard.showWebsite && card.websiteUrl && (
              <div className="flex items-center gap-2 font-mono">
                <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                <span className="truncate">{card.websiteUrl}</span>
              </div>
            )}
            {renderSocialRow(false)}
          </div>
        </div>
      </div>
    );
  }

  if (standard.templateId === 'corporate_monogram') {
    return (
      <div
        data-testid="staff-vcard-preview-card"
        data-template={standard.templateId}
        data-color-scheme={standard.colorSchemeId}
        data-density={density}
        data-qr-size={qrSizeMode}
        style={{
          backgroundColor: palette.bgHex,
          color: palette.textHex,
          borderColor: palette.borderHex,
        }}
        className="w-full max-w-[540px] mx-auto rounded-2xl border overflow-hidden shadow-lg grid grid-cols-1 sm:grid-cols-12 transition-colors"
      >
        <div
          className={`sm:col-span-4 ${
            density === 'compact' ? 'p-4 gap-3' : density === 'spacious' ? 'p-6 gap-5' : 'p-5 gap-4'
          } flex flex-col justify-between border-b sm:border-b-0 sm:border-r`}
          style={{
            backgroundColor: palette.surfaceHex,
            borderColor: palette.borderHex,
          }}
        >
          <div className="space-y-3">
            <div
              className="w-14 h-14 rounded-xl flex items-center justify-center text-lg font-bold tracking-wider border"
              style={{
                backgroundColor: palette.bgHex,
                borderColor: palette.accentHex,
                color: palette.accentHex,
              }}
            >
              {initials}
            </div>
            <div>
              <div
                className="text-[11px] font-mono uppercase tracking-[0.16em] font-semibold"
                style={{ color: palette.accentHex }}
              >
                {businessName}
              </div>
              {standard.companyTagline && (
                <div className="text-[11px] mt-1 leading-snug" style={{ color: palette.mutedHex }}>
                  {standard.companyTagline}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2 self-start">
            <div className={`p-2 bg-white ${qrPlateClass} border border-neutral-200 inline-block`}>
              {renderQrCodeBox(qrPx)}
            </div>
            {showDownloadQrButton && (
              <button
                type="button"
                data-testid="download-vcard-qr-code-btn"
                onClick={handleDownloadBrandedQr}
                style={{ borderColor: palette.borderHex, color: palette.textHex }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md border text-[10px] font-mono font-semibold cursor-pointer hover:opacity-85 whitespace-nowrap"
              >
                <Download className="w-3 h-3 shrink-0" style={{ color: palette.accentHex }} />
                <span>Download QR Code</span>
              </button>
            )}
          </div>
        </div>

        <div className={`sm:col-span-8 ${padClass} flex flex-col justify-between`}>
          <div className="space-y-1.5">
            <h3 className="text-xl font-bold tracking-tight" style={{ color: palette.textHex }}>
              {card.fullName}
            </h3>
            <p className="text-xs font-semibold" style={{ color: palette.accentHex }}>
              {card.designation}
            </p>
            <div className="text-[11px] font-mono tabular-nums" style={{ color: palette.mutedHex }}>
              {[
                card.department,
                standard.showEmployeeCode && card.employeeCode ? card.employeeCode : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
            {renderProfileBadgeBar(false)}
          </div>

          <div className="space-y-2 text-xs">
            {card.phone && (
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                <span>{card.phone}</span>
              </div>
            )}
            {card.email && (
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                <span className="truncate">{card.email}</span>
              </div>
            )}
            {standard.showBranchAddress && locationText && (
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: palette.accentHex }} />
                <span className="line-clamp-2">{locationText}</span>
              </div>
            )}
            {standard.showWebsite && card.websiteUrl && (
              <div className="flex items-center gap-2 font-mono">
                <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                <span className="truncate">{card.websiteUrl}</span>
              </div>
            )}
            {renderSocialRow(false)}
          </div>

          <div
            className="pt-2.5 border-t flex items-center justify-between text-[10px] font-mono"
            style={{ borderColor: palette.borderHex, color: palette.mutedHex }}
          >
            <span>{qrModeLabel}</span>
            <span>Official Staff Credential</span>
          </div>
        </div>
      </div>
    );
  }

  if (standard.templateId === 'minimal_letterpress') {
    return (
      <div
        data-testid="staff-vcard-preview-card"
        data-template={standard.templateId}
        data-color-scheme={standard.colorSchemeId}
        data-density={density}
        data-qr-size={qrSizeMode}
        style={{
          backgroundColor: palette.bgHex,
          color: palette.textHex,
          borderColor: palette.borderHex,
        }}
        className={`w-full max-w-[540px] mx-auto rounded-xl border ${padClass} shadow-lg transition-colors`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.22em]" style={{ color: palette.accentHex }}>
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>{businessName}</span>
            </div>
            {standard.companyTagline && (
              <p className="text-[11px]" style={{ color: palette.mutedHex }}>
                {standard.companyTagline}
              </p>
            )}
          </div>
          {standard.showEmployeeCode && card.employeeCode && (
            <span className="text-[11px] font-mono tabular-nums" style={{ color: palette.mutedHex }}>
              {card.employeeCode}
            </span>
          )}
        </div>

        <div className="h-px w-16" style={{ backgroundColor: palette.accentHex }} />

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="space-y-3 min-w-0 flex-1">
            <div>
              <h3 className="text-2xl font-serif font-semibold tracking-tight" style={{ color: palette.textHex }}>
                {card.fullName}
              </h3>
              <p className="text-xs mt-1" style={{ color: palette.mutedHex }}>
                {[card.designation, card.department].filter(Boolean).join(' · ')}
              </p>
            </div>
            {renderProfileBadgeBar(false)}

            <div className="space-y-1.5 text-xs">
              {card.phone && (
                <div className="font-mono tabular-nums">{card.phone}</div>
              )}
              {card.email && <div className="truncate">{card.email}</div>}
              {standard.showBranchAddress && locationText && (
                <div className="text-[11px] line-clamp-2" style={{ color: palette.mutedHex }}>
                  {locationText}
                </div>
              )}
              {standard.showWebsite && card.websiteUrl && (
                <div className="text-[11px] font-mono" style={{ color: palette.accentHex }}>
                  {card.websiteUrl}
                </div>
              )}
              {renderSocialRow(false)}
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-2 self-start sm:self-end shrink-0">
            <div className={`p-2.5 bg-white ${qrPlateClass} border border-neutral-200`}>
              {renderQrCodeBox(qrPx)}
            </div>
            {showDownloadQrButton && (
              <button
                type="button"
                data-testid="download-vcard-qr-code-btn"
                onClick={handleDownloadBrandedQr}
                style={{ borderColor: palette.borderHex, color: palette.textHex }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10px] font-mono font-semibold cursor-pointer hover:opacity-85 whitespace-nowrap"
              >
                <Download className="w-3 h-3 shrink-0" style={{ color: palette.accentHex }} />
                <span>Download QR Code</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Default: executive_classic
  return (
    <div
      data-testid="staff-vcard-preview-card"
      data-template={standard.templateId}
      data-color-scheme={standard.colorSchemeId}
      data-density={density}
      data-qr-size={qrSizeMode}
      style={{
        backgroundColor: palette.bgHex,
        color: palette.textHex,
        borderColor: palette.borderHex,
      }}
      className="w-full max-w-[540px] mx-auto rounded-2xl border overflow-hidden shadow-lg transition-colors"
    >
      <div className="h-1.5 w-full" style={{ backgroundColor: palette.accentHex }} />
      <div className={padClass}>
        <div
          className="flex items-center justify-between gap-3 pb-3 border-b"
          style={{ borderColor: palette.borderHex }}
        >
          <div className="min-w-0">
            <div
              className="text-xs font-mono uppercase tracking-[0.18em] font-semibold truncate"
              style={{ color: palette.accentHex }}
            >
              {businessName}
            </div>
            {standard.companyTagline && (
              <div className="text-[11px] truncate mt-0.5" style={{ color: palette.mutedHex }}>
                {standard.companyTagline}
              </div>
            )}
          </div>
          {standard.showEmployeeCode && card.employeeCode && (
            <div
              className="flex items-center gap-1 text-[11px] font-mono tabular-nums shrink-0"
              style={{ color: palette.mutedHex }}
            >
              <UserCheck className="w-3.5 h-3.5" style={{ color: palette.accentHex }} />
              <span>{card.employeeCode}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-3 min-w-0 flex-1">
            <div>
              <h3 className="text-xl font-bold tracking-tight" style={{ color: palette.textHex }}>
                {card.fullName}
              </h3>
              <p className="text-xs font-medium mt-0.5" style={{ color: palette.mutedHex }}>
                {card.designation}
                {card.department ? ` · ${card.department}` : ''}
              </p>
            </div>
            {renderProfileBadgeBar(false)}

            <div className="space-y-1.5 text-xs">
              {card.phone && (
                <div className="flex items-center gap-2 font-mono tabular-nums">
                  <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                  <span>{card.phone}</span>
                </div>
              )}
              {card.email && (
                <div className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                  <span className="truncate">{card.email}</span>
                </div>
              )}
              {standard.showBranchAddress && locationText && (
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: palette.accentHex }} />
                  <span className="line-clamp-2">{locationText}</span>
                </div>
              )}
              {standard.showWebsite && card.websiteUrl && (
                <div className="flex items-center gap-2 font-mono">
                  <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accentHex }} />
                  <span className="truncate">{card.websiteUrl}</span>
                </div>
              )}
              {renderSocialRow(false)}
            </div>
          </div>

          <div className="flex flex-col items-center gap-2 self-start sm:self-center shrink-0">
            <div className={`p-2.5 bg-white ${qrPlateClass} border border-neutral-200 inline-flex flex-col items-center gap-1 shadow-sm`}>
              {renderQrCodeBox(qrPx)}
              <span className="text-[9px] font-mono uppercase tracking-wider text-neutral-600">
                {qrModeLabel}
              </span>
            </div>
            {showDownloadQrButton && (
              <button
                type="button"
                data-testid="download-vcard-qr-code-btn"
                onClick={handleDownloadBrandedQr}
                style={{ borderColor: palette.borderHex, color: palette.textHex }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10px] font-mono font-semibold cursor-pointer hover:opacity-85 whitespace-nowrap"
              >
                <Download className="w-3 h-3 shrink-0" style={{ color: palette.accentHex }} />
                <span>Download QR Code</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadStaffVcfFile(params: {
  card: StaffVCardProfile;
  standard: BusinessVCardStandardConfig;
  businessName: string;
}): void {
  const vcfContent = buildRfcVCardPayload({
    card: params.card,
    businessName: params.businessName,
    standard: params.standard,
  });
  const blob = new Blob([vcfContent], { type: 'text/vcard;charset=utf-8' });
  const filename = `${params.card.shareSlug || 'staff-contact'}.vcf`;
  triggerFileDownload(blob, filename);
}

export async function downloadStaffVCardPng(params: {
  card: StaffVCardProfile;
  standard: BusinessVCardStandardConfig;
  businessName: string;
  brandAccentHex: string;
  qrValue: string;
}): Promise<void> {
  const { card, standard, businessName, brandAccentHex, qrValue } = params;
  const palette = resolveVCardColorPalette(standard.colorSchemeId, brandAccentHex);
  const isPortrait = standard.templateId === 'modern_wallet';
  const width = isPortrait ? 680 : 1050;
  const height = isPortrait ? 1040 : 600;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Card background
  ctx.fillStyle = palette.bgHex;
  ctx.fillRect(0, 0, width, height);

  // Subtle corporate border
  ctx.strokeStyle = palette.borderHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  // Top/Side Accent Geometry
  if (standard.templateId === 'corporate_monogram' && !isPortrait) {
    ctx.fillStyle = palette.surfaceHex;
    ctx.fillRect(4, 4, 340, height - 8);
    ctx.fillStyle = palette.borderHex;
    ctx.fillRect(344, 4, 2, height - 8);
  } else {
    ctx.fillStyle = palette.accentHex;
    ctx.fillRect(0, 0, width, 12);
  }

  const qrDataUrl = await QRCode.toDataURL(qrValue, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: palette.qrDarkHex, light: '#ffffff' },
  });

  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = qrDataUrl;
  });

  if (isPortrait) {
    ctx.textAlign = 'center';
    ctx.fillStyle = palette.accentHex;
    ctx.font = 'bold 24px monospace';
    ctx.fillText(businessName.toUpperCase(), width / 2, 86);

    ctx.fillStyle = palette.textHex;
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(card.fullName, width / 2, 200);

    ctx.fillStyle = palette.mutedHex;
    ctx.font = '500 24px sans-serif';
    ctx.fillText(card.designation, width / 2, 244);

    if (card.department || (standard.showEmployeeCode && card.employeeCode)) {
      ctx.font = '20px monospace';
      ctx.fillText(
        [card.department, standard.showEmployeeCode ? card.employeeCode : ''].filter(Boolean).join(' · '),
        width / 2,
        282
      );
    }

    const qrBoxSize = 310;
    const qrX = (width - qrBoxSize) / 2;
    const qrY = 340;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qrX, qrY, qrBoxSize, qrBoxSize);
    ctx.drawImage(qrImg, qrX + 15, qrY + 15, qrBoxSize - 30, qrBoxSize - 30);

    ctx.textAlign = 'left';
    let y = 735;
    ctx.fillStyle = palette.textHex;
    ctx.font = '24px monospace';
    if (card.phone) {
      ctx.fillText(`Tel: ${card.phone}`, 64, y);
      y += 46;
    }
    ctx.font = '22px sans-serif';
    if (card.email) {
      ctx.fillText(`Email: ${card.email}`, 64, y);
      y += 46;
    }
    if (standard.showBranchAddress && (card.officeAddress || card.branchCity)) {
      ctx.fillStyle = palette.mutedHex;
      ctx.fillText(String(card.officeAddress || card.branchCity).slice(0, 44), 64, y);
      y += 42;
    }
    if (standard.showWebsite && card.websiteUrl) {
      ctx.fillStyle = palette.accentHex;
      ctx.fillText(card.websiteUrl, 64, y);
    }
  } else if (standard.templateId === 'corporate_monogram') {
    ctx.fillStyle = palette.accentHex;
    ctx.font = 'bold 20px monospace';
    ctx.fillText(businessName.toUpperCase().slice(0, 22), 42, 76);

    ctx.fillStyle = palette.textHex;
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(buildStaffInitials(card.fullName), 42, 165);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(42, 320, 210, 210);
    ctx.drawImage(qrImg, 54, 332, 186, 186);

    const rightX = 395;
    ctx.fillStyle = palette.textHex;
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(card.fullName, rightX, 130);

    ctx.fillStyle = palette.accentHex;
    ctx.font = '600 24px sans-serif';
    ctx.fillText(card.designation, rightX, 174);

    ctx.fillStyle = palette.mutedHex;
    ctx.font = '20px monospace';
    ctx.fillText(
      [card.department, standard.showEmployeeCode ? card.employeeCode : ''].filter(Boolean).join(' · '),
      rightX,
      214
    );

    let y = 300;
    ctx.fillStyle = palette.textHex;
    ctx.font = '24px monospace';
    if (card.phone) {
      ctx.fillText(card.phone, rightX, y);
      y += 48;
    }
    ctx.font = '22px sans-serif';
    if (card.email) {
      ctx.fillText(card.email, rightX, y);
      y += 48;
    }
    if (standard.showBranchAddress && (card.officeAddress || card.branchCity)) {
      ctx.fillStyle = palette.mutedHex;
      ctx.fillText(String(card.officeAddress || card.branchCity).slice(0, 44), rightX, y);
      y += 44;
    }
    if (standard.showWebsite && card.websiteUrl) {
      ctx.fillStyle = palette.accentHex;
      ctx.fillText(card.websiteUrl, rightX, y);
    }
  } else {
    ctx.fillStyle = palette.accentHex;
    ctx.font = 'bold 22px monospace';
    ctx.fillText(businessName.toUpperCase(), 56, 78);

    if (standard.showEmployeeCode && card.employeeCode) {
      ctx.fillStyle = palette.mutedHex;
      ctx.font = '20px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(card.employeeCode, width - 56, 78);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = palette.borderHex;
    ctx.fillRect(56, 108, width - 112, 2);

    ctx.fillStyle = palette.textHex;
    ctx.font = standard.templateId === 'minimal_letterpress' ? 'bold 44px serif' : 'bold 42px sans-serif';
    ctx.fillText(card.fullName, 56, 195);

    ctx.fillStyle = palette.mutedHex;
    ctx.font = '500 24px sans-serif';
    ctx.fillText([card.designation, card.department].filter(Boolean).join(' · '), 56, 238);

    let y = 320;
    ctx.fillStyle = palette.textHex;
    ctx.font = '24px monospace';
    if (card.phone) {
      ctx.fillText(card.phone, 56, y);
      y += 48;
    }
    ctx.font = '22px sans-serif';
    if (card.email) {
      ctx.fillText(card.email, 56, y);
      y += 48;
    }
    if (standard.showBranchAddress && (card.officeAddress || card.branchCity)) {
      ctx.fillStyle = palette.mutedHex;
      ctx.fillText(String(card.officeAddress || card.branchCity).slice(0, 44), 56, y);
      y += 44;
    }
    if (standard.showWebsite && card.websiteUrl) {
      ctx.fillStyle = palette.accentHex;
      ctx.fillText(card.websiteUrl, 56, y);
    }

    // Embedded crisp QR block on the right
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(width - 290, 210, 234, 234);
    ctx.drawImage(qrImg, width - 275, 225, 204, 204);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `business-card-${card.shareSlug || 'staff'}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadBrandedStaffQrCodePng(params: {
  card: Pick<
    StaffVCardProfile,
    'fullName' | 'designation' | 'department' | 'employeeCode'
  > & { shareSlug?: string };
  standard: Pick<
    BusinessVCardStandardConfig,
    'colorSchemeId' | 'companyTagline' | 'showEmployeeCode'
  >;
  businessName: string;
  brandAccentHex: string;
  qrValue: string;
  qrModeLabel?: string;
}): Promise<void> {
  const { card, standard, businessName, brandAccentHex, qrValue, qrModeLabel } = params;
  const palette = resolveVCardColorPalette(standard.colorSchemeId, brandAccentHex);
  const width = 900;
  const height = 1060;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Branded card background & perimeter border
  ctx.fillStyle = palette.bgHex;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = palette.borderHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);

  // Top accent bar
  ctx.fillStyle = palette.accentHex;
  ctx.fillRect(0, 0, width, 14);

  // Header: Business Name & Tagline
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.accentHex;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(businessName.toUpperCase(), width / 2, 78);

  if (standard.companyTagline) {
    ctx.fillStyle = palette.mutedHex;
    ctx.font = '500 20px sans-serif';
    ctx.fillText(standard.companyTagline.slice(0, 52), width / 2, 114);
  }

  ctx.fillStyle = palette.borderHex;
  ctx.fillRect(120, 144, width - 240, 2);

  // High-contrast crisp white QR plate
  const qrBoxSize = 600;
  const qrX = (width - qrBoxSize) / 2;
  const qrY = 186;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX, qrY, qrBoxSize, qrBoxSize);
  ctx.strokeStyle = palette.borderHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(qrX, qrY, qrBoxSize, qrBoxSize);

  const qrDataUrl = await QRCode.toDataURL(qrValue, {
    width: 1024,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: palette.qrDarkHex, light: '#ffffff' },
  });

  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = qrDataUrl;
  });

  ctx.drawImage(qrImg, qrX + 24, qrY + 24, qrBoxSize - 48, qrBoxSize - 48);

  // Staff Identity Footer below QR
  ctx.fillStyle = palette.textHex;
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(card.fullName, width / 2, 858);

  ctx.fillStyle = palette.accentHex;
  ctx.font = '600 24px sans-serif';
  const roleLine = [
    card.designation,
    standard.showEmployeeCode && card.employeeCode ? card.employeeCode : '',
  ]
    .filter(Boolean)
    .join(' · ');
  ctx.fillText(roleLine || card.department || 'Verified Team Member', width / 2, 902);

  ctx.fillStyle = palette.mutedHex;
  ctx.font = '20px monospace';
  ctx.fillText((qrModeLabel || 'SCAN DIGITAL VCARD').toUpperCase(), width / 2, 976);

  const slug =
    card.shareSlug || buildStaffShareSlug(card.fullName, card.employeeCode || 'staff');
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `branded-qr-${slug}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
