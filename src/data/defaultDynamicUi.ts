import { DynamicUiElementsState, ImageCompressionSettings } from '../types';

export const DEFAULT_IMAGE_COMPRESSION_SETTINGS: ImageCompressionSettings = {
  quality: 0.85,
  maxWidth: 1600,
  maxHeight: 1600,
  targetFormat: 'webp',
  generateSrcSet: true,
  responsiveWidths: [480, 960, 1440],
  defaultAspectRatio: 'free',
  enableCropper: true,
};

export const DEFAULT_DYNAMIC_UI_STATE: DynamicUiElementsState = {
  imageCompression: { ...DEFAULT_IMAGE_COMPRESSION_SETTINGS },
  parallaxBanner: {
    id: 'parallax-banner-main',
    enabled: true,
    eyebrow: 'Succezo Business OS · Operational Architecture',
    headline: 'Deterministic finance, inventory, and client workflows in one workspace',
    quote: 'When every sale, tax invoice, and inventory movement reconciles in real time, founders focus on growth instead of spreadsheets.',
    author: 'Raghavendra Rao',
    authorTitle: 'Principal Systems Architect · Succezo Platform',
    backgroundImageUrl:
      'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=2000&q=80',
    speed: 0.35,
    accentBadge: 'Book Architecture Walkthrough',
    stats: [
      { value: '100% Balanced', label: 'Double-Entry Core' },
      { value: '23 Languages', label: 'India & Global i18n' },
      { value: 'Offline-First', label: 'IndexedDB Outbox' },
    ],
  },

  countdownTimer: {
    id: 'countdown-timer-main',
    enabled: true,
    badge: 'Quarterly Onboarding Window',
    title: 'Q4 Managed Implementation & GST Migration Intake',
    subtitle:
      'Limited guided onboarding cohorts for retail chains, consulting practices, and distribution teams migrating from legacy spreadsheets.',
    targetDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    ctaText: 'Reserve Onboarding Slot',
    allocationSlotsTotal: 12,
    allocationSlotsClaimed: 8,
    highlightNote: 'Dedicated GST, Tally/CSV import, and POS hardware check included',
  },

  imageComparison: {
    id: 'comparison-slider-main',
    enabled: true,
    activePresetId: 'workspace-consolidation',
    title: 'Before & After: Unified Business Operations',
    subtitle:
      'Compare fragmented manual spreadsheets against a unified real-time double-entry, POS, and client portal workspace.',
    beforeImage:
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1400&q=80',
    afterImage:
      'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1400&q=80',
    beforeLabel: 'Fragmented Spreadsheets · Manual Entry',
    afterLabel: 'Succezo Business OS · Automated Ledger',
    metric: '68% Faster',
    metricLabel: 'Monthly GST close & stock reconciliation',
    presets: [
      {
        id: 'workspace-consolidation',
        label: 'Operations Consolidation',
        title: 'From Disconnected Tools to Real-Time Double-Entry Control',
        subtitle: 'Compare manual invoice tracking and spreadsheet stock counts with automated POS-to-ledger posting.',
        beforeImage:
          'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1400&q=80',
        afterImage:
          'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1400&q=80',
        beforeLabel: 'Disconnected Sheets',
        afterLabel: 'Unified Real-Time Cockpit',
        metric: '68% Faster',
        metricLabel: 'Monthly GST close cycle',
      },
      {
        id: 'architectural-restoration',
        label: 'Workspace Studio Design',
        title: 'Commercial Office & Client Lounge Buildout',
        subtitle: 'Pre-renovation commercial floorplan compared with finished acoustic client briefing suite.',
        beforeImage:
          'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1400&q=80',
        afterImage:
          'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80',
        beforeLabel: 'Raw Shell Floorplan',
        afterLabel: 'Turnkey Client Suite',
        metric: '12 Weeks',
        metricLabel: 'End-to-end project delivery',
      },
      {
        id: 'horology-finish',
        label: 'Luxury Pack: Horology',
        title: 'Bespoke Mechanical Calibre Finishing Comparison',
        subtitle: 'Optional Luxury Horology industry pack comparison: raw CNC blank vs finished mirror beveling.',
        beforeImage:
          'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1400&q=80',
        afterImage:
          'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1400&q=80',
        beforeLabel: 'CNC Milled Blank',
        afterLabel: 'Hand-Beveled Finish',
        metric: '0.01 mm',
        metricLabel: 'Optional Luxury Pack showcase',
      },
    ],
  },
};
