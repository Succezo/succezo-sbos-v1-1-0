import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ImagePlus,
  Layers,
  LayoutGrid,
  Palette,
  QrCode,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { authorizedFetch } from '../utils/apiClient';
import {
  buildRfcVCardPayload,
  buildStaffVCardShareUrl,
  BusinessVCardStandardConfig,
  sanitizeBusinessVCardStandardConfig,
  saveWorkspaceVCardStandard,
  StaffVCardProfile,
  VCARD_COLOR_SCHEMES,
  VCARD_TEMPLATE_PRESETS,
  VCardColorSchemeId,
  VCardLayoutDensity,
  VCardNamedTemplatePreset,
  VCardQrCornerStyle,
  VCardQrSize,
  VCardTemplateId,
} from '../utils/staffVCardEngine';
import { VCardPreviewRenderer } from './VCardPreviewRenderer';

interface VCardTemplateEditorTabProps {
  tenantId: string;
  businessName: string;
  accentColor: string;
  contrastTextOnAccent: string;
  staffCards: StaffVCardProfile[];
  standard: BusinessVCardStandardConfig;
  presets: VCardNamedTemplatePreset[];
  onUpdatePresets: (next: VCardNamedTemplatePreset[]) => void;
  onStandardSaved: (next: BusinessVCardStandardConfig) => void;
}

const QUICK_ACCENT_SWATCHES = [
  '#d97706',
  '#0f766e',
  '#1d4ed8',
  '#9333ea',
  '#be123c',
  '#334155',
];

