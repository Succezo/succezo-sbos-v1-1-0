import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Contact2,
  Copy,
  Download,
  Image as ImageIcon,
  Lock,
  Mail,
  MessageSquare,
  Palette,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { EmployeeProfile, TenantBusinessProfile } from '../types';
import { authorizedFetch } from '../utils/apiClient';
import { useI18n } from '../i18n';
import { useIndustryBranding } from '../utils/industryBrandingPresets';
import {
  buildDefaultBusinessVCardStandard,
  buildRfcVCardPayload,
  buildStaffShareSlug,
  buildStaffVCardShareUrl,
  buildVCardEmailUrl,
  buildVCardWhatsAppUrl,
  BusinessVCardStandardConfig,
  loadVCardScanEvents,
  mergeEmployeesIntoStaffVCards,
  recordVCardScanEvent,
  resolveVCardColorPalette,
  sanitizeBusinessVCardStandardConfig,
  saveVCardScanEvents,
  StaffVCardProfile,
  VCARD_COLOR_SCHEMES,
  VCARD_TEMPLATE_PRESETS,
  VCardColorSchemeId,
  VCardScanEvent,
  VCardScanEventSource,
  VCardTemplateId,
} from '../utils/staffVCardEngine';
import {
  downloadBrandedStaffQrCodePng,
  downloadStaffVCardPng,
  downloadStaffVcfFile,
  VCardPreviewRenderer,
} from './VCardPreviewRenderer';
import { VCardAnalyticsTab } from './VCardAnalyticsTab';

interface StaffVCardStudioProps {
  tenantProfile: TenantBusinessProfile;
  accentColor?: string;
  onOpenClientScanner?: () => void;
}

const FALLBACK_ROSTER_SAMPLE: EmployeeProfile[] = [
  {
    id: 'emp-001',
    employeeCode: 'SUC-EMP-101',
    name: 'Aditya Vardhan Roy',
    designation: 'Principal Operations Architect',
    department: 'Core Operations',
    email: 'aditya.roy@succezo.internal',
    phone: '+91 98201 12345',
    pan: '',
    uan: '',
    bankAccount: '',
    dateOfJoining: '2023-04-01',
    baseSalaryINR: 0,
    hraINR: 0,
    specialAllowanceINR: 0,
    epfApplicable: true,
    esiApplicable: false,
    stateForPT: 'Maharashtra',
    status: 'active',
  },
  {
    id: 'emp-002',
    employeeCode: 'SUC-EMP-102',
    name: 'Kavita Sharma',
    designation: 'Director of Client Success & Growth',
    department: 'Client Relations & Sales',
    email: 'kavita.sharma@succezo.internal',
    phone: '+91 98111 88990',
    pan: '',
    uan: '',
    bankAccount: '',
    dateOfJoining: '2023-08-15',
    baseSalaryINR: 0,
    hraINR: 0,
    specialAllowanceINR: 0,
    epfApplicable: true,
    esiApplicable: false,
    stateForPT: 'Maharashtra',
    status: 'active',
  },
  {
    id: 'emp-003',
    employeeCode: 'SUC-EMP-103',
    name: 'Vikram Seth',
    designation: 'Senior Finance & GST Lead',
    department: 'Finance & Compliance',
    email: 'vikram.seth@succezo.internal',
    phone: '+91 98333 44556',
    pan: '',
    uan: '',
    bankAccount: '',
    dateOfJoining: '2024-01-10',
    baseSalaryINR: 0,
    hraINR: 0,
    specialAllowanceINR: 0,
    epfApplicable: true,
    esiApplicable: false,
    stateForPT: 'Maharashtra',
    status: 'active',
  },
];

