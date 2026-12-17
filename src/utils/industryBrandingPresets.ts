import React, { useMemo } from 'react';
import {
  Baby,
  Briefcase,
  Building2,
  CalendarCheck,
  Car,
  Cpu,
  Dumbbell,
  Eye,
  Factory,
  Gem,
  GraduationCap,
  HardHat,
  Hotel,
  Milk,
  Package,
  Pill,
  Plane,
  Printer,
  Scale,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Stethoscope,
  Store,
  Sun,
  TrendingUp,
  Truck,
  UtensilsCrossed,
  Warehouse,
  Watch,
  Wrench,
} from 'lucide-react';
import { INDUSTRY_PACKS, IndustryClusterId, IndustryPackId } from '../data/industryPacks';
import type { TenantBusinessProfile } from '../types';

export type IndustryIconComponent = React.ComponentType<{
  className?: string;
  style?: React.CSSProperties;
}>;

export interface IndustryTerminology {
  customerSingular: string;
  customerPlural: string;
  orderSingular: string;
  unitSingular: string;
  crmLabel: string;
  cockpitHeadingPrefix: string;
}

export interface IndustryBrandingPreset {
  packId: IndustryPackId;
  sectorTitle: string;
  shortLabel: string;
  cluster: IndustryClusterId;
  iconName: string;
  icon: IndustryIconComponent;
  primaryAccentHex: string;
  secondaryAccentHex: string;
  tertiaryAccentHex: string;
  contrastTextOnAccent: '#FFFFFF' | '#0A0A0A';
  surfaceTintClass: string;
  accentTextClass: string;
  borderAccentClass: string;
  primaryMetricTitle: string;
  kpiUnitLabel: string;
  recommendedHeroNote: string;
  terminology: IndustryTerminology;
}

interface PresetSeed {
  shortLabel: string;
  iconName: string;
  icon: IndustryIconComponent;
  primaryAccentHex: string;
  secondaryAccentHex: string;
  tertiaryAccentHex: string;
  surfaceTintClass: string;
  accentTextClass: string;
  borderAccentClass: string;
  primaryMetricTitle: string;
  kpiUnitLabel: string;
  recommendedHeroNote: string;
}