export const VCardTemplateEditorTab: React.FC<VCardTemplateEditorTabProps> = ({
  tenantId,
  businessName,
  accentColor,
  contrastTextOnAccent,
  staffCards,
  standard,
  presets,
  onUpdatePresets,
  onStandardSaved,
}) => {
  const [draft, setDraft] = useState<BusinessVCardStandardConfig>(() =>
    sanitizeBusinessVCardStandardConfig(standard, tenantId)
  );
  const [selectedStaffIdx, setSelectedStaffIdx] = useState(0);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(presets[0]?.id || '');
  const [newPresetName, setNewPresetName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const previewCard: StaffVCardProfile = useMemo(() => {
    if (staffCards[selectedStaffIdx]) return staffCards[selectedStaffIdx];
    return {
      id: 'vcard-preview-sample',
      tenantId,
      employeeCode: 'EXEC-001',
      fullName: 'Aarav Mehta',
      designation: 'Enterprise Managing Director',
      department: 'Executive Advisory',
      email: 'aarav.mehta@succezo.internal',
      phone: '+91 98201 55410',
      whatsappNumber: '+91 98201 55410',
      branchCity: 'Mumbai',
      officeAddress: 'Bandra Kurla Complex, Tower B, Suite 1402',
      websiteUrl: 'https://succezo.internal',
      linkedinUrl: 'https://linkedin.com/in/aarav-mehta',
      isActive: true,
      shareSlug: 'aarav-mehta-exec',
      updatedAt: new Date().toISOString(),
    };
  }, [staffCards, selectedStaffIdx, tenantId]);

  const effectiveAccentHex = draft.customAccentHex || accentColor;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.succezo.internal';

  const qrValue = useMemo(() => {
    return buildStaffVCardShareUrl({
      origin,
      card: previewCard,
      standard: draft,
      businessName,
      brandAccentHex: effectiveAccentHex,
    });
  }, [origin, previewCard, draft, businessName, effectiveAccentHex]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback((curr) => (curr === msg ? null : curr));
    }, 3400);
  };

  const patchDraft = (patch: Partial<BusinessVCardStandardConfig>) => {
    setDraft((prev) => sanitizeBusinessVCardStandardConfig({ ...prev, ...patch }, tenantId));
  };

  const handleApplyPreset = (presetId: string) => {
    const found = presets.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    setDraft((prev) =>
      sanitizeBusinessVCardStandardConfig(
        {
          ...prev,
          ...found.config,
        },
        tenantId
      )
    );
    notify(`Loaded preset "${found.name}" into live preview.`);
  };

  const handleSavePreset = () => {
    const trimmed = newPresetName.trim();
    if (!trimmed) {
      notify('Enter a preset name to save this configuration.');
      return;
    }
    const created: VCardNamedTemplatePreset = {
      id: `preset-custom-${Date.now().toString(36)}`,
      tenantId,
      name: trimmed.slice(0, 48),
      description: `${draft.layoutDensity} · ${draft.qrSize.toUpperCase()} QR · ${draft.colorSchemeId}`,
      config: {
        templateId: draft.templateId,
        colorSchemeId: draft.colorSchemeId,
        customAccentHex: draft.customAccentHex || '',
        layoutDensity: draft.layoutDensity,
        qrSize: draft.qrSize,
        companyTagline: draft.companyTagline,
        showEmployeeCode: draft.showEmployeeCode,
        showBranchAddress: draft.showBranchAddress,
        showWebsite: draft.showWebsite,
        showSocialLinks: draft.showSocialLinks,
        showProfileBadges: draft.showProfileBadges,
        qrLogoDataUrl: draft.qrLogoDataUrl || '',
        qrCornerStyle: draft.qrCornerStyle,
      },
      updatedAt: new Date().toISOString(),
    };
    const nextPresets = [created, ...presets];
    onUpdatePresets(nextPresets);
    setSelectedPresetId(created.id);
    setNewPresetName('');
    notify(`Saved named template preset "${created.name}".`);
  };

  const handleDeletePreset = (presetId: string) => {
    const nextPresets = presets.filter((p) => p.id !== presetId);
    onUpdatePresets(nextPresets);
    if (selectedPresetId === presetId) {
      setSelectedPresetId(nextPresets[0]?.id || '');
    }
    notify('Removed template preset.');
  };

  const handleUploadQrLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 600 * 1024) {
      notify('Logo image must be under 600 KB for clean QR scanning.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        patchDraft({ qrLogoDataUrl: reader.result });
        notify('Embedded center logo in vCard QR.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAsWorkspaceStandard = async () => {
    setIsSaving(true);
    const cleaned = sanitizeBusinessVCardStandardConfig(draft, tenantId);
    saveWorkspaceVCardStandard(tenantId, cleaned);
    try {
      const res = await authorizedFetch('/api/staff-vcards/standard', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify({ standard: cleaned }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.standard) {
          const synced = sanitizeBusinessVCardStandardConfig(json.standard, tenantId);
          saveWorkspaceVCardStandard(tenantId, synced);
          setDraft(synced);
          onStandardSaved(synced);
          notify('Workspace live VCard standard saved & synced across CRM workflows.');
          setIsSaving(false);
          return;
        }
      }
      onStandardSaved(cleaned);
      notify('Workspace live VCard standard applied across CRM workflows.');
    } catch {
      onStandardSaved(cleaned);
      notify('Workspace live VCard standard saved locally.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div data-testid="vcard-template-editor-tab" className="space-y-4">
      {feedback && (
        <div
          data-testid="vcard-template-editor-feedback"
          className="px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Controls Column */}
        <div className="xl:col-span-7 space-y-4 text-xs">
          {/* Named Presets Bar */}
          <section className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <div className="font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                <span>Named Brand Presets &amp; Standards</span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                {presets.length} presets
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {presets.map((preset) => {
                const isSelected = selectedPresetId === preset.id;
                const isCustom = preset.id.startsWith('preset-custom-');
                return (
                  <div
                    key={preset.id}
                    className={`p-2.5 rounded-lg border flex flex-col justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-neutral-50 dark:bg-neutral-900 border-amber-500 dark:border-amber-400'
                        : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-neutral-950 dark:text-white truncate">
                        {preset.name}
                      </div>
                      <div className="text-[10px] text-neutral-500 line-clamp-2 mt-0.5">
                        {preset.description}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 pt-1">
                      <button
                        type="button"
                        data-testid={`vcard-apply-preset-${preset.id}`}
                        onClick={() => handleApplyPreset(preset.id)}
                        className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        Apply Preset
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(preset.id)}
                          aria-label={`Delete preset ${preset.name}`}
                          className="p-1 rounded text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                data-testid="vcard-new-preset-name-input"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                placeholder="Save current look as named preset (e.g. Investor Summit 2026)..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
              />
              <button
                type="button"
                data-testid="vcard-save-preset-btn"
                onClick={handleSavePreset}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white font-semibold hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" style={{ color: accentColor }} />
                <span>Save Preset</span>
              </button>
            </div>
          </section>

          {/* Layout & Density Controls */}
          <section className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3.5">
            <div className="font-bold text-neutral-950 dark:text-white flex items-center gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <LayoutGrid className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              <span>Card Structure &amp; Layout Density</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {VCARD_TEMPLATE_PRESETS.map((tpl) => {
                const active = draft.templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`vcard-template-option-${tpl.id}`}
                    onClick={() => patchDraft({ templateId: tpl.id as VCardTemplateId })}
                    className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-neutral-50 dark:bg-neutral-900 border-amber-500 dark:border-amber-400'
                        : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="font-semibold text-neutral-950 dark:text-white">{tpl.name}</div>
                    <div className="text-[10px] font-mono uppercase text-neutral-500 mt-0.5">
                      {tpl.orientation}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1.5">
                  Layout Density
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['compact', 'comfortable', 'spacious'] as VCardLayoutDensity[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`vcard-density-${mode}`}
                      onClick={() => patchDraft({ layoutDensity: mode })}
                      className={`py-1.5 px-2 rounded-lg border font-mono capitalize cursor-pointer ${
                        draft.layoutDensity === mode
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-neutral-900 dark:border-white font-bold'
                          : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1.5">
                  Company Card Tagline
                </label>
                <input
                  type="text"
                  data-testid="vcard-tagline-input"
                  value={draft.companyTagline}
                  onChange={(e) => patchDraft({ companyTagline: e.target.value })}
                  placeholder="Official Staff Business Card"
                  className="w-full px-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                />
              </div>
            </div>
          </section>

          {/* Brand Accent Color & Color Scheme */}
          <section className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3.5">
            <div className="font-bold text-neutral-950 dark:text-white flex items-center gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <Palette className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              <span>Brand Accent Color &amp; Surface Palette</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {QUICK_ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => patchDraft({ customAccentHex: hex })}
                  aria-label={`Select accent color ${hex}`}
                  style={{ backgroundColor: hex }}
                  className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                    draft.customAccentHex?.toLowerCase() === hex.toLowerCase()
                      ? 'border-neutral-950 dark:border-white scale-110'
                      : 'border-transparent hover:scale-105'
                  }`}
                />
              ))}

              <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 cursor-pointer">
                <input
                  type="color"
                  data-testid="vcard-accent-color-input"
                  value={effectiveAccentHex}
                  onChange={(e) => patchDraft({ customAccentHex: e.target.value })}
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-[11px] tabular-nums text-neutral-800 dark:text-neutral-200">
                  {effectiveAccentHex.toUpperCase()}
                </span>
              </label>

              {draft.customAccentHex && (
                <button
                  type="button"
                  onClick={() => patchDraft({ customAccentHex: '' })}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Use Theme Default</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {VCARD_COLOR_SCHEMES.map((scheme) => {
                const active = draft.colorSchemeId === scheme.id;
                return (
                  <button
                    key={scheme.id}
                    type="button"
                    data-testid={`vcard-scheme-option-${scheme.id}`}
                    onClick={() => patchDraft({ colorSchemeId: scheme.id as VCardColorSchemeId })}
                    className={`p-2 rounded-lg border text-left flex items-center gap-2.5 cursor-pointer ${
                      active
                        ? 'bg-neutral-50 dark:bg-neutral-900 border-amber-500 dark:border-amber-400'
                        : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-md border shrink-0"
                      style={{
                        backgroundColor: scheme.bgHex,
                        borderColor: scheme.accentHex,
                      }}
                    />
                    <span className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                      {scheme.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* QR Code Sizing, Corner Style, Logo & Field Toggles */}
          <section className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3.5">
            <div className="font-bold text-neutral-950 dark:text-white flex items-center gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <QrCode className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
              <span>QR Code Geometry &amp; Display Field Toggles</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1.5">
                  QR Code Size
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'sm', label: 'Small' },
                    { id: 'md', label: 'Medium' },
                    { id: 'lg', label: 'Large' },
                  ] as { id: VCardQrSize; label: string }[]).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`vcard-qr-size-${item.id}`}
                      onClick={() => patchDraft({ qrSize: item.id })}
                      className={`py-1.5 px-2 rounded-lg border font-mono cursor-pointer ${
                        draft.qrSize === item.id
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-neutral-900 dark:border-white font-bold'
                          : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1.5">
                  QR Frame &amp; Center Logo
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['square', 'rounded', 'dots'] as VCardQrCornerStyle[]).map((corner) => (
                    <button
                      key={corner}
                      type="button"
                      onClick={() => patchDraft({ qrCornerStyle: corner })}
                      className={`py-1.5 px-2.5 rounded-lg border font-mono capitalize cursor-pointer ${
                        draft.qrCornerStyle === corner
                          ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-neutral-900 dark:border-white font-bold'
                          : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      {corner}
                    </button>
                  ))}

                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadQrLogo}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" style={{ color: accentColor }} />
                    <span>Logo</span>
                  </button>
                  {draft.qrLogoDataUrl && (
                    <button
                      type="button"
                      onClick={() => patchDraft({ qrLogoDataUrl: '' })}
                      className="py-1.5 px-2 rounded-lg text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <div className="text-[10px] font-mono uppercase text-neutral-500 mb-2 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3 h-3" />
                <span>Visible Identity Fields</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {[
                  { key: 'showProfileBadges' as const, label: 'Profile Badges' },
                  { key: 'showSocialLinks' as const, label: 'Social Media Links' },
                  { key: 'showEmployeeCode' as const, label: 'Employee ID Code' },
                  { key: 'showBranchAddress' as const, label: 'Branch Address' },
                  { key: 'showWebsite' as const, label: 'Website URL' },
                ].map((toggle) => (
                  <label
                    key={toggle.key}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 cursor-pointer"
                  >
                    <span className="font-medium text-neutral-800 dark:text-neutral-200">
                      {toggle.label}
                    </span>
                    <input
                      type="checkbox"
                      data-testid={`vcard-toggle-${toggle.key}`}
                      checked={Boolean(draft[toggle.key])}
                      onChange={(e) => patchDraft({ [toggle.key]: e.target.checked })}
                      className="accent-amber-600 w-3.5 h-3.5 cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                data-testid="vcard-apply-workspace-standard-btn"
                disabled={isSaving}
                onClick={handleSaveAsWorkspaceStandard}
                style={{ backgroundColor: accentColor, color: contrastTextOnAccent }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Syncing Standard...' : 'Update Live Workspace Standard'}</span>
              </button>
            </div>
          </section>
        </div>

        {/* Right Live Sticky Preview Column */}
        <div className="xl:col-span-5 xl:sticky xl:top-4 space-y-3">
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <h4 className="text-xs font-bold uppercase font-mono text-neutral-950 dark:text-white">
                  Live VCard Preview
                </h4>
                <p className="text-[11px] text-neutral-500">
                  Changes apply immediately to this preview &amp; automated CRM dispatches.
                </p>
              </div>
              {staffCards.length > 0 && (
                <select
                  value={selectedStaffIdx}
                  onChange={(e) => setSelectedStaffIdx(Number(e.target.value) || 0)}
                  className="px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-white max-w-[170px]"
                >
                  {staffCards.map((c, idx) => (
                    <option key={c.id} value={idx}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="py-2">
              <VCardPreviewRenderer
                card={previewCard}
                standard={draft}
                businessName={businessName}
                brandAccentHex={effectiveAccentHex}
                qrValue={qrValue}
                qrModeLabel="Scan Live Digital Card"
                showDownloadQrButton={true}
              />
            </div>

            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] font-mono text-neutral-500">
              <span>
                Density: {draft.layoutDensity} · QR: {draft.qrSize.toUpperCase()}
              </span>
              <span>
                vCard Payload: {buildRfcVCardPayload({ card: previewCard, businessName, standard: draft }).split('\n').length} lines
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
