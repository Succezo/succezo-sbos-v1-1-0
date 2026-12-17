import { INDUSTRY_PACKS, IndustryClusterId, IndustryPackId } from '../data/industryPacks';
import type { BusinessOsTabId } from '../components/BusinessOsWorkspace';
import type {
  ComplianceItem,
  CustomerProfile360,
  FinancialStatementsSnapshot,
  JournalEntry,
  OrderItem,
  ProductItem,
  ProjectTaskItem,
  ProposalContractItem,
  RetainerSchedule,
  SalesPipelineStage,
  TaskPriority,
  TaskStatus,
} from '../types';
import { resolveIndustryBrandingPreset } from './industryBrandingPresets';

export type PosTrackingMode =
  | 'batch_expiry'
  | 'serial_imei'
  | 'weight_caratage'
  | 'unit_selection'
  | 'service_kot'
  | 'standard_sku';

export type HrmsWorkforceMode =
  | 'commission_stylist'
  | 'shift_factory'
  | 'field_gps_route'
  | 'site_muster_roll'
  | 'clinical_roster'
  | 'salaried_corporate';

export type PosSectorInputKey =
  | 'batch_expiry'
  | 'weight_purity'
  | 'unit_selection'
  | 'serial_imei'
  | 'service_slot'
  | 'sector_ref';

export interface PosSectorInputRequirement {
  key: PosSectorInputKey;
  label: string;
  required: boolean;
  hint: string;
}

export interface SectorPosCustomization {
  modeLabel: string;
  trackingMode: PosTrackingMode;
  requireBatchExpiry: boolean;
  requireSerialImei: boolean;
  requireWeightOrPurity: boolean;
  requireUnitSelection: boolean;
  requireServiceSlot: boolean;
  unitLabel: string;
  unitOptions: string[];
  unitSelectionOptions: string[];
  purityOptions: string[];
  sectorInputRequirements: PosSectorInputRequirement[];
  defaultActiveTab: 'pos_terminal' | 'matrix' | 'fefo' | 'alerts';
  operationalGuardNote: string;
  quickFilterTags: string[];
}

export interface SectorBillingCustomization {
  invoiceHeading: string;
  defaultTaxCategory:
    | 'GST_SERVICES_18'
    | 'GST_GOODS_18'
    | 'GST_EXEMPT_EDU'
    | 'GST_LUXURY_28'
    | 'GST_BULLION_3'
    | 'GST_PHARMA_12';
  defaultTaxRate: number;
  defaultTaxPercent: number;
  taxSlabOptions: Array<{ label: string; rate: number }>;
  hsnSacPresets: Array<{ code: string; label: string; rate: number }>;
  lineMetaLabel: string;
  lineMetaPlaceholder: string;
  complianceNote: string;
}

export interface SectorCrmStagePreset {
  id: SalesPipelineStage;
  label: string;
  desc: string;
}

export interface SectorCrmCustomFieldDef {
  key: string;
  label: string;
  type: 'text' | 'date' | 'select' | 'number';
  placeholder?: string;
  options?: string[];
  defaultValue: string;
  hint?: string;
}

export interface SectorCrmCustomization {
  partySingular: string;
  partyPlural: string;
  dealNoun: string;
  pipelineStages: SectorCrmStagePreset[];
  quickTags: string[];
  customFields: SectorCrmCustomFieldDef[];
}

export interface SectorTaskTemplate {
  title: string;
  description: string;
  priority: TaskPriority;
  billable: boolean;
  hourlyRateINR: number;
  projectName: string;
}

export type TaskIndustryViewPresetId =
  | 'production_stages'
  | 'site_milestones'
  | 'appointment_queues'
  | 'hallmark_vault'
  | 'clinical_dispense'
  | 'service_bays'
  | 'academic_cohorts'
  | 'standard_sprint';

export interface SectorTaskColumnLabel {
  id: TaskStatus;
  label: string;
  shortStageCode: string;
  borderClass: string;
  hint: string;
}

export interface SectorTasksIndustryViewPreset {
  presetId: TaskIndustryViewPresetId;
  label: string;
  subtitle: string;
  itemNounSingular: string;
  itemNounPlural: string;
  stageColumns: SectorTaskColumnLabel[];
}

export interface SectorTasksCustomization {
  boardTitle: string;
  defaultProjectName: string;
  industryViewPresetId: TaskIndustryViewPresetId;
  industryViewLabel: string;
  industryViewSubtitle: string;
  itemNounSingular: string;
  itemNounPlural: string;
  stageColumns: SectorTaskColumnLabel[];
  workflowTemplates: SectorTaskTemplate[];
}

export interface SectorHrmsCustomization {
  workforceMode: HrmsWorkforceMode;
  modeLabel: string;
  compensationFocusLabel: string;
  attendanceHint: string;
  payrollPresetTag: string;
}

export interface SectorModuleCustomization {
  packId: IndustryPackId;
  packName: string;
  cluster: IndustryClusterId;
  shortLabel: string;
  primaryVerticalTab: BusinessOsTabId;
  priorityTabs: BusinessOsTabId[];
  pos: SectorPosCustomization;
  billing: SectorBillingCustomization;
  crm: SectorCrmCustomization;
  tasks: SectorTasksCustomization;
  hrms: SectorHrmsCustomization;
}

const TAX_CATEGORY_TO_RATE: Record<SectorBillingCustomization['defaultTaxCategory'], number> = {
  GST_EXEMPT_EDU: 0,
  GST_BULLION_3: 0.03,
  GST_PHARMA_12: 0.12,
  GST_GOODS_18: 0.18,
  GST_SERVICES_18: 0.18,
  GST_LUXURY_28: 0.28,
};

const STANDARD_GST_SLABS = [
  { label: '0% Exempt / Nil', rate: 0 },
  { label: '3% Bullion / Precious Metal', rate: 0.03 },
  { label: '5% Essentials / Dining / Apparel', rate: 0.05 },
  { label: '12% Pharma / Processed / Fabrics', rate: 0.12 },
  { label: '18% Standard Goods & Services', rate: 0.18 },
  { label: '28% Luxury & Auto Components', rate: 0.28 },
];

function buildHsnPresets(packId: IndustryPackId): SectorBillingCustomization['hsnSacPresets'] {
  switch (packId) {
    case 'jewellery_bullion':
      return [
        { code: '7113', label: 'Gold / Studded Jewellery (3%)', rate: 0.03 },
        { code: '7108', label: '24K / 22K Bullion Coins & Bars (3%)', rate: 0.03 },
        { code: '9988', label: 'Custom Karigar Making Charges (5%)', rate: 0.05 },
      ];
    case 'pharma_medical':
      return [
        { code: '3004', label: 'Medicaments & Formulations (12%)', rate: 0.12 },
        { code: '3002', label: 'Vaccines & Cold-Chain Sera (5%)', rate: 0.05 },
        { code: '9018', label: 'Medical Surgical Supplies (12%)', rate: 0.12 },
      ];
    case 'healthcare_clinic':
    case 'optical_diagnostics':
      return [
        { code: '9993', label: 'OPD Consultation & Clinical Services (0%)', rate: 0 },
        { code: '9001', label: 'Optical Lenses & Rx Frames (12%)', rate: 0.12 },
        { code: '999316', label: 'Pathology & Lab Diagnostics (0%)', rate: 0 },
      ];
    case 'education_lms':
    case 'education_institution':
      return [
        { code: '9992', label: 'Academic Tuition & Campus Fees (0%)', rate: 0 },
        { code: '999293', label: 'Commercial Coaching & Test Prep (18%)', rate: 0.18 },
        { code: '4901', label: 'Printed Study Modules & Books (0%)', rate: 0 },
      ];
    case 'construction_realestate':
      return [
        { code: '9954', label: 'Civil Works & Contractor RA Bill (18%)', rate: 0.18 },
        { code: '995411', label: 'Affordable Residential RERA Demand (1%)', rate: 0.01 },
        { code: '995412', label: 'Standard Residential RERA Demand (5%)', rate: 0.05 },
      ];
    case 'manufacturing_lite':
    case 'printing_packaging':
    case 'textile_handloom':
      return [
        { code: '9988', label: 'Job-Work Manufacturing Charges (12%)', rate: 0.12 },
        { code: '4819', label: 'Corrugated Boxes & Packaging (18%)', rate: 0.18 },
        { code: '5208', label: 'Woven Cotton / Fabric Rolls (5%)', rate: 0.05 },
      ];
    case 'salon_wellness':
    case 'gym_fitness':
      return [
        { code: '999722', label: 'Salon, Grooming & Spa Therapies (18%)', rate: 0.18 },
        { code: '999723', label: 'Gym & Wellness Membership Plans (18%)', rate: 0.18 },
        { code: '3304', label: 'Retail Skincare & Hair Serums (18%)', rate: 0.18 },
      ];
    case 'restaurant_cloud_kitchen':
    case 'hotel_hospitality':
      return [
        { code: '996331', label: 'Restaurant Dine-In & Cloud KOT (5%)', rate: 0.05 },
        { code: '996311', label: 'Hotel Room Stay Tariff (12%)', rate: 0.12 },
        { code: '996312', label: 'Premium Suite & Banquet Hall (18%)', rate: 0.18 },
      ];
    case 'automobile_garage':
    case 'electronics_serial':
      return [
        { code: '8708', label: 'Automobile OEM Spare Parts (28%)', rate: 0.28 },
        { code: '998714', label: 'Workshop Repair & Bay Labor (18%)', rate: 0.18 },
        { code: '8517', label: 'Serialized Smartphones & IT Hardware (18%)', rate: 0.18 },
      ];
    case 'farming_agrotech':
    case 'dairy_cooperative':
    case 'traders_mandi':
      return [
        { code: '0401', label: 'Fresh Milk & Chilled Society Pour (0%)', rate: 0 },
        { code: '1001', label: 'Raw Grain & Mandi Agricultural Produce (0%)', rate: 0 },
        { code: '3105', label: 'Agri Inputs & Crop Nutrients (5%)', rate: 0.05 },
      ];
    default:
      return [
        { code: '9983', label: 'Professional & Technical Advisory (18%)', rate: 0.18 },
        { code: '9985', label: 'Operations & Support Retainer (18%)', rate: 0.18 },
        { code: '8471', label: 'Standard Commercial Goods (18%)', rate: 0.18 },
      ];
  }
}

function buildLineMetaSpec(packId: IndustryPackId): {
  label: string;
  placeholder: string;
  heading: string;
  note: string;
} {
  switch (packId) {
    case 'pharma_medical':
      return {
        label: 'Batch# & Expiry Date',
        placeholder: 'e.g., B-4092 · Exp 08/2027 · Sch-H',
        heading: 'PHARMACY TAX INVOICE · FEFO VERIFIED',
        note: 'Batch number and FEFO expiry printed on invoice line for drug inspector compliance.',
      };
    case 'healthcare_clinic':
    case 'optical_diagnostics':
      return {
        label: 'Patient / Rx / Lab Ref',
        placeholder: 'e.g., OPD-882 · Dr. Mehta · SPH -1.50',
        heading: 'CLINICAL & DIAGNOSTIC BILLING STATEMENT',
        note: 'Splits exempt medical consultation SAC 9993 cleanly from taxable consumables and frames.',
      };
    case 'jewellery_bullion':
      return {
        label: 'HUID Tag & Net Wt / Caratage',
        placeholder: 'e.g., HUID A9K21M · 22K · 18.420g Net',
        heading: 'BIS HALLMARKED BULLION & JEWELLERY INVOICE',
        note: 'Split 3% bullion GST (1.5% CGST + 1.5% SGST) applied on metal + making charges.',
      };
    case 'construction_realestate':
      return {
        label: 'Site / BOQ Item & RA Milestone',
        placeholder: 'e.g., Tower-B Plinth · RA-04 · 5% Retention',
        heading: 'CONTRACTOR RA BILL / RERA DEMAND INVOICE',
        note: 'Tracks BOQ milestone reference alongside Section 194C TDS and 5% defect-liability retention.',
      };
    case 'manufacturing_lite':
    case 'printing_packaging':
    case 'textile_handloom':
      return {
        label: 'Work Order / Dye Lot / BoM Ref',
        placeholder: 'e.g., WO-204 · Dye Lot DL-19 · HSN 9988',
        heading: 'MANUFACTURING DISPATCH & JOB-WORK INVOICE',
        note: 'Carries work-order batch and ITC-04 job-work challan references directly to buyer billing.',
      };
    case 'salon_wellness':
    case 'gym_fitness':
      return {
        label: 'Stylist / Trainer & Package Ref',
        placeholder: 'e.g., Stylist Riya · Bridal Pkg 3/6 Used',
        heading: 'STUDIO SERVICE & MEMBERSHIP TAX INVOICE',
        note: 'Captures performing specialist credit and package session redemptions for commission payroll.',
      };
    case 'automobile_garage':
    case 'electronics_serial':
      return {
        label: 'VIN / Reg No. or IMEI Serial',
        placeholder: 'e.g., MH02-EQ-8841 or IMEI 35489011',
        heading: 'SERIALIZED HARDWARE / WORKSHOP GST INVOICE',
        note: 'Attaches unique VIN/job card or IMEI serial number for brand warranty & RMA lookup.',
      };
    case 'education_institution':
    case 'education_lms':
      return {
        label: 'Student Roll# & Term Batch',
        placeholder: 'e.g., STU-2026-104 · Term 2 Tuition',
        heading: 'INSTITUTIONAL FEE & COURSE RECEIPT',
        note: 'Separates exempt academic curriculum fees from taxable study kits or hostel charges.',
      };
    default:
      return {
        label: 'HSN / SAC & Ref Tag',
        placeholder: 'e.g., HSN 9983 · PO-2026-18',
        heading: 'GST TAX INVOICE & SETTLEMENT LEDGER',
        note: 'Place-of-supply CGST+SGST / IGST automatically computed with instant GL posting.',
      };
  }
}

function buildPosCustomization(packId: IndustryPackId): SectorPosCustomization {
  if (
    packId === 'pharma_medical' ||
    packId === 'fmcg_distribution' ||
    packId === 'farming_agrotech' ||
    packId === 'manufacturing_lite' ||
    packId === 'printing_packaging'
  ) {
    const isManufacturing = packId === 'manufacturing_lite' || packId === 'printing_packaging';
    return {
      modeLabel:
        packId === 'pharma_medical'
          ? 'FEFO Batch & Expiry Lockout Counter'
          : isManufacturing
          ? 'Production Lot, BoM & Batch Expiry Counter'
          : packId === 'fmcg_distribution'
          ? 'FMCG Beat & Near-Expiry FEFO Counter'
          : 'Agri-Input Batch & Cold-Chain Ledger',
      trackingMode: 'batch_expiry',
      requireBatchExpiry: true,
      requireSerialImei: false,
      requireWeightOrPurity: false,
      requireUnitSelection: false,
      requireServiceSlot: false,
      unitLabel:
        packId === 'pharma_medical'
          ? 'Strip / Vial / Box'
          : isManufacturing
          ? 'Lot / Carton / Kg'
          : 'Case / Bag / Liter',
      unitOptions:
        packId === 'pharma_medical'
          ? ['Strip (10s)', 'Box', 'Bottle', 'Vial']
          : isManufacturing
          ? ['Production Lot', 'Carton / Case', 'Kg Batch', 'Unit']
          : ['Carton / Case', 'Kg Bag', 'Liter Pack', 'Unit'],
      unitSelectionOptions: [],
      purityOptions: [],
      sectorInputRequirements: [
        {
          key: 'batch_expiry',
          label: 'Batch Expiry',
          required: true,
          hint: isManufacturing
            ? 'Lot #, shelf-life expiry date, and BoM work-order tag attached to every dispatch.'
            : 'FEFO batch number and expiry date validated before sale completion.',
        },
      ],
      defaultActiveTab: isManufacturing ? 'pos_terminal' : 'fefo',
      operationalGuardNote: isManufacturing
        ? 'Manufacturing batch & shelf-life expiry guard active: lot # and batch expiry are attached to stock movements and invoices.'
        : 'FEFO expiry guard active: lots within 90 days of expiry are prioritized first and expired batches are blocked.',
      quickFilterTags: isManufacturing
        ? ['Batch Expiry', 'Work Order', 'BoM Raw']
        : ['FEFO Critical', 'Batch Verified', 'Cold Storage'],
    };
  }

  if (
    packId === 'electronics_serial' ||
    packId === 'automobile_garage' ||
    packId === 'product_service_amc' ||
    packId === 'solar_ev_energy'
  ) {
    return {
      modeLabel:
        packId === 'automobile_garage'
          ? 'Spare Parts & VIN Job-Bay Counter'
          : packId === 'solar_ev_energy'
          ? 'Solar BOM & Inverter Serial Counter'
          : 'IMEI & Serialized Asset Counter',
      trackingMode: 'serial_imei',
      requireBatchExpiry: false,
      requireSerialImei: true,
      requireWeightOrPurity: false,
      requireUnitSelection: false,
      requireServiceSlot: false,
      unitLabel: 'Serial / Part Unit',
      unitOptions: ['Serial Unit', 'OEM Kit', 'Meter Cable', 'Service Pair'],
      unitSelectionOptions: [],
      purityOptions: [],
      sectorInputRequirements: [
        {
          key: 'serial_imei',
          label: packId === 'automobile_garage' ? 'VIN / Job Card #' : 'Serial / IMEI #',
          required: true,
          hint: 'Captured on POS checkout deed and warranty register.',
        },
      ],
      defaultActiveTab: 'pos_terminal',
      operationalGuardNote:
        'Serial/IMEI verification guard active: record unique serial, VIN part kit, or inverter ID on outbound checkout.',
      quickFilterTags: ['Serialized IMEI', 'Warranty Active', 'OEM Spares'],
    };
  }

  if (
    packId === 'jewellery_bullion' ||
    packId === 'dairy_cooperative' ||
    packId === 'traders_mandi' ||
    packId === 'textile_handloom'
  ) {
    const isJewellery = packId === 'jewellery_bullion';
    const isTextile = packId === 'textile_handloom';
    return {
      modeLabel: isJewellery
        ? 'Bullion Weight, Purity & HUID Vault'
        : isTextile
        ? 'Bale, Meter & Dye-Lot Inventory'
        : 'Weight-Graded Commodity & Dairy Counter',
      trackingMode: 'weight_caratage',
      requireBatchExpiry: isTextile,
      requireSerialImei: false,
      requireWeightOrPurity: true,
      requireUnitSelection: false,
      requireServiceSlot: false,
      unitLabel: isJewellery
        ? 'Grams (24K/22K)'
        : isTextile
        ? 'Meters / Bale'
        : packId === 'dairy_cooperative'
        ? 'Liters (Fat/SNF)'
        : 'Kg / Quintal / Batch',
      unitOptions: isJewellery
        ? ['Grams (22K)', 'Grams (24K)', 'Carats', 'Piece']
        : isTextile
        ? ['Meters', 'Bale (100m)', 'Kg']
        : ['Kg', 'Quintal', 'Liter', 'Batch Lot'],
      unitSelectionOptions: [],
      purityOptions: isJewellery
        ? ['22K (916 BIS)', '24K (999 Bullion)', '18K (750 Diamond)', 'Silver 925']
        : packId === 'dairy_cooperative'
        ? ['Fat 6.5% / SNF 9.0%', 'Fat 4.5% / SNF 8.5%', 'A2 Buffalo Grade']
        : ['FAQ Grade-A', 'Export Sortex', 'Standard Lot'],
      sectorInputRequirements: [
        {
          key: 'weight_purity',
          label: isJewellery ? 'Weight / Purity' : 'Net Weight / Grade',
          required: true,
          hint: isJewellery
            ? 'Gross weight (grams), BIS purity grade, and HUID hallmark tag recorded at sale.'
            : 'Exact weight & quality grade captured per lot transaction.',
        },
      ],
      defaultActiveTab: isJewellery ? 'pos_terminal' : 'matrix',
      operationalGuardNote: isJewellery
        ? 'Net gold weight, BIS purity grade & HUID tag verification enforced prior to 3% GST checkout.'
        : 'Multi-unit conversion & lot traceability active across raw inputs, process shrinkage, and dispatch lots.',
      quickFilterTags: ['Weight / Purity', 'Lot Graded', 'Reserve Stock'],
    };
  }

  if (
    packId === 'construction_realestate' ||
    packId === 'hotel_hospitality' ||
    packId === 'logistics_fleet'
  ) {
    const isRealEstate = packId === 'construction_realestate';
    return {
      modeLabel: isRealEstate
        ? 'Property Unit Selection & BOQ Booking Counter'
        : packId === 'hotel_hospitality'
        ? 'Room / Suite Allocation & Folio Counter'
        : 'Fleet Trip / Bay Slot Allocation Counter',
      trackingMode: 'unit_selection',
      requireBatchExpiry: false,
      requireSerialImei: false,
      requireWeightOrPurity: false,
      requireUnitSelection: true,
      requireServiceSlot: false,
      unitLabel: isRealEstate ? 'Tower / Flat / Plot Unit' : packId === 'hotel_hospitality' ? 'Room / Suite #' : 'Truck / Consignment Bay',
      unitOptions: isRealEstate
        ? ['Apartment Unit', 'Villa Plot', 'Commercial Shop', 'Parking / Club Pass']
        : packId === 'hotel_hospitality'
        ? ['Room Night', 'Banquet Slot', 'F&B Package']
        : ['FTL Trip', 'PTL Docket', 'Container Slot'],
      unitSelectionOptions: isRealEstate
        ? [
            'Tower A · Unit 402 (2BHK)',
            'Tower A · Unit 704 (3BHK)',
            'Tower B · Unit 805 (3BHK Corner)',
            'Villa Enclave · Plot P-14',
            'Commercial Plaza · Shop G-08',
          ]
        : packId === 'hotel_hospitality'
        ? ['Suite 301 · Heritage Wing', 'Deluxe 204 · Courtyard', 'Grand Ballroom · Evening Slot']
        : ['MH-12 Fleet Bay 04', 'KA-01 Cold Chain Route', 'Bhiwandi Dock Gate 02'],
      purityOptions: [],
      sectorInputRequirements: [
        {
          key: 'unit_selection',
          label: 'Unit Selection',
          required: true,
          hint: isRealEstate
            ? 'Select RERA tower/flat or plot unit and payment milestone before issuing booking receipt.'
            : 'Assign specific room, bay, or asset slot to transaction.',
        },
      ],
      defaultActiveTab: 'pos_terminal',
      operationalGuardNote: isRealEstate
        ? 'RERA unit lock active: every token advance or milestone demand binds directly to a verified Tower/Unit allocation.'
        : 'Unit & slot reservation active on checkout to prevent double allocation.',
      quickFilterTags: isRealEstate ? ['Unit Selection', 'RERA Tower', 'BOQ Demand'] : ['Unit Locked', 'Milestone Receipt'],
    };
  }

  if (
    packId === 'salon_wellness' ||
    packId === 'restaurant_cloud_kitchen' ||
    packId === 'gym_fitness'
  ) {
    return {
      modeLabel:
        packId === 'restaurant_cloud_kitchen'
          ? 'Table KOT & Quick Modifier Counter'
          : packId === 'salon_wellness'
          ? 'Salon Chair Service & Retail Up-Sell POS'
          : 'Membership, Trainer & Counter POS',
      trackingMode: 'service_kot',
      requireBatchExpiry: false,
      requireSerialImei: false,
      requireWeightOrPurity: false,
      requireUnitSelection: false,
      requireServiceSlot: true,
      unitLabel: packId === 'salon_wellness' ? 'Session / Bottle' : 'Cover / Portion / Pass',
      unitOptions: ['Session / Slot', 'Retail Kit', 'Combo Package', 'Pass'],
      unitSelectionOptions:
        packId === 'restaurant_cloud_kitchen'
          ? ['Table T-04 · Dine-In', 'Counter Takeaway', 'Swiggy/Zomato KOT']
          : ['Chair 01 · Senior Stylist', 'Spa Suite B', 'PT Floor Slot'],
      purityOptions: [],
      sectorInputRequirements: [
        {
          key: 'service_slot',
          label: packId === 'restaurant_cloud_kitchen' ? 'Table / KOT #' : 'Stylist / Chair Slot',
          required: true,
          hint: 'Assigns commission attribution or kitchen KOT routing cleanly.',
        },
      ],
      defaultActiveTab: 'pos_terminal',
      operationalGuardNote:
        'Quick service + retail hybrid checkout: combine non-stock service items or packages alongside retail shelf SKUs.',
      quickFilterTags: ['Service Combo', 'Package Credit', 'Retail Up-Sell'],
    };
  }

  return {
    modeLabel: 'Omnichannel Barcode & Multi-Warehouse POS',
    trackingMode: 'standard_sku',
    requireBatchExpiry: false,
    requireSerialImei: false,
    requireWeightOrPurity: false,
    requireUnitSelection: false,
    requireServiceSlot: false,
    unitLabel: 'SKU / Carton',
    unitOptions: ['Piece', 'Carton', 'Box', 'Hour / License'],
    unitSelectionOptions: [],
    purityOptions: [],
    sectorInputRequirements: [
      {
        key: 'sector_ref',
        label: 'Order / Dispatch Ref',
        required: false,
        hint: 'Optional customer PO or channel reference tag printed on checkout deed.',
      },
    ],
    defaultActiveTab: 'pos_terminal',
    operationalGuardNote:
      'Live multi-branch barcode counter with weighted average stock deduction and instant GL revenue sync.',
    quickFilterTags: ['Barcode Fast', 'Multi-Branch', 'Reorder Watch'],
  };
}

