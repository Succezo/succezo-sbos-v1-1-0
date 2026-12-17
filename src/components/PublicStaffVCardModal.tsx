import React, { useEffect, useRef } from 'react';
import { Download, X } from 'lucide-react';
import { authorizedFetch } from '../utils/apiClient';
import {
  buildRfcVCardPayload,
  PublicVCardSharePayload,
  recordVCardScanEvent,
} from '../utils/staffVCardEngine';
import { triggerFileDownload, VCardPreviewRenderer } from './VCardPreviewRenderer';

interface PublicStaffVCardModalProps {
  payload: PublicVCardSharePayload | null;
  onClose: () => void;
}

export const PublicStaffVCardModal: React.FC<PublicStaffVCardModalProps> = ({
  payload,
  onClose,
}) => {
  const trackedOpenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!payload || trackedOpenRef.current === payload.id) return;
    trackedOpenRef.current = payload.id;
    const { event } = recordVCardScanEvent({
      tenantId: 'default-workspace',
      cardId: payload.id,
      staffName: payload.fullName,
      employeeCode: payload.employeeCode,
      originCity: payload.branchCity,
      eventSource: 'share_link_open',
    });
    void authorizedFetch('/api/staff-vcards/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': 'default-workspace',
      },
      body: JSON.stringify({ event }),
    }).catch(() => {});
  }, [payload]);

  if (!payload) return null;

  const rfcVcf = buildRfcVCardPayload({
    card: payload,
    businessName: payload.businessName,
    standard: {
      showEmployeeCode: payload.showEmployeeCode,
      showBranchAddress: payload.showBranchAddress,
      showWebsite: payload.showWebsite,
      companyTagline: payload.businessTagline,
    },
  });

  const handleSaveVcf = () => {
    const { event } = recordVCardScanEvent({
      tenantId: 'default-workspace',
      cardId: payload.id,
      staffName: payload.fullName,
      employeeCode: payload.employeeCode,
      originCity: payload.branchCity,
      eventSource: 'vcf_download',
    });
    void authorizedFetch('/api/staff-vcards/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': 'default-workspace',
      },
      body: JSON.stringify({ event }),
    }).catch(() => {});

    const blob = new Blob([rfcVcf], { type: 'text/vcard;charset=utf-8' });
    const slug = payload.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(blob, `${slug || 'staff'}-contact.vcf`);
  };

  return (
    <div
      data-testid="public-vcard-viewer-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <div className="text-sm font-bold text-neutral-950 dark:text-white">
              Shared Digital Staff vCard
            </div>
            <div className="text-xs text-neutral-500">
              Official contact credential for {payload.businessName}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shared vCard viewer"
            className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <VCardPreviewRenderer
          card={payload}
          standard={{
            templateId: payload.templateId,
            colorSchemeId: payload.colorSchemeId,
            customAccentHex: payload.customAccentHex,
            layoutDensity: payload.layoutDensity,
            qrSize: payload.qrSize,
            companyTagline: payload.businessTagline,
            showEmployeeCode: payload.showEmployeeCode,
            showBranchAddress: payload.showBranchAddress,
            showWebsite: payload.showWebsite,
            showSocialLinks: payload.showSocialLinks ?? true,
            showProfileBadges: payload.showProfileBadges ?? true,
            qrCornerStyle: payload.qrCornerStyle,
          }}
          businessName={payload.businessName}
          brandAccentHex={payload.customAccentHex || payload.brandAccentHex}
          qrValue={rfcVcf}
          qrModeLabel="Scan .vcf Contact"
        />

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-700 dark:text-neutral-200 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            data-testid="public-vcard-save-vcf-btn"
            onClick={handleSaveVcf}
            style={{ backgroundColor: payload.brandAccentHex, color: '#ffffff' }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-mono font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save to Contacts (.vcf)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