const PRESET_SEEDS: Record<IndustryPackId, PresetSeed> = {
  solo_consultant: {
    shortLabel: 'Advisory & Solo OS',
    iconName: 'Briefcase',
    icon: Briefcase,
    primaryAccentHex: '#4338CA',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-indigo-50/60 dark:bg-indigo-950/20',
    accentTextClass: 'text-indigo-700 dark:text-indigo-300',
    borderAccentClass: 'border-indigo-200 dark:border-indigo-900',
    primaryMetricTitle: 'Retainer Realization & Utilization',
    kpiUnitLabel: 'Utilization %',
    recommendedHeroNote: 'Advisory billing, SHA-256 contracts, and GST compliance tracking.',
  },
  retail_pos: {
    shortLabel: 'Retail Counter POS',
    iconName: 'Store',
    icon: Store,
    primaryAccentHex: '#0F766E',
    secondaryAccentHex: '#2563EB',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-teal-50/60 dark:bg-teal-950/20',
    accentTextClass: 'text-teal-700 dark:text-teal-300',
    borderAccentClass: 'border-teal-200 dark:border-teal-900',
    primaryMetricTitle: 'Inventory Turnover',
    kpiUnitLabel: 'Turns / Month',
    recommendedHeroNote: 'Counter barcode checkout synchronized with warehouse reorder levels.',
  },
  services_booking: {
    shortLabel: 'Clinic & Field Service',
    iconName: 'CalendarCheck',
    icon: CalendarCheck,
    primaryAccentHex: '#0284C7',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-sky-50/60 dark:bg-sky-950/20',
    accentTextClass: 'text-sky-700 dark:text-sky-300',
    borderAccentClass: 'border-sky-200 dark:border-sky-900',
    primaryMetricTitle: 'Slot Utilization & On-Site SLA',
    kpiUnitLabel: 'Occupancy %',
    recommendedHeroNote: 'Buffer-locked calendars, field GPS guards, and direct job billing.',
  },
  wholesale_distribution: {
    shortLabel: 'Wholesale & B2B Trade',
    iconName: 'Warehouse',
    icon: Warehouse,
    primaryAccentHex: '#1D4ED8',
    secondaryAccentHex: '#059669',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-blue-50/60 dark:bg-blue-950/20',
    accentTextClass: 'text-blue-700 dark:text-blue-300',
    borderAccentClass: 'border-blue-200 dark:border-blue-900',
    primaryMetricTitle: '3-Way PO Fill & DSO Cycle',
    kpiUnitLabel: 'Fill Rate %',
    recommendedHeroNote: 'PO-to-GRN verification, HSN slabs, and B2B aging receivables.',
  },
  manufacturing_lite: {
    shortLabel: 'Shop-Floor Manufacturing',
    iconName: 'Factory',
    icon: Factory,
    primaryAccentHex: '#334155',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#DC2626',
    surfaceTintClass: 'bg-slate-100/70 dark:bg-slate-900/40',
    accentTextClass: 'text-slate-700 dark:text-slate-300',
    borderAccentClass: 'border-slate-300 dark:border-slate-700',
    primaryMetricTitle: 'Production Yield & BoM Throughput',
    kpiUnitLabel: 'OEE Yield %',
    recommendedHeroNote: 'Raw-material consumption logs, scrap reversal, and dispatch challans.',
  },
  education_lms: {
    shortLabel: 'EdTech & Coaching LMS',
    iconName: 'GraduationCap',
    icon: GraduationCap,
    primaryAccentHex: '#1D4ED8',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-blue-50/60 dark:bg-blue-950/20',
    accentTextClass: 'text-blue-700 dark:text-blue-300',
    borderAccentClass: 'border-blue-200 dark:border-blue-900',
    primaryMetricTitle: 'Cohort Enrollment & Completion Velocity',
    kpiUnitLabel: 'Completions / Wk',
    recommendedHeroNote: 'Adaptive milestone gating, Drive media packs, and certificate seals.',
  },
  horology_luxury: {
    shortLabel: 'Luxury Atelier & 3D',
    iconName: 'Watch',
    icon: Watch,
    primaryAccentHex: '#B45309',
    secondaryAccentHex: '#1E293B',
    tertiaryAccentHex: '#0F766E',
    surfaceTintClass: 'bg-amber-50/60 dark:bg-amber-950/20',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
    borderAccentClass: 'border-amber-200 dark:border-amber-900',
    primaryMetricTitle: 'Private Allocation & Atelier Velocity',
    kpiUnitLabel: 'Allocation INR',
    recommendedHeroNote: 'Bespoke 3D showcase with private salon concierge scheduling.',
  },
  fmcg_distribution: {
    shortLabel: 'FMCG & Superstockist',
    iconName: 'Package',
    icon: Package,
    primaryAccentHex: '#0F766E',
    secondaryAccentHex: '#D97706',
    tertiaryAccentHex: '#2563EB',
    surfaceTintClass: 'bg-teal-50/60 dark:bg-teal-950/20',
    accentTextClass: 'text-teal-700 dark:text-teal-300',
    borderAccentClass: 'border-teal-200 dark:border-teal-900',
    primaryMetricTitle: 'Inventory Turnover',
    kpiUnitLabel: 'Turns / Month',
    recommendedHeroNote: 'High-velocity beat replenishment, batch expiry audit, and scheme payouts.',
  },
  pharma_medical: {
    shortLabel: 'Pharma & Chemist FEFO',
    iconName: 'Pill',
    icon: Pill,
    primaryAccentHex: '#0F766E',
    secondaryAccentHex: '#0284C7',
    tertiaryAccentHex: '#DC2626',
    surfaceTintClass: 'bg-emerald-50/60 dark:bg-emerald-950/20',
    accentTextClass: 'text-emerald-700 dark:text-emerald-300',
    borderAccentClass: 'border-emerald-200 dark:border-emerald-900',
    primaryMetricTitle: 'FEFO Batch Turnover & Expiry Lockout',
    kpiUnitLabel: 'Clean Lots %',
    recommendedHeroNote: 'Schedule-H traceability, zero-expired dispense guards, and batch recalls.',
  },
  healthcare_clinic: {
    shortLabel: 'Hospital & OPD Clinic',
    iconName: 'Stethoscope',
    icon: Stethoscope,
    primaryAccentHex: '#0369A1',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-sky-50/60 dark:bg-sky-950/20',
    accentTextClass: 'text-sky-700 dark:text-sky-300',
    borderAccentClass: 'border-sky-200 dark:border-sky-900',
    primaryMetricTitle: 'OPD Throughput & Consultation SLA',
    kpiUnitLabel: 'Visits / Day',
    recommendedHeroNote: 'Doctor slot locking, clinical pharmacy sync, and TPA settlement ledger.',
  },
  product_service_amc: {
    shortLabel: 'Product + AMC Renewals',
    iconName: 'Wrench',
    icon: Wrench,
    primaryAccentHex: '#4338CA',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-indigo-50/60 dark:bg-indigo-950/20',
    accentTextClass: 'text-indigo-700 dark:text-indigo-300',
    borderAccentClass: 'border-indigo-200 dark:border-indigo-900',
    primaryMetricTitle: 'AMC Renewal Retention & Ticket Closure',
    kpiUnitLabel: 'Renewal %',
    recommendedHeroNote: 'Serialized hardware dispatch linked to recurring PM schedules.',
  },
  traders_mandi: {
    shortLabel: 'Mandi & Commodity Trade',
    iconName: 'Scale',
    icon: Scale,
    primaryAccentHex: '#B45309',
    secondaryAccentHex: '#047857',
    tertiaryAccentHex: '#1D4ED8',
    surfaceTintClass: 'bg-amber-50/60 dark:bg-amber-950/20',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
    borderAccentClass: 'border-amber-200 dark:border-amber-900',
    primaryMetricTitle: 'Quintal Trading Volume & Patti Margin',
    kpiUnitLabel: 'Quintals / Wk',
    recommendedHeroNote: 'Moisture weight deductions, auction patti billing, and APMC ledgers.',
  },
  b2b_enterprise: {
    shortLabel: 'B2B Enterprise Supply',
    iconName: 'Building2',
    icon: Building2,
    primaryAccentHex: '#1E40AF',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-blue-50/60 dark:bg-blue-950/20',
    accentTextClass: 'text-blue-700 dark:text-blue-300',
    borderAccentClass: 'border-blue-200 dark:border-blue-900',
    primaryMetricTitle: 'Enterprise Order Pipeline & Credit Days',
    kpiUnitLabel: 'Pipeline INR',
    recommendedHeroNote: 'Contract price tiers, e-Way/PO reconciliation, and collection aging.',
  },
  b2c_d2c_brand: {
    shortLabel: 'B2C / D2C Commerce',
    iconName: 'ShoppingBag',
    icon: ShoppingBag,
    primaryAccentHex: '#BE123C',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-rose-50/60 dark:bg-rose-950/20',
    accentTextClass: 'text-rose-700 dark:text-rose-300',
    borderAccentClass: 'border-rose-200 dark:border-rose-900',
    primaryMetricTitle: 'Inventory Turnover',
    kpiUnitLabel: 'Turns / Month',
    recommendedHeroNote: 'Prepaid COD split, RMA return quarantine, and omnichannel conversion.',
  },
  automobile_garage: {
    shortLabel: 'Auto Garage & Bay Ops',
    iconName: 'Car',
    icon: Car,
    primaryAccentHex: '#334155',
    secondaryAccentHex: '#D97706',
    tertiaryAccentHex: '#0F766E',
    surfaceTintClass: 'bg-slate-100/70 dark:bg-slate-900/40',
    accentTextClass: 'text-slate-700 dark:text-slate-300',
    borderAccentClass: 'border-slate-300 dark:border-slate-700',
    primaryMetricTitle: 'Bay Job-Card Velocity & Parts Attach',
    kpiUnitLabel: 'Jobs / Day',
    recommendedHeroNote: 'RC/VIN vehicle job cards, labor vs spare tax splits, and bay KPIs.',
  },
  electronics_serial: {
    shortLabel: 'Electronics & IMEI Serial',
    iconName: 'Cpu',
    icon: Cpu,
    primaryAccentHex: '#2563EB',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#DC2626',
    surfaceTintClass: 'bg-blue-50/60 dark:bg-blue-950/20',
    accentTextClass: 'text-blue-700 dark:text-blue-300',
    borderAccentClass: 'border-blue-200 dark:border-blue-900',
    primaryMetricTitle: 'Serialized Stock Turnover & Warranty RMA',
    kpiUnitLabel: 'Turns / Month',
    recommendedHeroNote: 'IMEI/serial invoice lock, DOA swap tracking, and margin schemes.',
  },
  farming_agrotech: {
    shortLabel: 'Farming, FPO & Cold-Chain',
    iconName: 'Sprout',
    icon: Sprout,
    primaryAccentHex: '#047857',
    secondaryAccentHex: '#D97706',
    tertiaryAccentHex: '#0284C7',
    surfaceTintClass: 'bg-emerald-50/60 dark:bg-emerald-950/20',
    accentTextClass: 'text-emerald-700 dark:text-emerald-300',
    borderAccentClass: 'border-emerald-200 dark:border-emerald-900',
    primaryMetricTitle: 'Harvest Procurement & Cold-Room Fill',
    kpiUnitLabel: 'Metric Tons',
    recommendedHeroNote: 'Crop advisory, input kit distribution, and cold-storage lot ledgers.',
  },
  dairy_cooperative: {
    shortLabel: 'Dairy & Fat/SNF Collection',
    iconName: 'Milk',
    icon: Milk,
    primaryAccentHex: '#0284C7',
    secondaryAccentHex: '#059669',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-sky-50/60 dark:bg-sky-950/20',
    accentTextClass: 'text-sky-700 dark:text-sky-300',
    borderAccentClass: 'border-sky-200 dark:border-sky-900',
    primaryMetricTitle: 'Milk Pour Yield & Fat/SNF Quality',
    kpiUnitLabel: 'Liters / Day',
    recommendedHeroNote: 'AM/PM Fat-SNF rate chart grading, member cycles, and spoilage control.',
  },
  gym_fitness: {
    shortLabel: 'Gym & Studio Memberships',
    iconName: 'Dumbbell',
    icon: Dumbbell,
    primaryAccentHex: '#DC2626',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-red-50/60 dark:bg-red-950/20',
    accentTextClass: 'text-red-700 dark:text-red-300',
    borderAccentClass: 'border-red-200 dark:border-red-900',
    primaryMetricTitle: 'Active Member Check-Ins & Renewals',
    kpiUnitLabel: 'Retention %',
    recommendedHeroNote: 'Biometric turnstile access, freeze controls, and PT commission splits.',
  },
  department_store: {
    shortLabel: 'Supermarket & Dept Store',
    iconName: 'ShoppingCart',
    icon: ShoppingCart,
    primaryAccentHex: '#0F766E',
    secondaryAccentHex: '#2563EB',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-teal-50/60 dark:bg-teal-950/20',
    accentTextClass: 'text-teal-700 dark:text-teal-300',
    borderAccentClass: 'border-teal-200 dark:border-teal-900',
    primaryMetricTitle: 'Inventory Turnover',
    kpiUnitLabel: 'Turns / Month',
    recommendedHeroNote: 'Multi-lane barcode speed, multi-rate GST slabs, and shrinkage tracking.',
  },
  kids_maternity: {
    shortLabel: 'Kids & Maternity Retail',
    iconName: 'Baby',
    icon: Baby,
    primaryAccentHex: '#BE123C',
    secondaryAccentHex: '#0284C7',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-rose-50/60 dark:bg-rose-950/20',
    accentTextClass: 'text-rose-700 dark:text-rose-300',
    borderAccentClass: 'border-rose-200 dark:border-rose-900',
    primaryMetricTitle: 'Inventory Turnover',
    kpiUnitLabel: 'Turns / Month',
    recommendedHeroNote: 'Age-size matrix stock velocity, baby-safe recall tracking, and milestone CRM.',
  },
  fashion_apparel: {
    shortLabel: 'Fashion & Apparel Matrix',
    iconName: 'Shirt',
    icon: Shirt,
    primaryAccentHex: '#9333EA',
    secondaryAccentHex: '#BE123C',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-purple-50/60 dark:bg-purple-950/20',
    accentTextClass: 'text-purple-700 dark:text-purple-300',
    borderAccentClass: 'border-purple-200 dark:border-purple-900',
    primaryMetricTitle: 'Inventory Turnover & Season Sell-Through',
    kpiUnitLabel: 'Sell-Through %',
    recommendedHeroNote: 'Size/color variant heatmaps, 5%/12% price GST rules, and exchange RMA.',
  },
  restaurant_cloud_kitchen: {
    shortLabel: 'Dining & Cloud Kitchen',
    iconName: 'UtensilsCrossed',
    icon: UtensilsCrossed,
    primaryAccentHex: '#C2410C',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-orange-50/60 dark:bg-orange-950/20',
    accentTextClass: 'text-orange-700 dark:text-orange-300',
    borderAccentClass: 'border-orange-200 dark:border-orange-900',
    primaryMetricTitle: 'Table Turn & KOT Kitchen Velocity',
    kpiUnitLabel: 'KOTs / Day',
    recommendedHeroNote: 'Dine-in KOT prep SLA, recipe food-cost tracking, and aggregator net yield.',
  },
  education_institution: {
    shortLabel: 'School, College & Coaching',
    iconName: 'GraduationCap',
    icon: GraduationCap,
    primaryAccentHex: '#1D4ED8',
    secondaryAccentHex: '#047857',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-blue-50/60 dark:bg-blue-950/20',
    accentTextClass: 'text-blue-700 dark:text-blue-300',
    borderAccentClass: 'border-blue-200 dark:border-blue-900',
    primaryMetricTitle: 'Admission Velocity',
    kpiUnitLabel: 'Admissions / Wk',
    recommendedHeroNote: 'Inquiry-to-enrollment funnel, term fee realization, and transport attendance.',
  },
  hotel_hospitality: {
    shortLabel: 'Hotel & Resort PMS',
    iconName: 'Hotel',
    icon: Hotel,
    primaryAccentHex: '#B45309',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#1D4ED8',
    surfaceTintClass: 'bg-amber-50/60 dark:bg-amber-950/20',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
    borderAccentClass: 'border-amber-200 dark:border-amber-900',
    primaryMetricTitle: 'RevPAR & Room Occupancy Trend',
    kpiUnitLabel: 'Occupancy %',
    recommendedHeroNote: 'Front-desk room folios, dynamic slab GST, and housekeeping readiness.',
  },
  logistics_fleet: {
    shortLabel: 'Fleet, Transport & LR',
    iconName: 'Truck',
    icon: Truck,
    primaryAccentHex: '#1E40AF',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#DC2626',
    surfaceTintClass: 'bg-blue-50/60 dark:bg-blue-950/20',
    accentTextClass: 'text-blue-700 dark:text-blue-300',
    borderAccentClass: 'border-blue-200 dark:border-blue-900',
    primaryMetricTitle: 'Fleet Trip Margin & OTIF Delivery',
    kpiUnitLabel: 'OTIF %',
    recommendedHeroNote: 'LR/Bilty freight booking, diesel/FASTag cost per km, and POD closure.',
  },
  jewellery_bullion: {
    shortLabel: 'Jewellery & Hallmarked Gold',
    iconName: 'Gem',
    icon: Gem,
    primaryAccentHex: '#B45309',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#4338CA',
    surfaceTintClass: 'bg-amber-50/60 dark:bg-amber-950/20',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
    borderAccentClass: 'border-amber-200 dark:border-amber-900',
    primaryMetricTitle: 'Bullion Caratage Margin & Gold Turnover',
    kpiUnitLabel: 'Grams / Wk',
    recommendedHeroNote: 'HUID purity pricing, old-gold exchange offsets, and 3% GST compliance.',
  },
  construction_realestate: {
    shortLabel: 'EPC, Construction & Sites',
    iconName: 'HardHat',
    icon: HardHat,
    primaryAccentHex: '#B45309',
    secondaryAccentHex: '#334155',
    tertiaryAccentHex: '#0F766E',
    surfaceTintClass: 'bg-amber-50/60 dark:bg-amber-950/20',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
    borderAccentClass: 'border-amber-200 dark:border-amber-900',
    primaryMetricTitle: 'RA Bill Milestones & BOQ Budget Burn',
    kpiUnitLabel: 'BOQ Progress %',
    recommendedHeroNote: 'Site-wise BOQ variance, contractor retention ledgers, and unit installments.',
  },
  salon_wellness: {
    shortLabel: 'Salon, Spa & Wellness',
    iconName: 'Scissors',
    icon: Scissors,
    primaryAccentHex: '#BE123C',
    secondaryAccentHex: '#D97706',
    tertiaryAccentHex: '#0F766E',
    surfaceTintClass: 'bg-rose-50/60 dark:bg-rose-950/20',
    accentTextClass: 'text-rose-700 dark:text-rose-300',
    borderAccentClass: 'border-rose-200 dark:border-rose-900',
    primaryMetricTitle: 'Chair Utilization & Package Rebook',
    kpiUnitLabel: 'Rebook %',
    recommendedHeroNote: 'Stylist tier commissions, prepaid package wallets, and back-bar stock.',
  },
  textile_handloom: {
    shortLabel: 'Textile Mill & Dye Lots',
    iconName: 'TrendingUp',
    icon: TrendingUp,
    primaryAccentHex: '#7C2D12',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-orange-50/60 dark:bg-orange-950/20',
    accentTextClass: 'text-orange-800 dark:text-orange-300',
    borderAccentClass: 'border-orange-200 dark:border-orange-900',
    primaryMetricTitle: 'Bale Turnover & Dye-Lot Process Yield',
    kpiUnitLabel: 'Meters / Wk',
    recommendedHeroNote: 'Shade-lot meter rolls, ITC-04 job-work dyeing tracking, and dalali audit.',
  },
  optical_diagnostics: {
    shortLabel: 'Optical & Diagnostic Lab',
    iconName: 'Eye',
    icon: Eye,
    primaryAccentHex: '#0369A1',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-sky-50/60 dark:bg-sky-950/20',
    accentTextClass: 'text-sky-700 dark:text-sky-300',
    borderAccentClass: 'border-sky-200 dark:border-sky-900',
    primaryMetricTitle: 'Lab Job Turnaround & Rx Recall',
    kpiUnitLabel: 'TAT Hrs',
    recommendedHeroNote: 'SPH/CYL Rx records, fitting lab status stages, and recall reminders.',
  },
  legal_ca_compliance: {
    shortLabel: 'CA, CS & Legal Practice',
    iconName: 'Scale',
    icon: Scale,
    primaryAccentHex: '#312E81',
    secondaryAccentHex: '#0F766E',
    tertiaryAccentHex: '#D97706',
    surfaceTintClass: 'bg-indigo-50/60 dark:bg-indigo-950/20',
    accentTextClass: 'text-indigo-700 dark:text-indigo-300',
    borderAccentClass: 'border-indigo-200 dark:border-indigo-900',
    primaryMetricTitle: 'Statutory Filing Completion Velocity',
    kpiUnitLabel: 'On-Time %',
    recommendedHeroNote: 'Entity GST/ROC/ITR deadline matrices, DRM engagement letters, and retainers.',
  },
  printing_packaging: {
    shortLabel: 'Printing & Box Packaging',
    iconName: 'Printer',
    icon: Printer,
    primaryAccentHex: '#0F766E',
    secondaryAccentHex: '#4338CA',
    tertiaryAccentHex: '#DC2626',
    surfaceTintClass: 'bg-teal-50/60 dark:bg-teal-950/20',
    accentTextClass: 'text-teal-700 dark:text-teal-300',
    borderAccentClass: 'border-teal-200 dark:border-teal-900',
    primaryMetricTitle: 'Press Job Throughput & Wastage Rate',
    kpiUnitLabel: 'Press Runs',
    recommendedHeroNote: 'Sq-ft/GSM estimation, signed DRM artwork proof lock, and paper reel log.',
  },
  travel_events: {
    shortLabel: 'Travel, MICE & Events',
    iconName: 'Plane',
    icon: Plane,
    primaryAccentHex: '#0284C7',
    secondaryAccentHex: '#D97706',
    tertiaryAccentHex: '#059669',
    surfaceTintClass: 'bg-sky-50/60 dark:bg-sky-950/20',
    accentTextClass: 'text-sky-700 dark:text-sky-300',
    borderAccentClass: 'border-sky-200 dark:border-sky-900',
    primaryMetricTitle: 'Booking Margin & Vendor Commitment Ratio',
    kpiUnitLabel: 'Margin %',
    recommendedHeroNote: 'Package quotes, vendor deposit tracking, and TCS/GST tour splits.',
  },
  solar_ev_energy: {
    shortLabel: 'Solar EPC & EV Infra',
    iconName: 'Sun',
    icon: Sun,
    primaryAccentHex: '#047857',
    secondaryAccentHex: '#D97706',
    tertiaryAccentHex: '#0284C7',
    surfaceTintClass: 'bg-emerald-50/60 dark:bg-emerald-950/20',
    accentTextClass: 'text-emerald-700 dark:text-emerald-300',
    borderAccentClass: 'border-emerald-200 dark:border-emerald-900',
    primaryMetricTitle: 'kW Commissioning & Net-Metering Velocity',
    kpiUnitLabel: 'kW / Month',
    recommendedHeroNote: 'Rooftop site surveys, inverter serial vault, and DISCOM net-meter gates.',
  },
};