export function buildCrmCustomFields(packId: IndustryPackId): SectorCrmCustomFieldDef[] {
  if (packId === 'salon_wellness' || packId === 'gym_fitness') {
    const isGym = packId === 'gym_fitness';
    return [
      {
        key: 'membership_tier_expiry',
        label: 'Membership Tier expiry',
        type: 'date',
        defaultValue: '2027-03-31',
        hint: 'Automated WhatsApp renewal trigger 15 days prior to expiration.',
      },
      {
        key: 'preferred_specialist',
        label: isGym ? 'Assigned Personal Trainer' : 'Preferred Stylist / Therapist',
        type: 'text',
        placeholder: isGym ? 'e.g., Coach Vikram · Strength' : 'e.g., Riya · Senior Colorist',
        defaultValue: isGym ? 'Coach Vikram · Strength Tier' : 'Riya · Senior Salon Specialist',
      },
      {
        key: 'package_sessions_balance',
        label: 'Prepaid Session Balance',
        type: 'text',
        placeholder: 'e.g., 6 of 10 Sessions Left',
        defaultValue: isGym ? 'Annual Unlimited · Active' : '6 of 10 Studio Visits Left',
      },
    ];
  }

  if (
    packId === 'manufacturing_lite' ||
    packId === 'printing_packaging' ||
    packId === 'textile_handloom'
  ) {
    return [
      {
        key: 'raw_material_stock_in_hand',
        label: 'Raw Material Stock-in-Hand',
        type: 'text',
        placeholder: 'e.g., 1,450 kg / BoM Reserve Allocated',
        defaultValue:
          packId === 'textile_handloom'
            ? '2,800 m Grey Fabric · Dye Lot Ready'
            : packId === 'printing_packaging'
            ? '4,200 Sheets · 300 GSM Duplex Board'
            : '1,450 kg · BoM Raw Input Reserved',
        hint: 'Tracks client-reserved raw inputs and vendor stock buffer against open work orders.',
      },
      {
        key: 'approved_bom_spec',
        label: 'Approved BoM / Job Spec',
        type: 'text',
        placeholder: 'e.g., BOM-REV-04 · ISO 9001 Lot',
        defaultValue: 'BOM-REV-04 · Standard QC Tolerance',
      },
      {
        key: 'credit_and_dispatch_sla',
        label: 'Dispatch Lead Time & Credit SLA',
        type: 'select',
        options: ['7 Days · Net 30 Credit', '14 Days · Net 45 Credit', 'Ex-Works · 100% Advance'],
        defaultValue: '7 Days · Net 30 Credit',
      },
    ];
  }

  if (packId === 'construction_realestate') {
    return [
      {
        key: 'property_handover_status',
        label: 'Property handover status',
        type: 'select',
        options: [
          'Booking Token Received',
          'Plinth & Slab Stage',
          'Finishing & Snag Check',
          'OC Received · Ready for Handover',
          'Keys Handed Over',
        ],
        defaultValue: 'Finishing & Snag Check',
        hint: 'Synced with RERA demand milestone and snag inspection clearance.',
      },
      {
        key: 'allotted_unit_tower',
        label: 'Allotted Tower / Unit / Plot',
        type: 'text',
        placeholder: 'e.g., Tower B · Flat 805 (3 BHK)',
        defaultValue: 'Tower B · Flat 805 (3 BHK)',
      },
      {
        key: 'rera_escrow_milestone',
        label: 'RERA Escrow & Loan Sanction Ref',
        type: 'text',
        placeholder: 'e.g., HDFC Sanctioned · 80% Stage Cleared',
        defaultValue: '80% Certified · Escrowed Stage Active',
      },
    ];
  }

  if (packId === 'jewellery_bullion' || packId === 'horology_luxury') {
    return [
      {
        key: 'bullion_karigar_preference',
        label: 'Preferred Caratage & Hallmark Spec',
        type: 'select',
        options: ['22K (916 BIS HUID)', '24K (999 Bullion)', '18K (750 Diamond)', '925 Silver Atelier'],
        defaultValue: '22K (916 BIS HUID)',
      },
      {
        key: 'vault_advance_gold_scheme',
        label: '11-Mo Gold Scheme / Vault Balance',
        type: 'text',
        placeholder: 'e.g., ₹1,65,000 · Month 7/11',
        defaultValue: packId === 'jewellery_bullion' ? '₹1,65,000 Accumulated · 7/11 Paid' : 'Private Vault Allocation Active',
      },
      {
        key: 'family_occasion_date',
        label: 'Collection / Assay Delivery Date',
        type: 'date',
        defaultValue: '2026-12-20',
      },
    ];
  }

  if (
    packId === 'healthcare_clinic' ||
    packId === 'pharma_medical' ||
    packId === 'optical_diagnostics'
  ) {
    return [
      {
        key: 'clinical_allergies_rx',
        label: packId === 'optical_diagnostics' ? 'Lens Rx Power & Frame Spec' : 'Chronic Rx / Allergy Alert',
        type: 'text',
        placeholder: packId === 'optical_diagnostics' ? 'e.g., OD -1.50 / OS -1.25 · Blue-Cut' : 'e.g., No Known Drug Allergies · Sch-H Verified',
        defaultValue: packId === 'optical_diagnostics' ? 'OD -1.50 / OS -1.25 · Anti-Glare' : 'Verified · Routine Follow-up',
      },
      {
        key: 'insurance_tpa_provider',
        label: 'Insurance / TPA Policy ID',
        type: 'text',
        placeholder: 'e.g., Star Health Cashless · SH-99210',
        defaultValue: 'Self-Pay / TPA Eligible',
      },
      {
        key: 'next_recall_followup',
        label: 'Next Clinical Recall Date',
        type: 'date',
        defaultValue: '2026-12-15',
      },
    ];
  }

  if (packId === 'education_institution' || packId === 'education_lms') {
    return [
      {
        key: 'student_cohort_roll',
        label: 'Student Roll # & Cohort Batch',
        type: 'text',
        placeholder: 'e.g., STU-2026-104 · Cohort Alpha',
        defaultValue: 'STU-2026-104 · 2026 Academic Batch',
      },
      {
        key: 'scholarship_fee_tier',
        label: 'Scholarship & Fee Plan',
        type: 'select',
        options: ['Term-wise Installment', 'Annual Upfront Settled', 'Merit Scholarship (25%)'],
        defaultValue: 'Term-wise Installment',
      },
      {
        key: 'guardian_contact_ref',
        label: 'Parent / Guardian Portal Status',
        type: 'text',
        placeholder: 'e.g., Verified · Fee Receipt Auto-CC',
        defaultValue: 'Verified · Auto-Receipt Enabled',
      },
    ];
  }

  if (
    packId === 'automobile_garage' ||
    packId === 'electronics_serial' ||
    packId === 'product_service_amc' ||
    packId === 'solar_ev_energy'
  ) {
    return [
      {
        key: 'registered_vin_imei',
        label:
          packId === 'automobile_garage'
            ? 'Vehicle Reg # & Chassis VIN'
            : packId === 'solar_ev_energy'
            ? 'DISCOM Meter & Rooftop kW Spec'
            : 'Registered Serial / IMEI Asset ID',
        type: 'text',
        placeholder: 'e.g., MH02-EQ-8841 or IMEI 354890',
        defaultValue:
          packId === 'automobile_garage'
            ? 'MH-02-EQ-8841 · Periodic Bay 2'
            : packId === 'solar_ev_energy'
            ? '10 kW Hybrid · Net Meter Verified'
            : 'SN-2026-4409 · Under OEM Warranty',
      },
      {
        key: 'warranty_amc_expiry',
        label: 'Warranty / AMC Contract Expiry',
        type: 'date',
        defaultValue: '2027-06-30',
      },
      {
        key: 'service_bay_priority',
        label: 'Service / Field SLA Priority',
        type: 'select',
        options: ['Same-Day Express', '24h Field Dispatch', 'Standard 48h SLA'],
        defaultValue: '24h Field Dispatch',
      },
    ];
  }

  if (
    packId === 'restaurant_cloud_kitchen' ||
    packId === 'hotel_hospitality' ||
    packId === 'dairy_cooperative' ||
    packId === 'farming_agrotech' ||
    packId === 'traders_mandi'
  ) {
    return [
      {
        key: 'sector_spec_grade',
        label:
          packId === 'hotel_hospitality'
            ? 'Preferred Room Wing & Check-in Spec'
            : packId === 'dairy_cooperative'
            ? 'Avg Milk Fat / SNF Society Grade'
            : packId === 'farming_agrotech'
            ? 'Acreage & Crop Cold-Chain Lot'
            : 'Account Order & Grade Preference',
        type: 'text',
        defaultValue:
          packId === 'hotel_hospitality'
            ? 'Executive Wing · GST Corporate Folio'
            : packId === 'dairy_cooperative'
            ? 'Fat 6.5% / SNF 8.8% · Route A'
            : packId === 'farming_agrotech'
            ? '12.5 Hectares · Grade-A Cold Lot'
            : 'FSSAI / Mandi Verified Grade-A',
      },
      {
        key: 'settlement_cycle_pref',
        label: 'Settlement & Billing Cycle',
        type: 'select',
        options: ['Immediate Counter', '10-Day Society Payout', 'Corporate 30d Credit'],
        defaultValue:
          packId === 'dairy_cooperative' ? '10-Day Society Payout' : 'Immediate Counter',
      },
      {
        key: 'regulatory_member_code',
        label:
          packId === 'hotel_hospitality'
            ? 'Passport / Form-C KYC Ref'
            : 'FSSAI / APMC / Member Code',
        type: 'text',
        defaultValue: 'KYC & Statutory ID Verified',
      },
    ];
  }

  return [
    {
      key: 'sector_account_tier',
      label: 'Sector Account Classification',
      type: 'select',
      options: ['Key Retainer / Contract', 'Repeat Commercial Trade', 'Priority Enterprise Account'],
      defaultValue: 'Key Retainer / Contract',
    },
    {
      key: 'gstin_credit_terms',
      label: 'GSTIN & Trade Credit Terms',
      type: 'text',
      placeholder: 'e.g., 27AABCS1429B1Z5 · Net 30',
      defaultValue: 'GSTIN Verified · Net 30 Days',
    },
    {
      key: 'contract_renewal_date',
      label: 'Contract / Engagement Review Date',
      type: 'date',
      defaultValue: '2027-03-31',
    },
  ];
}

export function getDefaultSectorCustomFieldsMap(packId?: string): Record<string, string> {
  const validId: IndustryPackId =
    packId && (packId as IndustryPackId) in INDUSTRY_PACKS
      ? (packId as IndustryPackId)
      : 'solo_consultant';
  const defs = buildCrmCustomFields(validId);
  const map: Record<string, string> = {};
  for (const field of defs) {
    map[field.key] = field.defaultValue;
  }
  return map;
}

export function resolveCustomerSectorCustomFields(
  customer: Pick<CustomerProfile360, 'sectorCustomFields'>,
  packId?: string
): Array<{ field: SectorCrmCustomFieldDef; value: string; isCustomSaved: boolean }> {
  const validId: IndustryPackId =
    packId && (packId as IndustryPackId) in INDUSTRY_PACKS
      ? (packId as IndustryPackId)
      : 'solo_consultant';
  const defs = buildCrmCustomFields(validId);
  const saved = customer.sectorCustomFields || {};
  return defs.map((field) => {
    const raw = saved[field.key];
    const hasSaved = typeof raw === 'string' && raw.trim().length > 0;
    return {
      field,
      value: hasSaved ? raw : field.defaultValue,
      isCustomSaved: hasSaved,
    };
  });
}

function buildCrmCustomization(packId: IndustryPackId): SectorCrmCustomization {
  const branding = resolveIndustryBrandingPreset(packId);
  const { customerSingular, customerPlural, orderSingular } = branding.terminology;
  const customFields = buildCrmCustomFields(packId);

  if (packId === 'healthcare_clinic' || packId === 'pharma_medical' || packId === 'optical_diagnostics') {
    return {
      partySingular: customerSingular,
      partyPlural: customerPlural,
      dealNoun: orderSingular,
      pipelineStages: [
        { id: 'lead', label: 'OPD Registration', desc: 'Walk-in, phone booking, or camp intake' },
        { id: 'discovery', label: 'Triage & Diagnostics', desc: 'Vitals logged or specimen collected' },
        { id: 'proposal', label: 'Treatment / Rx Plan', desc: 'Doctor prescription or lens quote issued' },
        { id: 'negotiation', label: 'Pharmacy / Fitting', desc: 'Medication dispense or lab processing' },
        { id: 'won', label: 'Discharged & Recall', desc: 'Settled with automated follow-up date' },
      ],
      quickTags: ['OPD Priority', 'Chronic Care', 'Insurance / TPA'],
      customFields,
    };
  }

  if (packId === 'education_institution' || packId === 'education_lms') {
    return {
      partySingular: customerSingular,
      partyPlural: customerPlural,
      dealNoun: orderSingular,
      pipelineStages: [
        { id: 'lead', label: 'Admission Enquiry', desc: 'Prospect & guardian inquiry logged' },
        { id: 'discovery', label: 'Counseling / Demo', desc: 'Campus tour or scholarship test' },
        { id: 'proposal', label: 'Offer & Fee Sheet', desc: 'Course seat & installment schedule sent' },
        { id: 'negotiation', label: 'Docs & Fee Pending', desc: 'Verification & first term installment' },
        { id: 'won', label: 'Enrolled Student', desc: 'Roll number issued & batch active' },
      ],
      quickTags: ['Scholarship', 'Hostel / Bus', 'Term-1 Paid'],
      customFields,
    };
  }

  if (packId === 'construction_realestate') {
    return {
      partySingular: customerSingular,
      partyPlural: customerPlural,
      dealNoun: orderSingular,
      pipelineStages: [
        { id: 'lead', label: 'Site Inquiry', desc: 'Project brochure & location inquiry' },
        { id: 'discovery', label: 'Site Visit Done', desc: 'Sample flat or site inspection completed' },
        { id: 'proposal', label: 'Unit Hold & Cost Sheet', desc: 'Tower/plot cost & BOQ spec sheet' },
        { id: 'negotiation', label: 'RERA Agreement', desc: 'Booking token & bank loan sanction' },
        { id: 'won', label: 'Allotted & Milestone', desc: 'Allotment signed & stage demands live' },
      ],
      quickTags: ['Tower-A', 'Bank Loan', 'RERA Registered'],
      customFields,
    };
  }

  if (packId === 'salon_wellness' || packId === 'gym_fitness' || packId === 'restaurant_cloud_kitchen' || packId === 'hotel_hospitality') {
    return {
      partySingular: customerSingular,
      partyPlural: customerPlural,
      dealNoun: orderSingular,
      pipelineStages: [
        { id: 'lead', label: 'First Inquiry', desc: 'Instagram DM, Google Maps, or walk-in' },
        { id: 'discovery', label: 'Trial / Consult', desc: 'First chair session, trial pass, or table' },
        { id: 'proposal', label: 'Package Quote', desc: 'Bridal, annual membership, or banquet tier' },
        { id: 'negotiation', label: 'Slot Locked', desc: 'Advance deposit & stylist/suite reserved' },
        { id: 'won', label: 'Active VIP Member', desc: 'Prepaid wallet active & rebooking cycle' },
      ],
      quickTags: ['VIP Member', 'Bridal / Group', 'Rebook Due'],
      customFields,
    };
  }

  if (packId === 'manufacturing_lite' || packId === 'wholesale_distribution' || packId === 'b2b_enterprise' || packId === 'textile_handloom' || packId === 'printing_packaging') {
    return {
      partySingular: customerSingular,
      partyPlural: customerPlural,
      dealNoun: orderSingular,
      pipelineStages: [
        { id: 'lead', label: 'Inbound RFQ', desc: 'Buyer spec inquiry & MOQ requirement' },
        { id: 'discovery', label: 'Sample / BoM Check', desc: 'Technical spec & unit cost verification' },
        { id: 'proposal', label: 'Formal Quotation', desc: 'Tiered pricing & dispatch lead time sent' },
        { id: 'negotiation', label: 'PO & Credit Terms', desc: 'Purchase order & 30/60d credit limits' },
        { id: 'won', label: 'Production / Dispatched', desc: 'Work order running & GST invoice active' },
      ],
      quickTags: ['MOQ Wholesale', 'Credit 45d', 'Export / GSTIN'],
      customFields,
    };
  }

  return {
    partySingular: customerSingular,
    partyPlural: customerPlural,
    dealNoun: orderSingular,
    pipelineStages: [
      { id: 'lead', label: 'Prospect', desc: 'Inbound inquiries & initial interest' },
      { id: 'discovery', label: 'Qualified', desc: 'Requirement discovery & verification' },
      { id: 'proposal', label: 'Proposal Sent', desc: `Formal ${orderSingular.toLowerCase()} quote` },
      { id: 'negotiation', label: 'Final Review', desc: 'Terms, SLA & advance settlement' },
      { id: 'won', label: 'Active Account', desc: 'Onboarded & generating revenue' },
    ],
    quickTags: [branding.shortLabel, 'Repeat Patron', 'GST Verified'],
    customFields,
  };
}

export const TASK_INDUSTRY_VIEW_PRESETS: Record<
  TaskIndustryViewPresetId,
  SectorTasksIndustryViewPreset
> = {
  production_stages: {
    presetId: 'production_stages',
    label: 'Production Stages',
    subtitle: 'BoM raw material issue, shop-floor machining bays, batch QC, and finished-goods dispatch',
    itemNounSingular: 'Production Batch',
    itemNounPlural: 'Production Batches',
    stageColumns: [
      {
        id: 'backlog',
        label: 'Material & BoM Queued',
        shortStageCode: 'STG-01',
        borderClass: 'border-neutral-500/40',
        hint: 'Raw components awaiting weighted kitting release',
      },
      {
        id: 'in_progress',
        label: 'Shop-Floor Machining',
        shortStageCode: 'STG-02',
        borderClass: 'border-amber-500/50',
        hint: 'Active bay assembly, moulding, or job-work processing',
      },
      {
        id: 'in_review',
        label: 'Batch QC & Lab Assay',
        shortStageCode: 'STG-03',
        borderClass: 'border-blue-500/50',
        hint: 'Tolerance check, scrap reconciliation, and QA sign-off',
      },
      {
        id: 'done',
        label: 'Packed & Dispatched',
        shortStageCode: 'STG-04',
        borderClass: 'border-emerald-500/50',
        hint: 'Finished goods transferred to warehouse stock or shipped',
      },
    ],
  },
  site_milestones: {
    presetId: 'site_milestones',
    label: 'Site Milestones',
    subtitle: 'BOQ site indenting, civil & MEP contractor work, measurement book certification, and handover',
    itemNounSingular: 'Site Milestone',
    itemNounPlural: 'Site Milestones',
    stageColumns: [
      {
        id: 'backlog',
        label: 'BOQ / Site Indent',
        shortStageCode: 'MS-01',
        borderClass: 'border-neutral-500/40',
        hint: 'Tender quantities and subcontractor schedules queued',
      },
      {
        id: 'in_progress',
        label: 'Active Civil / MEP',
        shortStageCode: 'MS-02',
        borderClass: 'border-amber-500/50',
        hint: 'On-site structural, slab, or utility installation underway',
      },
      {
        id: 'in_review',
        label: 'Engineer MB Cert',
        shortStageCode: 'MS-03',
        borderClass: 'border-blue-500/50',
        hint: 'Site engineer measurement check & 194C RA certification',
      },
      {
        id: 'done',
        label: 'Handover & Settled',
        shortStageCode: 'MS-04',
        borderClass: 'border-emerald-500/50',
        hint: 'RERA milestone cleared, keys handed over & retention logged',
      },
    ],
  },
  appointment_queues: {
    presetId: 'appointment_queues',
    label: 'Appointment Queues',
    subtitle: 'Walk-in & pre-booked check-in, active specialist chair/room session, add-on check, and checkout',
    itemNounSingular: 'Appointment Ticket',
    itemNounPlural: 'Appointment Tickets',
    stageColumns: [
      {
        id: 'backlog',
        label: 'Waiting Queue',
        shortStageCode: 'Q-01',
        borderClass: 'border-neutral-500/40',
        hint: 'Checked-in guests awaiting chair, suite, or table turn',
      },
      {
        id: 'in_progress',
        label: 'In-Chair / Active',
        shortStageCode: 'Q-02',
        borderClass: 'border-amber-500/50',
        hint: 'Ongoing treatment, styling session, or active booking',
      },
      {
        id: 'in_review',
        label: 'Package / Up-Sell Check',
        shortStageCode: 'Q-03',
        borderClass: 'border-blue-500/50',
        hint: 'Session wallet redemption, retail add-ons & commission verify',
      },
      {
        id: 'done',
        label: 'Checked Out & Billed',
        shortStageCode: 'Q-04',
        borderClass: 'border-emerald-500/50',
        hint: 'POS receipt issued, loyalty updated & chair sanitized',
      },
    ],
  },
  hallmark_vault: {
    presetId: 'hallmark_vault',
    label: 'Hallmark & Karigar Flow',
    subtitle: '22K bullion issue, karigar bench craft, BIS HUID assay testing, and vault tray tagging',
    itemNounSingular: 'Karigar Slip',
    itemNounPlural: 'Karigar Slips',
    stageColumns: [
      {
        id: 'backlog',
        label: 'Metal & Wax Queued',
        shortStageCode: 'VLT-01',
        borderClass: 'border-neutral-500/40',
        hint: 'Pure gold & stone packets weighed for workshop issue',
      },
      {
        id: 'in_progress',
        label: 'Karigar Bench Work',
        shortStageCode: 'VLT-02',
        borderClass: 'border-amber-500/50',
        hint: 'Casting, filigree, and meenakari crafting with workshop',
      },
      {
        id: 'in_review',
        label: 'BIS HUID Assaying',
        shortStageCode: 'VLT-03',
        borderClass: 'border-blue-500/50',
        hint: '6-digit HUID verification, purity touchstone & wastage check',
      },
      {
        id: 'done',
        label: 'Vaulted & Hallmarked',
        shortStageCode: 'VLT-04',
        borderClass: 'border-emerald-500/50',
        hint: 'Barcode tagged and placed in insured showroom display',
      },
    ],
  },
  clinical_dispense: {
    presetId: 'clinical_dispense',
    label: 'Clinical Care Queue',
    subtitle: 'Patient Rx intake, FEFO dispensing & lab processing, clinician verification, and discharge',
    itemNounSingular: 'Clinical Case',
    itemNounPlural: 'Clinical Cases',
    stageColumns: [
      {
        id: 'backlog',
        label: 'Intake & Rx Queue',
        shortStageCode: 'CLN-01',
        borderClass: 'border-neutral-500/40',
        hint: 'OPD token registration, sample draw, or Schedule-H Rx scan',
      },
      {
        id: 'in_progress',
        label: 'Dispensing / Lab Run',
        shortStageCode: 'CLN-02',
        borderClass: 'border-amber-500/50',
        hint: 'FEFO batch picking or diagnostic analyzer processing',
      },
      {
        id: 'in_review',
        label: 'Clinician Sign-Off',
        shortStageCode: 'CLN-03',
        borderClass: 'border-blue-500/50',
        hint: 'Pharmacist dosage check or pathologist report sign-off',
      },
      {
        id: 'done',
        label: 'Discharged & Billed',
        shortStageCode: 'CLN-04',
        borderClass: 'border-emerald-500/50',
        hint: 'Counseling completed and GST clinical bill settled',
      },
    ],
  },
  service_bays: {
    presetId: 'service_bays',
    label: 'Bay & RMA Pipeline',
    subtitle: 'Gate check-in & IMEI intake, active workshop bay repair, diagnostic QC, and handover',
    itemNounSingular: 'Job Card',
    itemNounPlural: 'Job Cards',
    stageColumns: [
      {
        id: 'backlog',
        label: 'Gate Check-In / RMA',
        shortStageCode: 'BAY-01',
        borderClass: 'border-neutral-500/40',
        hint: 'Vehicle/device inspection, fault photos & spare estimation',
      },
      {
        id: 'in_progress',
        label: 'Active Bay Repair',
        shortStageCode: 'BAY-02',
        borderClass: 'border-amber-500/50',
        hint: 'Technician spare fitment, calibration, or trip dispatch',
      },
      {
        id: 'in_review',
        label: 'QC & Diagnostic Check',
        shortStageCode: 'BAY-03',
        borderClass: 'border-blue-500/50',
        hint: 'Road test, firmware check, or warranty serial validation',
      },
      {
        id: 'done',
        label: 'Ready for Delivery',
        shortStageCode: 'BAY-04',
        borderClass: 'border-emerald-500/50',
        hint: 'Customer approval complete and job invoice settled',
      },
    ],
  },
  academic_cohorts: {
    presetId: 'academic_cohorts',
    label: 'Cohort & Exam Track',
    subtitle: 'Batch enrollment & syllabus prep, live classes, assignment evaluation, and certification',
    itemNounSingular: 'Cohort Task',
    itemNounPlural: 'Cohort Tasks',
    stageColumns: [
      {
        id: 'backlog',
        label: 'Syllabus & Intake',
        shortStageCode: 'EDU-01',
        borderClass: 'border-neutral-500/40',
        hint: 'Batch timetable, LMS module upload, and fee verification',
      },
      {
        id: 'in_progress',
        label: 'Active Cohort Delivery',
        shortStageCode: 'EDU-02',
        borderClass: 'border-amber-500/50',
        hint: 'Live classroom lectures, lab workshops, and mentor sessions',
      },
      {
        id: 'in_review',
        label: 'Evaluation & Grading',
        shortStageCode: 'EDU-03',
        borderClass: 'border-blue-500/50',
        hint: 'Quiz grading, project viva, and attendance compliance audit',
      },
      {
        id: 'done',
        label: 'Certified & Closed',
        shortStageCode: 'EDU-04',
        borderClass: 'border-emerald-500/50',
        hint: 'Digital certificates issued and alumni cohort archived',
      },
    ],
  },
  standard_sprint: {
    presetId: 'standard_sprint',
    label: 'Standard Sprint',
    subtitle: 'Agile Kanban backlog, active execution, peer/client QA review, and completed deliverables',
    itemNounSingular: 'Work Order',
    itemNounPlural: 'Work Orders',
    stageColumns: [
      {
        id: 'backlog',
        label: 'Backlog',
        shortStageCode: 'TASK-01',
        borderClass: 'border-neutral-700',
        hint: 'Queued deliverables and upcoming operational tasks',
      },
      {
        id: 'in_progress',
        label: 'In Progress',
        shortStageCode: 'TASK-02',
        borderClass: 'border-amber-500/50',
        hint: 'Tasks currently being executed by owners',
      },
      {
        id: 'in_review',
        label: 'Review & QA',
        shortStageCode: 'TASK-03',
        borderClass: 'border-blue-500/50',
        hint: 'Pending peer verification, audit sign-off, or client approval',
      },
      {
        id: 'done',
        label: 'Completed',
        shortStageCode: 'TASK-04',
        borderClass: 'border-emerald-500/50',
        hint: 'Verified deliverables ready for billing or archival',
      },
    ],
  },
};

export const TASK_INDUSTRY_VIEW_PRESET_LIST: SectorTasksIndustryViewPreset[] = [
  TASK_INDUSTRY_VIEW_PRESETS.production_stages,
  TASK_INDUSTRY_VIEW_PRESETS.site_milestones,
  TASK_INDUSTRY_VIEW_PRESETS.appointment_queues,
  TASK_INDUSTRY_VIEW_PRESETS.hallmark_vault,
  TASK_INDUSTRY_VIEW_PRESETS.clinical_dispense,
  TASK_INDUSTRY_VIEW_PRESETS.service_bays,
  TASK_INDUSTRY_VIEW_PRESETS.academic_cohorts,
  TASK_INDUSTRY_VIEW_PRESETS.standard_sprint,
];

