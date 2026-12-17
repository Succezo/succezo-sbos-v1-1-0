import { INDUSTRY_PACKS, IndustryPackId } from '../data/industryPacks';
import { getIndustryBrandingPresets } from './industryBrandingPresets';

export interface IndustrySopStep {
  id: string;
  stepNumber: number;
  title: string;
  instruction: string;
  verificationCheck: string;
  estimatedMinutes: number;
  ownerRole: string;
}

export interface IndustrySopItem {
  id: string;
  title: string;
  stepSummary: string;
  steps?: IndustrySopStep[];
  frequency: 'Daily' | 'Per Order' | 'Weekly' | 'Monthly';
  ownerRole: string;
  verificationHint: string;
}

export interface IndustryComplianceChecklistItem {
  id: string;
  title: string;
  authority: string;
  cadence: string;
  mandatoryRule: string;
  verificationAction: string;
}

export interface IndustryContextualPrompt {
  label: string;
  prompt: string;
  kind: 'sop' | 'compliance' | 'audit';
}

export interface IndustryContextualPlaybook {
  packId: IndustryPackId;
  sectorName: string;
  shortLabel: string;
  accentColor: string;
  iconName: string;
  customerTermPlural: string;
  orderTermSingular: string;
  suggestedSops: IndustrySopItem[];
  complianceChecklist: IndustryComplianceChecklistItem[];
  quickPrompts: IndustryContextualPrompt[];
  systemPromptBlock: string;
}

interface SectorTemplateSeed {
  sops: IndustrySopItem[];
  compliance: IndustryComplianceChecklistItem[];
}