const TERMINOLOGY_BY_PACK: Record<IndustryPackId, IndustryTerminology> = {
  solo_consultant: {
    customerSingular: 'Client',
    customerPlural: 'Clients',
    orderSingular: 'Retainer Engagement',
    unitSingular: 'Billable Hour',
    crmLabel: 'Client Pipeline 360',
    cockpitHeadingPrefix: 'Advisory Command Cockpit',
  },
  retail_pos: {
    customerSingular: 'Customer',
    customerPlural: 'Customers',
    orderSingular: 'POS Receipt',
    unitSingular: 'SKU',
    crmLabel: 'Customer Loyalty 360',
    cockpitHeadingPrefix: 'Retail Operations Cockpit',
  },
  services_booking: {
    customerSingular: 'Client',
    customerPlural: 'Clients',
    orderSingular: 'Service Booking',
    unitSingular: 'Slot',
    crmLabel: 'Client Service 360',
    cockpitHeadingPrefix: 'Service Dispatch Cockpit',
  },
  wholesale_distribution: {
    customerSingular: 'Distributor',
    customerPlural: 'Distributors',
    orderSingular: 'Trade Order',
    unitSingular: 'Case / Pallet',
    crmLabel: 'Distributor Account 360',
    cockpitHeadingPrefix: 'Wholesale Trade Cockpit',
  },
  manufacturing_lite: {
    customerSingular: 'Buyer',
    customerPlural: 'Buyers',
    orderSingular: 'Production Order',
    unitSingular: 'Batch',
    crmLabel: 'Industrial Buyer 360',
    cockpitHeadingPrefix: 'Plant & BoM Cockpit',
  },
  education_lms: {
    customerSingular: 'Student',
    customerPlural: 'Students',
    orderSingular: 'Course Enrollment',
    unitSingular: 'Seat',
    crmLabel: 'Student Enrollment 360',
    cockpitHeadingPrefix: 'Academy & LMS Cockpit',
  },
  horology_luxury: {
    customerSingular: 'Collector',
    customerPlural: 'Collectors',
    orderSingular: 'Private Allocation',
    unitSingular: 'Timepiece',
    crmLabel: 'Collector Salon 360',
    cockpitHeadingPrefix: 'Atelier Executive Cockpit',
  },
  fmcg_distribution: {
    customerSingular: 'Retailer',
    customerPlural: 'Retailers',
    orderSingular: 'Beat Indent',
    unitSingular: 'Case / Carton',
    crmLabel: 'Retailer Beat 360',
    cockpitHeadingPrefix: 'FMCG Distribution Cockpit',
  },
  pharma_medical: {
    customerSingular: 'Patient',
    customerPlural: 'Patients',
    orderSingular: 'Prescription Bill',
    unitSingular: 'Batch Strip',
    crmLabel: 'Patient Rx Directory',
    cockpitHeadingPrefix: 'Pharmacy FEFO Cockpit',
  },
  healthcare_clinic: {
    customerSingular: 'Patient',
    customerPlural: 'Patients',
    orderSingular: 'OPD Visit',
    unitSingular: 'Consultation Bed',
    crmLabel: 'Patient Care 360',
    cockpitHeadingPrefix: 'Clinical Command Cockpit',
  },
  product_service_amc: {
    customerSingular: 'Subscriber',
    customerPlural: 'Subscribers',
    orderSingular: 'AMC Ticket',
    unitSingular: 'Asset Serial',
    crmLabel: 'Installed Base & AMC 360',
    cockpitHeadingPrefix: 'Service & AMC Cockpit',
  },
  traders_mandi: {
    customerSingular: 'Trader',
    customerPlural: 'Traders',
    orderSingular: 'Auction Patti',
    unitSingular: 'Quintal Lot',
    crmLabel: 'Mandi Party Ledger',
    cockpitHeadingPrefix: 'Mandi Trading Cockpit',
  },
  b2b_enterprise: {
    customerSingular: 'Enterprise Account',
    customerPlural: 'Enterprise Accounts',
    orderSingular: 'Contract PO',
    unitSingular: 'Account',
    crmLabel: 'Key Account 360',
    cockpitHeadingPrefix: 'Enterprise Supply Cockpit',
  },
  b2c_d2c_brand: {
    customerSingular: 'Shopper',
    customerPlural: 'Shoppers',
    orderSingular: 'D2C Order',
    unitSingular: 'Parcel',
    crmLabel: 'Shopper Retention 360',
    cockpitHeadingPrefix: 'D2C Commerce Cockpit',
  },
  automobile_garage: {
    customerSingular: 'Vehicle Owner',
    customerPlural: 'Vehicle Owners',
    orderSingular: 'Workshop Job Card',
    unitSingular: 'Service Bay',
    crmLabel: 'Vehicle & Owner 360',
    cockpitHeadingPrefix: 'Workshop Bay Cockpit',
  },
  electronics_serial: {
    customerSingular: 'Customer',
    customerPlural: 'Customers',
    orderSingular: 'IMEI Invoice',
    unitSingular: 'Serial Unit',
    crmLabel: 'Device & Warranty 360',
    cockpitHeadingPrefix: 'Electronics Retail Cockpit',
  },
  farming_agrotech: {
    customerSingular: 'Farmer',
    customerPlural: 'Farmers',
    orderSingular: 'Harvest Settlement',
    unitSingular: 'Hectare',
    crmLabel: 'Farmer Member 360',
    cockpitHeadingPrefix: 'FPO & Cold-Chain Cockpit',
  },
  dairy_cooperative: {
    customerSingular: 'Member',
    customerPlural: 'Members',
    orderSingular: 'Milk Pour Slip',
    unitSingular: 'Liter',
    crmLabel: 'Dairy Member Registry',
    cockpitHeadingPrefix: 'Dairy Collection Cockpit',
  },
  gym_fitness: {
    customerSingular: 'Member',
    customerPlural: 'Members',
    orderSingular: 'Membership Plan',
    unitSingular: 'Locker / Slot',
    crmLabel: 'Member Retention 360',
    cockpitHeadingPrefix: 'Fitness Club Cockpit',
  },
  department_store: {
    customerSingular: 'Customer',
    customerPlural: 'Customers',
    orderSingular: 'Checkout Bill',
    unitSingular: 'Aisle SKU',
    crmLabel: 'Shopper Loyalty 360',
    cockpitHeadingPrefix: 'Department Store Cockpit',
  },
  kids_maternity: {
    customerSingular: 'Parent',
    customerPlural: 'Parents',
    orderSingular: 'Store Order',
    unitSingular: 'Age SKU',
    crmLabel: 'Parent & Family 360',
    cockpitHeadingPrefix: 'Kids & Maternity Cockpit',
  },
  fashion_apparel: {
    customerSingular: 'Patron',
    customerPlural: 'Patrons',
    orderSingular: 'Boutique Order',
    unitSingular: 'Style Variant',
    crmLabel: 'Patron Style 360',
    cockpitHeadingPrefix: 'Apparel Studio Cockpit',
  },
  restaurant_cloud_kitchen: {
    customerSingular: 'Guest',
    customerPlural: 'Guests',
    orderSingular: 'Table KOT',
    unitSingular: 'Table Cover',
    crmLabel: 'Guest Dining 360',
    cockpitHeadingPrefix: 'Kitchen & Dining Cockpit',
  },
  education_institution: {
    customerSingular: 'Student',
    customerPlural: 'Students',
    orderSingular: 'Admission Dossier',
    unitSingular: 'Campus Seat',
    crmLabel: 'Student & Parent 360',
    cockpitHeadingPrefix: 'Campus Academic Cockpit',
  },
  hotel_hospitality: {
    customerSingular: 'Guest',
    customerPlural: 'Guests',
    orderSingular: 'Room Folio',
    unitSingular: 'Room / Bed',
    crmLabel: 'Guest Folio 360',
    cockpitHeadingPrefix: 'Hospitality PMS Cockpit',
  },
  logistics_fleet: {
    customerSingular: 'Shipper',
    customerPlural: 'Shippers',
    orderSingular: 'LR / Bilty Consignment',
    unitSingular: 'Trip / Vehicle',
    crmLabel: 'Consignor Account 360',
    cockpitHeadingPrefix: 'Fleet & Dispatch Cockpit',
  },
  jewellery_bullion: {
    customerSingular: 'Patron',
    customerPlural: 'Patrons',
    orderSingular: 'Hallmarked Invoice',
    unitSingular: 'Gram (22K)',
    crmLabel: 'Patron Treasury 360',
    cockpitHeadingPrefix: 'Jewellery Vault Cockpit',
  },
  construction_realestate: {
    customerSingular: 'Homebuyer / Client',
    customerPlural: 'Homebuyers & Clients',
    orderSingular: 'RA Billing Certificate',
    unitSingular: 'Project Site',
    crmLabel: 'Allottee & Site 360',
    cockpitHeadingPrefix: 'EPC & Project Cockpit',
  },
  salon_wellness: {
    customerSingular: 'Guest',
    customerPlural: 'Guests',
    orderSingular: 'Appointment Ticket',
    unitSingular: 'Chair / Room',
    crmLabel: 'Guest Wellness 360',
    cockpitHeadingPrefix: 'Salon & Spa Cockpit',
  },
  textile_handloom: {
    customerSingular: 'Trade Buyer',
    customerPlural: 'Trade Buyers',
    orderSingular: 'Bale Indent',
    unitSingular: 'Dye-Lot Meter',
    crmLabel: 'Mill Buyer 360',
    cockpitHeadingPrefix: 'Textile Mill Cockpit',
  },
  optical_diagnostics: {
    customerSingular: 'Patient',
    customerPlural: 'Patients',
    orderSingular: 'Lab / Rx Ticket',
    unitSingular: 'Specimen / Lens',
    crmLabel: 'Patient Rx & Report 360',
    cockpitHeadingPrefix: 'Optical & Lab Cockpit',
  },
  legal_ca_compliance: {
    customerSingular: 'Client Entity',
    customerPlural: 'Client Entities',
    orderSingular: 'Filing Mandate',
    unitSingular: 'GST / ROC Docket',
    crmLabel: 'Client Entity Directory',
    cockpitHeadingPrefix: 'Practice Compliance Cockpit',
  },
  printing_packaging: {
    customerSingular: 'Buyer',
    customerPlural: 'Buyers',
    orderSingular: 'Press Job Card',
    unitSingular: 'Print Run',
    crmLabel: 'Packaging Buyer 360',
    cockpitHeadingPrefix: 'Print & Packaging Cockpit',
  },
  travel_events: {
    customerSingular: 'Guest',
    customerPlural: 'Guests',
    orderSingular: 'Event / Tour Folio',
    unitSingular: 'Venue / Package',
    crmLabel: 'Traveler & Host 360',
    cockpitHeadingPrefix: 'Travel & Events Cockpit',
  },
  solar_ev_energy: {
    customerSingular: 'Site Owner',
    customerPlural: 'Site Owners',
    orderSingular: 'EPC Installation',
    unitSingular: 'kW Capacity',
    crmLabel: 'Site & Subsidy 360',
    cockpitHeadingPrefix: 'Solar EPC Command Cockpit',
  },
};