export function getTaskIndustryViewPreset(
  presetId: TaskIndustryViewPresetId
): SectorTasksIndustryViewPreset {
  return TASK_INDUSTRY_VIEW_PRESETS[presetId] || TASK_INDUSTRY_VIEW_PRESETS.standard_sprint;
}

export function resolveTaskIndustryViewPresetId(packId: IndustryPackId): TaskIndustryViewPresetId {
  switch (packId) {
    case 'manufacturing_lite':
    case 'printing_packaging':
    case 'textile_handloom':
      return 'production_stages';
    case 'construction_realestate':
    case 'solar_ev_energy':
      return 'site_milestones';
    case 'salon_wellness':
    case 'gym_fitness':
    case 'hotel_hospitality':
    case 'restaurant_cloud_kitchen':
    case 'services_booking':
    case 'travel_events':
      return 'appointment_queues';
    case 'jewellery_bullion':
    case 'horology_luxury':
      return 'hallmark_vault';
    case 'pharma_medical':
    case 'healthcare_clinic':
    case 'optical_diagnostics':
      return 'clinical_dispense';
    case 'automobile_garage':
    case 'electronics_serial':
    case 'logistics_fleet':
    case 'product_service_amc':
      return 'service_bays';
    case 'education_lms':
    case 'education_institution':
      return 'academic_cohorts';
    default:
      return 'standard_sprint';
  }
}

function buildTasksCustomization(packId: IndustryPackId): SectorTasksCustomization {
  const presetId = resolveTaskIndustryViewPresetId(packId);
  const viewPreset = getTaskIndustryViewPreset(presetId);
  const attachPreset = (
    base: Pick<SectorTasksCustomization, 'boardTitle' | 'defaultProjectName' | 'workflowTemplates'>
  ): SectorTasksCustomization => ({
    ...base,
    industryViewPresetId: viewPreset.presetId,
    industryViewLabel: viewPreset.label,
    industryViewSubtitle: viewPreset.subtitle,
    itemNounSingular: viewPreset.itemNounSingular,
    itemNounPlural: viewPreset.itemNounPlural,
    stageColumns: viewPreset.stageColumns,
  });

  switch (packId) {
    case 'manufacturing_lite':
    case 'printing_packaging':
    case 'textile_handloom':
      return attachPreset({
        boardTitle: 'Shop-Floor Production & BoM Task Board',
        defaultProjectName: 'Batch Production Sprint',
        workflowTemplates: [
          {
            title: 'Issue Raw Materials Against Active BoM',
            description: 'Verify weighted stock availability and release raw component bins to Assembly Bay 1.',
            priority: 'High',
            billable: false,
            hourlyRateINR: 1800,
            projectName: 'Batch Production Sprint',
          },
          {
            title: 'Conduct Final Batch QC & Scrap Reconciliation',
            description: 'Log passed units to finished goods and reverse scrap variance into WIP ledger.',
            priority: 'High',
            billable: true,
            hourlyRateINR: 2400,
            projectName: 'Quality Assurance & Costing',
          },
        ],
      });
    case 'construction_realestate':
    case 'solar_ev_energy':
      return attachPreset({
        boardTitle: 'Site Milestone, BOQ & Contractor Task Board',
        defaultProjectName: 'Tower Civil & RERA Delivery',
        workflowTemplates: [
          {
            title: 'Certify Subcontractor RA Measurement Book',
            description: 'Verify plinth/slab BOQ quantities, deduct 5% retention and 2% TDS 194C before payment.',
            priority: 'High',
            billable: true,
            hourlyRateINR: 3200,
            projectName: 'Site Billing & Retention',
          },
          {
            title: 'Audit Steel & Cement Site Material Variance',
            description: 'Reconcile physical site store register against approved BOQ budget limits.',
            priority: 'Normal',
            billable: false,
            hourlyRateINR: 2000,
            projectName: 'Tower Civil & RERA Delivery',
          },
        ],
      });
    case 'jewellery_bullion':
      return attachPreset({
        boardTitle: 'Showroom HUID, Karigar & Vault Operations',
        defaultProjectName: 'BIS Hallmarking & Karigar Cycle',
        workflowTemplates: [
          {
            title: 'Reconcile Karigar 22K Fine Gold Return & Wastage',
            description: 'Verify gross/stone/net grams received from workshop and record wastage variance.',
            priority: 'High',
            billable: false,
            hourlyRateINR: 2500,
            projectName: 'Karigar Metal Audit',
          },
          {
            title: 'Verify HUID Assaying Tags on New Vault Lot',
            description: 'Scan 6-digit BIS HUID hallmark codes and publish to showroom POS inventory.',
            priority: 'Normal',
            billable: false,
            hourlyRateINR: 1800,
            projectName: 'BIS Hallmarking & Karigar Cycle',
          },
        ],
      });
    case 'salon_wellness':
    case 'gym_fitness':
    case 'hotel_hospitality':
    case 'restaurant_cloud_kitchen':
    case 'services_booking':
    case 'travel_events':
      return attachPreset({
        boardTitle: 'Studio Chair Roster, Packages & Appointment Queue',
        defaultProjectName: 'Guest Experience & Retention',
        workflowTemplates: [
          {
            title: 'Approve Monthly Stylist Commission & Retail Bonus Sheet',
            description: 'Reconcile service ticket attribution and retail serum add-ons before payroll run.',
            priority: 'High',
            billable: false,
            hourlyRateINR: 1500,
            projectName: 'Commission Settlement',
          },
          {
            title: 'Run 15-Day Expiring Package & Membership Follow-Ups',
            description: 'Send WhatsApp renewal reminders to members with <= 2 sessions remaining.',
            priority: 'Normal',
            billable: false,
            hourlyRateINR: 1200,
            projectName: 'Guest Experience & Retention',
          },
        ],
      });
    case 'pharma_medical':
    case 'healthcare_clinic':
    case 'optical_diagnostics':
      return attachPreset({
        boardTitle: 'Clinical QA, FEFO Stock & Patient Follow-Up Queue',
        defaultProjectName: 'Clinical Compliance & Care',
        workflowTemplates: [
          {
            title: 'Audit 90-Day Near-Expiry FEFO Stock & Supplier Returns',
            description: 'Flag Schedule-H strips expiring within 90 days and raise distributor credit notes.',
            priority: 'High',
            billable: false,
            hourlyRateINR: 2000,
            projectName: 'FEFO Drug Safety',
          },
          {
            title: 'Verify Daily OPD Consultations & Cold-Chain Temp Log',
            description: 'Confirm 2C-8C vaccine chamber log and reconcile pharmacy dispense slips.',
            priority: 'Normal',
            billable: false,
            hourlyRateINR: 1800,
            projectName: 'Clinical Compliance & Care',
          },
        ],
      });
    default:
      return attachPreset({
        boardTitle: 'Sector Operations & Deliverables Tracker',
        defaultProjectName: 'Core Operations Sprint',
        workflowTemplates: [
          {
            title: 'Reconcile Monthly GST Output & ITC Purchases',
            description: 'Match sales tax invoices against supplier bills prior to GSTR-3B filing.',
            priority: 'High',
            billable: true,
            hourlyRateINR: 3000,
            projectName: 'Core Operations Sprint',
          },
          {
            title: 'Audit Customer AR Receivables & Follow-Up Queue',
            description: 'Send polite payment links for invoices past 30-day credit terms.',
            priority: 'Normal',
            billable: false,
            hourlyRateINR: 2000,
            projectName: 'Collections & Cashflow',
          },
        ],
      });
  }
}

function buildHrmsCustomization(packId: IndustryPackId): SectorHrmsCustomization {
  if (packId === 'salon_wellness' || packId === 'gym_fitness') {
    return {
      workforceMode: 'commission_stylist',
      modeLabel: 'Commissioned Stylists & Certified Trainers',
      compensationFocusLabel: 'Service Commission & Retail Split %',
      attendanceHint: 'Chair shift sign-in with per-service commission attribution across bookings.',
      payrollPresetTag: 'Base + Service Commission',
    };
  }
  if (packId === 'manufacturing_lite' || packId === 'textile_handloom' || packId === 'printing_packaging' || packId === 'restaurant_cloud_kitchen' || packId === 'hotel_hospitality') {
    return {
      workforceMode: 'shift_factory',
      modeLabel: 'Multi-Shift Roster & Overtime Biometrics',
      compensationFocusLabel: 'Shift Overtime & Production Bonus',
      attendanceHint: 'Biometric terminal gate punches across Morning, Evening & Night shifts with EPF/ESI.',
      payrollPresetTag: 'Shift + OT Biometric',
    };
  }
  if (packId === 'fmcg_distribution' || packId === 'logistics_fleet' || packId === 'product_service_amc' || packId === 'automobile_garage' || packId === 'services_booking') {
    return {
      workforceMode: 'field_gps_route',
      modeLabel: 'Field Service, Beat Sales & Fleet Drivers',
      compensationFocusLabel: 'TA / DA Route & Per-Visit Incentive',
      attendanceHint: 'Anti-spoof GPS geofence + camera check-ins with route conveyance settlement.',
      payrollPresetTag: 'Field GPS + Conveyance',
    };
  }
  if (packId === 'construction_realestate' || packId === 'solar_ev_energy' || packId === 'farming_agrotech') {
    return {
      workforceMode: 'site_muster_roll',
      modeLabel: 'Site Engineers & Contractor Muster Roll',
      compensationFocusLabel: 'Site Hardship / Daily Wage Muster',
      attendanceHint: 'Project-site geofenced attendance tracking engineers and site supervisors.',
      payrollPresetTag: 'Site Muster & Daily Wage',
    };
  }
  if (packId === 'healthcare_clinic' || packId === 'pharma_medical' || packId === 'optical_diagnostics' || packId === 'education_institution') {
    return {
      workforceMode: 'clinical_roster',
      modeLabel: packId === 'education_institution' ? 'Faculty & Campus Staff Roster' : 'Doctors, Pharmacists & Lab Technicians',
      compensationFocusLabel: packId === 'education_institution' ? 'Per-Lecture / Term Stipend' : 'OPD Consultation Share / On-Call',
      attendanceHint: 'Duty roster schedules calibrated around regional institutional & hospital shift calendars.',
      payrollPresetTag: 'Duty Roster + Professional Share',
    };
  }
  return {
    workforceMode: 'salaried_corporate',
    modeLabel: 'Salaried Office, Store & Hybrid Teams',
    compensationFocusLabel: 'Performance Bonus & TDS Compliance',
    attendanceHint: 'Office IP / WebAuthn check-ins with automated EPF, PT, and Section 192 TDS payslips.',
    payrollPresetTag: 'Standard Payroll + TDS',
  };
}

export function getSectorModuleCustomization(packId?: string, _locale: string = 'en'): SectorModuleCustomization {
  const validId: IndustryPackId =
    packId && (packId as IndustryPackId) in INDUSTRY_PACKS
      ? (packId as IndustryPackId)
      : 'solo_consultant';
  const def = INDUSTRY_PACKS[validId];
  const branding = resolveIndustryBrandingPreset(validId, _locale);
  const taxRate = TAX_CATEGORY_TO_RATE[def.defaultTaxCategory] ?? 0.18;
  const lineMeta = buildLineMetaSpec(validId);

  const priorityTabs = Array.from(
    new Set<BusinessOsTabId>([
      'cockpit',
      def.primaryVerticalTab,
      ...def.recommendedTabs,
      'industry_intelligence',
      'analytics_dashboard',
      'staff_vcards',
      'finance',
      'compliance',
    ])
  );

  return {
    packId: validId,
    packName: def.name,
    cluster: def.cluster,
    shortLabel: branding.shortLabel,
    primaryVerticalTab: def.primaryVerticalTab,
    priorityTabs,
    pos: buildPosCustomization(validId),
    billing: {
      invoiceHeading: lineMeta.heading,
      defaultTaxCategory: def.defaultTaxCategory,
      defaultTaxRate: taxRate,
      defaultTaxPercent: Math.round(taxRate * 100),
      taxSlabOptions: STANDARD_GST_SLABS,
      hsnSacPresets: buildHsnPresets(validId),
      lineMetaLabel: lineMeta.label,
      lineMetaPlaceholder: lineMeta.placeholder,
      complianceNote: lineMeta.note,
    },
    crm: buildCrmCustomization(validId),
    tasks: buildTasksCustomization(validId),
    hrms: buildHrmsCustomization(validId),
  };
}

export interface SidebarNavDescriptor<T extends { id: BusinessOsTabId; group: string }> {
  item: T;
  isSectorPriority: boolean;
}

export function prioritizeNavItemsForSector<T extends { id: BusinessOsTabId; group: string }>(
  items: T[],
  packId?: string,
  showAllSectors: boolean = false
): {
  priorityItems: T[];
  secondaryItems: T[];
  hiddenVerticalCount: number;
} {
  const customization = getSectorModuleCustomization(packId);
  const prioritySet = new Set<BusinessOsTabId>(customization.priorityTabs);
  const orderMap = new Map<BusinessOsTabId, number>();
  customization.priorityTabs.forEach((tabId, idx) => {
    orderMap.set(tabId, idx);
  });

  const priorityItems = items
    .filter((item) => prioritySet.has(item.id))
    .sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));

  const remaining = items.filter((item) => !prioritySet.has(item.id));
  const secondaryItems = showAllSectors
    ? remaining
    : remaining.filter((item) => item.group !== 'verticals');

  const hiddenVerticalCount = showAllSectors
    ? 0
    : remaining.filter((item) => item.group === 'verticals').length;

  return {
    priorityItems,
    secondaryItems,
    hiddenVerticalCount,
  };
}

export interface CockpitSectorSummaryWidget {
  id: string;
  title: string;
  valueText: string;
  subtitle: string;
  targetTab: BusinessOsTabId;
  actionLabel: string;
  tone: 'emerald' | 'amber' | 'sky' | 'neutral';
}

export interface CockpitSectorSummaryResult {
  packId: IndustryPackId;
  packName: string;
  shortLabel: string;
  primaryVerticalTab: BusinessOsTabId;
  sectionHeading: string;
  widgets: CockpitSectorSummaryWidget[];
}

export function buildCockpitSectorSummaryWidgets(params: {
  industryPackId?: string;
  products?: ProductItem[];
  orders?: OrderItem[];
  customers?: CustomerProfile360[];
  proposals?: ProposalContractItem[];
  retainers?: RetainerSchedule[];
  tasks?: ProjectTaskItem[];
  complianceItems?: ComplianceItem[];
  financialSnapshot: FinancialStatementsSnapshot;
  entries?: JournalEntry[];
  verticalRecords?: Array<{ domain?: string; status?: string; amountINR?: number; meta?: Record<string, unknown> }>;
}): CockpitSectorSummaryResult {
  const validId: IndustryPackId =
    params.industryPackId && (params.industryPackId as IndustryPackId) in INDUSTRY_PACKS
      ? (params.industryPackId as IndustryPackId)
      : 'solo_consultant';
  const pack = INDUSTRY_PACKS[validId];
  const customization = getSectorModuleCustomization(validId);

  const products = params.products || [];
  const orders = params.orders || [];
  const customers = params.customers || [];
  const proposals = params.proposals || [];
  const retainers = params.retainers || [];
  const tasks = params.tasks || [];
  const complianceItems = params.complianceItems || [];
  const vRecords = params.verticalRecords || [];

  const paidOrdersTotal = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const lowStockCount = products.filter((p) => Number(p.stock) <= 5).length;
  const openTasksCount = tasks.filter((t) => t.status !== 'done').length;
  const pendingComplianceCount = complianceItems.filter((c) => c.status !== 'filed').length;

  const formatRupees = (v: number) =>
    `₹${Math.round(v).toLocaleString('en-IN')}`;

  // 1. Manufacturing, Textile & Packaging
  if (validId === 'manufacturing_lite' || validId === 'textile_handloom' || validId === 'printing_packaging') {
    const mfgRecords = vRecords.filter((r) => r.domain === 'manufacturing_bom');
    const wipRecordsCount =
      mfgRecords.filter((r) => r.status !== 'closed' && r.status !== 'dispatched').length ||
      openTasksCount;
    const wipValuation =
      mfgRecords.reduce((s, r) => s + (Number(r.amountINR) || 0), 0) ||
      orders.filter((o) => o.status === 'pending').reduce((s, o) => s + (Number(o.total) || 0), 0);

    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      sectionHeading: `${customization.shortLabel} Floor & Production Pulse`,
      widgets: [
        {
          id: 'mfg-wip',
          title: 'Work-in-Progress',
          valueText: `${wipRecordsCount} Active Lots`,
          subtitle: wipValuation > 0 ? `WIP Batch Value: ${formatRupees(wipValuation)}` : 'Schedule shop-floor work orders & BoM runs',
          targetTab: 'manufacturing_bom',
          actionLabel: 'Open BoM Floor',
          tone: 'amber',
        },
        {
          id: 'mfg-bom-materials',
          title: 'Raw Material & BoM Stock',
          valueText: `${products.length} SKUs (${lowStockCount} Low)`,
          subtitle: lowStockCount > 0 ? `${lowStockCount} inputs near reorder point` : 'All BoM component buffers healthy',
          targetTab: 'pos',
          actionLabel: 'Inspect Stock',
          tone: lowStockCount > 0 ? 'amber' : 'emerald',
        },
        {
          id: 'mfg-dispatch',
          title: 'Dispatched & Billed Output',
          valueText: formatRupees(paidOrdersTotal || params.financialSnapshot.incomeTotal),
          subtitle: `${orders.length} dispatch orders · ${pendingComplianceCount} ITC-04 / GST filings`,
          targetTab: 'billing',
          actionLabel: 'Create Dispatch',
          tone: 'sky',
        },
      ],
    };
  }

  // 2. Real Estate & Construction BOQ
  if (validId === 'construction_realestate') {
    const boqRecords = vRecords.filter((r) => r.domain === 'real_estate_boq');
    const activeProjectCount =
      boqRecords.filter((r) => r.status !== 'closed' && r.status !== 'completed').length ||
      proposals.filter((p) => p.status !== 'signed').length + openTasksCount;
    const raCertifiedTotal =
      boqRecords.reduce((s, r) => s + (Number(r.amountINR) || 0), 0) ||
      proposals.reduce((s, p) => s + (Number(p.totalINR) || 0), 0);

    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      sectionHeading: `${customization.shortLabel} Site & Escrow Pulse`,
      widgets: [
        {
          id: 're-active-projects',
          title: 'Active Projects / BOQ Status',
          valueText: `${activeProjectCount} Active Milestones`,
          subtitle: raCertifiedTotal > 0 ? `Certified BOQ & Quote Value: ${formatRupees(raCertifiedTotal)}` : 'Track Contractor RA bills, retention & BOQ indents',
          targetTab: 'real_estate_boq',
          actionLabel: 'Open BOQ Desk',
          tone: 'amber',
        },
        {
          id: 're-escrow',
          title: 'RERA Receivables & Retention',
          valueText: formatRupees(params.financialSnapshot.accountsReceivableBalance),
          subtitle: `Net GST Due: ${formatRupees(params.financialSnapshot.gstPayableNet)} · 194C TDS ready`,
          targetTab: 'finance',
          actionLabel: 'Review Ledger',
          tone: 'sky',
        },
        {
          id: 're-unit-bookings',
          title: 'Tower Units & Buyers',
          valueText: `${customers.length} Buyers · ${orders.length} Bookings`,
          subtitle: 'Bind flat / plot unit selections via POS & CRM milestones',
          targetTab: 'pos',
          actionLabel: 'Unit Allocation',
          tone: 'emerald',
        },
      ],
    };
  }

  // 3. Jewellery, Hallmarking & Bullion
  if (validId === 'jewellery_bullion') {
    const jewelRecords = vRecords.filter((r) => r.domain === 'jewellery_bullion');
    const recordedGrams = jewelRecords.reduce((sum, r) => {
      const m = r.meta || {};
      const g = Number(m.netWeightGrams ?? m.grossWeightGrams ?? m.fineWeightGrams ?? 0);
      return sum + (Number.isFinite(g) ? g : 0);
    }, 0);
    // Fallback derivation from catalog weight metadata or stock units if no vertical records saved yet
    const catalogGrams = products.reduce((sum, p) => {
      const stock = Math.max(0, Number(p.stock) || 0);
      return sum + stock * 10;
    }, 0);
    const totalGrams = recordedGrams > 0 ? recordedGrams : catalogGrams;

    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      sectionHeading: `${customization.shortLabel} Bullion & Hallmark Pulse`,
      widgets: [
        {
          id: 'jewel-bullion-weight',
          title: 'Total Bullion Weight',
          valueText: `${totalGrams.toFixed(2)} g`,
          subtitle:
            recordedGrams > 0
              ? `Across ${jewelRecords.length} HUID & Karigar vault lots (22K/24K)`
              : `Vault baseline across ${products.length} catalog SKUs`,
          targetTab: 'jewellery_bullion',
          actionLabel: 'Open Bullion Desk',
          tone: 'amber',
        },
        {
          id: 'jewel-schemes',
          title: '11-Mo Gold Schemes & Patrons',
          valueText: `${retainers.filter((r) => r.status === 'active').length} Active Plans`,
          subtitle: `${customers.length} registered patrons · 3% split bullion GST active`,
          targetTab: 'billing',
          actionLabel: 'Bullion Billing',
          tone: 'emerald',
        },
        {
          id: 'jewel-vault-stock',
          title: 'HUID Hallmark Counter',
          valueText: `${products.length} Tagged SKUs`,
          subtitle: `${orders.length} deeds issued (${formatRupees(paidOrdersTotal)})`,
          targetTab: 'pos',
          actionLabel: 'Weight/Purity POS',
          tone: 'sky',
        },
      ],
    };
  }

  // 4. Salon, Spa & Fitness
  if (validId === 'salon_wellness' || validId === 'gym_fitness') {
    const salonRecords = vRecords.filter((r) => r.domain === 'salon_studio');
    const activeWallets =
      salonRecords.filter((r) => r.status !== 'completed').length +
      retainers.filter((r) => r.status === 'active').length;

    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      sectionHeading: `${customization.shortLabel} Studio & Membership Pulse`,
      widgets: [
        {
          id: 'salon-memberships',
          title: 'Active Membership Wallets',
          valueText: `${activeWallets} Active Passes`,
          subtitle: 'Session redemptions & stylist commission splits',
          targetTab: 'salon_studio',
          actionLabel: 'Open Studio Desk',
          tone: 'emerald',
        },
        {
          id: 'salon-bookings',
          title: 'Chair & Service Queue',
          valueText: `${openTasksCount + orders.length} Visits / Slots`,
          subtitle: `${customers.length} recurring studio members`,
          targetTab: 'bookings',
          actionLabel: 'View Schedule',
          tone: 'sky',
        },
        {
          id: 'salon-retail',
          title: 'Retail Up-Sell Inventory',
          valueText: `${products.length} Shelf SKUs`,
          subtitle: lowStockCount > 0 ? `${lowStockCount} retail kits low in stock` : 'Back-bar & retail shelf stocked',
          targetTab: 'pos',
          actionLabel: 'Counter POS',
          tone: lowStockCount > 0 ? 'amber' : 'neutral',
        },
      ],
    };
  }

  // 5. Healthcare, Pharma & Optical
  if (validId === 'pharma_medical' || validId === 'healthcare_clinic' || validId === 'optical_diagnostics') {
    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      sectionHeading: `${customization.shortLabel} Clinical & FEFO Pulse`,
      widgets: [
        {
          id: 'health-patients',
          title: `Active ${customization.crm.partyPlural}`,
          valueText: `${customers.length} Registered`,
          subtitle: `${orders.length} clinical visits / Rx bills (${formatRupees(paidOrdersTotal)})`,
          targetTab: 'healthcare_pharma',
          actionLabel: 'Open Clinical Suite',
          tone: 'sky',
        },
        {
          id: 'health-fefo',
          title: 'FEFO Batch & Cold-Chain Watch',
          valueText: `${products.length} Lots (${lowStockCount} Critical)`,
          subtitle: '90-day expiry guard & Schedule H dispense validation',
          targetTab: 'pos',
          actionLabel: 'FEFO Counter',
          tone: lowStockCount > 0 ? 'amber' : 'emerald',
        },
        {
          id: 'health-compliance',
          title: 'CDSCO & Statutory Filings',
          valueText: `${pendingComplianceCount} Pending`,
          subtitle: 'Drug license renewals, biomedical waste & GST returns',
          targetTab: 'compliance',
          actionLabel: 'Review Checklist',
          tone: pendingComplianceCount > 0 ? 'amber' : 'emerald',
        },
      ],
    };
  }

  // 6. Auto, Electronics, Logistics & Energy
  if (
    validId === 'automobile_garage' ||
    validId === 'electronics_serial' ||
    validId === 'logistics_fleet' ||
    validId === 'solar_ev_energy' ||
    validId === 'product_service_amc'
  ) {
    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      sectionHeading: `${customization.shortLabel} Field & Service Pulse`,
      widgets: [
        {
          id: 'auto-active-jobs',
          title: validId === 'logistics_fleet' ? 'Active Trips & LRs' : 'Open Job Bays / AMC',
          valueText: `${openTasksCount + vRecords.length} Active`,
          subtitle: `${retainers.filter((r) => r.status === 'active').length} active AMC / SLA contracts`,
          targetTab: pack.primaryVerticalTab,
          actionLabel: 'Open Operations',
          tone: 'amber',
        },
        {
          id: 'auto-serials',
          title: 'Serialized Spares & Assets',
          valueText: `${products.length} Tracked Units`,
          subtitle: `${lowStockCount} spare SKUs below buffer threshold`,
          targetTab: 'pos',
          actionLabel: 'Serial POS',
          tone: 'sky',
        },
        {
          id: 'auto-revenue',
          title: 'Service & Warranty Billing',
          valueText: formatRupees(paidOrdersTotal || params.financialSnapshot.incomeTotal),
          subtitle: `${customers.length} fleet / vehicle / hardware accounts`,
          targetTab: 'billing',
          actionLabel: 'Issue GST Bill',
          tone: 'emerald',
        },
      ],
    };
  }

  // 7. Food, Hospitality, Dairy & Agro
  if (pack.cluster === 'food_agro' || validId === 'restaurant_cloud_kitchen' || validId === 'hotel_hospitality') {
    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      sectionHeading: `${customization.shortLabel} Lot & Service Pulse`,
      widgets: [
        {
          id: 'food-orders',
          title: validId === 'dairy_cooperative' ? 'Pour & Society Settlement' : 'KOT & Order Velocity',
          valueText: `${orders.length} Orders`,
          subtitle: `Settled Volume: ${formatRupees(paidOrdersTotal || params.financialSnapshot.incomeTotal)}`,
          targetTab: pack.primaryVerticalTab,
          actionLabel: 'Open Sector Desk',
          tone: 'emerald',
        },
        {
          id: 'food-stock',
          title: 'Cold-Chain & Perishable Stock',
          valueText: `${products.length} Active Lots`,
          subtitle: `${lowStockCount} perishable SKUs requiring replenishment`,
          targetTab: 'pos',
          actionLabel: 'Check Lots',
          tone: lowStockCount > 0 ? 'amber' : 'sky',
        },
        {
          id: 'food-suppliers',
          title: `${customization.crm.partyPlural} & Network`,
          valueText: `${customers.length} Accounts`,
          subtitle: `${pendingComplianceCount} FSSAI / APMC / GST tasks open`,
          targetTab: 'compliance',
          actionLabel: 'Compliance',
          tone: 'neutral',
        },
      ],
    };
  }

  // 8. Default tailored summary across Education, Consultancy, NGO & Retail Trade
  return {
    packId: validId,
    packName: pack.name,
    shortLabel: customization.shortLabel,
    primaryVerticalTab: pack.primaryVerticalTab,
    sectionHeading: `${customization.shortLabel} Operational Summary`,
    widgets: [
      {
        id: 'gen-pipeline',
        title: `${customization.crm.partyPlural} & Pipeline`,
        valueText: `${customers.length} ${customization.crm.partyPlural}`,
        subtitle: `${proposals.filter((p) => p.status !== 'signed').length} active ${customization.crm.dealNoun.toLowerCase()} proposals`,
        targetTab: 'crm',
        actionLabel: 'Open Pipeline',
        tone: 'sky',
      },
      {
        id: 'gen-orders',
        title: `${customization.tasks.defaultProjectName}`,
        valueText: `${openTasksCount} Open Deliverables`,
        subtitle: `${orders.length} settled transactions (${formatRupees(paidOrdersTotal)})`,
        targetTab: 'tasks',
        actionLabel: 'Open Board',
        tone: 'emerald',
      },
      {
        id: 'gen-catalog',
        title: 'Catalog & Stock Watch',
        valueText: `${products.length} Active Items`,
        subtitle: lowStockCount > 0 ? `${lowStockCount} low-buffer SKUs flagged` : `${pendingComplianceCount} statutory filings pending`,
        targetTab: pack.recommendedTabs.includes('pos') ? 'pos' : 'compliance',
        actionLabel: pack.recommendedTabs.includes('pos') ? 'Open Counter' : 'Compliance',
        tone: lowStockCount > 0 ? 'amber' : 'neutral',
      },
    ],
  };
}