const SECTOR_PLAYBOOK_OVERRIDES: Partial<Record<IndustryPackId, SectorTemplateSeed>> = {
  pharma_medical: {
    sops: [
      {
        id: 'sop-ph-fefo',
        title: 'FEFO Batch Dispense & Expiry Lockout SOP',
        stepSummary: '1. Scan barcode/QR to pick earliest expiry batch first. 2. Block any strip within < 30 days of expiry. 3. Route near-expiry stock to Quarantine & Credit Return.',
        frequency: 'Per Order',
        ownerRole: 'Registered Pharmacist',
        verificationHint: 'Confirm Batch # and Expiry Date printed on patient bill.',
      },
      {
        id: 'sop-ph-cold',
        title: 'Cold-Chain Refrigerator Calibration (2°C–8°C)',
        stepSummary: '1. Record insulin & vaccine fridge temperature at 08:00 and 20:00. 2. Trigger backup power alarm if > 8.0°C for 15+ min.',
        frequency: 'Daily',
        ownerRole: 'Store Supervisor',
        verificationHint: 'Initial morning & evening digital probe log.',
      },
      {
        id: 'sop-ph-schh',
        title: 'Schedule H / H1 Prescription Audit SOP',
        stepSummary: '1. Verify Doctor MCI Registration & patient contact before dispensing Schedule H1 drugs. 2. Archive Rx image scan in patient ledger.',
        frequency: 'Per Order',
        ownerRole: 'Dispensing Chemist',
        verificationHint: 'Confirm Rx attachment & carbon copy entry.',
      },
    ],
    compliance: [
      {
        id: 'cmp-ph-cdsco',
        title: 'Drugs & Cosmetics Act — Schedule H1 Register',
        authority: 'State Drug Control / CDSCO',
        cadence: 'Daily / 3-Yr Archive',
        mandatoryRule: 'Maintain separate Schedule H1 register recording prescriber name, patient address, and exact qty dispensed.',
        verificationAction: 'Audit daily Schedule H1 log against POS counter sales.',
      },
      {
        id: 'cmp-ph-license',
        title: 'Retail/Wholesale Drug License Form 20/21 Renewal',
        authority: 'State FDA',
        cadence: 'Annual / Quinquennial',
        mandatoryRule: 'Display valid Form 20/21 and registered pharmacist certificate visibly at counter.',
        verificationAction: 'Confirm renewal alert in Statutory Compliance Calendar.',
      },
      {
        id: 'cmp-ph-gst',
        title: 'Pharma Multi-Rate GST (5% / 12% / 18%) HSN Split',
        authority: 'GSTN',
        cadence: 'Monthly (GSTR-1 / 3B)',
        mandatoryRule: 'Report life-saving 5% formulations separately from 12% allopathic & 18% nutraceutical SKUs.',
        verificationAction: 'Cross-check GSTR-3B output liability summary.',
      },
    ],
  },
  healthcare_clinic: {
    sops: [
      {
        id: 'sop-hc-triage',
        title: 'Patient Check-In & Slot Lock Verification SOP',
        stepSummary: '1. Verify patient UHID/mobile and insurance TPA card at desk. 2. Assign buffer-locked consultation slot. 3. Record vitals before doctor entry.',
        frequency: 'Per Order',
        ownerRole: 'Front Desk Coordinator',
        verificationHint: 'Slot booked without double-overlap in Appointments.',
      },
      {
        id: 'sop-hc-bmw',
        title: 'Color-Coded Bio-Medical Waste Segregation SOP',
        stepSummary: '1. Segregate sharps (white puncture-proof), infectious cotton (yellow), tubing (red), and glassware (blue). 2. Weigh and manifest before CBWTF pickup.',
        frequency: 'Daily',
        ownerRole: 'Nursing In-Charge',
        verificationHint: 'Signed CBWTF waste barcode manifest.',
      },
    ],
    compliance: [
      {
        id: 'cmp-hc-cea',
        title: 'Clinical Establishments Registration & BMW Authorization',
        authority: 'State Health Dept / PCB',
        cadence: 'Annual',
        mandatoryRule: 'Maintain active Clinical Establishment license and Pollution Control Board BMW tie-up.',
        verificationAction: 'Check CBWTF pickup manifests & license validity.',
      },
      {
        id: 'cmp-hc-gst',
        title: 'Healthcare Services Exemption vs. Cosmetic/Room GST Split',
        authority: 'CBIC / GSTN',
        cadence: 'Monthly',
        mandatoryRule: 'Treat core clinical diagnostics & OPD as exempt SAC 9993; apply 5% without ITC on rooms > ₹5,000/day.',
        verificationAction: 'Audit invoice service classification tags.',
      },
    ],
  },
  farming_agrotech: {
    sops: [
      {
        id: 'sop-ag-weigh',
        title: 'Farm Gate Weighbridge & Moisture Grading SOP',
        stepSummary: '1. Sample 3 bags per tractor lot for moisture % & foreign matter. 2. Apply standard moisture deduction before issuing farmer patti. 3. Tag crate via QR.',
        frequency: 'Per Order',
        ownerRole: 'Procurement Officer',
        verificationHint: 'QR lot tag attached with verified net weight.',
      },
      {
        id: 'sop-ag-cold',
        title: 'Cold-Room Ethylene & Chamber Log (2°C–4°C)',
        stepSummary: '1. Inspect chamber compressor pressure & humidity % twice daily. 2. Trigger immediate alert if variation exceeds ±1.5°C.',
        frequency: 'Daily',
        ownerRole: 'Cold-Storage Operator',
        verificationHint: 'Digital thermograph log matches setpoint.',
      },
    ],
    compliance: [
      {
        id: 'cmp-ag-apmc',
        title: 'APMC Mandi Cess & e-NAM Settlement Compliance',
        authority: 'State Agricultural Marketing Board',
        cadence: 'Weekly / Per Auction',
        mandatoryRule: 'Issue electronic weighbridge slip & settle farmer bank payouts within statutory window.',
        verificationAction: 'Reconcile mandi cess payable & bank UTRs.',
      },
      {
        id: 'cmp-ag-pesticide',
        title: 'Insecticides Act Batch & FPO Input Traceability',
        authority: 'Dept. of Agriculture',
        cadence: 'Monthly',
        mandatoryRule: 'Record principal certificate & batch numbers for all seeds/fertilizer kits issued to farmers.',
        verificationAction: 'Verify input kit stock ledger & license validity.',
      },
    ],
  },
  dairy_cooperative: {
    sops: [
      {
        id: 'sop-dy-test',
        title: 'AM/PM Milk Pour Fat & SNF Analyzer SOP',
        stepSummary: '1. Stir member milk can thoroughly before drawing 50ml sample. 2. Run ultrasonic lactometer Fat/SNF check. 3. Print instant rate-card slip.',
        frequency: 'Daily',
        ownerRole: 'Society Secretary',
        verificationHint: 'Digital analyzer reading locked to member ID.',
      },
      {
        id: 'sop-dy-cip',
        title: 'Bulk Milk Cooler (BMC) CIP Sanitization SOP',
        stepSummary: '1. Flush chilling vat after tanker dispatch with warm water, caustic & acid CIP cycle. 2. Verify final rinse pH = 7.0 before PM shift.',
        frequency: 'Daily',
        ownerRole: 'Plant Technician',
        verificationHint: 'CIP cycle temperature & pH checklist signed.',
      },
    ],
    compliance: [
      {
        id: 'cmp-dy-fssai',
        title: 'FSSAI Dairy Quality & Adulteration Zero-Tolerance Test',
        authority: 'FSSAI',
        cadence: 'Daily / Monthly Audit',
        mandatoryRule: 'Screen raw milk lots for urea, detergent, and neutralizers; store chilled <= 4°C.',
        verificationAction: 'Log adulteration negative clearance on every tanker.',
      },
      {
        id: 'cmp-dy-payout',
        title: '10-Day Farmer Member Payout Reconciliation',
        authority: 'Cooperative Audit / Registrar',
        cadence: 'Every 10 Days',
        mandatoryRule: 'Settle net Fat/SNF payout less cattle-feed deductions with transparent bank statement.',
        verificationAction: 'Verify member payout register vs. BMC intake total.',
      },
    ],
  },
  education_institution: {
    sops: [
      {
        id: 'sop-ed-adm',
        title: 'Student Admission & Document Verification SOP',
        stepSummary: '1. Verify transfer certificate, Aadhaar/ID & guardian consent. 2. Allocate batch seat & fee installment schedule. 3. Issue zero-GST educational fee receipt.',
        frequency: 'Per Order',
        ownerRole: 'Admissions Registrar',
        verificationHint: 'Dossier signed & student added to cohort roster.',
      },
      {
        id: 'sop-ed-safe',
        title: 'Campus Visitor & Transport GPS Check-In SOP',
        stepSummary: '1. Log biometric attendance for staff & bus drivers. 2. Validate geofenced pickup/drop completion alerts for student routes.',
        frequency: 'Daily',
        ownerRole: 'Campus Admin Officer',
        verificationHint: 'Zero unresolved attendance/geofence alerts.',
      },
    ],
    compliance: [
      {
        id: 'cmp-ed-gst',
        title: 'Educational Services GST Exemption (Notification 12/2017 SAC 9992)',
        authority: 'CBIC / GSTN',
        cadence: 'Monthly / Quarterly',
        mandatoryRule: 'Report recognized curriculum tuition fees as Exempt; isolate taxable commercial coaching/hostel add-ons at 18%.',
        verificationAction: 'Verify fee heads mapped to SAC 9992 vs. taxable SAC.',
      },
      {
        id: 'cmp-ed-noc',
        title: 'Fire Safety, Building Stability & Affiliation Renewal Checklist',
        authority: 'CBSE / State Board / Fire Dept',
        cadence: 'Annual',
        mandatoryRule: 'Maintain valid Fire NOC, potable water certificate, and staff police verification dossiers.',
        verificationAction: 'Check expiry dates in Statutory Compliance Calendar.',
      },
    ],
  },
  hotel_hospitality: {
    sops: [
      {
        id: 'sop-ht-kyc',
        title: 'Guest Check-In KYC & Housekeeping Turnaround SOP',
        stepSummary: '1. Capture Govt ID / Passport + Form C (foreign nationals) at check-in. 2. Verify room deep-clean inspection within 25 min of checkout.',
        frequency: 'Per Order',
        ownerRole: 'Front Office Manager',
        verificationHint: 'Folio linked with verified guest KYC & room clean stamp.',
      },
      {
        id: 'sop-ht-night',
        title: 'Night Audit Room Tariff & F&B Posting SOP',
        stepSummary: '1. Post room charges, minibar & restaurant KOT transfers by 23:45. 2. Reconcile POS shift settlements before midnight rollover.',
        frequency: 'Daily',
        ownerRole: 'Night Auditor',
        verificationHint: 'Folio trial balance zero variance.',
      },
    ],
    compliance: [
      {
        id: 'cmp-ht-gst',
        title: 'GST Room Tariff Slab Rule (12% <= ₹7,500 vs. 18% > ₹7,500)',
        authority: 'GSTN',
        cadence: 'Monthly (GSTR-1 / 3B)',
        mandatoryRule: 'Apply tax rate dynamically based on actual declared/billed room tariff per unit per day.',
        verificationAction: 'Audit high-value suite invoices for 18% GST + ITC.',
      },
      {
        id: 'cmp-ht-formc',
        title: 'FRRO Form C Submission & Fire NOC Readiness',
        authority: 'FRRO / Local Police & Fire Dept',
        cadence: 'Within 24h of Foreign Guest Check-In',
        mandatoryRule: 'Submit online Form C within 24 hours for foreign passport holders and test fire sprinklers monthly.',
        verificationAction: 'Confirm Form C reference numbers on foreign folios.',
      },
    ],
  },
  restaurant_cloud_kitchen: {
    sops: [
      {
        id: 'sop-rk-kot',
        title: 'KOT Prep Queue & Cold-Storage FIFO SOP',
        stepSummary: '1. Fire KOT tickets in strict FIFO order targeting <= 14 min prep SLA. 2. Label prepped sauces/proteins with Day-Dot expiry stickers.',
        frequency: 'Daily',
        ownerRole: 'Head Chef / Kitchen Lead',
        verificationHint: 'All fridge containers labeled with prep date & discard time.',
      },
      {
        id: 'sop-rk-agg',
        title: 'Swiggy / Zomato Aggregator Payout Reconciliation SOP',
        stepSummary: '1. Match weekly aggregator payout CSV against POS order totals. 2. Flag commission disputes or unapproved customer refunds.',
        frequency: 'Weekly',
        ownerRole: 'Store Accounts Lead',
        verificationHint: 'Net payout variance <= 0.5%.',
      },
    ],
    compliance: [
      {
        id: 'cmp-rk-fssai',
        title: 'FSSAI Hygiene Display & FoSTaC Supervisor Mandate',
        authority: 'FSSAI',
        cadence: 'Continuous / Annual Renewal',
        mandatoryRule: 'Display 14-digit FSSAI license & Food Safety Display Board prominently; maintain certified FoSTaC supervisor per shift.',
        verificationAction: 'Inspect hygiene log & oil Total Polar Compounds (TPC < 25%).',
      },
      {
        id: 'cmp-rk-gst',
        title: 'Restaurant 5% GST (Non-ITC) & Aggregator Sec 9(5) Reconciliation',
        authority: 'GSTN',
        cadence: 'Monthly',
        mandatoryRule: 'Report direct dine-in/takeaway at 5% without ITC; separate Section 9(5) tax collected directly by ECO platforms.',
        verificationAction: 'Reconcile GSTR-1 Table 14 ECO supplies.',
      },
    ],
  },
  fmcg_distribution: {
    sops: [
      {
        id: 'sop-fm-beat',
        title: 'Field Sales Beat Visit & Secondary Order Sync SOP',
        stepSummary: '1. Require GPS geofence check-in at retailer shop before taking secondary order. 2. Log photo proof & field conveyance receipt.',
        frequency: 'Daily',
        ownerRole: 'Area Sales Manager',
        verificationHint: 'Zero mock-GPS flags on field visit logs.',
      },
      {
        id: 'sop-fm-qr',
        title: 'Warehouse Carton QR Scan & Expiry Pick SOP',
        stepSummary: '1. Scan outer master-carton QR on dispatch bay out-scan. 2. Prioritize oldest mfg batch for beat van loading.',
        frequency: 'Daily',
        ownerRole: 'Dispatch Supervisor',
        verificationHint: 'QR scan ledger matches loaded van manifest.',
      },
    ],
    compliance: [
      {
        id: 'cmp-fm-lm',
        title: 'Legal Metrology (Packaged Commodities) MRP & Batch Mandate',
        authority: 'Legal Metrology Dept',
        cadence: 'Continuous',
        mandatoryRule: 'Ensure every retail pack carries printed MRP, net weight, mfg/best-before date, and customer care contact.',
        verificationAction: 'Audit inbound GRN cartons for intact MRP labels.',
      },
      {
        id: 'cmp-fm-eway',
        title: 'E-Way Bill (> ₹50,000) & Trade Scheme Credit Note Compliance',
        authority: 'GSTN / NIC',
        cadence: 'Per Consignment > ₹50k / Monthly',
        mandatoryRule: 'Generate Part-A/B E-Way Bill before beat dispatch > ₹50,000 and issue Sec 34 GST Credit Notes for expiry/damaged returns.',
        verificationAction: 'Cross-check Return & Damage notes with GSTR-1.',
      },
    ],
  },
  retail_pos: {
    sops: [
      {
        id: 'sop-rt-shift',
        title: 'POS Counter Opening Float & Blind Cash Close SOP',
        stepSummary: '1. Count opening cash drawer float at shift start. 2. Reconcile UPI/Card/Cash settlements vs. Z-report at shift close.',
        frequency: 'Daily',
        ownerRole: 'Store Cashier / Lead',
        verificationHint: 'Cash drawer variance = ₹0 in POS Shift Close.',
      },
      {
        id: 'sop-rt-audit',
        title: 'High-Value SKU QR Cycle Count SOP',
        stepSummary: '1. Scan top 20 fast-moving SKUs weekly via Asset & Inventory QR scanner. 2. Post audit count adjustments & damage write-offs.',
        frequency: 'Weekly',
        ownerRole: 'Inventory Associate',
        verificationHint: 'Physical shelf matches system stock.',
      },
    ],
    compliance: [
      {
        id: 'cmp-rt-gst',
        title: 'B2C Invoice Tax Slab & GSTR-1 HSN Summary Filing',
        authority: 'GSTN',
        cadence: 'Monthly',
        mandatoryRule: 'Issue serialized GST tax invoice / bill of supply per sale and summarize HSN codes cleanly in GSTR-1.',
        verificationAction: 'Verify POS tax breakdown totals match GSTR-3B.',
      },
      {
        id: 'cmp-rt-shop',
        title: 'Shops & Establishments Registration & Minimum Wages Display',
        authority: 'State Labour Dept',
        cadence: 'Annual',
        mandatoryRule: 'Display Shops & Establishments certificate, working hours, and leave register at store office.',
        verificationAction: 'Review HRMS attendance & compliance calendar.',
      },
    ],
  },
  logistics_fleet: {
    sops: [
      {
        id: 'sop-lg-dispatch',
        title: 'LR / Bilty Dispatch & QR Asset Tagging SOP',
        stepSummary: '1. Scan vehicle & seal QR tag before gate-out. 2. Attach verified E-Way Bill number to trip dossier. 3. Require geotagged POD upload at drop.',
        frequency: 'Per Order',
        ownerRole: 'Fleet Dispatcher',
        verificationHint: 'Vehicle QR status updated to In Transit with E-Way Ref.',
      },
      {
        id: 'sop-lg-fuel',
        title: 'Field Driver Fuel Receipt & FASTag Audit SOP',
        stepSummary: '1. Require odometer photo + petrol pump GST receipt upload via Field Expense Workflow. 2. Flag mileage drop > 12%.',
        frequency: 'Weekly',
        ownerRole: 'Transport Supervisor',
        verificationHint: 'Approved receipts auto-posted to Fleet Fuel ledger.',
      },
    ],
    compliance: [
      {
        id: 'cmp-lg-eway',
        title: 'NIC E-Way Bill Validity & Part-B Vehicle Update Mandate',
        authority: 'GSTN / NIC',
        cadence: 'Per Consignment / Prior to Transit',
        mandatoryRule: 'Update vehicle number in Part-B upon every transshipment and extend validity prior to expiry.',
        verificationAction: 'Audit active trips against E-Way expiry timestamps.',
      },
      {
        id: 'cmp-lg-rto',
        title: 'Motor Vehicles Act: National Permit, Fitness, PUC & Insurance',
        authority: 'RTO / MoRTH',
        cadence: 'Continuous / Annual',
        mandatoryRule: 'Block vehicle dispatch if Fitness Certificate, PUC, or Third-Party Insurance has lapsed.',
        verificationAction: 'Check vehicle asset alerts in Compliance Calendar.',
      },
    ],
  },
  automobile_garage: {
    sops: [
      {
        id: 'sop-au-job',
        title: 'Vehicle RC/VIN Walkaround & Job Card Approval SOP',
        stepSummary: '1. Log RC number, odometer, fuel gauge, and exterior scratches on arrival. 2. Obtain customer estimate sign-off before bay work begins.',
        frequency: 'Per Order',
        ownerRole: 'Service Advisor',
        verificationHint: 'Signed job card estimate attached to order.',
      },
      {
        id: 'sop-au-parts',
        title: 'Genuine OEM Spare Parts QR Issue & Old Part Return SOP',
        stepSummary: '1. Scan spare part QR from parts room to deduct stock for job card. 2. Bag replaced old parts for customer inspection.',
        frequency: 'Per Order',
        ownerRole: 'Bay Technician & Stores',
        verificationHint: 'Part SKU movement linked to Job Card ID.',
      },
    ],
    compliance: [
      {
        id: 'cmp-au-gst',
        title: 'Auto Garage HSN Split (18% Labor SAC 9987 vs. 28% Spares)',
        authority: 'GSTN',
        cadence: 'Monthly',
        mandatoryRule: 'Bill service labor and OEM spare parts with distinct SAC/HSN codes cleanly itemized on GST tax invoice.',
        verificationAction: 'Inspect sample job card invoices for 18%/28% accuracy.',
      },
      {
        id: 'cmp-au-pcb',
        title: 'Hazardous Used Engine Oil & Scrap Battery Disposal Manifest',
        authority: 'State Pollution Control Board',
        cadence: 'Quarterly',
        mandatoryRule: 'Hand over waste oil and lead-acid batteries only to PCB-authorized recyclers with Form 10 manifest.',
        verificationAction: 'Archive recycler receipts in compliance vault.',
      },
    ],
  },
  jewellery_bullion: {
    sops: [
      {
        id: 'sop-jw-hallmark-checklist',
        title: 'Hallmarking compliance checklist',
        stepSummary: '1. Verify 22K/916 or 18K/750 assay fineness via XRF test. 2. Confirm 6-digit BIS HUID laser engraving on BIS Care app. 3. Record gross, stone & net weight with Karigar wastage & PAN/KYC (> ₹2L). 4. Issue serialized HSN 7113 3% bullion GST invoice.',
        steps: [
          {
            id: 'jw-hm-step-1',
            stepNumber: 1,
            title: 'Assay & Caratage XRF Fineness Check',
            instruction: 'Screen incoming ornament lot on non-destructive XRF spectrometer to confirm 22K (916), 18K (750), or 24K (999) purity prior to counter tagging.',
            verificationCheck: 'Purity certificate matches tagged metal grade within ±0.2% BIS tolerance.',
            estimatedMinutes: 5,
            ownerRole: 'Showroom Gemologist',
          },
          {
            id: 'jw-hm-step-2',
            stepNumber: 2,
            title: 'BIS HUID 6-Digit Laser Engraving Inspection',
            instruction: 'Inspect the BIS emblem, purity mark, and unique 6-character alphanumeric HUID laser code under loupe and verify against the BIS Care HUID registry.',
            verificationCheck: 'HUID code validated live on BIS Care portal & scanned into POS SKU record.',
            estimatedMinutes: 4,
            ownerRole: 'Vault Officer',
          },
          {
            id: 'jw-hm-step-3',
            stepNumber: 3,
            title: 'Gross/Stone/Net Weight & PMLA PAN/KYC Gate',
            instruction: 'Weigh piece on 0.01g stamped scale, separate stone weight cleanly from net gold weight, reconcile Karigar wastage %, and capture Form 60 / PAN KYC if order >= ₹2,00,000.',
            verificationCheck: 'Weight slip, Karigar reference, and PAN KYC dossier linked in CRM 360.',
            estimatedMinutes: 5,
            ownerRole: 'Counter Manager',
          },
          {
            id: 'jw-hm-step-4',
            stepNumber: 4,
            title: '3% Bullion GST & HUID Invoice Sign-Off',
            instruction: 'Issue GST tax invoice (1.5% CGST + 1.5% SGST under HSN 7113) printing the exact 6-digit HUID tag, net weight, and making charges on buyer copy.',
            verificationCheck: 'HUID code printed verbatim on tax invoice and balanced ledger entry posted.',
            estimatedMinutes: 3,
            ownerRole: 'Showroom Cashier',
          },
        ],
        frequency: 'Per Order',
        ownerRole: 'Showroom Gemologist & Manager',
        verificationHint: 'HUID verified on BIS Care, net weight calibrated, and PAN/KYC attached where applicable.',
      },
      {
        id: 'sop-jw-huid',
        title: 'BIS HUID 6-Digit Laser Hallmark Verification SOP',
        stepSummary: '1. Scan HUID tag at intake and counter sale. 2. Verify BIS Care portal purity grade & stone weight breakdown on invoice.',
        frequency: 'Per Order',
        ownerRole: 'Showroom Gemologist',
        verificationHint: 'HUID code printed verbatim on tax invoice.',
      },
      {
        id: 'sop-jw-vault',
        title: 'Nightly Vault Tray Physical Weight Reconciliation SOP',
        stepSummary: '1. Weigh every display tray on calibrated 0.01g scale before vault lockup. 2. Reconcile tag count vs. POS closing inventory.',
        frequency: 'Daily',
        ownerRole: 'Showroom Manager',
        verificationHint: 'Zero gram variance sign-off sheet.',
      },
    ],
    compliance: [
      {
        id: 'cmp-jw-pmla',
        title: 'PMLA KYC, Form 60/PAN Mandate (> ₹2L Cash / Bullion)',
        authority: 'FIU-IND / Income Tax Dept',
        cadence: 'Per Transaction >= Threshold',
        mandatoryRule: 'Collect verified PAN & KYC for transactions exceeding statutory cash/value limits and report suspicious cash splits.',
        verificationAction: 'Audit high-value invoices for attached PAN/KYC.',
      },
      {
        id: 'cmp-jw-gst',
        title: '3% Precious Metal GST & 5% Job-Work Making Charge Compliance',
        authority: 'CBIC / GSTN',
        cadence: 'Monthly',
        mandatoryRule: 'Apply 3% GST on gold/silver/diamond ornaments and separate ITC on karigar job-work.',
        verificationAction: 'Reconcile HSN 7113 output tax in GSTR-1.',
      },
    ],
  },
  manufacturing_lite: {
    sops: [
      {
        id: 'sop-mfg-batch-release',
        title: 'Production batch release procedure',
        stepSummary: '1. Verify BoM raw material lots & batch expiries issued cleanly. 2. Reconcile shop-floor good output vs. scrap variance in WIP ledger. 3. Complete final QA inspection & stamp Lot # / Batch Expiry. 4. Release batch to Finished Goods vault & generate GST E-Way dispatch.',
        steps: [
          {
            id: 'mfg-br-step-1',
            stepNumber: 1,
            title: 'BoM Raw Material & Lot Traceability Audit',
            instruction: 'Confirm all BoM raw components, chemical/coil lots, and outsourced ITC-04 job-work returns are consumed against the active Work Order # without negative stock.',
            verificationCheck: '100% of BoM component lines matched to verified lot IDs in WIP ledger.',
            estimatedMinutes: 8,
            ownerRole: 'Production Planner',
          },
          {
            id: 'mfg-br-step-2',
            stepNumber: 2,
            title: 'Shop-Floor Yield & Scrap Variance Reconciliation',
            instruction: 'Record actual produced units vs. planned quantity, weigh process scrap/rejects, and post yield variance into the WIP batch costing sheet.',
            verificationCheck: 'Scrap rate stays within ±2.5% BoM tolerance or supervisor override signed.',
            estimatedMinutes: 6,
            ownerRole: 'Floor Supervisor',
          },
          {
            id: 'mfg-br-step-3',
            stepNumber: 3,
            title: 'Final QA Inspection & Batch Expiry Stamping',
            instruction: 'Run sampling quality check (dimensional, electrical, or strength tolerance), attach QC Pass stamp, and print Lot # + Batch Expiry date onto master cartons.',
            verificationCheck: 'Signed QA batch release certificate uploaded and carton labels verified.',
            estimatedMinutes: 10,
            ownerRole: 'QA Engineer',
          },
          {
            id: 'mfg-br-step-4',
            stepNumber: 4,
            title: 'Finished Goods Transfer & Dispatch E-Way Release',
            instruction: 'Convert Work Order status from WIP to Ready for Dispatch, update POS/Warehouse sellable stock, and issue HSN GST invoice + E-Way Bill (> ₹50,000).',
            verificationCheck: 'WIP inventory moved to Finished Goods GL and dispatch challan generated.',
            estimatedMinutes: 5,
            ownerRole: 'Dispatch Lead',
          },
        ],
        frequency: 'Per Order',
        ownerRole: 'Floor Supervisor & QA Lead',
        verificationHint: 'BoM reconciled, QA signed, Batch Expiry printed, and WIP transferred cleanly.',
      },
      {
        id: 'sop-mfg-jobwork',
        title: 'Outsourced Job-Work ITC-04 Challan & Return SOP',
        stepSummary: '1. Issue serialized ITC-04 challan with weight/unit count before vendor gate-out. 2. Weigh returned semi-finished lots and track 1-year return clock.',
        frequency: 'Weekly',
        ownerRole: 'Stores & Tax Coordinator',
        verificationHint: 'All open job-work challans reconciled before quarterly ITC-04 deadline.',
      },
    ],
    compliance: [
      {
        id: 'cmp-mfg-itc04',
        title: 'GST ITC-04 Job-Work Dispatch & 1-Year Return Tracking',
        authority: 'GSTN / CBIC',
        cadence: 'Half-Yearly / Annual',
        mandatoryRule: 'Declare all inputs and capital goods sent to job workers via ITC-04 challans and reconcile scrap/returns within statutory limits.',
        verificationAction: 'Audit open job-work records in Manufacturing BoM suite.',
      },
      {
        id: 'cmp-mfg-eway',
        title: 'Industrial Dispatch E-Way Bill (> ₹50,000) & HSN GSTR-1 Split',
        authority: 'GSTN / NIC',
        cadence: 'Per Consignment / Monthly',
        mandatoryRule: 'Generate valid E-Way Bill before factory gate dispatch and report 4/6-digit HSN summary in GSTR-1.',
        verificationAction: 'Verify finished goods dispatch invoices against E-Way log.',
      },
    ],
  },
  construction_realestate: {
    sops: [
      {
        id: 'sop-re-rabill',
        title: 'Contractor RA Measurement & 5% Retention Sign-Off Procedure',
        stepSummary: '1. Verify site engineer measurement book (MB) against approved BOQ rates. 2. Deduct 5% defect-liability retention & Sec 194C TDS (1%/2%). 3. Reconcile steel/cement site stock before releasing payment.',
        frequency: 'Monthly',
        ownerRole: 'Project QS & Billing Engineer',
        verificationHint: 'Signed MB sheet, 5% retention ledger entry, and 194C TDS deduction verified.',
      },
      {
        id: 'sop-re-handover',
        title: 'RERA Homebuyer Demand Milestone & Snag Handover Procedure',
        stepSummary: '1. Attach architect stage completion certificate to demand notice. 2. Complete 24-point flat snag checklist with homebuyer. 3. Release keys after final escrow settlement.',
        frequency: 'Per Order',
        ownerRole: 'Site Project Head & CRM',
        verificationHint: 'Customer handover status updated in CRM 360 and keys receipt signed.',
      },
    ],
    compliance: [
      {
        id: 'cmp-re-rera',
        title: 'RERA 70% Separate Project Escrow Account Audit',
        authority: 'State RERA Authority',
        cadence: 'Quarterly',
        mandatoryRule: 'Deposit 70% of buyer collections into designated RERA account and withdraw only against CA + Engineer + Architect certificates.',
        verificationAction: 'Reconcile buyer demand receipts with escrow withdrawals.',
      },
      {
        id: 'cmp-re-194c',
        title: 'Section 194C Contractor TDS (1%/2%) & RCM Verification',
        authority: 'Income Tax Dept / GSTN',
        cadence: 'Monthly (7th)',
        mandatoryRule: 'Deduct 1% (individual) or 2% (firm/company) TDS on contractor RA certifications prior to payout release.',
        verificationAction: 'Audit approved RA bills in Real Estate & BOQ module.',
      },
    ],
  },
  salon_wellness: {
    sops: [
      {
        id: 'sop-sw-chair',
        title: 'Studio Chair Hygiene, Chemical Patch-Test & Attribution Procedure',
        stepSummary: '1. Sanitize tools between patrons and perform 15-min color/keratin sensitivity check. 2. Log performing stylist & chair slot on POS ticket. 3. Deduct prepaid wallet session or record 18% GST invoice.',
        frequency: 'Per Order',
        ownerRole: 'Floor Manager & Stylist',
        verificationHint: 'Stylist commission attribution & serum retail up-sell recorded on ticket.',
      },
      {
        id: 'sop-sw-renewal',
        title: 'Expiring Membership Tier & Prepaid Package Renewal Procedure',
        stepSummary: '1. Filter patrons in CRM 360 with Membership Tier expiry within 15 days. 2. Send WhatsApp renewal bonus offer. 3. Convert unused wallet balance or renew annual plan.',
        frequency: 'Weekly',
        ownerRole: 'Front Desk Receptionist',
        verificationHint: 'Updated membership tier expiry saved in CRM 360 profile.',
      },
    ],
    compliance: [
      {
        id: 'cmp-sw-gst',
        title: '18% Salon Service & Retail Cosmetics GST Serialization',
        authority: 'CBIC / GSTN',
        cadence: 'Monthly',
        mandatoryRule: 'Apply SAC 999722 (18% GST) on salon/spa services and HSN 3304 on retail skincare bottles with clean ITC matching.',
        verificationAction: 'Reconcile POS tickets with GSTR-1 B2C summary.',
      },
      {
        id: 'cmp-sw-hygiene',
        title: 'Municipal Health Trade License & Cosmetology Waste Compliance',
        authority: 'Municipal Corporation',
        cadence: 'Annual',
        mandatoryRule: 'Display active Health Trade License, sterilization logbook, and safe chemical disposal protocol.',
        verificationAction: 'Review license expiry in Statutory Compliance Calendar.',
      },
    ],
  },
};