export function computeContrastHex(hex: string): '#FFFFFF' | '#0A0A0A' {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#FFFFFF';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0A0A0A' : '#FFFFFF';
}

export interface IndustryColorScheme {
  primary: string;
  secondary: string;
  tertiary: string;
  contrastTextOnAccent: '#FFFFFF' | '#0A0A0A';
  surfaceTintClass: string;
  accentTextClass: string;
  borderAccentClass: string;
}

export interface IndustryIconographySet {
  primaryIcon: IndustryIconComponent;
  primaryIconName: string;
  kpiIconName: string;
  actionIconName: string;
}

export interface IndustryBrandingPresetsBundle extends IndustryBrandingPreset {
  locale: string;
  colorScheme: IndustryColorScheme;
  iconography: IndustryIconographySet;
  terminologyOverrides: IndustryTerminology;
  availablePackCount: number;
}

const TAMIL_TERM_TRANSLATIONS: Record<string, string> = {
  Customer: 'வாடிக்கையாளர்',
  Customers: 'வாடிக்கையாளர்கள்',
  Patient: 'நோயாளி',
  Patients: 'நோயாளிகள்',
  Student: 'மாணவர்',
  Students: 'மாணவர்கள்',
  Guest: 'விருந்தினர்',
  Guests: 'விருந்தினர்கள்',
  Farmer: 'விவசாயி',
  Farmers: 'விவசாயிகள்',
  Shopper: 'நுகர்வோர்',
  Shoppers: 'நுகர்வோர்',
  Member: 'உறுப்பினர்',
  Members: 'உறுப்பினர்கள்',
  Learner: 'பயிற்சியாளர்',
  Learners: 'பயிற்சியாளர்கள்',
  Client: 'வாடிக்கையாளர்',
  Clients: 'வாடிக்கையாளர்கள்',
  Dealer: 'விற்பனையாளர்',
  Dealers: 'விற்பனையாளர்கள்',
  Buyer: 'கொள்முதலாளர்',
  Buyers: 'கொள்முதலாளர்கள்',
  Shipper: 'சரக்கு அனுப்புநர்',
  Shippers: 'சரக்கு அனுப்புநர்கள்',
};