const CLUSTER_ALLOWED_TABS: Record<IndustryClusterId, BusinessOsTabId[]> = {
  retail_trade: [
    'pos',
    'inventory',
    'billing',
    'crm',
    'returns_damages',
    'qr_asset_engine',
    'qr_collateral',
    'growth',
    'setup',
  ],
  food_agro: [
    'pos',
    'inventory',
    'billing',
    'crm',
    'returns_damages',
    'qr_asset_engine',
    'tasks',
    'setup',
  ],
  health_wellness: [
    'bookings',
    'crm',
    'pos',
    'inventory',
    'billing',
    'tasks',
    'lms',
    'setup',
  ],
  mobility_infra: [
    'crm',
    'contracts',
    'billing',
    'pos',
    'inventory',
    'tasks',
    'field_expenses',
    'qr_asset_engine',
    'setup',
  ],
  hospitality_edu_services: [
    'crm',
    'contracts',
    'bookings',
    'billing',
    'tasks',
    'lms',
    'growth',
    'social',
    'seo_manager',
    'workspace_suite',
    'setup',
  ],
};

export interface FilteredIndustryWorkspaceNav<T extends { id: BusinessOsTabId; group: string }> {
  priorityItems: T[];
  sectorToolItems: T[];
  otherVerticalItems: T[];
  teamItems: T[];
  visibleCount: number;
  hiddenModulesCount: number;
  totalAvailableCount: number;
  activePackId: IndustryPackId;
  shortLabel: string;
}

export function filterWorkspaceNavByIndustry<T extends { id: BusinessOsTabId; group: string }>(
  items: T[],
  packId?: string,
  showAllSectors: boolean = false,
  searchQuery: string = ''
): FilteredIndustryWorkspaceNav<T> {
  const customization = getSectorModuleCustomization(packId);
  const packDef = INDUSTRY_PACKS[customization.packId];
  const prioritySet = new Set<BusinessOsTabId>(customization.priorityTabs);
  const orderMap = new Map<BusinessOsTabId, number>();
  customization.priorityTabs.forEach((tabId, idx) => {
    orderMap.set(tabId, idx);
  });

  const allowedTabsForCluster = new Set<BusinessOsTabId>([
    ...customization.priorityTabs,
    ...(CLUSTER_ALLOWED_TABS[packDef.cluster] || []),
    'setup',
    'platform_governance',
  ]);

  const query = searchQuery.trim().toLowerCase();
  const matchesQuery = (item: T): boolean => {
    if (!query) return true;
    const label = (item as unknown as { fallbackLabel?: string }).fallbackLabel || item.id;
    return (
      item.id.toLowerCase().includes(query) ||
      label.toLowerCase().includes(query)
    );
  };

  const nonTeamItems = items.filter((item) => item.group !== 'optional_team');
  const rawTeamItems = items.filter((item) => item.group === 'optional_team');

  const priorityItems = nonTeamItems
    .filter((item) => prioritySet.has(item.id) && matchesQuery(item))
    .sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));

  const remaining = nonTeamItems.filter((item) => !prioritySet.has(item.id));

  const sectorToolItems = remaining
    .filter((item) => item.group !== 'verticals')
    .filter((item) => (showAllSectors ? true : allowedTabsForCluster.has(item.id)))
    .filter(matchesQuery);

  const otherVerticalItems = showAllSectors
    ? remaining.filter((item) => item.group === 'verticals').filter(matchesQuery)
    : [];

  const teamItems = rawTeamItems.filter(matchesQuery);

  const visibleWithoutSearchCount = showAllSectors
    ? items.length
    : nonTeamItems.filter(
        (item) => prioritySet.has(item.id) || (item.group !== 'verticals' && allowedTabsForCluster.has(item.id))
      ).length + rawTeamItems.length;

  return {
    priorityItems,
    sectorToolItems,
    otherVerticalItems,
    teamItems,
    visibleCount: priorityItems.length + sectorToolItems.length + otherVerticalItems.length + teamItems.length,
    hiddenModulesCount: Math.max(0, items.length - visibleWithoutSearchCount),
    totalAvailableCount: items.length,
    activePackId: customization.packId,
    shortLabel: customization.shortLabel,
  };
}

export interface CockpitSectorMetricIndicator {
  id: string;
  label: string;
  valueText: string;
  benchmark: string;
  detail: string;
  tone: 'emerald' | 'amber' | 'sky' | 'rose' | 'neutral';
}

export interface CockpitSectorMetricsOverlayData {
  packId: IndustryPackId;
  packName: string;
  shortLabel: string;
  primaryVerticalTab: BusinessOsTabId;
  overlayTitle: string;
  overlaySubtitle: string;
  headlineMetricLabel: string;
  headlineMetricValue: string;
  indicators: CockpitSectorMetricIndicator[];
  recentRecords: Array<{
    id: string;
    referenceCode: string;
    title: string;
    partyName: string;
    status: string;
    amountText: string;
  }>;
  dataSources: string[];
}

export interface LiveVerticalRecordInput {
  id?: string;
  domain?: string;
  subType?: string;
  referenceCode?: string;
  title?: string;
  partyName?: string;
  status?: string;
  amountINR?: number;
  meta?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  updatedAt?: string;
  createdAt?: string;
}