function formatTaxMandate(
  taxCategory: string,
  sectorName: string
): string {
  switch (taxCategory) {
    case 'GST_PHARMA_12':
      return `Maintain batch-level 5%/12%/18% pharma HSN classification, Form 20/21 Drug License display, and GSTR-1 batch reconciliation for ${sectorName}.`;
    case 'GST_BULLION_3':
      return `Enforce 3% precious metal GST + 5% job-work ITC tracking, BIS HUID tagging, and PMLA PAN/KYC threshold audit for ${sectorName}.`;
    case 'GST_EXEMPT_EDU':
      return `Separate GST-exempt Notification 12/2017 educational tuition (SAC 9992) from taxable commercial add-ons in ${sectorName}.`;
    case 'GST_LUXURY_28':
      return `Apply accurate 18%/28% luxury & automotive HSN splits, E-Way Bill > ₹50k generation, and GSTR-3B ITC reconciliation for ${sectorName}.`;
    case 'GST_GOODS_18':
      return `Enforce HSN-coded B2B/B2C tax invoices, CGST+SGST vs. IGST place-of-supply accuracy, and E-Way Bill dispatch tracking for ${sectorName}.`;
    default:
      return `Maintain SAC/HSN GST invoice serialization, timely GSTR-1/3B reconciliation, and statutory Sec 194C/194J TDS compliance for ${sectorName}.`;
  }
}