function localizeIndustryTerminology(
  base: IndustryTerminology,
  locale?: string
): IndustryTerminology {
  const norm = String(locale || 'en').trim().toLowerCase();
  if (!norm.startsWith('ta')) {
    return base;
  }
  const mapNoun = (noun: string) => TAMIL_TERM_TRANSLATIONS[noun] || noun;
  const custSg = mapNoun(base.customerSingular);
  const custPl = mapNoun(base.customerPlural);
  return {
    ...base,
    customerSingular: custSg,
    customerPlural: custPl,
    crmLabel: `${custSg} 360 (CRM)`,
    cockpitHeadingPrefix: `${base.cockpitHeadingPrefix} · தமிழ்`,
  };
}

export function resolveIndustryTerminology(
  packId?: string,
  locale: string = 'en'
): IndustryTerminology {
  const validId: IndustryPackId =
    packId && (packId as IndustryPackId) in INDUSTRY_PACKS
      ? (packId as IndustryPackId)
      : 'solo_consultant';
  const base = TERMINOLOGY_BY_PACK[validId] || TERMINOLOGY_BY_PACK.solo_consultant;
  return localizeIndustryTerminology(base, locale);
}

/**
 * Dynamically assigns domain icons, color palettes, surface styling classes,
 * terminology nouns (Patient / Student / Guest / Customer), and KPI descriptors
 * based on the active Business OS `industryPackId`.
 */