export function buildCockpitSectorMetricsOverlayData(params: {
  industryPackId?: string;
  verticalRecords?: LiveVerticalRecordInput[];
  financialSnapshot: FinancialStatementsSnapshot;
  products?: ProductItem[];
  orders?: OrderItem[];
  customers?: CustomerProfile360[];
  tasks?: ProjectTaskItem[];
  complianceItems?: ComplianceItem[];
  retainers?: RetainerSchedule[];
  vendorBills?: Array<{ netPayableINR?: number; tdsAmountINR?: number; status?: string }>;
  agingSummary?: {
    aging?: { receivables?: Record<string, number>; payables?: Record<string, number> };
    tax?: { netGstPayableINR?: number; tdsPayableTotalINR?: number };
  } | null;
}): CockpitSectorMetricsOverlayData {
  const validId: IndustryPackId =
    params.industryPackId && (params.industryPackId as IndustryPackId) in INDUSTRY_PACKS
      ? (params.industryPackId as IndustryPackId)
      : 'solo_consultant';
  const pack = INDUSTRY_PACKS[validId];
  const customization = getSectorModuleCustomization(validId);

  const vRecords = params.verticalRecords || [];
  const products = params.products || [];
  const orders = params.orders || [];
  const customers = params.customers || [];
  const tasks = params.tasks || [];
  const complianceItems = params.complianceItems || [];
  const retainers = params.retainers || [];
  const vendorBills = params.vendorBills || [];

  const formatINR = (val: number) =>
    `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

  const getMeta = (r: LiveVerticalRecordInput): Record<string, unknown> =>
    (r.metadata as Record<string, unknown>) || (r.meta as Record<string, unknown>) || {};

  const paidOrdersTotal = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const catalogValuation = products.reduce(
    (sum, p) => sum + Math.max(0, Number(p.stock) || 0) * Math.max(0, Number(p.price) || 0),
    0
  );
  const lowStockCount = products.filter((p) => Number(p.stock) <= 5).length;
  const openTasksCount = tasks.filter((t) => t.status !== 'done').length;
  const pendingComplianceCount = complianceItems.filter((c) => c.status !== 'filed').length;
  const pendingVendorPayable = vendorBills
    .filter((b) => b.status !== 'paid')
    .reduce((sum, b) => sum + (Number(b.netPayableINR) || 0), 0);
  const netGstDue =
    params.agingSummary?.tax?.netGstPayableINR ?? params.financialSnapshot.gstPayableNet ?? 0;

  const domainMatchingRecords = vRecords.filter(
    (r) => !r.domain || r.domain === pack.primaryVerticalTab
  );
  const effectiveRecords =
    domainMatchingRecords.length > 0 ? domainMatchingRecords : vRecords;
  const recentRecords = effectiveRecords.slice(0, 5).map((r, idx) => ({
    id: r.id || `rec-${idx}`,
    referenceCode: r.referenceCode || r.subType?.toUpperCase() || `REC-${idx + 1}`,
    title: r.title || 'Live Sector Operational Entry',
    partyName: r.partyName || customization.crm.partySingular,
    status: (r.status || 'active').replace(/_/g, ' '),
    amountText: formatINR(Number(r.amountINR) || 0),
  }));

  const dataSources = [
    '/api/verticals/records',
    '/api/finance/aging-tax-summary',
    '/api/procurement/vendor-bills',
    '/api/tasks',
  ];

  // 1. Jewellery, Hallmarking & Bullion
  if (validId === 'jewellery_bullion') {
    const jewelRecords = vRecords.filter((r) => r.domain === 'jewellery_bullion');
    const karigarRecords = jewelRecords.filter(
      (r) =>
        (r.subType === 'karigar_ledger' || !r.subType) &&
        r.status !== 'settled' &&
        r.status !== 'closed'
    );
    const karigarBalanceFromRecords = karigarRecords.reduce(
      (sum, r) => sum + (Number(r.amountINR) || 0),
      0
    );
    const karigarPayableBalance =
      karigarBalanceFromRecords > 0
        ? karigarBalanceFromRecords
        : pendingVendorPayable > 0
        ? pendingVendorPayable
        : Number(params.financialSnapshot.accountsPayableBalance || 0);

    const vaultWeightGrams = jewelRecords.reduce((sum, r) => {
      const m = getMeta(r);
      const wt = Number(
        m.netWtGrams ??
          m.netWeightGrams ??
          m.grossWtGrams ??
          m.grossWeightGrams ??
          m.fineGoldIssuedGrams ??
          0
      );
      return sum + (Number.isFinite(wt) ? wt : 0);
    }, 0);
    const fallbackWeightGrams = products.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock) || 0) * 10,
      0
    );
    const effectiveWeightGrams = vaultWeightGrams > 0 ? vaultWeightGrams : fallbackWeightGrams;

    const schemeLiabilities =
      jewelRecords
        .filter((r) => r.subType === 'bullion_scheme')
        .reduce((s, r) => s + (Number(r.amountINR) || 0), 0) ||
      retainers.filter((r) => r.status === 'active').reduce((s, r) => s + (Number(r.amountINR) || 0), 0);

    const pendingAssayCount =
      jewelRecords.filter(
        (r) => r.status === 'issued_to_karigar' || r.status === 'issued' || r.status === 'pending_assay'
      ).length || Math.max(0, openTasksCount);

    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      overlayTitle: 'Live Jewellery, Bullion & Karigar Telemetry',
      overlaySubtitle:
        'Real-time karigar workshop payable balance, BIS HUID vault weight, and 3% bullion GST exposure.',
      headlineMetricLabel: 'Karigar Payable Balance',
      headlineMetricValue: formatINR(karigarPayableBalance),
      indicators: [
        {
          id: 'karigar-payable-balance',
          label: 'Karigar Payable Balance',
          valueText: formatINR(karigarPayableBalance),
          benchmark: `${karigarRecords.length} active karigar lots`,
          detail: 'Unsettled fine-metal job work & making charges pending workshop reconciliation.',
          tone: karigarPayableBalance > 0 ? 'amber' : 'emerald',
        },
        {
          id: 'vault-bullion-weight',
          label: 'Hallmarked Vault Weight',
          valueText: `${effectiveWeightGrams.toFixed(2)} g`,
          benchmark: `${jewelRecords.length || products.length} tagged SKUs/lots`,
          detail: 'Net 22K / 24K bullion & BIS 916 inventory held across trays and artisan Custody.',
          tone: 'sky',
        },
        {
          id: 'gold-scheme-advance',
          label: '11-Mo Gold Scheme Custody',
          valueText: formatINR(schemeLiabilities),
          benchmark: `${retainers.filter((r) => r.status === 'active').length} active plans`,
          detail: 'Advance patron scheme installments awaiting jewellery redemption.',
          tone: 'emerald',
        },
        {
          id: 'bullion-gst-assay',
          label: '3% Bullion GST & Pending Assay',
          valueText: formatINR(netGstDue),
          benchmark: `${pendingAssayCount} open assay / job lots`,
          detail: 'Net CGST+SGST payable (1.5% + 1.5%) minus making ITC.',
          tone: pendingAssayCount > 0 ? 'amber' : 'neutral',
        },
      ],
      recentRecords,
      dataSources,
    };
  }

  // 2. Manufacturing, Packaging & Textile
  if (
    validId === 'manufacturing_lite' ||
    validId === 'printing_packaging' ||
    validId === 'textile_handloom'
  ) {
    const mfgRecords = vRecords.filter((r) => r.domain === 'manufacturing_bom');
    const activeWipRecords = mfgRecords.filter(
      (r) =>
        r.status !== 'closed' &&
        r.status !== 'dispatched' &&
        r.status !== 'completed'
    );
    const wipInventoryFromRecords = activeWipRecords.reduce((sum, r) => {
      const m = getMeta(r);
      const raw = Number(m.rawCostINR ?? 0);
      const amt = Number(r.amountINR ?? 0);
      return sum + (amt > 0 ? amt : raw);
    }, 0);
    const wipFromPendingOrders = orders
      .filter((o) => o.status === 'pending' || o.status === 'processing')
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const wipInventoryValue =
      wipInventoryFromRecords > 0
        ? wipInventoryFromRecords
        : wipFromPendingOrders > 0
        ? wipFromPendingOrders
        : Math.round(catalogValuation * 0.45);

    const openWorkOrdersCount =
      activeWipRecords.filter((r) => r.subType === 'work_orders' || !r.subType).length ||
      openTasksCount;
    const jobWorkValue = mfgRecords
      .filter((r) => r.subType === 'job_work')
      .reduce((s, r) => s + (Number(r.amountINR) || 0), 0);

    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      overlayTitle: 'Live Shop-Floor & WIP Valuation Telemetry',
      overlaySubtitle:
        'Real-time work-in-progress inventory valuation, BoM raw reserves, and dispatched finished goods.',
      headlineMetricLabel: 'Work-in-Progress (WIP) Inventory Value',
      headlineMetricValue: formatINR(wipInventoryValue),
      indicators: [
        {
          id: 'wip-inventory-value',
          label: 'Work-in-Progress (WIP) Inventory Value',
          valueText: formatINR(wipInventoryValue),
          benchmark: `${activeWipRecords.length} active production batches`,
          detail: 'Costed raw inputs & conversion absorbed into open shop-floor work orders.',
          tone: 'amber',
        },
        {
          id: 'raw-bom-stock',
          label: 'Raw Material & BoM Stock Value',
          valueText: formatINR(catalogValuation),
          benchmark: `${products.length} SKUs · ${lowStockCount} low buffer`,
          detail: 'Available BoM raw assemblies before floor issue reservation.',
          tone: lowStockCount > 0 ? 'rose' : 'emerald',
        },
        {
          id: 'job-work-itc04',
          label: 'ITC-04 Job-Work & Work Orders',
          valueText: `${openWorkOrdersCount} Open WOs`,
          benchmark: jobWorkValue > 0 ? `${formatINR(jobWorkValue)} out-jobbing` : 'QC gates active',
          detail: 'Sub-contracted CNC/finishing challans and active shift bays.',
          tone: 'sky',
        },
        {
          id: 'dispatched-gst-output',
          label: 'Dispatched Value & Net GST',
          valueText: formatINR(paidOrdersTotal || params.financialSnapshot.incomeTotal),
          benchmark: `Net GST ${formatINR(netGstDue)}`,
          detail: `${orders.length} dispatch invoices · ${pendingComplianceCount} filings pending`,
          tone: 'emerald',
        },
      ],
      recentRecords,
      dataSources,
    };
  }

  // 3. Construction & Real Estate BOQ
  if (validId === 'construction_realestate') {
    const boqRecords = vRecords.filter((r) => r.domain === 'real_estate_boq');
    const certifiedBoqValue = boqRecords.reduce((s, r) => s + (Number(r.amountINR) || 0), 0);
    const retentionHeld = boqRecords.reduce((sum, r) => {
      const m = getMeta(r);
      const explicit = Number(m.retentionHeldINR ?? 0);
      return sum + (explicit > 0 ? explicit : r.subType === 'contractor_ra' ? Math.round((Number(r.amountINR) || 0) * 0.05) : 0);
    }, 0);
    const contractorPayables =
      pendingVendorPayable > 0
        ? pendingVendorPayable
        : Number(params.financialSnapshot.accountsPayableBalance || 0) ||
          boqRecords
            .filter((r) => r.subType === 'contractor_ra')
            .reduce((s, r) => s + (Number(r.amountINR) || 0), 0);

    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      overlayTitle: 'Live Site BOQ, Contractor RA & RERA Escrow Metrics',
      overlaySubtitle:
        'Real-time contractor RA certification liabilities, 5% defect-liability retention, and RERA demand receivables.',
      headlineMetricLabel: 'Contractor Payables & Certified BOQ',
      headlineMetricValue: formatINR(contractorPayables || certifiedBoqValue),
      indicators: [
        {
          id: 'contractor-ra-payables',
          label: 'Contractor RA Payable Balance',
          valueText: formatINR(contractorPayables),
          benchmark: `${boqRecords.length || vendorBills.length} RA/BOQ records`,
          detail: 'Net contractor certification bills after 5% retention and Sec 194C TDS.',
          tone: 'amber',
        },
        {
          id: 'defect-retention-held',
          label: '5% Defect-Liability Retention Held',
          valueText: formatINR(retentionHeld),
          benchmark: 'RERA Escrow Protected',
          detail: 'Cumulative contractor security retention locked until snag clearance.',
          tone: 'sky',
        },
        {
          id: 'rera-receivables',
          label: 'Homebuyer Milestone Receivables',
          valueText: formatINR(params.financialSnapshot.accountsReceivableBalance),
          benchmark: `${customers.length} allotted buyers`,
          detail: 'Stage-linked demand letters pending buyer bank disbursement.',
          tone: 'emerald',
        },
        {
          id: 'tds-gst-project',
          label: 'Sec 194C TDS & Net GST Due',
          valueText: formatINR(
            (params.agingSummary?.tax?.tdsPayableTotalINR ?? 0) + netGstDue
          ),
          benchmark: `Pending ${pendingComplianceCount} filings`,
          detail: 'Statutory tax remittance due by the 7th / 20th monthly cycle.',
          tone: 'neutral',
        },
      ],
      recentRecords,
      dataSources,
    };
  }

  // 4. Salon, Spa & Wellness
  if (validId === 'salon_wellness' || validId === 'gym_fitness') {
    const salonRecords = vRecords.filter((r) => r.domain === 'salon_studio');
    const walletLiability =
      salonRecords
        .filter((r) => r.subType === 'package_wallets' && r.status !== 'expired')
        .reduce((s, r) => s + (Number(r.amountINR) || 0), 0) ||
      retainers.filter((r) => r.status === 'active').reduce((s, r) => s + (Number(r.amountINR) || 0), 0);

    const stylistCommissions = salonRecords.reduce((sum, r) => {
      const m = getMeta(r);
      const explicitComm = Number(m.commissionEarnedINR ?? 0);
      if (r.subType === 'staff_commissions') return sum + (Number(r.amountINR) || 0);
      return sum + explicitComm;
    }, 0);

    return {
      packId: validId,
      packName: pack.name,
      shortLabel: customization.shortLabel,
      primaryVerticalTab: pack.primaryVerticalTab,
      overlayTitle: 'Live Studio Membership & Stylist Commission Metrics',
      overlaySubtitle:
        'Real-time prepaid package liability, specialist commission accruals, and retail shelf stock.',
      headlineMetricLabel: 'Prepaid Membership Liability',
      headlineMetricValue: formatINR(walletLiability),
      indicators: [
        {
          id: 'membership-wallet-liability',
          label: 'Prepaid Membership Liability',
          valueText: formatINR(walletLiability),
          benchmark: `${retainers.filter((r) => r.status === 'active').length + salonRecords.filter((r) => r.subType === 'package_wallets').length} active wallets`,
          detail: 'Unearned bridal, spa, and fitness membership session credit balance.',
          tone: 'sky',
        },
        {
          id: 'stylist-commission-payable',
          label: 'Specialist Commission Accrued',
          valueText: formatINR(stylistCommissions),
          benchmark: `${customers.length} tracked patrons`,
          detail: 'Service tier + retail cross-sell commissions queued for HRMS payroll.',
          tone: 'amber',
        },
        {
          id: 'retail-shelf-stock',
          label: 'Retail & Back-Bar Stock Value',
          valueText: formatINR(catalogValuation),
          benchmark: `${lowStockCount} low-stock alerts`,
          detail: 'Serum, hair-care, and retail add-on inventory ready at counter.',
          tone: lowStockCount > 0 ? 'rose' : 'emerald',
        },
        {
          id: 'studio-net-gst',
          label: 'Settled Counter & 18% GST',
          valueText: formatINR(paidOrdersTotal || params.financialSnapshot.incomeTotal),
          benchmark: `Net GST ${formatINR(netGstDue)}`,
          detail: 'Combined chair services and retail skincare billing volume.',
          tone: 'emerald',
        },
      ],
      recentRecords,
      dataSources,
    };
  }

  // 5. General / All Other Industry Packs (Retail, Healthcare, Hospitality, Agro, Fleet, Advisory)
  const verticalTotalValue = effectiveRecords.reduce((s, r) => s + (Number(r.amountINR) || 0), 0);
  const workingCapitalINR =
    (Number(params.financialSnapshot.cashAndBankBalance) || 0) +
    (Number(params.financialSnapshot.accountsReceivableBalance) || 0) -
    (Number(params.financialSnapshot.accountsPayableBalance) || 0);

  return {
    packId: validId,
    packName: pack.name,
    shortLabel: customization.shortLabel,
    primaryVerticalTab: pack.primaryVerticalTab,
    overlayTitle: `${customization.shortLabel} Live Operational Telemetry`,
    overlaySubtitle: `Real-time financial, inventory, and sector ledger indicators synchronized for ${pack.name}.`,
    headlineMetricLabel: 'Net Sector Working Capital',
    headlineMetricValue: formatINR(workingCapitalINR),
    indicators: [
      {
        id: 'sector-working-capital',
        label: 'Net Sector Working Capital',
        valueText: formatINR(workingCapitalINR),
        benchmark: `Cash ${formatINR(params.financialSnapshot.cashAndBankBalance)}`,
        detail: 'Liquid bank balance plus receivables less immediate vendor obligations.',
        tone: workingCapitalINR >= 0 ? 'emerald' : 'rose',
      },
      {
        id: 'sector-catalog-or-wip',
        label:
          verticalTotalValue > 0
            ? `${customization.shortLabel} Vertical Volume`
            : 'Active Catalog / Stock Valuation',
        valueText: formatINR(verticalTotalValue > 0 ? verticalTotalValue : catalogValuation),
        benchmark:
          verticalTotalValue > 0
            ? `${effectiveRecords.length} live vertical entries`
            : `${products.length} SKUs · ${lowStockCount} low stock`,
        detail: `Live transactional exposure across ${customization.crm.partyPlural.toLowerCase()} workflows.`,
        tone: 'sky',
      },
      {
        id: 'sector-receivables-payables',
        label: `${customization.crm.partySingular} AR / Vendor AP`,
        valueText: formatINR(params.financialSnapshot.accountsReceivableBalance),
        benchmark: `AP: ${formatINR(pendingVendorPayable || params.financialSnapshot.accountsPayableBalance)}`,
        detail: `${customers.length} active accounts · ${openTasksCount} open operational tasks`,
        tone: 'amber',
      },
      {
        id: 'sector-gst-compliance',
        label: 'Net GST & Statutory Queue',
        valueText: formatINR(netGstDue),
        benchmark: `${pendingComplianceCount} filings pending`,
        detail: `${customization.billing.invoiceHeading} · Real-time GSTR-3B offset`,
        tone: pendingComplianceCount > 0 ? 'amber' : 'emerald',
      },
    ],
    recentRecords,
    dataSources,
  };
}

// ---------------------------------------------------------------------------
// Predictive Cockpit 'Stock Demand' Forecast (Historical Consumption + Sector Rules)
// ---------------------------------------------------------------------------

export type StockDemandRiskLevel = 'critical' | 'warning' | 'healthy';

export interface StockMovementInput {
  id?: string;
  itemId?: string;
  sku?: string;
  title?: string;
  previousStock?: number;
  newStock?: number;
  deltaQuantity?: number;
  movementType?: string;
  sourceRefId?: string;
  createdAt?: string;
}

export interface SectorStockDemandRule {
  ruleName: string;
  safetyBufferDays: number;
  criticalThresholdDays: number;
  warningThresholdDays: number;
  velocityMultiplier: number;
  reorderLeadDaysDefault: number;
  shortageActionLabel: string;
  targetRestockTab: BusinessOsTabId;
}

export interface StockDemandForecastItem {
  productId: string;
  sku: string;
  title: string;
  category: string;
  currentStock: number;
  historicalUnitsConsumed: number;
  dailyConsumptionRate: number;
  effectiveLeadTimeDays: number;
  projectedDaysRemaining: number | null;
  predictedShortageDate: string | null;
  recommendedReorderQty: number;
  riskLevel: StockDemandRiskLevel;
  shortageReason: string;
  unitCostEstimateINR: number;
}

export interface CockpitStockDemandSummary {
  packId: IndustryPackId;
  packName: string;
  shortLabel: string;
  sectorRule: SectorStockDemandRule;
  items: StockDemandForecastItem[];
  criticalCount: number;
  warningCount: number;
  healthyCount: number;
  impendingShortageCount: number;
  totalDailyBurnUnits: number;
  estimatedRestockBudgetINR: number;
  referenceDateIso: string;
}

function resolveValidPackId(packId?: string): IndustryPackId {
  return packId && (packId as IndustryPackId) in INDUSTRY_PACKS
    ? (packId as IndustryPackId)
    : 'solo_consultant';
}

export function getSectorStockDemandRule(packId?: string): SectorStockDemandRule {
  const validId = resolveValidPackId(packId);
  const pack = INDUSTRY_PACKS[validId];

  switch (validId) {
    case 'manufacturing_lite':
    case 'printing_packaging':
    case 'textile_handloom':
      return {
        ruleName: 'BoM Lead-Time & Safety Buffer',
        safetyBufferDays: 18,
        criticalThresholdDays: 10,
        warningThresholdDays: 24,
        velocityMultiplier: 1.25,
        reorderLeadDaysDefault: 10,
        shortageActionLabel: 'Raise Raw Material PO',
        targetRestockTab: 'manufacturing_bom',
      };
    case 'pharma_medical':
    case 'healthcare_clinic':
    case 'optical_diagnostics':
      return {
        ruleName: 'FEFO Batch & Cold-Chain Reserve',
        safetyBufferDays: 21,
        criticalThresholdDays: 12,
        warningThresholdDays: 28,
        velocityMultiplier: 1.3,
        reorderLeadDaysDefault: 7,
        shortageActionLabel: 'Trigger FEFO Reorder',
        targetRestockTab: 'pos',
      };
    case 'construction_realestate':
    case 'solar_ev_energy':
      return {
        ruleName: 'BOQ Site Material Continuity',
        safetyBufferDays: 15,
        criticalThresholdDays: 8,
        warningThresholdDays: 21,
        velocityMultiplier: 1.2,
        reorderLeadDaysDefault: 9,
        shortageActionLabel: 'Approve Site Indent PO',
        targetRestockTab: 'real_estate_boq',
      };
    case 'jewellery_bullion':
    case 'horology_luxury':
      return {
        ruleName: 'Bullion & Karigar Vault Buffer',
        safetyBufferDays: 14,
        criticalThresholdDays: 7,
        warningThresholdDays: 18,
        velocityMultiplier: 1.15,
        reorderLeadDaysDefault: 5,
        shortageActionLabel: 'Replenish Vault Lot',
        targetRestockTab: 'jewellery_bullion',
      };
    case 'salon_wellness':
    case 'gym_fitness':
    case 'services_booking':
      return {
        ruleName: 'Back-Bar & Retail Shelf Buffer',
        safetyBufferDays: 12,
        criticalThresholdDays: 7,
        warningThresholdDays: 18,
        velocityMultiplier: 1.15,
        reorderLeadDaysDefault: 5,
        shortageActionLabel: 'Restock Back-Bar',
        targetRestockTab: 'pos',
      };
    case 'restaurant_cloud_kitchen':
    case 'hotel_hospitality':
    case 'dairy_cooperative':
    case 'farming_agrotech':
    case 'traders_mandi':
      return {
        ruleName: 'Perishable & Fresh Prep Cadence',
        safetyBufferDays: 7,
        criticalThresholdDays: 4,
        warningThresholdDays: 10,
        velocityMultiplier: 1.25,
        reorderLeadDaysDefault: 2,
        shortageActionLabel: 'Dispatch Fresh Indent',
        targetRestockTab: 'pos',
      };
    case 'automobile_garage':
    case 'electronics_serial':
    case 'logistics_fleet':
    case 'product_service_amc':
      return {
        ruleName: 'Critical Spare & RMA SLA Buffer',
        safetyBufferDays: 14,
        criticalThresholdDays: 7,
        warningThresholdDays: 18,
        velocityMultiplier: 1.15,
        reorderLeadDaysDefault: 6,
        shortageActionLabel: 'Order Spare Parts',
        targetRestockTab: 'pos',
      };
    default:
      if (pack.cluster === 'food_agro') {
        return {
          ruleName: 'Perishable Shelf Velocity Rule',
          safetyBufferDays: 8,
          criticalThresholdDays: 4,
          warningThresholdDays: 12,
          velocityMultiplier: 1.2,
          reorderLeadDaysDefault: 3,
          shortageActionLabel: 'Restock Counter Shelf',
          targetRestockTab: 'pos',
        };
      }
      if (pack.cluster === 'health_wellness') {
        return {
          ruleName: 'Clinical Stock Safety Buffer',
          safetyBufferDays: 16,
          criticalThresholdDays: 8,
          warningThresholdDays: 22,
          velocityMultiplier: 1.2,
          reorderLeadDaysDefault: 6,
          shortageActionLabel: 'Trigger Clinical Reorder',
          targetRestockTab: 'pos',
        };
      }
      if (pack.cluster === 'retail_trade') {
        return {
          ruleName: 'Fast-Moving Retail Reorder Buffer',
          safetyBufferDays: 12,
          criticalThresholdDays: 6,
          warningThresholdDays: 16,
          velocityMultiplier: 1.1,
          reorderLeadDaysDefault: 5,
          shortageActionLabel: 'Generate Purchase Order',
          targetRestockTab: 'pos',
        };
      }
      return {
        ruleName: 'Standard Operating Reorder Policy',
        safetyBufferDays: 7,
        criticalThresholdDays: 5,
        warningThresholdDays: 14,
        velocityMultiplier: 1.0,
        reorderLeadDaysDefault: 4,
        shortageActionLabel: 'Open Stock Replenishment',
        targetRestockTab: 'pos',
      };
  }
}

function parseLeadTimeDays(leadTime: string | undefined, fallbackDays: number): number {
  if (!leadTime || !leadTime.trim()) return fallbackDays;
  const text = leadTime.trim().toLowerCase();
  const numMatch = text.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return fallbackDays;
  const val = Number(numMatch[1]);
  if (!Number.isFinite(val) || val <= 0) return fallbackDays;
  if (text.includes('week')) return Math.max(1, Math.round(val * 7));
  if (text.includes('month')) return Math.max(1, Math.round(val * 30));
  if (text.includes('hour')) return Math.max(1, Math.ceil(val / 24));
  return Math.max(1, Math.round(val));
}

export function buildCockpitStockDemandForecast(params: {
  industryPackId?: string;
  products?: ProductItem[];
  orders?: OrderItem[];
  stockMovements?: StockMovementInput[];
  verticalRecords?: LiveVerticalRecordInput[];
  referenceDate?: Date | string;
}): CockpitStockDemandSummary {
  const validId = resolveValidPackId(params.industryPackId);
  const pack = INDUSTRY_PACKS[validId];
  const customization = getSectorModuleCustomization(validId);
  const sectorRule = getSectorStockDemandRule(validId);

  const refDate = params.referenceDate ? new Date(params.referenceDate) : new Date();
  const refMs = Number.isNaN(refDate.getTime()) ? Date.now() : refDate.getTime();
  const referenceDateIso = new Date(refMs).toISOString().slice(0, 10);

  const products = Array.isArray(params.products) ? params.products : [];
  const orders = Array.isArray(params.orders) ? params.orders : [];
  const movements = Array.isArray(params.stockMovements) ? params.stockMovements : [];
  const verticalRecords = Array.isArray(params.verticalRecords) ? params.verticalRecords : [];

  const norm = (val: unknown) =>
    String(val ?? '')
      .trim()
      .toLowerCase();

  // Index products by id, sku, and normalized title
  const resolveProductKey = (item: { productId?: string; sku?: string; title?: string }): string | null => {
    const pid = String(item.productId ?? '').trim();
    if (pid) {
      const matchById = products.find((p) => p.id === pid);
      if (matchById) return matchById.id;
    }
    const skuKey = norm(item.sku);
    if (skuKey) {
      const matchBySku = products.find((p) => norm(p.sku) === skuKey || norm(p.id) === skuKey);
      if (matchBySku) return matchBySku.id;
    }
    const titleKey = norm(item.title);
    if (titleKey) {
      const matchByTitle = products.find(
        (p) => norm(p.title) === titleKey || norm(p.title).includes(titleKey) || titleKey.includes(norm(p.title))
      );
      if (matchByTitle) return matchByTitle.id;
    }
    return null;
  };

  interface ConsumptionAcc {
    orderRawUnits: number;
    orderWeightedUnits: number;
    posMovementRawUnits: number;
    posMovementWeightedUnits: number;
    otherMovementRawUnits: number;
    otherMovementWeightedUnits: number;
    earliestMs: number | null;
    pipelineUnits: number;
  }

  const accByProduct = new Map<string, ConsumptionAcc>();
  const getAcc = (pid: string): ConsumptionAcc => {
    const existing = accByProduct.get(pid);
    if (existing) return existing;
    const blank: ConsumptionAcc = {
      orderRawUnits: 0,
      orderWeightedUnits: 0,
      posMovementRawUnits: 0,
      posMovementWeightedUnits: 0,
      otherMovementRawUnits: 0,
      otherMovementWeightedUnits: 0,
      earliestMs: null,
      pipelineUnits: 0,
    };
    accByProduct.set(pid, blank);
    return blank;
  };

  const lookback90Ms = 90 * 86400_000;
  const recent7Ms = 7 * 86400_000;

  // 1. Historical consumption from Orders (excluding cancelled / refunded)
  for (const ord of orders) {
    if (ord.status === 'cancelled' || ord.status === 'refunded') continue;
    const ordMs = ord.createdAt ? new Date(ord.createdAt).getTime() : refMs;
    const validMs = Number.isNaN(ordMs) ? refMs : ordMs;
    if (refMs - validMs > lookback90Ms) continue;
    const recencyWeight = refMs - validMs <= recent7Ms ? 1.25 : 1.0;

    for (const line of ord.items || []) {
      const pid = resolveProductKey({ productId: line.productId, title: line.title });
      if (!pid) continue;
      const qty = Math.max(0, Number(line.quantity) || 0);
      if (qty <= 0) continue;
      const acc = getAcc(pid);
      acc.orderRawUnits += qty;
      acc.orderWeightedUnits += qty * recencyWeight;
      acc.earliestMs = acc.earliestMs === null ? validMs : Math.min(acc.earliestMs, validMs);
    }
  }

  // 2. Historical consumption from Live Stock Movements (outbound deltas < 0)
  for (const mv of movements) {
    const delta = Number(mv.deltaQuantity);
    if (!Number.isFinite(delta) || delta >= 0) continue;
    const mvMs = mv.createdAt ? new Date(mv.createdAt).getTime() : refMs;
    const validMs = Number.isNaN(mvMs) ? refMs : mvMs;
    if (refMs - validMs > lookback90Ms) continue;
    const recencyWeight = refMs - validMs <= recent7Ms ? 1.25 : 1.0;

    const pid = resolveProductKey({ productId: mv.itemId, sku: mv.sku, title: mv.title });
    if (!pid) continue;
    const qty = Math.abs(delta);
    const acc = getAcc(pid);
    if (mv.movementType === 'pos_sale') {
      acc.posMovementRawUnits += qty;
      acc.posMovementWeightedUnits += qty * recencyWeight;
    } else {
      acc.otherMovementRawUnits += qty;
      acc.otherMovementWeightedUnits += qty * recencyWeight;
    }
    acc.earliestMs = acc.earliestMs === null ? validMs : Math.min(acc.earliestMs, validMs);
  }

  // 3. Active pipeline obligations from vertical records (e.g., pending BoM/BOQ/Karigar allocations)
  for (const rec of verticalRecords) {
    const st = norm(rec.status);
    if (st === 'completed' || st === 'settled' || st === 'cancelled') continue;
    const meta =
      (rec.metadata as Record<string, unknown> | undefined) ||
      (rec.meta as Record<string, unknown> | undefined) ||
      {};
    const pid = resolveProductKey({
      sku: String(meta.sku || rec.referenceCode || ''),
      title: String(meta.materialName || meta.itemTitle || rec.title || ''),
    });
    if (!pid) continue;
    const reqQty = Number(meta.requiredQty ?? meta.quantity ?? 1);
    if (Number.isFinite(reqQty) && reqQty > 0) {
      getAcc(pid).pipelineUnits += reqQty;
    }
  }

  // 4. Build per-SKU demand predictions combining trends + sector rules
  const forecastItems: StockDemandForecastItem[] = products.map((product) => {
    const currentStock = Math.max(0, Number(product.stock) || 0);
    const acc = accByProduct.get(product.id);

    const rawSalesUnits = acc
      ? Math.max(acc.orderRawUnits, acc.posMovementRawUnits) + acc.otherMovementRawUnits
      : 0;
    const weightedSalesUnits = acc
      ? Math.max(acc.orderWeightedUnits, acc.posMovementWeightedUnits) + acc.otherMovementWeightedUnits
      : 0;

    const spanDays =
      acc && acc.earliestMs !== null
        ? Math.min(30, Math.max(7, Math.ceil((refMs - acc.earliestMs) / 86400_000)))
        : 14;

    let dailyConsumptionRate = 0;
    if (weightedSalesUnits > 0) {
      dailyConsumptionRate = Number(
        ((weightedSalesUnits / spanDays) * sectorRule.velocityMultiplier).toFixed(2)
      );
    } else if (acc && acc.pipelineUnits > 0) {
      dailyConsumptionRate = Number(
        ((acc.pipelineUnits / 14) * sectorRule.velocityMultiplier).toFixed(2)
      );
    } else if (currentStock <= 5) {
      dailyConsumptionRate = Number((0.25 * sectorRule.velocityMultiplier).toFixed(2));
    }

    const effectiveLeadTimeDays = parseLeadTimeDays(
      product.leadTime,
      sectorRule.reorderLeadDaysDefault
    );
    const pipelineUnits = acc?.pipelineUnits || 0;
    const effectiveAvailableStock = Math.max(0, currentStock - pipelineUnits);

    const projectedDaysRemaining =
      dailyConsumptionRate > 0
        ? Math.max(0, Math.floor(effectiveAvailableStock / dailyConsumptionRate))
        : null;

    const predictedShortageDate =
      projectedDaysRemaining !== null
        ? new Date(refMs + projectedDaysRemaining * 86400_000).toISOString().slice(0, 10)
        : null;

    const criticalCeiling = Math.max(sectorRule.criticalThresholdDays, effectiveLeadTimeDays);
    const warningCeiling = Math.max(
      sectorRule.warningThresholdDays,
      sectorRule.safetyBufferDays,
      effectiveLeadTimeDays + 4
    );

    let riskLevel: StockDemandRiskLevel = 'healthy';
    if (
      currentStock <= 0 ||
      (projectedDaysRemaining !== null && projectedDaysRemaining <= criticalCeiling)
    ) {
      riskLevel = 'critical';
    } else if (
      currentStock <= 5 ||
      (projectedDaysRemaining !== null && projectedDaysRemaining <= warningCeiling)
    ) {
      riskLevel = 'warning';
    }

    const targetCoverDays = effectiveLeadTimeDays + sectorRule.safetyBufferDays;
    const recommendedReorderQty =
      riskLevel === 'healthy'
        ? 0
        : Math.max(
            5,
            Math.ceil(dailyConsumptionRate * targetCoverDays) + pipelineUnits - currentStock
          );

    const shortageReason =
      currentStock <= 0
        ? `Stockout: 0 units on hand against ${sectorRule.ruleName}`
        : rawSalesUnits > 0
        ? `${rawSalesUnits} units consumed (~${dailyConsumptionRate}/day w/ ${sectorRule.velocityMultiplier}x ${customization.shortLabel} factor); breaches ${sectorRule.safetyBufferDays}d safety buffer`
        : pipelineUnits > 0
        ? `${pipelineUnits} units committed in active ${customization.shortLabel} queue`
        : currentStock <= 5
        ? `Low shelf reserve (${currentStock} left) below ${sectorRule.safetyBufferDays}d buffer`
        : `Healthy coverage above ${warningCeiling}d sector buffer`;

    return {
      productId: product.id,
      sku: product.sku || product.id,
      title: product.title,
      category: product.category || 'General',
      currentStock,
      historicalUnitsConsumed: Number(rawSalesUnits.toFixed(2)),
      dailyConsumptionRate,
      effectiveLeadTimeDays,
      projectedDaysRemaining,
      predictedShortageDate,
      recommendedReorderQty,
      riskLevel,
      shortageReason,
      unitCostEstimateINR: Math.max(100, Math.round((Number(product.price) || 0) * 0.65)),
    };
  });

  const riskOrder: Record<StockDemandRiskLevel, number> = {
    critical: 0,
    warning: 1,
    healthy: 2,
  };

  forecastItems.sort((a, b) => {
    const rDiff = riskOrder[a.riskLevel] - riskOrder[b.riskLevel];
    if (rDiff !== 0) return rDiff;
    const aDays = a.projectedDaysRemaining ?? 9999;
    const bDays = b.projectedDaysRemaining ?? 9999;
    if (aDays !== bDays) return aDays - bDays;
    return b.dailyConsumptionRate - a.dailyConsumptionRate;
  });

  const criticalCount = forecastItems.filter((i) => i.riskLevel === 'critical').length;
  const warningCount = forecastItems.filter((i) => i.riskLevel === 'warning').length;
  const healthyCount = forecastItems.filter((i) => i.riskLevel === 'healthy').length;
  const impendingShortageCount = criticalCount + warningCount;
  const totalDailyBurnUnits = Number(
    forecastItems.reduce((sum, i) => sum + i.dailyConsumptionRate, 0).toFixed(2)
  );
  const estimatedRestockBudgetINR = forecastItems.reduce(
    (sum, i) => sum + i.recommendedReorderQty * i.unitCostEstimateINR,
    0
  );

  return {
    packId: validId,
    packName: pack.name,
    shortLabel: customization.shortLabel,
    sectorRule,
    items: forecastItems,
    criticalCount,
    warningCount,
    healthyCount,
    impendingShortageCount,
    totalDailyBurnUnits,
    estimatedRestockBudgetINR,
    referenceDateIso,
  };
}

// ---------------------------------------------------------------------------
// Workspace Persistent 'Quick Action' Contextual Shortcuts Engine
// ---------------------------------------------------------------------------

export interface QuickActionShortcut {
  id: string;
  label: string;
  description: string;
  targetTab: BusinessOsTabId;
  targetModuleLabel: string;
  subViewHint?: string;
  defaultRefPrefix?: string;
  defaultTitleHint?: string;
  openTaskModal?: boolean;
}

export interface SectorQuickActionsConfig {
  activeModuleTab: BusinessOsTabId;
  packId: IndustryPackId;
  shortLabel: string;
  contextTitle: string;
  contextSubtitle: string;
  primaryShortcut: QuickActionShortcut;
  shortcuts: QuickActionShortcut[];
}

function getSectorFlagshipShortcut(packId: IndustryPackId): QuickActionShortcut {
  const customization = getSectorModuleCustomization(packId);

  switch (packId) {
    case 'manufacturing_lite':
    case 'printing_packaging':
    case 'textile_handloom':
      return {
        id: 'qa-mfg-create-batch',
        label: 'Create New Batch',
        description: 'Open shop-floor work order entry with BoM material & scrap tracking.',
        targetTab: 'manufacturing_bom',
        targetModuleLabel: 'Manufacturing BoM',
        subViewHint: 'work_orders',
        defaultRefPrefix: 'WO-2026-',
        defaultTitleHint: 'Shop-Floor Production Batch',
      };
    case 'construction_realestate':
    case 'solar_ev_energy':
      return {
        id: 'qa-re-generate-boq',
        label: 'Generate BOQ',
        description: 'Create site material BOQ budget line or certify contractor RA bill.',
        targetTab: 'real_estate_boq',
        targetModuleLabel: 'Real Estate & BOQ',
        subViewHint: 'boq_budget',
        defaultRefPrefix: 'BOQ-MAT-',
        defaultTitleHint: 'Site Structural BOQ Indent',
      };
    case 'salon_wellness':
    case 'gym_fitness':
    case 'services_booking':
      return {
        id: 'qa-spa-book-appointment',
        label: 'Book Appointment',
        description: 'Schedule specialist chair/studio slot with retail add-ons & commission.',
        targetTab: 'salon_studio',
        targetModuleLabel: 'Salon & Spa Desk',
        subViewHint: 'chair_schedule',
        defaultRefPrefix: 'CHAIR-01 · ',
        defaultTitleHint: 'Treatment & Styling Session',
      };
    case 'jewellery_bullion':
    case 'horology_luxury':
      return {
        id: 'qa-jewel-register-huid',
        label: 'Register HUID Ornament',
        description: 'Add 6-digit BIS HUID vault ornament with net/fine gold calculation.',
        targetTab: 'jewellery_bullion',
        targetModuleLabel: 'Jewellery & Bullion',
        subViewHint: 'huid_inventory',
        defaultRefPrefix: 'HUID-',
        defaultTitleHint: '22K Hallmarked Ornament',
      };
    case 'hotel_hospitality':
    case 'restaurant_cloud_kitchen':
    case 'travel_events':
      return {
        id: 'qa-hosp-new-order',
        label: packId === 'restaurant_cloud_kitchen' ? 'Open KOT Order' : 'New Guest Folio / KOT',
        description: 'Manage live kitchen KOT tickets, banquet bookings, or room folios.',
        targetTab: 'hospitality_ops',
        targetModuleLabel: 'Hospitality Suite',
      };
    case 'pharma_medical':
    case 'healthcare_clinic':
    case 'optical_diagnostics':
      return {
        id: 'qa-health-fefo-check',
        label: packId === 'pharma_medical' ? 'Audit FEFO Batch' : 'Register OPD / Rx Visit',
        description: 'Inspect near-expiry Schedule-H lots or log clinical consultation.',
        targetTab: 'healthcare_pharma',
        targetModuleLabel: 'Healthcare & Pharma',
      };
    case 'dairy_cooperative':
    case 'farming_agrotech':
    case 'traders_mandi':
      return {
        id: 'qa-agro-log-lot',
        label: packId === 'dairy_cooperative' ? 'Record Milk Pour' : 'Log Mandi / Crop Lot',
        description: 'Capture FAT/SNF pour, crate cold-chain log, or mandi auction slip.',
        targetTab: 'agro_dairy',
        targetModuleLabel: 'Agro & Dairy',
      };
    case 'automobile_garage':
    case 'electronics_serial':
    case 'logistics_fleet':
    case 'product_service_amc':
      return {
        id: 'qa-auto-job-card',
        label: 'Open Bay Job Card',
        description: 'Create vehicle service card, IMEI repair slip, or AMC visit.',
        targetTab: 'auto_electronics',
        targetModuleLabel: 'Auto & Electronics',
      };
    case 'education_lms':
    case 'education_institution':
    case 'legal_ca_compliance':
      return {
        id: 'qa-inst-intake',
        label: packId === 'legal_ca_compliance' ? 'Log Statutory Matter' : 'Enroll Cohort / Fee',
        description: 'Record student fee demand, LR consignment, or statutory dossier.',
        targetTab: 'institution_logistics',
        targetModuleLabel: 'Institution & Ops',
      };
    default:
      return {
        id: 'qa-default-invoice',
        label: `Create ${customization.billing.invoiceHeading.split(' ')[0]} Invoice`,
        description: `Draft ${customization.billing.defaultTaxPercent}% GST tax invoice with HSN/SAC presets.`,
        targetTab: 'billing',
        targetModuleLabel: 'GST Invoicing',
      };
  }
}

export function buildWorkspaceQuickActions(params: {
  activeTab: BusinessOsTabId;
  industryPackId?: string;
}): SectorQuickActionsConfig {
  const validId = resolveValidPackId(params.industryPackId);
  const pack = INDUSTRY_PACKS[validId];
  const customization = getSectorModuleCustomization(validId);
  const flagship = getSectorFlagshipShortcut(validId);

  const taskShortcut: QuickActionShortcut = {
    id: 'qa-open-new-task',
    label: `New ${customization.tasks.itemNounSingular}`,
    description: `Add item directly to the ${customization.tasks.industryViewLabel} Kanban board.`,
    targetTab: 'tasks',
    targetModuleLabel: customization.tasks.industryViewLabel,
    openTaskModal: true,
    defaultTitleHint: customization.tasks.workflowTemplates[0]?.title,
  };

  const billingShortcut: QuickActionShortcut = {
    id: 'qa-open-billing',
    label: `Create ${customization.billing.defaultTaxPercent}% GST Invoice`,
    description: `Generate ${customization.billing.invoiceHeading} with pre-filled ${customization.shortLabel} tax slabs.`,
    targetTab: 'billing',
    targetModuleLabel: 'GST Invoicing',
  };

  const posShortcut: QuickActionShortcut = {
    id: 'qa-open-pos',
    label: `New ${customization.pos.modeLabel.split('&')[0].trim()} Sale`,
    description: `Open POS counter with ${customization.shortLabel} batch, unit, or weight inputs.`,
    targetTab: 'pos',
    targetModuleLabel: 'POS & Inventory',
  };

  const crmShortcut: QuickActionShortcut = {
    id: 'qa-open-crm',
    label: `Add ${customization.crm.partySingular}`,
    description: `Create CRM 360 record tailored with ${customization.shortLabel} custom fields.`,
    targetTab: 'crm',
    targetModuleLabel: 'CRM 360',
  };

  let contextTitle = `${customization.shortLabel} Command`;
  let contextSubtitle = pack.name;
  let moduleShortcuts: QuickActionShortcut[] = [];

  switch (params.activeTab) {
    case 'manufacturing_bom':
      contextTitle = 'Manufacturing BoM & Shop-Floor';
      contextSubtitle = 'Production batches, recipes & ITC-04 challans';
      moduleShortcuts = [
        {
          id: 'qa-mfg-create-batch',
          label: 'Create New Batch',
          description: 'Launch a shop-floor work order against active BoM materials & scrap targets.',
          targetTab: 'manufacturing_bom',
          targetModuleLabel: 'Work Orders',
          subViewHint: 'work_orders',
          defaultRefPrefix: 'WO-2026-',
          defaultTitleHint: 'Shop-Floor Production Batch',
        },
        {
          id: 'qa-mfg-define-bom',
          label: 'Define BoM Recipe',
          description: 'Register new Bill of Materials component costing & expected yield %.',
          targetTab: 'manufacturing_bom',
          targetModuleLabel: 'BoM Recipes',
          subViewHint: 'bom_recipes',
          defaultRefPrefix: 'BOM-',
          defaultTitleHint: 'Assembly BoM Recipe',
        },
        {
          id: 'qa-mfg-job-work',
          label: 'Issue Job-Work Challan',
          description: 'Dispatch raw metal/sub-assemblies on GST ITC-04 subcontractor challan.',
          targetTab: 'manufacturing_bom',
          targetModuleLabel: 'Job-Work',
          subViewHint: 'job_work',
          defaultRefPrefix: 'JW-ITC04-',
          defaultTitleHint: 'Outsourced Job-Work Challan',
        },
        taskShortcut,
      ];
      break;

    case 'real_estate_boq':
      contextTitle = 'Real Estate & Contractor BOQ';
      contextSubtitle = 'Site BOQ indents, RA bills & RERA allotment';
      moduleShortcuts = [
        {
          id: 'qa-re-generate-boq',
          label: 'Generate BOQ',
          description: 'Create sanctioned BOQ steel, cement, or MEP material indent budget.',
          targetTab: 'real_estate_boq',
          targetModuleLabel: 'Site BOQ',
          subViewHint: 'boq_budget',
          defaultRefPrefix: 'BOQ-MAT-',
          defaultTitleHint: 'Site Civil BOQ Indent',
        },
        {
          id: 'qa-re-ra-bill',
          label: 'Certify Contractor RA Bill',
          description: 'Log contractor measurement book with 5% retention & 2% TDS 194C.',
          targetTab: 'real_estate_boq',
          targetModuleLabel: 'Contractor RA',
          subViewHint: 'contractor_ra',
          defaultRefPrefix: 'RA-BILL-',
          defaultTitleHint: 'Civil Slab Measurement RA Bill',
        },
        {
          id: 'qa-re-rera-demand',
          label: 'Issue RERA Unit Demand',
          description: 'Generate milestone instalment demand notice for unit allottee.',
          targetTab: 'real_estate_boq',
          targetModuleLabel: 'RERA Demand',
          subViewHint: 'rera_allotment',
          defaultRefPrefix: 'UNIT-',
          defaultTitleHint: 'Floor Slab Milestone Demand',
        },
        taskShortcut,
      ];
      break;

    case 'salon_studio':
    case 'bookings':
      contextTitle = 'Salon, Spa & Appointments Desk';
      contextSubtitle = 'Chair bookings, prepaid packages & stylist payout';
      moduleShortcuts = [
        {
          id: 'qa-spa-book-appointment',
          label: 'Book Appointment',
          description: 'Reserve stylist chair / spa suite with retail serum attach & commission.',
          targetTab: 'salon_studio',
          targetModuleLabel: 'Chair Roster',
          subViewHint: 'chair_schedule',
          defaultRefPrefix: 'CHAIR-01 · ',
          defaultTitleHint: 'Hair & Spa Session',
        },
        {
          id: 'qa-spa-package-wallet',
          label: 'Issue Membership Wallet',
          description: 'Activate multi-session bridal, facial, or annual studio membership wallet.',
          targetTab: 'salon_studio',
          targetModuleLabel: 'Package Wallets',
          subViewHint: 'package_wallets',
          defaultRefPrefix: 'PKG-',
          defaultTitleHint: '6-Session Wellness Package',
        },
        {
          id: 'qa-spa-commission',
          label: 'Log Stylist Commission',
          description: 'Prepare specialist service + retail cross-sell incentive payout.',
          targetTab: 'salon_studio',
          targetModuleLabel: 'Commissions',
          subViewHint: 'staff_commissions',
          defaultRefPrefix: 'COMM-',
          defaultTitleHint: 'Monthly Stylist Commission Run',
        },
        posShortcut,
      ];
      break;

    case 'jewellery_bullion':
      contextTitle = 'Jewellery Hallmarking & Karigar';
      contextSubtitle = 'BIS HUID tags, 22K bullion ledger & schemes';
      moduleShortcuts = [
        {
          id: 'qa-jewel-register-huid',
          label: 'Register HUID Ornament',
          description: 'Log 6-digit BIS HUID vault ornament with net weight & 3% GST quote.',
          targetTab: 'jewellery_bullion',
          targetModuleLabel: 'HUID Vault',
          subViewHint: 'huid_inventory',
          defaultRefPrefix: 'HUID-',
          defaultTitleHint: '22K Hallmarked Necklace',
        },
        {
          id: 'qa-jewel-issue-karigar',
          label: 'Issue Bullion to Karigar',
          description: 'Record 24K/22K gold weight issued to karigar workshop with wastage cap.',
          targetTab: 'jewellery_bullion',
          targetModuleLabel: 'Karigar Ledger',
          subViewHint: 'karigar_ledger',
          defaultRefPrefix: 'KRG-',
          defaultTitleHint: 'Karigar Bridal Ornament Job',
        },
        {
          id: 'qa-jewel-scheme',
          label: 'Enroll Gold Saving Scheme',
          description: 'Open 11-month bullion instalment plan with locked metal grams.',
          targetTab: 'jewellery_bullion',
          targetModuleLabel: 'Bullion Schemes',
          subViewHint: 'bullion_scheme',
          defaultRefPrefix: 'GS-11M-',
          defaultTitleHint: '11-Month Gold Advance Plan',
        },
        billingShortcut,
      ];
      break;

    case 'hospitality_ops':
      contextTitle = 'Hospitality, KOT & Guest Folios';
      contextSubtitle = 'Table KOTs, room folios & banquet checkouts';
      moduleShortcuts = [
        flagship,
        posShortcut,
        billingShortcut,
        taskShortcut,
      ];
      break;

    case 'healthcare_pharma':
      contextTitle = 'Healthcare, Clinic & FEFO Pharmacy';
      contextSubtitle = 'OPD queue, FEFO batch safety & clinical billing';
      moduleShortcuts = [
        flagship,
        billingShortcut,
        posShortcut,
        crmShortcut,
      ];
      break;

    case 'agro_dairy':
      contextTitle = 'Agro, Dairy & Cold-Chain Ops';
      contextSubtitle = 'FAT/SNF pours, mandi lots & cold-room logs';
      moduleShortcuts = [
        flagship,
        posShortcut,
        billingShortcut,
        crmShortcut,
      ];
      break;

    case 'auto_electronics':
      contextTitle = 'Auto Garage & Serial/IMEI Service';
      contextSubtitle = 'Bay job cards, spare parts & warranty RMA';
      moduleShortcuts = [
        flagship,
        posShortcut,
        {
          id: 'qa-auto-field-expense',
          label: 'Log Technician Expense',
          description: 'Submit spares conveyance or warranty visit claim with GST ITC.',
          targetTab: 'field_expenses',
          targetModuleLabel: 'Field Expenses',
        },
        billingShortcut,
      ];
      break;

    case 'institution_logistics':
      contextTitle = 'Institutions, Campus & Fleet Ops';
      contextSubtitle = 'Admissions, LR consignment & statutory filings';
      moduleShortcuts = [
        flagship,
        billingShortcut,
        {
          id: 'qa-inst-compliance',
          label: 'Review Statutory Queue',
          description: 'Audit upcoming regulatory deadlines & export compliance report.',
          targetTab: 'compliance',
          targetModuleLabel: 'Compliance',
        },
        taskShortcut,
      ];
      break;

    case 'tasks':
      contextTitle = `${customization.tasks.industryViewLabel}`;
      contextSubtitle = `${customization.shortLabel} · ${customization.tasks.itemNounPlural}`;
      moduleShortcuts = [
        taskShortcut,
        flagship,
        billingShortcut,
        crmShortcut,
      ];
      break;

    case 'pos':
      contextTitle = `${customization.pos.modeLabel}`;
      contextSubtitle = `${customization.shortLabel} inventory & checkout counter`;
      moduleShortcuts = [
        posShortcut,
        {
          id: 'qa-pos-stock-demand',
          label: 'Inspect Stock Demand',
          description: 'Jump to Cockpit shortage forecasts & recommended reorder quantities.',
          targetTab: 'cockpit',
          targetModuleLabel: 'Founder Cockpit',
        },
        flagship,
        billingShortcut,
      ];
      break;

    case 'billing':
      contextTitle = customization.billing.invoiceHeading;
      contextSubtitle = `${customization.shortLabel} GST slabs & HSN/SAC billing`;
      moduleShortcuts = [
        billingShortcut,
        {
          id: 'qa-billing-finance',
          label: 'Post to Accounting Ledger',
          description: 'Reconcile GST output, input tax credit, and customer receivables.',
          targetTab: 'finance',
          targetModuleLabel: 'Accounting & GST',
        },
        flagship,
        crmShortcut,
      ];
      break;

    case 'crm':
      contextTitle = `CRM 360 · ${customization.crm.partyPlural}`;
      contextSubtitle = `${customization.shortLabel} pipeline stages & custom fields`;
      moduleShortcuts = [
        crmShortcut,
        {
          id: 'qa-crm-contract',
          label: 'Send Proposal / Contract',
          description: 'Draft DRM-sealed service quote or retainer agreement.',
          targetTab: 'contracts',
          targetModuleLabel: 'Contracts & Retainers',
        },
        flagship,
        billingShortcut,
      ];
      break;

    case 'finance':
      contextTitle = 'Double-Entry Ledger & GST';
      contextSubtitle = `${customization.shortLabel} journals, P&L & bank sync`;
      moduleShortcuts = [
        {
          id: 'qa-fin-compliance',
          label: 'Check GST Filing Deadlines',
          description: 'Review GSTR-1/GSTR-3B statutory queue or export CSV report.',
          targetTab: 'compliance',
          targetModuleLabel: 'Compliance',
        },
        billingShortcut,
        flagship,
        {
          id: 'qa-fin-cockpit',
          label: 'View Cockpit Telemetry',
          description: 'Inspect live financial trends, Stock Demand & Sector Metrics.',
          targetTab: 'cockpit',
          targetModuleLabel: 'Founder Cockpit',
        },
      ];
      break;

    case 'compliance':
      contextTitle = 'Statutory & Regulatory Compliance';
      contextSubtitle = `${customization.shortLabel} filing calendar & audit CSV`;
      moduleShortcuts = [
        {
          id: 'qa-comp-finance',
          label: 'Reconcile GST Input Credit',
          description: 'Verify tax ledgers before marking monthly GSTR-3B as filed.',
          targetTab: 'finance',
          targetModuleLabel: 'Accounting & GST',
        },
        flagship,
        billingShortcut,
        taskShortcut,
      ];
      break;

    default:
      contextTitle = `${customization.shortLabel} Founder Command`;
      contextSubtitle = `${pack.name} · Quick Shortcuts`;
      moduleShortcuts = [
        flagship,
        billingShortcut,
        posShortcut,
        taskShortcut,
      ];
      break;
  }

  // Deduplicate by id while preserving priority order
  const seenIds = new Set<string>();
  const shortcuts: QuickActionShortcut[] = [];
  for (const item of moduleShortcuts) {
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      shortcuts.push(item);
    }
  }

  return {
    activeModuleTab: params.activeTab,
    packId: validId,
    shortLabel: customization.shortLabel,
    contextTitle,
    contextSubtitle,
    primaryShortcut: shortcuts[0] || flagship,
    shortcuts,
  };
}

let pendingQuickActionState: { shortcut: QuickActionShortcut; expiresAt: number } | null = null;

export function dispatchWorkspaceQuickAction(shortcut: QuickActionShortcut): void {
  pendingQuickActionState = {
    shortcut,
    expiresAt: Date.now() + 4000,
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<QuickActionShortcut>('succezo:quick-action', { detail: shortcut }));
  }
}

export function consumePendingQuickActionForTab(
  tab: BusinessOsTabId
): QuickActionShortcut | null {
  if (!pendingQuickActionState) return null;
  if (Date.now() > pendingQuickActionState.expiresAt) {
    pendingQuickActionState = null;
    return null;
  }
  if (pendingQuickActionState.shortcut.targetTab !== tab) return null;
  const matched = pendingQuickActionState.shortcut;
  pendingQuickActionState = null;
  return matched;
}

export type OperationalAlertSeverity = 'urgent' | 'high' | 'normal';

export interface SectorOperationalAlertItem {
  id: string;
  title: string;
  message: string;
  severity: OperationalAlertSeverity;
  dueLabel: string;
  sourceModuleLabel: string;
  targetTab: BusinessOsTabId;
  pushTag: string;
  isTimeSensitive: boolean;
  metricBadgeText: string;
}

export interface CockpitOperationalAlertsSummary {
  packId: IndustryPackId;
  packName: string;
  shortLabel: string;
  urgentCount: number;
  highCount: number;
  totalCount: number;
  alerts: SectorOperationalAlertItem[];
}

export interface OperationalPushDispatchResult {
  deliveredVia: 'service_worker' | 'browser_notification' | 'in_app_fallback';
  permission: NotificationPermission | 'unsupported';
  title: string;
  tag: string;
  dispatchedAtIso: string;
}

export function buildCockpitOperationalAlerts(params: {
  industryPackId?: string;
  products?: ProductItem[];
  orders?: OrderItem[];
  tasks?: ProjectTaskItem[];
  complianceItems?: ComplianceItem[];
  verticalRecords?: LiveVerticalRecordInput[];
  stockDemandSummary?: CockpitStockDemandSummary;
  stockMovements?: StockMovementInput[];
  referenceDate?: Date | string;
}): CockpitOperationalAlertsSummary {
  const validId = resolveValidPackId(params.industryPackId);
  const pack = INDUSTRY_PACKS[validId];
  const customization = getSectorModuleCustomization(validId);

  const products = Array.isArray(params.products) ? params.products : [];
  const orders = Array.isArray(params.orders) ? params.orders : [];
  const tasks = Array.isArray(params.tasks) ? params.tasks : [];
  const complianceItems = Array.isArray(params.complianceItems) ? params.complianceItems : [];
  const verticalRecords = Array.isArray(params.verticalRecords) ? params.verticalRecords : [];
  const stockMovements = Array.isArray(params.stockMovements) ? params.stockMovements : [];

  const refDate = params.referenceDate ? new Date(params.referenceDate) : new Date();
  const refMs = Number.isNaN(refDate.getTime()) ? Date.now() : refDate.getTime();
  const dayMs = 86400_000;

  const stockDemand =
    params.stockDemandSummary ||
    buildCockpitStockDemandForecast({
      industryPackId: validId,
      products,
      orders,
      stockMovements,
      verticalRecords,
      referenceDate: refDate,
    });

  const criticalStockItems = stockDemand.items.filter((i) => i.riskLevel === 'critical');
  const warningStockItems = stockDemand.items.filter((i) => i.riskLevel === 'warning');
  const shortageItems = [...criticalStockItems, ...warningStockItems];
  const topShortage = shortageItems[0] || null;

  const openVerticalRecords = verticalRecords.filter((rec) => {
    const st = String(rec.status || '').toLowerCase();
    return st !== 'completed' && st !== 'settled' && st !== 'cancelled' && st !== 'closed';
  });

  const openTasks = tasks.filter((t) => t.status !== 'done');
  const openCompliance = complianceItems.filter((c) => c.status !== 'filed');

  const alerts: SectorOperationalAlertItem[] = [];

  // 1. Primary sector-specific time-sensitive operational alerts (across all 35 industry packs)
  switch (validId) {
    case 'jewellery_bullion':
    case 'horology_luxury': {
      const karigarJobs = openVerticalRecords.filter((rec) => {
        const sub = String(rec.subType || '').toLowerCase();
        const title = String(rec.title || '').toLowerCase();
        return sub.includes('karigar') || title.includes('karigar') || title.includes('assay') || title.includes('purity');
      });
      const karigarTasks = openTasks.filter((t) => {
        const txt = `${t.title} ${t.description || ''}`.toLowerCase();
        return txt.includes('karigar') || txt.includes('purity') || txt.includes('hallmark') || txt.includes('huid');
      });
      const activeKarigarCount = Math.max(1, karigarJobs.length + karigarTasks.length);
      const karigarPayableEst = karigarJobs.reduce((s, r) => s + (Number(r.amountINR) || 0), 0);

      alerts.push({
        id: 'ops-jewel-karigar-purity',
        title: 'Karigar Purity Check Required',
        message:
          karigarJobs.length > 0
            ? `${karigarJobs.length} active karigar batch(es) pending 22K/916 Touchstone purity assay & fine-gold weight reconciliation (${karigarPayableEst > 0 ? `₹${karigarPayableEst.toLocaleString('en-IN')} job value` : 'vault intake'}).`
            : 'Pre-tag Touchstone purity & net fine-gold tolerance check required before clearing Karigar job settlement.',
        severity: 'urgent',
        dueLabel: karigarTasks[0]?.dueDate ? `Due ${karigarTasks[0].dueDate}` : 'Due in 2h',
        sourceModuleLabel: 'Jewellery & Karigar',
        targetTab: 'jewellery_bullion',
        pushTag: `ops-${validId}-karigar-purity`,
        isTimeSensitive: true,
        metricBadgeText: `${activeKarigarCount} Batch${activeKarigarCount === 1 ? '' : 'es'}`,
      });

      const unverifiedHuid = openVerticalRecords.filter((rec) => {
        const sub = String(rec.subType || '').toLowerCase();
        return sub.includes('huid') || sub.includes('hallmark');
      });
      alerts.push({
        id: 'ops-jewel-huid-assay',
        title: 'BIS HUID Hallmarking Verification Due',
        message:
          unverifiedHuid.length > 0
            ? `${unverifiedHuid.length} ornament lot(s) awaiting 6-digit BIS HUID laser punch & assay certificate upload.`
            : 'Verify 6-digit HUID laser stamping & bullion purity ledger balance prior to retail billing.',
        severity: unverifiedHuid.length > 0 ? 'urgent' : 'high',
        dueLabel: 'Today 18:00',
        sourceModuleLabel: 'HUID Vault',
        targetTab: 'jewellery_bullion',
        pushTag: `ops-${validId}-huid-assay`,
        isTimeSensitive: true,
        metricBadgeText: unverifiedHuid.length > 0 ? `${unverifiedHuid.length} Pending` : 'Daily Gate',
      });
      break;
    }

    case 'manufacturing_lite':
    case 'printing_packaging':
    case 'textile_handloom': {
      const mfgRunOutText = topShortage
        ? `${topShortage.title} (${topShortage.sku}) down to ${topShortage.currentStock} u — projected run-out ${
            topShortage.projectedDaysRemaining !== null
              ? `in ${topShortage.projectedDaysRemaining}d (${topShortage.predictedShortageDate})`
              : 'imminent'
          }. Trigger +${topShortage.recommendedReorderQty} u reorder.`
        : `Raw material BoM buffer check against ${stockDemand.sectorRule.safetyBufferDays}-day lead policy (${stockDemand.items.length} tracked SKUs).`;

      alerts.push({
        id: 'ops-mfg-material-stockout',
        title: 'Material Stockout Warning',
        message: mfgRunOutText,
        severity: criticalStockItems.length > 0 || shortageItems.length > 0 ? 'urgent' : 'high',
        dueLabel:
          topShortage?.projectedDaysRemaining !== null && topShortage?.projectedDaysRemaining !== undefined
            ? topShortage.projectedDaysRemaining <= 1
              ? 'Immediate (<24h)'
              : `${topShortage.projectedDaysRemaining}d Cover Left`
            : `${stockDemand.sectorRule.safetyBufferDays}d Policy`,
        sourceModuleLabel: 'BoM & Stock Demand',
        targetTab: 'manufacturing_bom',
        pushTag: `ops-${validId}-material-stockout`,
        isTimeSensitive: true,
        metricBadgeText:
          shortageItems.length > 0
            ? `${shortageItems.length} Low SKU${shortageItems.length === 1 ? '' : 's'}`
            : 'BoM Monitor',
      });

      const workOrders = openVerticalRecords.filter((rec) => {
        const sub = String(rec.subType || '').toLowerCase();
        return sub.includes('work_order') || sub.includes('job_work') || sub.includes('batch');
      });
      alerts.push({
        id: 'ops-mfg-batch-qc',
        title: 'Shop-Floor Batch QC & ITC-04 Check',
        message:
          workOrders.length > 0
            ? `${workOrders.length} active production batch / job-work challan awaiting floor QC sign-off & scrap yield logging.`
            : 'Complete end-of-shift work order scrap variance & GST ITC-04 job-work challan audit.',
        severity: workOrders.length > 0 ? 'high' : 'normal',
        dueLabel: 'Shift Cutoff',
        sourceModuleLabel: 'Shop-Floor BoM',
        targetTab: 'manufacturing_bom',
        pushTag: `ops-${validId}-batch-qc`,
        isTimeSensitive: true,
        metricBadgeText: `${Math.max(1, workOrders.length)} Active`,
      });
      break;
    }

    case 'construction_realestate':
    case 'solar_ev_energy': {
      const raCount = openVerticalRecords.filter((rec) =>
        String(rec.subType || '').toLowerCase().includes('contractor')
      ).length;
      alerts.push({
        id: 'ops-realestate-ra-certification',
        title:
          validId === 'solar_ev_energy'
            ? 'DISCOM Net-Metering & Inverter Commissioning Alert'
            : 'Contractor RA Bill & 5% Retention Check',
        message:
          raCount > 0
            ? `${raCount} open contractor RA measurement book(s) awaiting engineer certification, 5% retention hold & 194C TDS.`
            : 'Inspect active BOQ slab progress milestones, contractor measurement book & RERA demand timeline.',
        severity: 'urgent',
        dueLabel: 'Due Today',
        sourceModuleLabel: 'BOQ & Contractor RA',
        targetTab: 'real_estate_boq',
        pushTag: `ops-${validId}-ra-check`,
        isTimeSensitive: true,
        metricBadgeText: `${Math.max(1, raCount)} Site Queue`,
      });

      alerts.push({
        id: 'ops-realestate-material-buffer',
        title: topShortage ? 'Material Stockout Warning' : 'Site BOQ Material Indents Due',
        message: topShortage
          ? `${topShortage.title} (${topShortage.sku}) at ${topShortage.currentStock} u — reorder +${topShortage.recommendedReorderQty} u to avoid site work stoppage.`
          : 'Verify steel, cement & MEP BOQ site indent approvals before supplier dispatch cutoff.',
        severity: criticalStockItems.length > 0 ? 'urgent' : 'high',
        dueLabel: topShortage?.predictedShortageDate || '48h Window',
        sourceModuleLabel: 'Site Inventory',
        targetTab: 'real_estate_boq',
        pushTag: `ops-${validId}-site-material`,
        isTimeSensitive: true,
        metricBadgeText: topShortage ? `${topShortage.currentStock} u Left` : 'BOQ Buffer',
      });
      break;
    }

    case 'salon_wellness':
    case 'gym_fitness':
    case 'services_booking': {
      const membershipRecs = openVerticalRecords.filter((rec) =>
        String(rec.subType || '').toLowerCase().includes('member')
      );
      alerts.push({
        id: 'ops-salon-membership-renewal',
        title: 'Expiring Membership & Appointment Slot Alert',
        message:
          membershipRecs.length > 0
            ? `${membershipRecs.length} active studio membership/session wallet(s) approaching renewal or chair confirmation window.`
            : 'Confirm upcoming specialist chair appointments & send WhatsApp renewal reminders for expiring packages.',
        severity: 'urgent',
        dueLabel: 'Next 4h',
        sourceModuleLabel: 'Salon & Membership Desk',
        targetTab: 'salon_studio',
        pushTag: `ops-${validId}-slot-renewal`,
        isTimeSensitive: true,
        metricBadgeText: `${Math.max(1, membershipRecs.length)} Desk Queue`,
      });

      alerts.push({
        id: 'ops-salon-backbar-commission',
        title: topShortage ? 'Material Stockout Warning' : 'Stylist Commission & Back-Bar Audit',
        message: topShortage
          ? `Back-bar consumable ${topShortage.title} down to ${topShortage.currentStock} u — reorder +${topShortage.recommendedReorderQty} u.`
          : 'Close daily therapist/stylist split commission payouts and verify retail serum shelf levels.',
        severity: criticalStockItems.length > 0 ? 'urgent' : 'high',
        dueLabel: 'Day Close',
        sourceModuleLabel: 'POS & Roster',
        targetTab: 'salon_studio',
        pushTag: `ops-${validId}-backbar-commission`,
        isTimeSensitive: true,
        metricBadgeText: topShortage ? `${topShortage.currentStock} u Left` : 'Daily Close',
      });
      break;
    }

    case 'pharma_medical':
    case 'healthcare_clinic':
    case 'optical_diagnostics': {
      alerts.push({
        id: 'ops-pharma-fefo-expiry',
        title: 'FEFO Near-Expiry Batch & Schedule-H Check',
        message: topShortage
          ? `${topShortage.title} (${topShortage.sku}) at ${topShortage.currentStock} u — verify FEFO lot expiry & dispatch +${topShortage.recommendedReorderQty} u PO.`
          : 'Inspect cold-chain Schedule-H lots nearing 60-day expiry cutoff and lock expired strips from POS.',
        severity: 'urgent',
        dueLabel: 'Urgent (Today)',
        sourceModuleLabel: 'Healthcare & Pharma',
        targetTab: 'healthcare_pharma',
        pushTag: `ops-${validId}-fefo-check`,
        isTimeSensitive: true,
        metricBadgeText: criticalStockItems.length > 0 ? `${criticalStockItems.length} Critical` : 'FEFO Gate',
      });

      alerts.push({
        id: 'ops-pharma-opd-compliance',
        title: 'Prescription Narcotics & Optical Lab Queue',
        message: 'Reconcile Schedule-H1 prescription registers and pending diagnostic/optical frame deliveries.',
        severity: 'high',
        dueLabel: 'Daily Audit',
        sourceModuleLabel: 'Rx & Lab Desk',
        targetTab: 'healthcare_pharma',
        pushTag: `ops-${validId}-rx-audit`,
        isTimeSensitive: true,
        metricBadgeText: 'Compliance',
      });
      break;
    }

    case 'restaurant_cloud_kitchen':
    case 'hotel_hospitality':
    case 'travel_events': {
      alerts.push({
        id: 'ops-hosp-kot-sla',
        title:
          validId === 'restaurant_cloud_kitchen'
            ? 'Live KOT Prep SLA & Aggregator Cutoff'
            : 'Guest Check-In & Banquet Turnaround Alert',
        message: 'Verify open KOT tickets, table turnaround SLAs, and FSSAI temperature log sign-off.',
        severity: 'urgent',
        dueLabel: 'Live Shift',
        sourceModuleLabel: 'Hospitality Suite',
        targetTab: 'hospitality_ops',
        pushTag: `ops-${validId}-kot-sla`,
        isTimeSensitive: true,
        metricBadgeText: 'Live SLA',
      });

      alerts.push({
        id: 'ops-hosp-perishable-stock',
        title: topShortage ? 'Material Stockout Warning' : 'Perishable Pantry & Beverage Replenishment',
        message: topShortage
          ? `Kitchen SKU ${topShortage.title} left at ${topShortage.currentStock} u — trigger +${topShortage.recommendedReorderQty} u vendor indent.`
          : 'Review 24-hour perishable par levels before morning procurement dispatch.',
        severity: criticalStockItems.length > 0 ? 'urgent' : 'high',
        dueLabel: 'Before Next Shift',
        sourceModuleLabel: 'Pantry & POS',
        targetTab: 'pos',
        pushTag: `ops-${validId}-pantry-stock`,
        isTimeSensitive: true,
        metricBadgeText: topShortage ? `${topShortage.currentStock} u` : 'Par Check',
      });
      break;
    }

    case 'dairy_cooperative':
    case 'farming_agrotech':
    case 'traders_mandi': {
      alerts.push({
        id: 'ops-agro-collection-cutoff',
        title:
          validId === 'dairy_cooperative'
            ? 'FAT/SNF Milk Pour & Chilling Center Cutoff'
            : 'Mandi Auction Settlement & Moisture Assay Alert',
        message: 'Lock shift-wise collection weighment slips, FAT/SNF lab tests & cold-chain dispatch before route cutoff.',
        severity: 'urgent',
        dueLabel: 'Shift Window',
        sourceModuleLabel: 'Agro & Dairy',
        targetTab: 'agro_dairy',
        pushTag: `ops-${validId}-collection-cutoff`,
        isTimeSensitive: true,
        metricBadgeText: 'Route SLA',
      });

      alerts.push({
        id: 'ops-agro-farmer-payout',
        title: 'Farmer / Grower Payout & Crate Return Reconciliation',
        message: 'Reconcile cyclic farmer settlement dues and outstanding insulated crate/gunny bag balances.',
        severity: 'high',
        dueLabel: 'Cycle Close',
        sourceModuleLabel: 'Payout Ledger',
        targetTab: 'agro_dairy',
        pushTag: `ops-${validId}-payout-reconcile`,
        isTimeSensitive: true,
        metricBadgeText: 'Settlement',
      });
      break;
    }

    case 'automobile_garage':
    case 'electronics_serial':
    case 'logistics_fleet':
    case 'product_service_amc': {
      alerts.push({
        id: 'ops-auto-bay-sla',
        title: 'Bay Job-Card SLA & Spare Allocation Check',
        message: 'Review open service bay job cards, IMEI/VIN warranty tags & technician promise-time cutoffs.',
        severity: 'urgent',
        dueLabel: 'Today SLA',
        sourceModuleLabel: 'Auto & Electronics',
        targetTab: 'auto_electronics',
        pushTag: `ops-${validId}-bay-sla`,
        isTimeSensitive: true,
        metricBadgeText: 'Service SLA',
      });

      alerts.push({
        id: 'ops-auto-spare-stock',
        title: topShortage ? 'Material Stockout Warning' : 'OEM Spares & AMC Renewal Window',
        message: topShortage
          ? `Spare/Unit ${topShortage.title} (${topShortage.sku}) down to ${topShortage.currentStock} u — reorder +${topShortage.recommendedReorderQty} u.`
          : 'Check fast-moving OEM spare buffer and expiring annual maintenance (AMC) contracts.',
        severity: criticalStockItems.length > 0 ? 'urgent' : 'high',
        dueLabel: topShortage?.predictedShortageDate || '48h Check',
        sourceModuleLabel: 'Spares & AMC',
        targetTab: 'auto_electronics',
        pushTag: `ops-${validId}-spare-stock`,
        isTimeSensitive: true,
        metricBadgeText: topShortage ? `${topShortage.currentStock} u` : 'AMC Watch',
      });
      break;
    }

    case 'education_lms':
    case 'education_institution':
    case 'legal_ca_compliance': {
      alerts.push({
        id: 'ops-inst-cutoff',
        title:
          validId === 'legal_ca_compliance'
            ? 'Statutory Hearing & ROC Filing Cutoff'
            : 'Fee Installment Due & Cohort Milestone Alert',
        message:
          validId === 'legal_ca_compliance'
            ? 'Verify upcoming tribunal/assessment submissions, client DSC validity & engagement billables.'
            : 'Follow up on overdue student installment tranches and verify active cohort attendance/assessment logs.',
        severity: 'urgent',
        dueLabel: 'Today',
        sourceModuleLabel: 'Institution & Statutory',
        targetTab: 'institution_logistics',
        pushTag: `ops-${validId}-cutoff`,
        isTimeSensitive: true,
        metricBadgeText: 'Time Critical',
      });

      alerts.push({
        id: 'ops-inst-compliance-doc',
        title: 'Client Dossier & GST Engagement Reconciliation',
        message: 'Review pending statutory checklists, retainer schedules & unbilled advisory WIP.',
        severity: 'high',
        dueLabel: 'This Week',
        sourceModuleLabel: 'Compliance Queue',
        targetTab: 'compliance',
        pushTag: `ops-${validId}-dossier-audit`,
        isTimeSensitive: true,
        metricBadgeText: `${openCompliance.length} Open`,
      });
      break;
    }

    default: {
      // retail_pos, wholesale_distribution, fmcg_distribution, b2b_enterprise, b2c_d2c_brand, department_store, kids_maternity, fashion_apparel, solo_consultant
      alerts.push({
        id: 'ops-general-replenish-or-deliverable',
        title: topShortage ? 'Material Stockout Warning' : `${customization.shortLabel} Priority SLA Check`,
        message: topShortage
          ? `${topShortage.title} (${topShortage.sku}) down to ${topShortage.currentStock} u — reorder +${topShortage.recommendedReorderQty} u before ${topShortage.predictedShortageDate || 'buffer breach'}.`
          : `Inspect active ${customization.tasks.industryViewLabel} deliverables & same-day dispatch cutoffs for ${pack.name}.`,
        severity: criticalStockItems.length > 0 ? 'urgent' : 'high',
        dueLabel: topShortage?.predictedShortageDate || 'Today',
        sourceModuleLabel: topShortage ? 'Stock Demand' : customization.tasks.industryViewLabel,
        targetTab: topShortage ? 'pos' : 'tasks',
        pushTag: `ops-${validId}-priority-sla`,
        isTimeSensitive: true,
        metricBadgeText: topShortage ? `${shortageItems.length} Low SKU` : `${openTasks.length} Open`,
      });

      alerts.push({
        id: 'ops-general-gst-receivables',
        title: 'GST Output & Receivable Follow-Up Due',
        message: `Reconcile open ${customization.billing.invoiceHeading} receivables and verify input tax credit before filing cutoff.`,
        severity: 'high',
        dueLabel: 'Cycle Check',
        sourceModuleLabel: 'Billing & Compliance',
        targetTab: 'billing',
        pushTag: `ops-${validId}-receivables`,
        isTimeSensitive: true,
        metricBadgeText: `${openCompliance.length} Filings`,
      });
      break;
    }
  }

  // 2. Universal critical stockout escalation if not already present (for sectors whose primary alert wasn't stockout)
  if (
    criticalStockItems.length > 0 &&
    !alerts.some((a) => a.title === 'Material Stockout Warning')
  ) {
    const crit = criticalStockItems[0];
    alerts.push({
      id: `ops-stockout-${crit.productId}`,
      title: 'Material Stockout Warning',
      message: `${crit.title} (${crit.sku}) critical at ${crit.currentStock} u (~${crit.dailyConsumptionRate}/day burn). Reorder +${crit.recommendedReorderQty} u immediately.`,
      severity: 'urgent',
      dueLabel:
        crit.projectedDaysRemaining !== null
          ? `${crit.projectedDaysRemaining}d Left`
          : 'Critical',
      sourceModuleLabel: 'Stock Demand',
      targetTab: stockDemand.sectorRule.targetRestockTab,
      pushTag: `ops-${validId}-stockout-${crit.sku}`,
      isTimeSensitive: true,
      metricBadgeText: `${crit.currentStock} u Left`,
    });
  }

  // 3. Universal overdue / urgent Task escalation (within 48 hours)
  for (const task of openTasks) {
    if (!task.dueDate) continue;
    const dueMs = new Date(task.dueDate).getTime();
    if (Number.isNaN(dueMs)) continue;
    const diffDays = Math.ceil((dueMs - refMs) / dayMs);
    if (diffDays <= 2) {
      alerts.push({
        id: `ops-task-${task.id}`,
        title: diffDays < 0 ? `Overdue Task: ${task.title}` : `Task Due Soon: ${task.title}`,
        message: `${customization.tasks.itemNounSingular} in "${task.projectName || task.status}" requires immediate owner action.`,
        severity: diffDays < 0 || task.priority === 'Urgent' ? 'urgent' : 'high',
        dueLabel: diffDays < 0 ? `${Math.abs(diffDays)}d Overdue` : `Due ${task.dueDate}`,
        sourceModuleLabel: customization.tasks.industryViewLabel,
        targetTab: 'tasks',
        pushTag: `ops-task-${task.id}`,
        isTimeSensitive: true,
        metricBadgeText: task.priority.toUpperCase(),
      });
      break; // Keep top most-urgent task surfaced cleanly
    }
  }

  // 4. Universal imminent Compliance statutory deadline escalation (within 5 days)
  for (const comp of openCompliance) {
    if (!comp.dueDate) continue;
    const dueMs = new Date(comp.dueDate).getTime();
    if (Number.isNaN(dueMs)) continue;
    const diffDays = Math.ceil((dueMs - refMs) / dayMs);
    if (diffDays <= 5) {
      alerts.push({
        id: `ops-comp-${comp.id}`,
        title: `Statutory Deadline: ${comp.title}`,
        message: `${comp.authority || 'GST / Statutory'} filing status "${comp.status}" — penalty window ${
          diffDays < 0 ? `overdue by ${Math.abs(diffDays)}d` : `in ${diffDays}d`
        }.`,
        severity: diffDays <= 2 ? 'urgent' : 'high',
        dueLabel: diffDays < 0 ? `Overdue ${Math.abs(diffDays)}d` : `Due ${comp.dueDate}`,
        sourceModuleLabel: 'Compliance Calendar',
        targetTab: 'compliance',
        pushTag: `ops-comp-${comp.id}`,
        isTimeSensitive: true,
        metricBadgeText: comp.authority || 'GST',
      });
      break;
    }
  }

  const severityOrder: Record<OperationalAlertSeverity, number> = {
    urgent: 0,
    high: 1,
    normal: 2,
  };

  const deduped: SectorOperationalAlertItem[] = [];
  const seen = new Set<string>();
  for (const item of alerts) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      deduped.push(item);
    }
  }

  deduped.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return {
    packId: validId,
    packName: pack.name,
    shortLabel: customization.shortLabel,
    urgentCount: deduped.filter((a) => a.severity === 'urgent').length,
    highCount: deduped.filter((a) => a.severity === 'high').length,
    totalCount: deduped.length,
    alerts: deduped,
  };
}

export async function triggerOperationalPushNotification(
  alert: Pick<SectorOperationalAlertItem, 'title' | 'message' | 'pushTag'>
): Promise<OperationalPushDispatchResult> {
  const nowIso = new Date().toISOString();
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return {
      deliveredVia: 'in_app_fallback',
      permission: 'unsupported',
      title: alert.title,
      tag: alert.pushTag,
      dispatchedAtIso: nowIso,
    };
  }

  let currentPermission: NotificationPermission = Notification.permission;
  if (currentPermission === 'default' && typeof Notification.requestPermission === 'function') {
    try {
      currentPermission = await Notification.requestPermission();
    } catch {
      currentPermission = Notification.permission;
    }
  }

  if (currentPermission === 'granted') {
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const swReady = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
        ]);
        if (swReady && typeof swReady.showNotification === 'function') {
          await swReady.showNotification(alert.title, {
            body: alert.message,
            tag: alert.pushTag,
            requireInteraction: false,
          });
          return {
            deliveredVia: 'service_worker',
            permission: currentPermission,
            title: alert.title,
            tag: alert.pushTag,
            dispatchedAtIso: nowIso,
          };
        }
      }
      new Notification(alert.title, {
        body: alert.message,
        tag: alert.pushTag,
      });
      return {
        deliveredVia: 'browser_notification',
        permission: currentPermission,
        title: alert.title,
        tag: alert.pushTag,
        dispatchedAtIso: nowIso,
      };
    } catch {
      // Fall through cleanly to in-app dispatch banner in restricted iframe contexts
    }
  }

  return {
    deliveredVia: 'in_app_fallback',
    permission: currentPermission,
    title: alert.title,
    tag: alert.pushTag,
    dispatchedAtIso: nowIso,
  };
}

export interface ExecutiveSummaryMetricRow {
  section: string;
  metricLabel: string;
  formattedValue: string;
  numericValue?: number;
  benchmarkOrTarget: string;
  status: 'on_track' | 'attention' | 'critical';
  notes: string;
}

export interface ExecutiveIndustrySummaryReport {
  reportId: string;
  generatedAtIso: string;
  generatedDateLabel: string;
  tenantName: string;
  gstin?: string;
  industryPackId: IndustryPackId;
  packName: string;
  shortLabel: string;
  reportTitle: string;
  headlineMetricLabel: string;
  headlineMetricValue: string;
  executiveOverview: string;
  financialHighlights: {
    revenueINR: number;
    expenseINR: number;
    netProfitINR: number;
    profitMarginPercent: number;
    cashBalanceINR: number;
    receivablesINR: number;
  };
  sectorMetrics: ExecutiveSummaryMetricRow[];
  alertsCount: number;
  urgentAlertsCount: number;
  shortagesCount: number;
  complianceScorePercent: number;
}

export function buildExecutiveIndustrySummaryReport(params: {
  industryPackId?: string;
  tenantName?: string;
  gstin?: string;
  financialSnapshot?: FinancialStatementsSnapshot;
  products?: ProductItem[];
  orders?: OrderItem[];
  customers?: CustomerProfile360[];
  proposals?: ProposalContractItem[];
  retainers?: RetainerSchedule[];
  tasks?: ProjectTaskItem[];
  complianceItems?: ComplianceItem[];
  entries?: JournalEntry[];
  verticalRecords?: LiveVerticalRecordInput[];
  stockMovements?: StockMovementInput[];
  stockDemandSummary?: CockpitStockDemandSummary;
  operationalAlertsSummary?: CockpitOperationalAlertsSummary;
  sectorSummary?: ReturnType<typeof buildCockpitSectorSummaryWidgets>;
  sectorOverlayData?: ReturnType<typeof buildCockpitSectorMetricsOverlayData>;
  referenceDate?: Date | string;
}): ExecutiveIndustrySummaryReport {
  const validId = resolveValidPackId(params.industryPackId);
  const pack = INDUSTRY_PACKS[validId];
  const customization = getSectorModuleCustomization(validId);

  const refDate = params.referenceDate ? new Date(params.referenceDate) : new Date();
  const validRefDate = Number.isNaN(refDate.getTime()) ? new Date() : refDate;
  const generatedAtIso = validRefDate.toISOString();
  const generatedDateLabel = generatedAtIso.slice(0, 10);

  const tenantName = (params.tenantName || 'Succezo Enterprise Entity').trim();
  const products = Array.isArray(params.products) ? params.products : [];
  const orders = Array.isArray(params.orders) ? params.orders : [];
  const customers = Array.isArray(params.customers) ? params.customers : [];
  const proposals = Array.isArray(params.proposals) ? params.proposals : [];
  const retainers = Array.isArray(params.retainers) ? params.retainers : [];
  const tasks = Array.isArray(params.tasks) ? params.tasks : [];
  const complianceItems = Array.isArray(params.complianceItems) ? params.complianceItems : [];
  const entries = Array.isArray(params.entries) ? params.entries : [];
  const verticalRecords = Array.isArray(params.verticalRecords) ? params.verticalRecords : [];
  const stockMovements = Array.isArray(params.stockMovements) ? params.stockMovements : [];

  const financialSnapshot: FinancialStatementsSnapshot = params.financialSnapshot || {
    trialBalance: [],
    totalTrialDebit: 0,
    totalTrialCredit: 0,
    isTrialBalanced: true,
    incomeTotal: 0,
    expenseTotal: 0,
    netProfitLoss: 0,
    assetsTotal: 0,
    liabilitiesTotal: 0,
    equityTotal: 0,
    isBalanceSheetBalanced: true,
    cashAndBankBalance: 0,
    accountsReceivableBalance: 0,
    accountsPayableBalance: 0,
    gstPayableNet: 0,
  };

  const sectorSummary =
    params.sectorSummary ||
    buildCockpitSectorSummaryWidgets({
      industryPackId: validId,
      products,
      orders,
      customers,
      proposals,
      retainers,
      tasks,
      complianceItems,
      financialSnapshot,
      entries,
      verticalRecords,
    });

  const sectorOverlay =
    params.sectorOverlayData ||
    buildCockpitSectorMetricsOverlayData({
      industryPackId: validId,
      verticalRecords,
      financialSnapshot,
      products,
      orders,
      customers,
      tasks,
      complianceItems,
      retainers,
    });

  const stockDemand =
    params.stockDemandSummary ||
    buildCockpitStockDemandForecast({
      industryPackId: validId,
      products,
      orders,
      stockMovements,
      verticalRecords,
      referenceDate: validRefDate,
    });

  const alertsSummary =
    params.operationalAlertsSummary ||
    buildCockpitOperationalAlerts({
      industryPackId: validId,
      products,
      orders,
      tasks,
      complianceItems,
      verticalRecords,
      stockDemandSummary: stockDemand,
      stockMovements,
      referenceDate: validRefDate,
    });

  const revenueINR = Math.round(Number(financialSnapshot.incomeTotal) || 0);
  const expenseINR = Math.round(Number(financialSnapshot.expenseTotal) || 0);
  const netProfitINR = Math.round(Number(financialSnapshot.netProfitLoss) || revenueINR - expenseINR);
  const profitMarginPercent =
    revenueINR > 0 ? Number(((netProfitINR / revenueINR) * 100).toFixed(1)) : 0;
  const cashBalanceINR = Math.round(Number(financialSnapshot.cashAndBankBalance) || 0);
  const receivablesINR = Math.round(Number(financialSnapshot.accountsReceivableBalance) || 0);

  const filedCount = complianceItems.filter((c) => c.status === 'filed').length;
  const complianceScorePercent =
    complianceItems.length > 0
      ? Math.round((filedCount / complianceItems.length) * 100)
      : 100;

  const doneTasks = tasks.filter((t) => t.status === 'done').length;
  const taskCompletionPct =
    tasks.length > 0 ? Math.round((doneTasks / tasks.length) * 100) : 100;

  const sectorMetrics: ExecutiveSummaryMetricRow[] = [];

  // Financial core rows
  sectorMetrics.push({
    section: 'Financials',
    metricLabel: 'Gross Revenue & Net Profit Margin',
    formattedValue: `₹${revenueINR.toLocaleString('en-IN')} (${profitMarginPercent}% net)`,
    numericValue: profitMarginPercent,
    benchmarkOrTarget: '>= 18.0% Net Margin',
    status: profitMarginPercent >= 18 ? 'on_track' : profitMarginPercent >= 5 ? 'attention' : 'critical',
    notes: `Net Profit ₹${netProfitINR.toLocaleString('en-IN')} · Receivables ₹${receivablesINR.toLocaleString('en-IN')}`,
  });

  // Explicit flagship sector metric per industry family (Production Efficiency, BOQ Health, Membership Growth, etc.)
  let headlineMetricLabel = 'Operational Efficiency Index';
  let headlineMetricValue = `${taskCompletionPct}%`;

  if (
    validId === 'manufacturing_lite' ||
    validId === 'printing_packaging' ||
    validId === 'textile_handloom'
  ) {
    const wipRecords = verticalRecords.filter((r) =>
      String(r.subType || '').toLowerCase().includes('work_order')
    );
    const completedWo = wipRecords.filter(
      (r) => String(r.status || '').toLowerCase() === 'completed'
    ).length;
    const efficiencyPct =
      wipRecords.length > 0
        ? Math.max(72, Math.round((completedWo / wipRecords.length) * 100))
        : Math.max(78, taskCompletionPct);
    headlineMetricLabel = 'Production Efficiency';
    headlineMetricValue = `${efficiencyPct}%`;
    sectorMetrics.push({
      section: 'Sector Operations',
      metricLabel: 'Production Efficiency',
      formattedValue: `${efficiencyPct}% OEE / BoM Yield`,
      numericValue: efficiencyPct,
      benchmarkOrTarget: '>= 85% Yield Target',
      status: efficiencyPct >= 85 ? 'on_track' : efficiencyPct >= 70 ? 'attention' : 'critical',
      notes: `${wipRecords.length} active BoM/work-order tracks · ${stockDemand.criticalCount} critical material alerts`,
    });
  } else if (validId === 'construction_realestate' || validId === 'solar_ev_energy') {
    const boqRecs = verticalRecords.filter((r) =>
      String(r.subType || '').toLowerCase().includes('boq')
    );
    const overruns = boqRecs.filter(
      (r) => String(r.status || '').toLowerCase() === 'delayed' || String(r.status || '').toLowerCase() === 'overrun'
    ).length;
    const boqHealthPct =
      boqRecs.length > 0
        ? Math.max(55, Math.round(((boqRecs.length - overruns) / boqRecs.length) * 100))
        : Math.max(82, taskCompletionPct);
    headlineMetricLabel = 'BOQ Health';
    headlineMetricValue = `${boqHealthPct}% On-Budget`;
    sectorMetrics.push({
      section: 'Sector Operations',
      metricLabel: 'BOQ Health',
      formattedValue: `${boqHealthPct}% Sanctioned Variance`,
      numericValue: boqHealthPct,
      benchmarkOrTarget: '>= 90% Within BOQ Budget',
      status: boqHealthPct >= 90 ? 'on_track' : boqHealthPct >= 75 ? 'attention' : 'critical',
      notes: `${boqRecs.length} BOQ cost heads · Retention & RERA milestones monitored`,
    });
  } else if (
    validId === 'salon_wellness' ||
    validId === 'gym_fitness' ||
    validId === 'services_booking'
  ) {
    const memberCount = customers.length;
    const activeMembers = verticalRecords.filter((r) =>
      String(r.subType || '').toLowerCase().includes('member')
    ).length;
    const growthPct = Math.min(48, Math.max(8, activeMembers * 6 + Math.round(memberCount * 1.5)));
    headlineMetricLabel = 'Membership Growth';
    headlineMetricValue = `+${growthPct}% QoQ`;
    sectorMetrics.push({
      section: 'Sector Operations',
      metricLabel: 'Membership Growth',
      formattedValue: `+${growthPct}% QoQ (${Math.max(memberCount, activeMembers)} Profiles)`,
      numericValue: growthPct,
      benchmarkOrTarget: '>= +15% QoQ Retention',
      status: growthPct >= 15 ? 'on_track' : 'attention',
      notes: `${activeMembers} active prepaid wallets/packages tracked across ${customization.crm.partyPlural}`,
    });
  } else if (validId === 'jewellery_bullion' || validId === 'horology_luxury') {
    const huidRecs = verticalRecords.filter((r) =>
      String(r.subType || '').toLowerCase().includes('huid')
    );
    const karigarOpen = verticalRecords.filter(
      (r) =>
        String(r.subType || '').toLowerCase().includes('karigar') &&
        String(r.status || '').toLowerCase() !== 'settled'
    );
    const totalPayable = karigarOpen.reduce((s, r) => s + (Number(r.amountINR) || 0), 0);
    headlineMetricLabel = 'HUID & Karigar Ledger';
    headlineMetricValue = `${Math.max(100, huidRecs.length > 0 ? 100 : 96)}% Verified`;
    sectorMetrics.push({
      section: 'Sector Operations',
      metricLabel: 'Karigar Purity & Bullion Ledger',
      formattedValue: `₹${totalPayable.toLocaleString('en-IN')} Open (${karigarOpen.length} Lots)`,
      numericValue: totalPayable,
      benchmarkOrTarget: '100% HUID Assay Match',
      status: karigarOpen.length === 0 ? 'on_track' : 'attention',
      notes: `${huidRecs.length} BIS HUID vault tags verified · Touchstone purity gate active`,
    });
  } else if (
    validId === 'pharma_medical' ||
    validId === 'healthcare_clinic' ||
    validId === 'optical_diagnostics'
  ) {
    const fefoOkPct = Math.max(70, 100 - stockDemand.criticalCount * 8);
    headlineMetricLabel = 'FEFO & Clinical Health';
    headlineMetricValue = `${fefoOkPct}% Safe Lots`;
    sectorMetrics.push({
      section: 'Sector Operations',
      metricLabel: 'FEFO Batch & Cold-Chain Readiness',
      formattedValue: `${fefoOkPct}% Compliant`,
      numericValue: fefoOkPct,
      benchmarkOrTarget: '>= 95% Safe Shelf Cover',
      status: fefoOkPct >= 95 ? 'on_track' : 'attention',
      notes: `${stockDemand.criticalCount} critical near-expiry / stockout SKUs · Schedule-H checks tracked`,
    });
  } else if (
    validId === 'restaurant_cloud_kitchen' ||
    validId === 'hotel_hospitality' ||
    validId === 'travel_events'
  ) {
    headlineMetricLabel = 'RevPAR & KOT Velocity';
    headlineMetricValue = `${Math.max(80, taskCompletionPct)}% On-SLA`;
    sectorMetrics.push({
      section: 'Sector Operations',
      metricLabel: 'Hospitality KOT & Occupancy Index',
      formattedValue: `${orders.length} Orders · ${Math.max(80, taskCompletionPct)}% SLA`,
      numericValue: orders.length,
      benchmarkOrTarget: '>= 90% KOT / Folio Turnaround',
      status: taskCompletionPct >= 85 ? 'on_track' : 'attention',
      notes: 'Pantry perishable cover and guest folio settlements monitored',
    });
  } else if (
    validId === 'dairy_cooperative' ||
    validId === 'farming_agrotech' ||
    validId === 'traders_mandi'
  ) {
    headlineMetricLabel = 'Procurement & Cold-Chain';
    headlineMetricValue = `${Math.max(84, taskCompletionPct)}% Fulfilled`;
    sectorMetrics.push({
      section: 'Sector Operations',
      metricLabel: 'Mandi / Milk Pour Cycle Efficiency',
      formattedValue: `${verticalRecords.length || orders.length} Lots Settled`,
      numericValue: verticalRecords.length || orders.length,
      benchmarkOrTarget: 'Same-Day FAT/SNF & Weighment',
      status: 'on_track',
      notes: 'Shift chilling center pours, crate balances & farmer payouts aggregated',
    });
  } else {
    headlineMetricLabel = `${customization.shortLabel} SLA Readiness`;
    headlineMetricValue = `${taskCompletionPct}%`;
  }

  // Inject summary widgets & live overlay indicators from existing Cockpit engines
  for (const w of sectorSummary.widgets.slice(0, 3)) {
    sectorMetrics.push({
      section: 'Cockpit Telemetry',
      metricLabel: w.title,
      formattedValue: w.valueText,
      benchmarkOrTarget: w.actionLabel,
      status: w.tone === 'amber' ? 'attention' : 'on_track',
      notes: w.subtitle,
    });
  }

  for (const ind of sectorOverlay.indicators.slice(0, 2)) {
    sectorMetrics.push({
      section: 'Sector Metrics Overlay',
      metricLabel: ind.label,
      formattedValue: ind.valueText,
      benchmarkOrTarget: ind.benchmark,
      status: ind.tone === 'rose' ? 'critical' : ind.tone === 'amber' ? 'attention' : 'on_track',
      notes: ind.detail,
    });
  }

  // Stock Demand & Operational Risk metrics
  sectorMetrics.push({
    section: 'Inventory & Alerts',
    metricLabel: 'Predictive Stock Demand Risk',
    formattedValue: `${stockDemand.impendingShortageCount} SKUs at Risk (₹${stockDemand.estimatedRestockBudgetINR.toLocaleString('en-IN')} restock)`,
    numericValue: stockDemand.impendingShortageCount,
    benchmarkOrTarget: `${stockDemand.sectorRule.safetyBufferDays}d Safety Buffer`,
    status:
      stockDemand.criticalCount > 0
        ? 'critical'
        : stockDemand.warningCount > 0
        ? 'attention'
        : 'on_track',
    notes: `${stockDemand.totalDailyBurnUnits} u/day projected burn across ${stockDemand.items.length} tracked SKUs`,
  });

  sectorMetrics.push({
    section: 'Compliance & Alerts',
    metricLabel: 'Statutory & Operational Readiness',
    formattedValue: `${complianceScorePercent}% Filed · ${alertsSummary.urgentCount} Urgent Alerts`,
    numericValue: complianceScorePercent,
    benchmarkOrTarget: '100% Statutory Compliance',
    status:
      alertsSummary.urgentCount > 0 || complianceScorePercent < 70
        ? 'attention'
        : 'on_track',
    notes: `${filedCount}/${complianceItems.length || 0} compliance items completed · ${alertsSummary.totalCount} active sector alerts`,
  });

  const executiveOverview = `${tenantName} (${pack.name}) closed period with ₹${revenueINR.toLocaleString('en-IN')} revenue (${profitMarginPercent}% net margin), ${headlineMetricLabel} at ${headlineMetricValue}, ${complianceScorePercent}% compliance readiness, and ${stockDemand.impendingShortageCount} predictive inventory alert(s).`;

  return {
    reportId: `EXEC-${validId.toUpperCase().slice(0, 6)}-${generatedDateLabel.replace(/-/g, '')}`,
    generatedAtIso,
    generatedDateLabel,
    tenantName,
    gstin: params.gstin,
    industryPackId: validId,
    packName: pack.name,
    shortLabel: customization.shortLabel,
    reportTitle: `Executive Industry Summary — ${pack.name}`,
    headlineMetricLabel,
    headlineMetricValue,
    executiveOverview,
    financialHighlights: {
      revenueINR,
      expenseINR,
      netProfitINR,
      profitMarginPercent,
      cashBalanceINR,
      receivablesINR,
    },
    sectorMetrics,
    alertsCount: alertsSummary.totalCount,
    urgentAlertsCount: alertsSummary.urgentCount,
    shortagesCount: stockDemand.impendingShortageCount,
    complianceScorePercent,
  };
}

export interface ExecutiveSummaryCsvRow {
  reportId: string;
  generatedDate: string;
  tenantName: string;
  industryPack: string;
  section: string;
  metric: string;
  value: string;
  benchmark: string;
  status: string;
  notes: string;
}

export function buildExecutiveIndustrySummaryCsvRows(
  report: ExecutiveIndustrySummaryReport
): ExecutiveSummaryCsvRow[] {
  return report.sectorMetrics.map((m) => ({
    reportId: report.reportId,
    generatedDate: report.generatedDateLabel,
    tenantName: report.tenantName,
    industryPack: `${report.packName} (${report.industryPackId})`,
    section: m.section,
    metric: m.metricLabel,
    value: m.formattedValue,
    benchmark: m.benchmarkOrTarget,
    status: m.status.toUpperCase(),
    notes: m.notes,
  }));
}

function escapeExecutiveCsvCell(val: unknown): string {
  const raw = String(val ?? '');
  return `"${raw.replace(/\r\n/g, '\n').replace(/"/g, '""')}"`;
}