function buildGenericSectorPlaybook(packId: IndustryPackId): SectorTemplateSeed {
  const pack = INDUSTRY_PACKS[packId];
  const branding = getIndustryBrandingPresets(packId);
  const custPl = branding.terminologyOverrides.customerPlural;
  const orderName = branding.terminologyOverrides.orderSingular;
  const taxNote = formatTaxMandate(pack.defaultTaxCategory, pack.name);

  return {
    sops: [
      {
        id: `sop-${packId}-1`,
        title: `${branding.shortLabel} ${orderName} Intake & QA SOP`,
        stepSummary: `1. Verify ${custPl.toLowerCase()} profile, GSTIN (if B2B), and delivery terms. 2. Lock pricing & scope before ${orderName.toLowerCase()} confirmation. 3. Dispatch confirmation receipt.`,
        frequency: 'Per Order',
        ownerRole: 'Operations Lead',
        verificationHint: `${orderName} logged with verified ${custPl.toLowerCase()} contact & tax split.`,
      },
      {
        id: `sop-${packId}-2`,
        title: 'QR Asset & Stock Reconciliation + Field Expense Audit SOP',
        stepSummary: `1. Scan warehouse SKUs & field equipment via Asset QR Engine on every handover. 2. Review field receipts tied to checked-in visits within 48 hours.`,
        frequency: 'Daily',
        ownerRole: 'Supervisor / Finance Desk',
        verificationHint: 'All daily movements & expense vouchers posted to Double-Entry GL.',
      },
      {
        id: `sop-${packId}-3`,
        title: 'Month-End Ledger Close & Receivables Follow-Up SOP',
        stepSummary: `1. Reconcile bank statement CSV transactions against journal entries. 2. Issue reminders for receivables > 15 days overdue.`,
        frequency: 'Monthly',
        ownerRole: 'Founder / Accountant',
        verificationHint: 'Trial Balance Debits === Credits & bank variance = ₹0.',
      },
    ],
    compliance: [
      {
        id: `cmp-${packId}-tax`,
        title: `${branding.shortLabel} GST & Sector Statutory Mandate`,
        authority: 'GSTN / Statutory Authority',
        cadence: 'Monthly / Quarterly',
        mandatoryRule: taxNote,
        verificationAction: 'Validate HSN/SAC splits and file GSTR-1 / GSTR-3B prior to due date.',
      },
      {
        id: `cmp-${packId}-tds`,
        title: 'TDS Deduction (Sec 194C / 194J / 194H) & Vendor 3-Way Match',
        authority: 'Income Tax Dept (TRACES)',
        cadence: 'Monthly Deposit (7th) / Quarterly 26Q',
        mandatoryRule: 'Verify vendor GSTIN & PAN status and deduct statutory TDS before releasing vendor payout.',
        verificationAction: 'Review AP Aging & Vendor Bill 3-Way Match status.',
      },
      {
        id: `cmp-${packId}-labor`,
        title: 'Shops & Establishments / PF & ESIC Attendance Audit',
        authority: 'Labour Dept / EPFO / ESIC',
        cadence: 'Monthly',
        mandatoryRule: 'Maintain tamper-proof check-in logs, leave approvals, and statutory wage registers.',
        verificationAction: 'Inspect HRMS security & payroll deductions before payrun.',
      },
    ],
  };
}