export function resolveIndustryBrandingPreset(
  packId?: string,
  locale: string = 'en'
): IndustryBrandingPreset {
  const validId: IndustryPackId =
    packId && (packId as IndustryPackId) in INDUSTRY_PACKS
      ? (packId as IndustryPackId)
      : 'solo_consultant';
  const def = INDUSTRY_PACKS[validId];
  const seed = PRESET_SEEDS[validId] || PRESET_SEEDS.solo_consultant;
  const terminology = resolveIndustryTerminology(validId, locale);
  return {
    packId: validId,
    sectorTitle: def.name,
    cluster: def.cluster,
    contrastTextOnAccent: computeContrastHex(seed.primaryAccentHex),
    terminology,
    ...seed,
  };
}

export const getIndustryBrandingPreset = resolveIndustryBrandingPreset;

/**
 * Returns localized color schemes, iconography sets, and terminology overrides
 * (e.g., mapping Customer -> Patient or Student) based on the active tenant `industryPackId` and `locale`.
 */
export function getIndustryBrandingPresets(
  packId?: string,
  locale: string = 'en'
): IndustryBrandingPresetsBundle {
  const preset = resolveIndustryBrandingPreset(packId, locale);
  return {
    ...preset,
    locale: String(locale || 'en').toLowerCase(),
    colorScheme: {
      primary: preset.primaryAccentHex,
      secondary: preset.secondaryAccentHex,
      tertiary: preset.tertiaryAccentHex,
      contrastTextOnAccent: preset.contrastTextOnAccent,
      surfaceTintClass: preset.surfaceTintClass,
      accentTextClass: preset.accentTextClass,
      borderAccentClass: preset.borderAccentClass,
    },
    iconography: {
      primaryIcon: preset.icon,
      primaryIconName: preset.iconName,
      kpiIconName: 'BarChart3',
      actionIconName: 'ArrowUpRight',
    },
    terminologyOverrides: preset.terminology,
    availablePackCount: Object.keys(INDUSTRY_PACKS).length,
  };
}