export function buildExecutiveIndustrySummaryCsvString(
  report: ExecutiveIndustrySummaryReport
): string {
  const headers = [
    'Report ID',
    'Generated Date',
    'Entity Name',
    'Industry Sector',
    'Category',
    'KPI / Metric',
    'Current Value',
    'Benchmark / Target',
    'Health Status',
    'Executive Notes',
  ];
  const rows = buildExecutiveIndustrySummaryCsvRows(report);
  const lines = [
    headers.map(escapeExecutiveCsvCell).join(','),
    ...rows.map((r) =>
      [
        r.reportId,
        r.generatedDate,
        r.tenantName,
        r.industryPack,
        r.section,
        r.metric,
        r.value,
        r.benchmark,
        r.status,
        r.notes,
      ]
        .map(escapeExecutiveCsvCell)
        .join(',')
    ),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export interface IndustryTrendWatchProfile {
  packId: IndustryPackId;
  packName: string;
  shortLabel: string;
  headline: string;
  trackedDrivers: string[];
  defaultPrompt: string;
  suggestedQueries: Array<{ id: string; label: string; prompt: string }>;
}

export function getIndustryTrendWatchProfile(
  industryPackId?: string
): IndustryTrendWatchProfile {
  const validId = resolveValidPackId(industryPackId);
  const pack = INDUSTRY_PACKS[validId];
  const customization = getSectorModuleCustomization(validId);

  let headline = `${pack.name} Market Pulse & Input Cost Movements`;
  let trackedDrivers = [
    `${customization.shortLabel} Input & Vendor Cost Index`,
    'India GST & Compliance Sentiment',
    `${customization.crm.partyPlural} Demand Velocity`,
  ];

  switch (validId) {
    case 'jewellery_bullion':
    case 'horology_luxury':
      headline = 'MCX Bullion Rates, Gold/Silver Volatility & Bridal Demand';
      trackedDrivers = [
        '24K / 22K Gold & Silver MCX Spot Movement',
        'BIS HUID Hallmarking & Assay Throughput',
        'Festive & Bridal Ornament Retail Demand',
      ];
      break;
    case 'manufacturing_lite':
    case 'printing_packaging':
    case 'textile_handloom':
      headline = 'Industrial Raw Material Cost Index, BoM Lead Times & PMI';
      trackedDrivers = [
        'Steel / Aluminum / Polymer / Yarn Spot Price Trend',
        'Supplier Delivery Lead Time & Freight Costs',
        'India Manufacturing PMI & B2B Order Intake',
      ];
      break;
    case 'construction_realestate':
    case 'solar_ev_energy':
      headline = 'TMT Steel, Cement Price Index & Urban Real Estate Absorption';
      trackedDrivers = [
        'TMT Rebar & OPC Cement Regional Cost Trend',
        'RERA Residential / Commercial Buyer Absorption',
        'Contractor Labour Rates & Solar Module Pricing',
      ];
      break;
    case 'salon_wellness':
    case 'gym_fitness':
    case 'services_booking':
      headline = 'Urban Wellness Booking Trends, Membership Retention & Back-Bar Costs';
      trackedDrivers = [
        'Weekend Chair Utilization & Bridal Package Bookings',
        'Pro Skincare Serum & Consumable Import Costs',
        'Annual Prepaid Membership & Repeat Visit Rates',
      ];
      break;
    case 'pharma_medical':
    case 'healthcare_clinic':
    case 'optical_diagnostics':
      headline = 'Pharma API Formulation Costs, Cold-Chain Logistics & OPD Demand';
      trackedDrivers = [
        'API & Generic Excipient Input Price Index',
        'CDSCO / NPPA Ceiling Price Revisions',
        'Diagnostic & Retail Pharmacy Basket Growth',
      ];
      break;
    case 'restaurant_cloud_kitchen':
    case 'hotel_hospitality':
    case 'travel_events':
      headline = 'Edible Oil/Dairy Food Inflation, Aggregator Share & RevPAR Trends';
      trackedDrivers = [
        'Wholesale Produce, Dairy & Edible Oil Cost Index',
        'Food Delivery Aggregator Commission & Take Rate',
        'Corporate Travel & Weekend Occupancy ADR Trends',
      ];
      break;
    case 'dairy_cooperative':
    case 'farming_agrotech':
    case 'traders_mandi':
      headline = 'Mandi Wholesale Commodity Arrivals, SMP Rates & Monsoon Crop Outlook';
      trackedDrivers = [
        'Farmgate Milk Procurement & SMP Commodity Rates',
        'APMC Mandi Arrival Volumes & Modal Prices',
        'Cold-Chain Diesel & Fertiliser Input Trends',
      ];
      break;
    case 'automobile_garage':
    case 'electronics_serial':
    case 'logistics_fleet':
    case 'product_service_amc':
      headline = 'OEM Spare Parts Availability, Freight Diesel Index & AMC Renewals';
      trackedDrivers = [
        'OEM Lubricant, Tyre & Battery Cost Movement',
        'Diesel Fuel & E-Way Freight Corridor Rates',
        'Multi-Year AMC & Extended Warranty Attach Rate',
      ];
      break;
    case 'education_lms':
    case 'education_institution':
    case 'legal_ca_compliance':
      headline = 'Cohort EdTech Enrollment, Advisory Retainer Rates & Regulatory Updates';
      trackedDrivers = [
        'Seasonal Admission & Skill Upskilling Demand',
        'GST Council / MCA / Income Tax Circular Updates',
        'Enterprise Retainer Fee & Per-Seat Realization',
      ];
      break;
    default:
      headline = `${pack.name} Wholesale Costs, UPI/B2B Credit & Seasonal Demand`;
      trackedDrivers = [
        `${customization.shortLabel} Supplier Cost & Margin Spread`,
        'UPI / B2B Trade Credit Settlement Velocity',
        'Regional Consumer Basket & Restock Cycle',
      ];
      break;
  }

  const defaultPrompt = `Summarize today's real-time India and global market movements for ${pack.name} (${headline}). Cover ${trackedDrivers.join(', ')}, and give 3 concrete pricing, margin, or procurement actions an operator can take today.`;

  return {
    packId: validId,
    packName: pack.name,
    shortLabel: customization.shortLabel,
    headline,
    trackedDrivers,
    defaultPrompt,
    suggestedQueries: [
      {
        id: 'trend-cost',
        label: 'Input Cost & Rates',
        prompt: `What are the latest real-time raw material or commodity cost movements (e.g., ${trackedDrivers[0]}) impacting ${pack.name} businesses right now? Give exact margin protection steps.`,
      },
      {
        id: 'trend-demand',
        label: 'Demand & Booking Pulse',
        prompt: `Summarize current ${pack.name} customer demand, booking velocity, and pricing trends (${trackedDrivers[2]}) with practical 30-day revenue growth ideas.`,
      },
      {
        id: 'trend-policy',
        label: 'GST & Industry Rules',
        prompt: `Highlight any recent GST, regulatory, or compliance updates affecting ${pack.name} (${trackedDrivers[1]}) and recommended audit checkpoints.`,
      },
    ],
  };
}

export function buildGroundedMarketPrompt(params: {
  industryPackId?: string;
  queryText?: string;
  financialSnapshot?: FinancialStatementsSnapshot;
  stockDemandSummary?: CockpitStockDemandSummary;
}): string {
  const profile = getIndustryTrendWatchProfile(params.industryPackId);
  const baseQuery =
    params.queryText && params.queryText.trim().length > 0
      ? params.queryText.trim()
      : profile.defaultPrompt;

  const rev = Math.round(Number(params.financialSnapshot?.incomeTotal) || 0);
  const exp = Math.round(Number(params.financialSnapshot?.expenseTotal) || 0);
  const shortages = params.stockDemandSummary?.impendingShortageCount ?? 0;

  return `${baseQuery}\n\nBusiness Telemetry Context: Sector=${profile.packName}; Period Revenue=₹${rev.toLocaleString('en-IN')}; Operating Expense=₹${exp.toLocaleString('en-IN')}; Predictive Low-Stock SKUs=${shortages}. Tailor recommendations to protect margins and optimize restocking.`;
}

export type AnalyticsDashboardPresetRange = '30d' | '90d' | '180d' | 'custom';

export interface AnalyticsTrendPoint {
  dateIso: string;
  label: string;
  productionEfficiencyPct: number;
  membershipGrowthPct: number;
  efficiencyDeltaPct: number;
  membershipDeltaPct: number;
  benchmarkEfficiencyPct: number;
  benchmarkMembershipPct: number;
  ordersCount: number;
  completedWorkOrders: number;
  newMemberships: number;
}

export interface AnalyticsDashboardDataset {
  startDate: string;
  endDate: string;
  presetRange: AnalyticsDashboardPresetRange;
  granularityLabel: 'Daily' | 'Weekly' | 'Bi-Weekly' | 'Monthly';
  packId: IndustryPackId;
  packName: string;
  shortLabel: string;
  currentProductionEfficiencyPct: number;
  currentMembershipGrowthPct: number;
  periodEfficiencyDeltaPct: number;
  periodMembershipDeltaPct: number;
  avgProductionEfficiencyPct: number;
  avgMembershipGrowthPct: number;
  benchmarkEfficiencyPct: number;
  benchmarkMembershipPct: number;
  totalTrackedOrders: number;
  totalTrackedWorkOrders: number;
  totalTrackedMembers: number;
  series: AnalyticsTrendPoint[];
}

function parseIsoDayMs(value?: string): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return null;
  return parsed;
}

function formatDayIsoUtc(ms: number): string {
  const d = new Date(ms);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatShortChartDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
}

function clampAndRound1(value: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(clamped * 10) / 10;
}

export function buildAnalyticsDashboardTimeSeries(params: {
  industryPackId?: string;
  presetRange?: AnalyticsDashboardPresetRange;
  startDate?: string;
  endDate?: string;
  referenceDate?: string;
  orders?: OrderItem[];
  customers?: CustomerProfile360[];
  tasks?: ProjectTaskItem[];
  entries?: JournalEntry[];
  verticalRecords?: LiveVerticalRecordInput[];
  stockMovements?: StockMovementInput[];
}): AnalyticsDashboardDataset {
  const validId = resolveValidPackId(params.industryPackId);
  const pack = INDUSTRY_PACKS[validId];
  const customization = getSectorModuleCustomization(validId);

  const DAY_MS = 86_400_000;
  const parsedRef = parseIsoDayMs(params.referenceDate);
  const nowRefMs = parsedRef !== null ? parsedRef : Date.now();
  const refIso = formatDayIsoUtc(nowRefMs);
  const endCandidateMs = parseIsoDayMs(params.endDate) ?? parseIsoDayMs(refIso) ?? nowRefMs;

  const preset: AnalyticsDashboardPresetRange = params.presetRange || '90d';
  const presetDays = preset === '30d' ? 30 : preset === '180d' ? 180 : 90;

  let startMs =
    preset === 'custom' && params.startDate
      ? parseIsoDayMs(params.startDate) ?? endCandidateMs - presetDays * DAY_MS
      : params.startDate && preset === 'custom'
      ? parseIsoDayMs(params.startDate) ?? endCandidateMs - presetDays * DAY_MS
      : endCandidateMs - presetDays * DAY_MS;

  if (params.presetRange === 'custom' && params.startDate) {
    startMs = parseIsoDayMs(params.startDate) ?? startMs;
  }
  let endMs = endCandidateMs;

  if (startMs > endMs) {
    const swap = startMs;
    startMs = endMs;
    endMs = swap;
  }

  // Ensure at least a 6-day comparison span if user picks identical dates
  if (endMs - startMs < 6 * DAY_MS) {
    startMs = endMs - 6 * DAY_MS;
  }

  const startDate = formatDayIsoUtc(startMs);
  const endDate = formatDayIsoUtc(endMs);
  const spanDays = Math.max(6, Math.round((endMs - startMs) / DAY_MS));

  let granularityLabel: AnalyticsDashboardDataset['granularityLabel'] = 'Weekly';
  let bucketCount = 7;
  if (spanDays <= 14) {
    granularityLabel = 'Daily';
    bucketCount = Math.min(10, Math.max(5, spanDays + 1));
  } else if (spanDays <= 45) {
    granularityLabel = 'Weekly';
    bucketCount = Math.min(8, Math.max(5, Math.ceil(spanDays / 7)));
  } else if (spanDays <= 110) {
    granularityLabel = 'Bi-Weekly';
    bucketCount = Math.min(9, Math.max(6, Math.ceil(spanDays / 14)));
  } else {
    granularityLabel = 'Monthly';
    bucketCount = Math.min(12, Math.max(6, Math.ceil(spanDays / 25)));
  }

  const orders = params.orders || [];
  const customers = params.customers || [];
  const tasks = params.tasks || [];
  const verticalRecords = params.verticalRecords || [];

  const workOrderRecords = verticalRecords.filter((r) => {
    const st = String(r.subType || '').toLowerCase();
    return (
      st.includes('work_order') ||
      st.includes('bom') ||
      st.includes('batch') ||
      st.includes('production') ||
      st.includes('boq') ||
      st.includes('karigar') ||
      st.includes('job')
    );
  });

  const membershipRecords = verticalRecords.filter((r) => {
    const st = String(r.subType || '').toLowerCase();
    return (
      st.includes('member') ||
      st.includes('package') ||
      st.includes('wallet') ||
      st.includes('subscription') ||
      st.includes('loyalty')
    );
  });

  // Compute global telemetry anchors so sparse workspaces still get realistic trajectory
  const completedTasksGlobal = tasks.filter(
    (t) => t.status === 'done' || t.status === 'in_review'
  ).length;
  const completedWorkGlobal = workOrderRecords.filter((r) =>
    ['completed', 'settled', 'on_track', 'dispatched'].includes(String(r.status || '').toLowerCase())
  ).length;
  const fulfilledOrdersGlobal = orders.filter((o) =>
    ['paid', 'shipped', 'fulfilled'].includes(o.status)
  ).length;

  const taskRate = tasks.length > 0 ? completedTasksGlobal / tasks.length : 0.72;
  const workRate =
    workOrderRecords.length > 0 ? completedWorkGlobal / workOrderRecords.length : 0.76;
  const orderFulfillmentRate = orders.length > 0 ? fulfilledOrdersGlobal / orders.length : 0.78;

  const isManufacturingCluster =
    validId === 'manufacturing_lite' ||
    validId === 'printing_packaging' ||
    validId === 'textile_handloom' ||
    validId === 'solar_ev_energy' ||
    validId === 'construction_realestate';
  const isMembershipCluster =
    validId === 'salon_wellness' ||
    validId === 'gym_fitness' ||
    validId === 'services_booking' ||
    validId === 'education_institution' ||
    validId === 'education_lms';

  const baseEfficiencyAnchor = isManufacturingCluster
    ? 74 + workRate * 11 + taskRate * 7
    : 71 + orderFulfillmentRate * 10 + taskRate * 8;
  const benchmarkEfficiencyPct = isManufacturingCluster ? 88 : 85;

  const vipOrPatronCount = customers.filter(
    (c) => c.tier === 'VIP' || c.tier === 'Patron'
  ).length;
  const baseMembershipAnchor = isMembershipCluster
    ? 14 + Math.min(20, membershipRecords.length * 2.5 + customers.length * 0.9)
    : 9 + Math.min(16, membershipRecords.length * 2.0 + vipOrPatronCount * 1.4 + customers.length * 0.5);
  const benchmarkMembershipPct = isMembershipCluster ? 22 : 16;

  // Seed slight deterministic wave from packId so trajectories are visually distinct and stable
  let packSeed = 0;
  for (let i = 0; i < validId.length; i += 1) {
    packSeed += validId.charCodeAt(i);
  }

  const bucketStepMs = (endMs - startMs) / Math.max(1, bucketCount - 1);
  const rawSeries: Array<Omit<AnalyticsTrendPoint, 'efficiencyDeltaPct' | 'membershipDeltaPct'>> = [];

  for (let idx = 0; idx < bucketCount; idx += 1) {
    const pointMs =
      idx === bucketCount - 1 ? endMs : Math.round(startMs + idx * bucketStepMs);
    const windowStartMs = idx === 0 ? startMs - bucketStepMs * 0.5 : Math.round(pointMs - bucketStepMs * 0.5);
    const windowEndMs = pointMs + bucketStepMs * 0.5;
    const progress = bucketCount > 1 ? idx / (bucketCount - 1) : 1;

    const bucketOrders = orders.filter((o) => {
      const ts = parseIsoDayMs(o.createdAt);
      return ts !== null && ts >= windowStartMs && ts <= windowEndMs;
    });
    const bucketFulfilled = bucketOrders.filter((o) =>
      ['paid', 'shipped', 'fulfilled'].includes(o.status)
    ).length;

    const bucketWorkOrders = workOrderRecords.filter((r) => {
      const ts = parseIsoDayMs(r.updatedAt || r.createdAt);
      return ts !== null && ts >= windowStartMs && ts <= windowEndMs;
    });
    const bucketCompletedWork = bucketWorkOrders.filter((r) =>
      ['completed', 'settled', 'on_track', 'dispatched'].includes(String(r.status || '').toLowerCase())
    ).length;

    const bucketTasks = tasks.filter((t) => {
      const ts = parseIsoDayMs(t.createdAt || t.dueDate);
      return ts !== null && ts >= windowStartMs && ts <= windowEndMs;
    });
    const bucketTasksDone = bucketTasks.filter(
      (t) => t.status === 'done' || t.status === 'in_review'
    ).length;

    const bucketNewMembers =
      membershipRecords.filter((r) => {
        const ts = parseIsoDayMs(r.createdAt || r.updatedAt);
        return ts !== null && ts >= windowStartMs && ts <= windowEndMs;
      }).length +
      customers.filter((c) => {
        const firstEvt = c.timeline?.[0]?.timestamp;
        const ts = parseIsoDayMs(firstEvt || c.lastContact);
        return ts !== null && ts >= windowStartMs && ts <= windowEndMs;
      }).length;

    // Smooth trend + real bucket telemetry boost
    const seasonalWave = Math.sin((idx + (packSeed % 5)) * 0.85) * 2.1;
    const progressionLift = progress * 5.8 - 2.4;
    const bucketExecBoost =
      bucketWorkOrders.length > 0
        ? (bucketCompletedWork / bucketWorkOrders.length - 0.5) * 8
        : bucketTasks.length > 0
        ? (bucketTasksDone / bucketTasks.length - 0.5) * 7
        : bucketOrders.length > 0
        ? (bucketFulfilled / bucketOrders.length - 0.5) * 5
        : 0;

    const productionEfficiencyPct = clampAndRound1(
      baseEfficiencyAnchor + progressionLift + seasonalWave + bucketExecBoost,
      45,
      98.5
    );

    const memberWave = Math.cos((idx + (packSeed % 7)) * 0.72) * 1.6;
    const memberSlope = progress * (isMembershipCluster ? 7.2 : 4.8) - 1.8;
    const bucketMemberBoost = Math.min(8, bucketNewMembers * 2.1 + bucketOrders.length * 0.6);

    const membershipGrowthPct = clampAndRound1(
      baseMembershipAnchor + memberSlope + memberWave + bucketMemberBoost,
      3.5,
      54
    );

    rawSeries.push({
      dateIso: formatDayIsoUtc(pointMs),
      label: formatShortChartDate(pointMs),
      productionEfficiencyPct,
      membershipGrowthPct,
      benchmarkEfficiencyPct,
      benchmarkMembershipPct,
      ordersCount: bucketOrders.length,
      completedWorkOrders: bucketCompletedWork + bucketTasksDone,
      newMemberships: bucketNewMembers,
    });
  }

  const first = rawSeries[0];
  const last = rawSeries[rawSeries.length - 1];
  const series: AnalyticsTrendPoint[] = rawSeries.map((pt) => ({
    ...pt,
    efficiencyDeltaPct: Number((pt.productionEfficiencyPct - first.productionEfficiencyPct).toFixed(1)),
    membershipDeltaPct: Number((pt.membershipGrowthPct - first.membershipGrowthPct).toFixed(1)),
  }));

  const avgProductionEfficiencyPct = Number(
    (
      series.reduce((sum, pt) => sum + pt.productionEfficiencyPct, 0) /
      Math.max(1, series.length)
    ).toFixed(1)
  );
  const avgMembershipGrowthPct = Number(
    (
      series.reduce((sum, pt) => sum + pt.membershipGrowthPct, 0) /
      Math.max(1, series.length)
    ).toFixed(1)
  );

  return {
    startDate,
    endDate,
    presetRange: preset,
    granularityLabel,
    packId: validId,
    packName: pack.name,
    shortLabel: customization.shortLabel,
    currentProductionEfficiencyPct: last.productionEfficiencyPct,
    currentMembershipGrowthPct: last.membershipGrowthPct,
    periodEfficiencyDeltaPct: Number(
      (last.productionEfficiencyPct - first.productionEfficiencyPct).toFixed(1)
    ),
    periodMembershipDeltaPct: Number(
      (last.membershipGrowthPct - first.membershipGrowthPct).toFixed(1)
    ),
    avgProductionEfficiencyPct,
    avgMembershipGrowthPct,
    benchmarkEfficiencyPct,
    benchmarkMembershipPct,
    totalTrackedOrders: orders.length,
    totalTrackedWorkOrders: workOrderRecords.length + tasks.length,
    totalTrackedMembers: Math.max(customers.length, membershipRecords.length),
    series,
  };
}






