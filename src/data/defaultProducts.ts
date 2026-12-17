import { ProductItem } from '../types';

export const DEFAULT_PRODUCTS: ProductItem[] = [
  // 1. Core Succezo Business OS Modules & Hardware (White-label SaaS / Retail / Advisory defaults)
  {
    id: 'prod-1',
    title: 'Succezo Cloud Ledger & GST Node S.01',
    subtitle: 'Dedicated PostgreSQL + Hybrid Sync workspace deployment',
    price: 9500,
    formattedPrice: 'Rs. 9,500',
    category: 'saas_cluster',
    modality: 'boutique',
    stock: 25,
    sku: 'SUZ-CL-001',
    attributes: {
      Database: 'PostgreSQL 16 + Optional Firestore Sync',
      Compliance: 'GST CGST/SGST & IGST Audit Ready',
      Localization: 'English & Tamil Verified Live',
      Deployment: 'Docker / Cloud Run / Bare Metal',
    },
    description:
      'Production-ready single or multi-branch Business OS deployment combining double-entry bookkeeping, GST invoicing, CRM 360, and offline-first PWA sync.',
    leadTime: 'Instant automated provisioning',
    imageType: 'monolith',
    featured: true,
  },
  {
    id: 'prod-3',
    title: 'Succezo Multi-Counter POS Terminal Kit',
    subtitle: 'Thermal receipt printer, barcode scanner & offline counter bundle',
    price: 24500,
    formattedPrice: 'Rs. 24,500',
    category: 'design_edition',
    modality: 'boutique',
    stock: 14,
    sku: 'SUZ-POS-002',
    attributes: {
      Connectivity: 'Wi-Fi / Ethernet / Offline IndexedDB Outbox',
      Printing: '80mm Thermal GST Bill + UPI Dynamic QR',
      Scanner: '2D CMOS High-Speed Barcode Reader',
      Support: '12-Month Hardware & Firmware Warranty',
    },
    description:
      'Turnkey point-of-sale counter bundle engineered for Indian retail stores, clinics, and academies with zero-downtime offline bill queuing.',
    leadTime: '2–3 business days courier dispatch',
    imageType: 'prism',
    featured: true,
  },
  {
    id: 'prod-4',
    title: 'Annual Retainer & Compliance Advisory Pass',
    subtitle: 'Quarterly statutory filing audit & CA/CS workspace setup',
    price: 36000,
    formattedPrice: 'Rs. 36,000',
    category: 'saas_cluster',
    modality: 'boutique',
    stock: 40,
    sku: 'SUZ-ADV-003',
    attributes: {
      Coverage: 'GSTR-1 / 3B / TDS 26Q & MCA Checklist',
      Ledger: 'Chart of Accounts + Opening Balance Audit',
      Portal: 'Client Portal & Automated Retainer Billing',
      Format: 'Online + Regional Consultation',
    },
    description:
      'Complete onboarding retainer covering entity profile verification, HSN/SAC rate mapping, opening trial balance setup, and statutory compliance deadlines.',
    leadTime: 'Scheduled within 24 hours',
    imageType: 'monolith',
    featured: true,
  },

  // 2. High-Volume Catalog Items
  {
    id: 'prod-5',
    title: 'Local Ollama Sovereign AI Gateway Node',
    subtitle: 'Private on-premise LLM routing profile with PII redaction',
    price: 42000,
    formattedPrice: 'Rs. 42,000',
    category: 'saas_cluster',
    modality: 'catalog',
    stock: 20,
    sku: 'SUZ-AI-005',
    attributes: {
      Routing: 'Local Ollama First + Gemini Escalation',
      Governance: '4-Tier Capability Registry + Audit Logs',
      DataResidency: '100% On-Premise Option',
    },
    description:
      'Hybrid AI inference module enabling zero-egress classification, summarization, and bilingual drafting inside self-hosted Docker Compose environments.',
    leadTime: 'Instant container profile activation',
    imageType: 'monolith',
  },
  {
    id: 'prod-8',
    title: 'Succezo Academy LMS Cohort License (100 Seats)',
    subtitle: 'Google Drive document viewer, protected video & gamified XP',
    price: 18000,
    formattedPrice: 'Rs. 18,000',
    category: 'design_edition',
    modality: 'catalog',
    stock: 50,
    sku: 'SUZ-LMS-008',
    attributes: {
      Integrations: 'Google Drive Picker, Docs, Slides & YouTube',
      Tracking: 'Watch-Time Telemetry & Quiz Mastery',
      Access: 'Tiered Plan & Subscription Gating',
    },
    description:
      'Complete training and academy management add-on supporting structured learning paths, Drive resource mapping, XP badges, and subscription access control.',
    leadTime: 'Instant tenant activation',
    imageType: 'prism',
  },

  // 3. Optional Luxury / Horology Showcase Pack SKUs (Isolated for opt-in horology_luxury pack)
  {
    id: 'prod-2',
    title: 'Chronographe Tri-Axial Tourbillon No. 04',
    subtitle: 'Optional Luxury Pack: Hand-finished complication in platinum 950',
    price: 16500000,
    formattedPrice: 'Rs. 1,65,00,000',
    category: 'horology',
    modality: 'private_allocation',
    stock: 3,
    sku: 'LUX-TT-004',
    attributes: {
      Pack: 'Optional Horology Luxury Pack',
      Complication: 'Tri-Axial Spherical Tourbillon',
      Case: 'Solid Platinum 950 (39mm)',
    },
    description:
      'Optional luxury pack reference SKU illustrating high-value serialized inventory allocation and 3D stage inspection.',
    leadTime: 'Private salon allocation upon approval',
    imageType: 'chronometer',
    editionLimit: 6,
  },
];