export const StaffVCardStudio: React.FC<StaffVCardStudioProps> = ({
  tenantProfile,
  accentColor = '#d97706',
  onOpenClientScanner,
}) => {
  const { locale } = useI18n();
  const branding = useIndustryBranding(tenantProfile, accentColor, locale);
  const effectiveAccent = branding.accentColor;
  const businessName = tenantProfile.businessName || 'Succezo Business';
  const tenantId = tenantProfile.tenantId || 'default-workspace';

  const standardStorageKey = `succezo_vcard_standard_${tenantId}`;
  const cardsStorageKey = `succezo_staff_vcards_${tenantId}`;

  const [standard, setStandard] = useState<BusinessVCardStandardConfig>(() => {
    try {
      const cached = localStorage.getItem(standardStorageKey);
      if (cached) {
        return sanitizeBusinessVCardStandardConfig(JSON.parse(cached), tenantId);
      }
    } catch {
      // Ignore storage failure
    }
    return buildDefaultBusinessVCardStandard(tenantId, `${branding.shortLabel} Official Staff Credential`);
  });

  const [cards, setCards] = useState<StaffVCardProfile[]>(() => {
    try {
      const cached = localStorage.getItem(cardsStorageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage failure
    }
    return mergeEmployeesIntoStaffVCards({
      employees: FALLBACK_ROSTER_SAMPLE,
      savedCards: [],
      tenantProfile,
    });
  });

  const [selectedCardId, setSelectedCardId] = useState<string>(() => cards[0]?.id || '');
  const [activeStudioTab, setActiveStudioTab] = useState<'studio' | 'analytics'>('studio');
  const [scanEvents, setScanEvents] = useState<VCardScanEvent[]>(() =>
    loadVCardScanEvents(tenantId, cards)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [qrPayloadMode, setQrPayloadMode] = useState<'vcf' | 'share_url'>('vcf');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSavingCard, setIsSavingCard] = useState(false);
  const [isSavingStandard, setIsSavingStandard] = useState(false);

  const persistLocalStandard = useCallback(
    (nextStd: BusinessVCardStandardConfig) => {
      try {
        localStorage.setItem(standardStorageKey, JSON.stringify(nextStd));
      } catch {
        // Ignore
      }
    },
    [standardStorageKey]
  );

  const persistLocalCards = useCallback(
    (nextCards: StaffVCardProfile[]) => {
      try {
        localStorage.setItem(cardsStorageKey, JSON.stringify(nextCards));
      } catch {
        // Ignore
      }
    },
    [cardsStorageKey]
  );

  const refreshScanEvents = useCallback(async () => {
    const localList = loadVCardScanEvents(tenantId, cards);
    try {
      const res = await authorizedFetch('/api/staff-vcards/events', {
        headers: { 'x-tenant-id': tenantId },
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.events) && json.events.length > 0) {
          const byId = new Map<string, VCardScanEvent>();
          [...(json.events as VCardScanEvent[]), ...localList].forEach((ev) => {
            if (ev?.id && !byId.has(ev.id)) byId.set(ev.id, ev);
          });
          const mergedEvents = Array.from(byId.values()).sort((a, b) =>
            String(b.timestamp).localeCompare(String(a.timestamp))
          );
          setScanEvents(mergedEvents);
          saveVCardScanEvents(tenantId, mergedEvents);
          return;
        }
      }
    } catch {
      // Fall back to local events
    }
    setScanEvents(localList);
  }, [tenantId, cards]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      authorizedFetch('/api/staff-vcards', {
        headers: { 'x-tenant-id': tenantId },
      }),
      authorizedFetch('/api/hrms/employees', {
        headers: { 'x-tenant-id': tenantId },
      }),
      authorizedFetch('/api/staff-vcards/events', {
        headers: { 'x-tenant-id': tenantId },
      }),
    ]).then(async ([vcRes, empRes, evRes]) => {
      if (!active) return;
      let persistedCards: StaffVCardProfile[] = [];
      let employeesList: EmployeeProfile[] = FALLBACK_ROSTER_SAMPLE;

      if (vcRes.status === 'fulfilled' && vcRes.value.ok) {
        try {
          const vcJson = await vcRes.value.json();
          if (Array.isArray(vcJson?.cards)) {
            persistedCards = vcJson.cards;
          }
          if (vcJson?.standard) {
            const cleanStd = sanitizeBusinessVCardStandardConfig(vcJson.standard, tenantId);
            setStandard(cleanStd);
            persistLocalStandard(cleanStd);
          }
        } catch {
          // Ignore malformed JSON
        }
      }

      if (empRes.status === 'fulfilled' && empRes.value.ok) {
        try {
          const empJson = await empRes.value.json();
          if (Array.isArray(empJson?.employees) && empJson.employees.length > 0) {
            const loaded = empJson.employees as EmployeeProfile[];
            employeesList = [
              ...loaded,
              ...FALLBACK_ROSTER_SAMPLE.filter((f) => !loaded.some((e) => e.id === f.id)),
            ];
          }
        } catch {
          // Ignore
        }
      }

      const merged = mergeEmployeesIntoStaffVCards({
        employees: employeesList,
        savedCards: persistedCards,
        tenantProfile,
      });

      if (merged.length > 0) {
        setCards(merged);
        persistLocalCards(merged);
        setSelectedCardId((prev) =>
          prev && merged.some((c) => c.id === prev) ? prev : merged[0].id
        );
      }

      const localEv = loadVCardScanEvents(tenantId, merged);
      if (evRes.status === 'fulfilled' && evRes.value.ok) {
        try {
          const evJson = await evRes.value.json();
          if (Array.isArray(evJson?.events) && evJson.events.length > 0) {
            const byId = new Map<string, VCardScanEvent>();
            [...(evJson.events as VCardScanEvent[]), ...localEv].forEach((ev) => {
              if (ev?.id && !byId.has(ev.id)) byId.set(ev.id, ev);
            });
            const combined = Array.from(byId.values()).sort((a, b) =>
              String(b.timestamp).localeCompare(String(a.timestamp))
            );
            setScanEvents(combined);
            saveVCardScanEvents(tenantId, combined);
            return;
          }
        } catch {
          // Ignore
        }
      }
      setScanEvents(localEv);
    });

    return () => {
      active = false;
    };
  }, [tenantId, tenantProfile, persistLocalCards, persistLocalStandard]);

  const activeCard = useMemo(
    () => cards.find((c) => c.id === selectedCardId) || cards[0],
    [cards, selectedCardId]
  );

  const [draftCard, setDraftCard] = useState<StaffVCardProfile>(() => activeCard);

  useEffect(() => {
    if (activeCard) {
      setDraftCard(activeCard);
    }
  }, [activeCard]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.designation.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.employeeCode.toLowerCase().includes(q)
    );
  }, [cards, searchQuery]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.succezo.internal';

  const shareUrl = useMemo(() => {
    if (!draftCard) return origin;
    return buildStaffVCardShareUrl({
      origin,
      card: draftCard,
      standard,
      businessName,
      brandAccentHex: effectiveAccent,
    });
  }, [origin, draftCard, standard, businessName, effectiveAccent]);

  const rfcVcfPayload = useMemo(() => {
    if (!draftCard) return '';
    return buildRfcVCardPayload({
      card: draftCard,
      businessName,
      standard,
    });
  }, [draftCard, businessName, standard]);

  const activeQrValue = qrPayloadMode === 'vcf' ? rfcVcfPayload : shareUrl;

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const handleUpdateStandard = async (patch: Partial<BusinessVCardStandardConfig>) => {
    const nextStd = sanitizeBusinessVCardStandardConfig({ ...standard, ...patch }, tenantId);
    setStandard(nextStd);
    persistLocalStandard(nextStd);
    setIsSavingStandard(true);
    try {
      const res = await authorizedFetch('/api/staff-vcards/standard', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify({ standard: nextStd }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.standard) {
          const serverStd = sanitizeBusinessVCardStandardConfig(json.standard, tenantId);
          setStandard(serverStd);
          persistLocalStandard(serverStd);
        }
      }
      showNotice('Company vCard template & color scheme applied across all staff cards.');
    } catch {
      showNotice('Updated company vCard standard locally.');
    } finally {
      setIsSavingStandard(false);
    }
  };

  const handleSaveStaffCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftCard?.fullName?.trim()) return;
    setIsSavingCard(true);
    const updatedCard: StaffVCardProfile = {
      ...draftCard,
      tenantId,
      fullName: draftCard.fullName.trim(),
      shareSlug: buildStaffShareSlug(draftCard.fullName, draftCard.employeeCode),
      updatedAt: new Date().toISOString(),
    };

    const nextList = cards.some((c) => c.id === updatedCard.id)
      ? cards.map((c) => (c.id === updatedCard.id ? updatedCard : c))
      : [updatedCard, ...cards];
    setCards(nextList);
    persistLocalCards(nextList);
    setSelectedCardId(updatedCard.id);

    try {
      const res = await authorizedFetch('/api/staff-vcards', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify({ card: updatedCard }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.card) {
          const synced = nextList.map((c) => (c.id === updatedCard.id ? json.card : c));
          setCards(synced);
          persistLocalCards(synced);
        }
      }
      showNotice(`Saved staff vCard for ${updatedCard.fullName}.`);
    } catch {
      showNotice(`Saved ${updatedCard.fullName}'s vCard locally.`);
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleCreateBlankStaffCard = () => {
    const seq = cards.length + 101;
    const newId = `vcard-${Date.now().toString(36)}`;
    const defaultAddr = [tenantProfile.addressLine, tenantProfile.city, tenantProfile.state, tenantProfile.pincode]
      .filter(Boolean)
      .join(', ');
    const created: StaffVCardProfile = {
      id: newId,
      tenantId,
      employeeCode: `STAFF-${seq}`,
      fullName: 'New Staff Member',
      designation: 'Client Advisor',
      department: 'Operations',
      email: tenantProfile.supportEmail || 'team@business.in',
      phone: tenantProfile.supportPhone || '+91 98000 00000',
      branchCity: tenantProfile.city || 'India',
      officeAddress: defaultAddr,
      websiteUrl: tenantProfile.websiteUrl || '',
      isActive: true,
      shareSlug: `staff-${seq}`,
      updatedAt: new Date().toISOString(),
    };
    const nextCards = [created, ...cards];
    setCards(nextCards);
    persistLocalCards(nextCards);
    setSelectedCardId(created.id);
    setDraftCard(created);
    showNotice('Created new staff vCard draft. Edit details and save.');
  };

  const handleDeleteStaffCard = async (cardId: string) => {
    if (cards.length <= 1) {
      showNotice('Keep at least one active staff vCard in the directory.');
      return;
    }
    const remaining = cards.filter((c) => c.id !== cardId);
    setCards(remaining);
    persistLocalCards(remaining);
    setSelectedCardId(remaining[0].id);
    try {
      await authorizedFetch(`/api/staff-vcards/${encodeURIComponent(cardId)}`, {
        method: 'DELETE',
        headers: { 'x-tenant-id': tenantId },
      });
    } catch {
      // Ignore if card was only drafted locally
    }
    showNotice('Removed staff vCard.');
  };

  const logScanEvent = useCallback(
    (
      eventSource: VCardScanEventSource,
      overrideCity?: string,
      overrideRegion?: string,
      cardOverride?: StaffVCardProfile
    ) => {
      const targetCard = cardOverride || draftCard || cards[0];
      if (!targetCard) return;
      const { event, updatedEvents } = recordVCardScanEvent({
        tenantId,
        cardId: targetCard.id,
        staffName: targetCard.fullName,
        employeeCode: targetCard.employeeCode,
        eventSource,
        originCity: overrideCity || targetCard.branchCity,
        originRegion: overrideRegion,
        existingEvents: scanEvents,
      });
      setScanEvents(updatedEvents);
      void authorizedFetch('/api/staff-vcards/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify({ event }),
      }).catch(() => {});
    },
    [tenantId, draftCard, cards, scanEvents]
  );

  const handleCopyShareLink = async () => {
    logScanEvent('share_link_open');
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedLink(true);
        showNotice('Shareable digital vCard URL copied to clipboard.');
        setTimeout(() => setCopiedLink(false), 2400);
      }
    } catch {
      showNotice('Clipboard access unavailable in this browser context.');
    }
  };

  const handleNativeShare = async () => {
    if (!draftCard) return;
    logScanEvent('share_link_open');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${draftCard.fullName} — ${businessName}`,
          text: `${draftCard.fullName} (${draftCard.designation}) | ${draftCard.phone} | ${draftCard.email}`,
          url: shareUrl,
        });
        showNotice('Shared via system share sheet.');
        return;
      } catch {
        // Fallback to link copy
      }
    }
    await handleCopyShareLink();
  };

  const handleDownloadQrPng = async () => {
    if (!draftCard) return;
    logScanEvent('qr_download');
    await downloadBrandedStaffQrCodePng({
      card: draftCard,
      standard,
      businessName,
      brandAccentHex: effectiveAccent,
      qrValue: activeQrValue,
      qrModeLabel: qrPayloadMode === 'vcf' ? 'Scan .vcf Contact' : 'Scan Web Card',
    });
    showNotice('Downloaded clean branded QR code PNG for print & sharing.');
  };

  const whatsappUrl = draftCard
    ? buildVCardWhatsAppUrl({ card: draftCard, businessName, shareUrl })
    : '#';
  const emailUrl = draftCard
    ? buildVCardEmailUrl({ card: draftCard, businessName, shareUrl })
    : '#';

  const activeTemplateMeta =
    VCARD_TEMPLATE_PRESETS.find((t) => t.id === standard.templateId) || VCARD_TEMPLATE_PRESETS[0];
  const activeSchemeMeta = resolveVCardColorPalette(standard.colorSchemeId, effectiveAccent);

  return (
    <div data-testid="staff-vcard-studio" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <Contact2 className="w-5 h-5 shrink-0" style={{ color: effectiveAccent }} />
            <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
              Staff vCard Studio &amp; Brand Standardizer
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Issue and share verified team business cards synced with HRMS. Layout and color customization are locked to standardized corporate templates and palettes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Studio vs Analytics Tab Switcher */}
          <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-0.5 font-mono">
            <button
              type="button"
              data-testid="vcard-tab-studio"
              onClick={() => setActiveStudioTab('studio')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                activeStudioTab === 'studio'
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <Contact2 className="w-3.5 h-3.5 shrink-0" />
              <span>Studio</span>
            </button>
            <button
              type="button"
              data-testid="vcard-tab-analytics"
              onClick={() => setActiveStudioTab('analytics')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                activeStudioTab === 'analytics'
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Analytics ({scanEvents.length})</span>
            </button>
          </div>

          {activeStudioTab === 'studio' && (
            <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-0.5 font-mono">
              <button
                type="button"
                data-testid="vcard-qr-mode-vcf"
                onClick={() => setQrPayloadMode('vcf')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  qrPayloadMode === 'vcf'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                QR: Direct Contact (.vcf)
              </button>
              <button
                type="button"
                data-testid="vcard-qr-mode-url"
                onClick={() => setQrPayloadMode('share_url')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  qrPayloadMode === 'share_url'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                QR: Share Link
              </button>
            </div>
          )}

          {onOpenClientScanner && (
            <button
              type="button"
              data-testid="studio-scan-client-vcard-btn"
              onClick={onOpenClientScanner}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 font-semibold cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap shrink-0"
            >
              <ScanLine className="w-3.5 h-3.5 shrink-0" style={{ color: effectiveAccent }} />
              <span>Scan Client vCard</span>
            </button>
          )}

          <button
            type="button"
            data-testid="add-staff-vcard-btn"
            onClick={() => {
              setActiveStudioTab('studio');
              handleCreateBlankStaffCard();
            }}
            style={{ backgroundColor: effectiveAccent, color: branding.contrastTextOnAccent }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Staff vCard</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="px-3.5 py-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-900 dark:text-emerald-200">
          {statusNotice}
        </div>
      )}

      {activeStudioTab === 'analytics' ? (
        <VCardAnalyticsTab
          cards={cards}
          events={scanEvents}
          accentColor={effectiveAccent}
          contrastTextOnAccent={branding.contrastTextOnAccent}
          onRefreshEvents={() => void refreshScanEvents()}
          onSimulateScan={(targetCardId, city, region) => {
            const matchedCard = cards.find((c) => c.id === targetCardId) || draftCard || cards[0];
            logScanEvent('qr_scan', city, region, matchedCard);
            showNotice(`Recorded QR scan for ${matchedCard?.fullName || 'Staff'} from ${city} (${region}).`);
          }}
        />
      ) : (
      /* Main Two-Column Studio */
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Staff Directory & Profile Details */}
        <div className="xl:col-span-5 space-y-5">
          {/* Team Roster Selector */}
          <section className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Staff Directory ({cards.length})
              </h3>
              <span className="text-[11px] font-mono text-neutral-500">
                Select staff to issue or share
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by staff name, designation, ID..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-950 dark:text-white"
              />
            </div>

            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-60 overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-lg">
              {filteredCards.map((c) => {
                const isSelected = c.id === activeCard?.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-testid={`staff-vcard-list-item-${c.id}`}
                    onClick={() => setSelectedCardId(c.id)}
                    className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50 text-neutral-800 dark:text-neutral-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{c.fullName}</div>
                      <div className="text-[11px] text-neutral-500 truncate">
                        {c.designation} · {c.department}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-neutral-500 shrink-0">
                      {c.employeeCode}
                    </span>
                  </button>
                );
              })}
              {filteredCards.length === 0 && (
                <div className="p-4 text-center text-xs text-neutral-500">
                  No staff member matches "{searchQuery}".
                </div>
              )}
            </div>
          </section>

          {/* Selected Staff Card Details Form */}
          {draftCard && (
            <form
              onSubmit={handleSaveStaffCard}
              className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                  Staff Card Details
                </h3>
                <button
                  type="button"
                  onClick={() => void handleDeleteStaffCard(draftCard.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    data-testid="staff-vcard-input-name"
                    value={draftCard.fullName}
                    onChange={(e) => setDraftCard({ ...draftCard, fullName: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Employee Code
                  </label>
                  <input
                    type="text"
                    value={draftCard.employeeCode}
                    onChange={(e) => setDraftCard({ ...draftCard, employeeCode: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Designation / Title
                  </label>
                  <input
                    type="text"
                    value={draftCard.designation}
                    onChange={(e) => setDraftCard({ ...draftCard, designation: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={draftCard.department}
                    onChange={(e) => setDraftCard({ ...draftCard, department: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Work Phone
                  </label>
                  <input
                    type="text"
                    data-testid="staff-vcard-input-phone"
                    value={draftCard.phone}
                    onChange={(e) => setDraftCard({ ...draftCard, phone: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Work Email
                  </label>
                  <input
                    type="email"
                    data-testid="staff-vcard-input-email"
                    value={draftCard.email}
                    onChange={(e) => setDraftCard({ ...draftCard, email: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Branch / Office Address
                </label>
                <input
                  type="text"
                  value={draftCard.officeAddress || ''}
                  onChange={(e) => setDraftCard({ ...draftCard, officeAddress: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Business Website
                  </label>
                  <input
                    type="url"
                    value={draftCard.websiteUrl || ''}
                    onChange={(e) => setDraftCard({ ...draftCard, websiteUrl: e.target.value })}
                    placeholder="https://example.com"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    LinkedIn Profile (Optional)
                  </label>
                  <input
                    type="url"
                    value={draftCard.linkedinUrl || ''}
                    onChange={(e) => setDraftCard({ ...draftCard, linkedinUrl: e.target.value })}
                    placeholder="https://linkedin.com/in/..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  data-testid="save-staff-vcard-btn"
                  disabled={isSavingCard}
                  style={{ backgroundColor: effectiveAccent, color: branding.contrastTextOnAccent }}
                  className="px-4 py-2 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {isSavingCard ? 'Saving...' : 'Save Staff vCard'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right Column: Business Template & Color Scheme Standardizer + Live Preview & Sharing */}
        <div className="xl:col-span-7 space-y-5">
          {/* Organization Standardizer (Strictly Template & Color Schemes Only) */}
          <section
            data-testid="vcard-business-standardizer"
            className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" style={{ color: effectiveAccent }} />
                  <span>Business Card Standard (Template &amp; Color Schemes Only)</span>
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Configure one official layout and palette applied consistently to every staff member in {businessName}.
                </p>
              </div>
              <span className="text-[11px] font-mono text-neutral-500 whitespace-nowrap shrink-0">
                {isSavingStandard ? 'Saving standard...' : `${activeTemplateMeta.name} · ${activeSchemeMeta.name}`}
              </span>
            </div>

            {/* Template Picker */}
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase text-neutral-500">
                01. Official Business Template
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {VCARD_TEMPLATE_PRESETS.map((tpl) => {
                  const active = standard.templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      data-testid={`vcard-template-option-${tpl.id}`}
                      onClick={() => void handleUpdateStandard({ templateId: tpl.id as VCardTemplateId })}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                        active
                          ? 'border-neutral-950 dark:border-white bg-neutral-100 dark:bg-neutral-900'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-neutral-950 dark:text-white">
                          {tpl.name}
                        </span>
                        <span className="text-[10px] font-mono uppercase text-neutral-500">
                          {tpl.orientation}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-1 leading-snug">
                        {tpl.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Curated Color Schemes */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-neutral-500">
                <Palette className="w-3.5 h-3.5" />
                <span>02. Official Color Scheme</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {VCARD_COLOR_SCHEMES.map((scheme) => {
                  const resolved = resolveVCardColorPalette(scheme.id, effectiveAccent);
                  const active = standard.colorSchemeId === scheme.id;
                  return (
                    <button
                      key={scheme.id}
                      type="button"
                      data-testid={`vcard-color-option-${scheme.id}`}
                      onClick={() =>
                        void handleUpdateStandard({ colorSchemeId: scheme.id as VCardColorSchemeId })
                      }
                      className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors flex items-center gap-2.5 ${
                        active
                          ? 'border-neutral-950 dark:border-white bg-neutral-100 dark:bg-neutral-900'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-md border shrink-0 flex items-center justify-center"
                        style={{
                          backgroundColor: resolved.bgHex,
                          borderColor: resolved.borderHex,
                        }}
                      >
                        <span
                          className="w-3 h-3 rounded-sm"
                          style={{ backgroundColor: resolved.accentHex }}
                        />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold text-neutral-950 dark:text-white truncate text-[11px]">
                          {scheme.name}
                        </span>
                        <span className="block text-[10px] font-mono text-neutral-500 truncate">
                          {resolved.isDarkSurface ? 'Dark Stock' : 'Light Stock'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Standardized Field Visibility & Tagline */}
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-neutral-700 dark:text-neutral-300">
                  <input
                    type="checkbox"
                    checked={standard.showEmployeeCode}
                    onChange={(e) =>
                      void handleUpdateStandard({ showEmployeeCode: e.target.checked })
                    }
                  />
                  <span>Employee ID</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-neutral-700 dark:text-neutral-300">
                  <input
                    type="checkbox"
                    checked={standard.showBranchAddress}
                    onChange={(e) =>
                      void handleUpdateStandard({ showBranchAddress: e.target.checked })
                    }
                  />
                  <span>Office Address</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-neutral-700 dark:text-neutral-300">
                  <input
                    type="checkbox"
                    checked={standard.showWebsite}
                    onChange={(e) => void handleUpdateStandard({ showWebsite: e.target.checked })}
                  />
                  <span>Website</span>
                </label>
              </div>

              <div className="flex items-center gap-2 sm:w-64">
                <input
                  type="text"
                  value={standard.companyTagline}
                  onChange={(e) =>
                    setStandard((prev) => ({ ...prev, companyTagline: e.target.value }))
                  }
                  onBlur={() =>
                    void handleUpdateStandard({ companyTagline: standard.companyTagline })
                  }
                  placeholder="Company card tagline"
                  className="w-full px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                />
              </div>
            </div>
          </section>

          {/* Live Branded vCard Stage & Share Controls */}
          {draftCard && (
            <section className="p-5 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono uppercase text-neutral-500">
                  Live Standardized Preview
                </span>
                <span className="font-mono text-neutral-500">
                  {qrPayloadMode === 'vcf' ? 'Scan QR to Save to Phone Contacts' : 'Scan QR for Interactive Card'}
                </span>
              </div>

              <VCardPreviewRenderer
                card={draftCard}
                standard={standard}
                businessName={businessName}
                brandAccentHex={effectiveAccent}
                qrValue={activeQrValue}
                qrModeLabel={qrPayloadMode === 'vcf' ? 'Scan .vcf Contact' : 'Scan Web Card'}
                onQrCodeDownloaded={() => {
                  logScanEvent('qr_download');
                  showNotice('Downloaded clean branded QR code PNG for print & sharing.');
                }}
              />

              {/* Share & Download Dock */}
              <div
                data-testid="vcard-share-actions"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono"
              >
                <button
                  type="button"
                  data-testid="download-staff-vcf-btn"
                  onClick={() => {
                    logScanEvent('vcf_download');
                    downloadStaffVcfFile({
                      card: draftCard,
                      standard,
                      businessName,
                    });
                    showNotice(`Downloaded ${draftCard.fullName} (.vcf) contact file.`);
                  }}
                  style={{ backgroundColor: effectiveAccent, color: branding.contrastTextOnAccent }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg font-bold cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Save .vcf</span>
                </button>

                <button
                  type="button"
                  data-testid="download-staff-card-png-btn"
                  onClick={() => {
                    void downloadStaffVCardPng({
                      card: draftCard,
                      standard,
                      businessName,
                      brandAccentHex: effectiveAccent,
                      qrValue: activeQrValue,
                    });
                    showNotice('Exported high-resolution business card PNG.');
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Card PNG</span>
                </button>

                <button
                  type="button"
                  data-testid="copy-staff-vcard-link-btn"
                  onClick={() => void handleCopyShareLink()}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>

                <button
                  type="button"
                  data-testid="native-share-vcard-btn"
                  onClick={() => void handleNativeShare()}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Share</span>
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="whatsapp-share-vcard-link"
                  onClick={() => logScanEvent('share_link_open')}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={emailUrl}
                  data-testid="email-share-vcard-link"
                  onClick={() => logScanEvent('share_link_open')}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>Email</span>
                </a>

                <button
                  type="button"
                  data-testid="download-staff-qr-code-dock-btn"
                  onClick={() => void handleDownloadQrPng()}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span>Download QR Code</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined') window.print();
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-neutral-900 dark:bg-neutral-800 text-white border border-neutral-700 cursor-pointer hover:bg-neutral-800 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>Print</span>
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