function hydrateSopSteps(sop: IndustrySopItem): IndustrySopStep[] {
  if (Array.isArray(sop.steps) && sop.steps.length > 0) {
    return sop.steps;
  }
  const chunks = sop.stepSummary
    .split(/\s*\d+\.\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (chunks.length >= 2) {
    return chunks.map((text, idx) => ({
      id: `${sop.id}-step-${idx + 1}`,
      stepNumber: idx + 1,
      title: `Step ${idx + 1} · ${text.split(/[.:]/)[0].slice(0, 48)}`,
      instruction: text,
      verificationCheck:
        idx === chunks.length - 1
          ? sop.verificationHint
          : `Confirm Step ${idx + 1} completed by ${sop.ownerRole}.`,
      estimatedMinutes: 4,
      ownerRole: sop.ownerRole,
    }));
  }

  return [
    {
      id: `${sop.id}-step-1`,
      stepNumber: 1,
      title: 'Preparation & Pre-Check',
      instruction: `Review source records and prerequisites for "${sop.title}".`,
      verificationCheck: `Assigned owner (${sop.ownerRole}) ready with verified inputs.`,
      estimatedMinutes: 3,
      ownerRole: sop.ownerRole,
    },
    {
      id: `${sop.id}-step-2`,
      stepNumber: 2,
      title: 'Core Procedure Execution',
      instruction: sop.stepSummary,
      verificationCheck: sop.verificationHint,
      estimatedMinutes: 5,
      ownerRole: sop.ownerRole,
    },
  ];
}

export function buildIndustryContextualPlaybook(
  packId?: string
): IndustryContextualPlaybook {
  const branding = getIndustryBrandingPresets(packId);
  const validId = branding.packId;
  const packDef = INDUSTRY_PACKS[validId];
  const seed = SECTOR_PLAYBOOK_OVERRIDES[validId] || buildGenericSectorPlaybook(validId);

  const hydratedSops: IndustrySopItem[] = seed.sops.map((sop) => ({
    ...sop,
    steps: hydrateSopSteps(sop),
  }));

  const sopLines = hydratedSops
    .map((s) => `- [${s.frequency}] ${s.title} (${s.ownerRole}): ${s.stepSummary}`)
    .join('\n');
  const compLines = seed.compliance
    .map((c) => `- ${c.title} [${c.authority} · ${c.cadence}]: ${c.mandatoryRule}`)
    .join('\n');

  const taxMandate = formatTaxMandate(packDef.defaultTaxCategory, packDef.name);

  const systemPromptBlock = [
    `INDUSTRY CONTEXTUAL ASSISTANT PROFILE:`,
    `- Active Industry Pack ID: ${validId} (${packDef.name})`,
    `- Customer/Party Terminology: ${branding.terminologyOverrides.customerPlural} | Primary Record: ${branding.terminologyOverrides.orderSingular}`,
    `- Statutory Note: ${taxMandate}`,
    `RECOMMENDED STANDARD OPERATING PROCEDURES (SOPs):`,
    sopLines,
    `MANDATORY COMPLIANCE CHECKLIST:`,
    compLines,
    `Guidance Rule: Prioritize giving structured, step-by-step SOPs and actionable Indian compliance checklists tailored to "${packDef.name}" using "${branding.terminologyOverrides.customerPlural}" terminology when asked about operations, audits, workflows, or regulations.`,
  ].join('\n');

  return {
    packId: validId,
    sectorName: packDef.name,
    shortLabel: branding.shortLabel,
    accentColor: branding.colorScheme.primary,
    iconName: branding.iconography.primaryIconName,
    customerTermPlural: branding.terminologyOverrides.customerPlural,
    orderTermSingular: branding.terminologyOverrides.orderSingular,
    suggestedSops: hydratedSops,
    complianceChecklist: seed.compliance,
    quickPrompts: [
      {
        label: `${branding.shortLabel} Daily SOPs`,
        prompt: `Provide the step-by-step daily Standard Operating Procedures (SOPs) for ${packDef.name}, including verification controls.`,
        kind: 'sop',
      },
      {
        label: `${branding.shortLabel} Compliance Checklist`,
        prompt: `List the mandatory regulatory & GST compliance checklist items for ${packDef.name} with filing cadences and verification actions.`,
        kind: 'compliance',
      },
      {
        label: `Audit Readiness for ${branding.terminologyOverrides.customerPlural}`,
        prompt: `What audit checks should supervisors run weekly for ${branding.terminologyOverrides.customerPlural} & ${branding.terminologyOverrides.orderSingular} workflows in ${packDef.name}?`,
        kind: 'audit',
      },
    ],
    systemPromptBlock,
  };
}

export function buildDeterministicIndustryAssistantReply(params: {
  packId?: string;
  userMessage: string;
}): string | null {
  const playbook = buildIndustryContextualPlaybook(params.packId);
  const q = String(params.userMessage || '').toLowerCase();

  const wantsCompliance =
    q.includes('compliance') ||
    q.includes('checklist') ||
    q.includes('gst') ||
    q.includes('statutory') ||
    q.includes('regulation') ||
    q.includes('license') ||
    q.includes('audit') ||
    q.includes('hallmark');
  const wantsSop =
    q.includes('sop') ||
    q.includes('procedure') ||
    q.includes('operating') ||
    q.includes('workflow') ||
    q.includes('process') ||
    q.includes('checklist') ||
    q.includes('batch release') ||
    q.includes('hallmarking') ||
    q.includes('step');

  if (!wantsCompliance && !wantsSop) {
    return null;
  }

  const sections: string[] = [
    `Industry Contextual Guidance — **${playbook.sectorName}** (\`${playbook.packId}\`)`,
  ];

  const matchedSpecificSop = playbook.suggestedSops.find((s) =>
    s.title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 4)
      .some((w) => q.includes(w))
  );

  if (wantsSop) {
    const sopsToFormat = matchedSpecificSop ? [matchedSpecificSop] : playbook.suggestedSops;
    sections.push(
      `Recommended Standard Operating Procedures (SOPs):\n` +
        sopsToFormat
          .map((s, i) => {
            const stepBlock = (s.steps || [])
              .map(
                (st) =>
                  `   Step ${st.stepNumber} — **${st.title}** (${st.ownerRole}, ~${st.estimatedMinutes}m): ${st.instruction}\n   Verify: ${st.verificationCheck}`
              )
              .join('\n');
            return `${i + 1}. **${s.title}** [${s.frequency} · ${s.ownerRole}]\n${stepBlock || `   ${s.stepSummary}`}\n   Final Gate: ${s.verificationHint}`;
          })
          .join('\n\n')
    );
  }

  if (wantsCompliance) {
    sections.push(
      `Mandatory Compliance Checklist:\n` +
        playbook.complianceChecklist
          .map(
            (c, i) =>
              `${i + 1}. **${c.title}** (${c.authority} — ${c.cadence})\n   Rule: ${c.mandatoryRule}\n   Action: ${c.verificationAction}`
          )
          .join('\n\n')
    );
  }

  return sections.join('\n\n');
}