export interface UseIndustryBrandingResult {
  preset: IndustryBrandingPreset;
  packId: IndustryPackId;
  sectorTitle: string;
  shortLabel: string;
  accentColor: string;
  secondaryColor: string;
  tertiaryColor: string;
  contrastTextOnAccent: '#FFFFFF' | '#0A0A0A';
  icon: IndustryIconComponent;
  iconName: string;
  surfaceTintClass: string;
  accentTextClass: string;
  borderAccentClass: string;
  terminology: IndustryTerminology;
  localizeTerm: (
    term: 'customer' | 'customers' | 'order' | 'unit' | 'crm'
  ) => string;
}

export function buildIndustryBrandingState(
  tenantProfileOrPackId?: Pick<TenantBusinessProfile, 'industryPack'> | string,
  fallbackAccentColor?: string,
  locale: string = 'en'
): UseIndustryBrandingResult {
  const rawPackId =
    typeof tenantProfileOrPackId === 'string'
      ? tenantProfileOrPackId
      : tenantProfileOrPackId?.industryPack;
  const preset = resolveIndustryBrandingPreset(rawPackId, locale);
  const accentColor = preset.primaryAccentHex || fallbackAccentColor || '#d97706';
  return {
    preset,
    packId: preset.packId,
    sectorTitle: preset.sectorTitle,
    shortLabel: preset.shortLabel,
    accentColor,
    secondaryColor: preset.secondaryAccentHex,
    tertiaryColor: preset.tertiaryAccentHex,
    contrastTextOnAccent: computeContrastHex(accentColor),
    icon: preset.icon,
    iconName: preset.iconName,
    surfaceTintClass: preset.surfaceTintClass,
    accentTextClass: preset.accentTextClass,
    borderAccentClass: preset.borderAccentClass,
    terminology: preset.terminology,
    localizeTerm: (term) => {
      switch (term) {
        case 'customer':
          return preset.terminology.customerSingular;
        case 'customers':
          return preset.terminology.customerPlural;
        case 'order':
          return preset.terminology.orderSingular;
        case 'unit':
          return preset.terminology.unitSingular;
        case 'crm':
          return preset.terminology.crmLabel;
      }
    },
  };
}

/**
 * React hook that dynamically derives dashboard UI accent colors, iconography,
 * and domain terminology (e.g., Customer -> Patient / Student / Guest / Farmer)
 * from the active tenant industry profile.
 */
export function useIndustryBranding(
  tenantProfileOrPackId?: Pick<TenantBusinessProfile, 'industryPack'> | string,
  fallbackAccentColor?: string,
  locale: string = 'en'
): UseIndustryBrandingResult {
  const rawPackId =
    typeof tenantProfileOrPackId === 'string'
      ? tenantProfileOrPackId
      : tenantProfileOrPackId?.industryPack;
  return useMemo(
    () => buildIndustryBrandingState(rawPackId, fallbackAccentColor, locale),
    [rawPackId, fallbackAccentColor, locale]
  );
}
