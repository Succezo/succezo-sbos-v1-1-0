export interface WarehouseLocation {
  id: string;
  name: string;
  code: string;
  city: string;
  country: string;
  address: string;
  type: 'freeport' | 'vault' | 'boutique' | 'salon';
  taxRate: number;
  currency: string;
  securityLevel: string;
  manager: string;
}

export interface ProductVariantItem {
  id: string;
  productId: string;
  name: string;
  sku: string;
  finish: string;
  material: string;
  priceDelta: number;
  stockByLocation: Record<string, number>;
  lowStockThreshold: number;
  binLocation?: string;
  binByLocation?: Record<string, string>;
}

export const DEFAULT_WAREHOUSE_BINS: string[] = [
  'VAULT-A1-01',
  'VAULT-A1-04',
  'RACK-B2-02',
  'RACK-B2-04',
  'SHELF-C1-08',
  'QUARANTINE-Q1',
];

export interface InventoryBatch {
  id: string;
  batchNumber: string;
  productId: string;
  variantId?: string;
  locationId: string;
  quantity: number;
  initialQuantity: number;
  manufactureDate: string;
  expiryDate: string;
  warrantyDueYear: number;
  supplierId: string;
  unitCost: number;
  landedCost: number;
  vaultSealId: string;
  qualityCertificateNumber: string;
  status: 'active' | 'quarantine' | 'depleted' | 'urgent_fefo';
}

export interface SupplierFulfillmentRecord {
  id: string;
  supplierId: string;
  poNumber: string;
  orderDate: string;
  expectedDeliveryDate: string;
  actualDeliveryDate: string;
  leadTimeDays: number;
  itemsCount: number;
  contractedCost: number;
  actualCost: number;
  variancePercentage: number;
  qualityScore: number;
  status: 'on_time' | 'delayed' | 'early';
}

export interface SupplierItem {
  id: string;
  name: string;
  code: string;
  category: string;
  contactName: string;
  email: string;
  phone: string;
  country: string;
  standardLeadTimeDays: number;
  averageLeadTimeDays: number;
  minOrderQuantity: number;
  paymentTerms: string;
  reliabilityScore: number;
  onTimeDeliveryRate: number;
  qualityInspectionRate: number;
  costVariancePercentage: number;
  linkedProductIds: string[];
  contractStatus: 'preferred' | 'active' | 'review';
  fulfillmentHistory: SupplierFulfillmentRecord[];
}

export interface ReplenishmentAlert {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  locationId: string;
  locationName: string;
  currentStock: number;
  threshold: number;
  suggestedPoUnits: number;
  supplierId: string;
  supplierName: string;
  priority: 'critical' | 'high' | 'medium';
  triggeredAt: string;
  status: 'pending' | 'po_generated' | 'dismissed';
}

export const WAREHOUSE_LOCATIONS: WarehouseLocation[] = [
  {
    id: 'loc-bom',
    name: 'Mumbai BKC Flagship Fulfillment Hub',
    code: 'BOM-BKC',
    city: 'Mumbai',
    country: 'India',
    address: 'Bandra Kurla Complex (BKC), G-Block, Mumbai 400051',
    type: 'boutique',
    taxRate: 0.18,
    currency: 'Rs.',
    securityLevel: 'Access-Controlled Commercial Warehouse',
    manager: 'Aarav Patel',
  },
  {
    id: 'loc-gva',
    name: 'Geneva European Logistics Hub',
    code: 'GVA-HUB',
    city: 'Geneva',
    country: 'Switzerland',
    address: 'Route du Grand-Lancy 6a, 1227 Carouge',
    type: 'freeport',
    taxRate: 0.081,
    currency: 'CHF',
    securityLevel: 'Bonded European Distribution Center',
    manager: 'Henri de Chantal',
  },
  {
    id: 'loc-zrh',
    name: 'Zurich Central Operations Office',
    code: 'ZRH-OPS',
    city: 'Zurich',
    country: 'Switzerland',
    address: 'Bahnhofstrasse 32, 8001 Zürich',
    type: 'salon',
    taxRate: 0.081,
    currency: 'CHF',
    securityLevel: 'Enterprise Dispatch Desk',
    manager: 'Beatrix Vontobel',
  },
  {
    id: 'loc-lon',
    name: 'London UK Commercial Hub',
    code: 'LON-HUB',
    city: 'London',
    country: 'United Kingdom',
    address: '14 New Bond Street, Mayfair, London W1S 3PF',
    type: 'boutique',
    taxRate: 0.20,
    currency: 'GBP',
    securityLevel: 'Insured Commercial Depot',
    manager: 'Julian Sterling',
  },
  {
    id: 'loc-nyc',
    name: 'New York North America Hub',
    code: 'NYC-HUB',
    city: 'New York',
    country: 'United States',
    address: '740 Fifth Avenue, New York, NY 10019',
    type: 'boutique',
    taxRate: 0.08875,
    currency: 'USD',
    securityLevel: 'Enterprise Hardware Staging Depot',
    manager: 'Eleanor Vance',
  },
  {
    id: 'loc-dxb',
    name: 'Dubai DIFC Regional Hub',
    code: 'DXB-DIFC',
    city: 'Dubai',
    country: 'United Arab Emirates',
    address: 'Gate Precinct 4, Level 5, DIFC, Dubai',
    type: 'salon',
    taxRate: 0.05,
    currency: 'AED',
    securityLevel: 'MENA Commercial Warehouse',
    manager: 'Tariq Al-Mansoor',
  },
  {
    id: 'loc-par',
    name: 'Paris EU Operations Center',
    code: 'PAR-EU',
    city: 'Paris',
    country: 'France',
    address: '18 Rue de la Paix, 75002 Paris',
    type: 'boutique',
    taxRate: 0.20,
    currency: 'EUR',
    securityLevel: 'Certified EU Fulfillment Hub',
    manager: 'Camille de Laurent',
  },
];

export const INITIAL_SUPPLIERS: SupplierItem[] = [
  {
    id: 'sup-gva-mech',
    name: 'Apex POS & Embedded Hardware Mfg Ltd',
    code: 'SUP-POS-IN',
    category: 'Smart POS Terminals, Thermal Printers & NFC Readers',
    contactName: 'Karthik Subramanian (Head of Supply)',
    email: 'k.subramanian@apex-hardware.in',
    phone: '+91 80 4120 7700',
    country: 'India',
    standardLeadTimeDays: 14,
    averageLeadTimeDays: 12.8,
    minOrderQuantity: 5,
    paymentTerms: 'Net 30 INR / NEFT',
    reliabilityScore: 98.8,
    onTimeDeliveryRate: 97.2,
    qualityInspectionRate: 99.4,
    costVariancePercentage: -0.4,
    linkedProductIds: ['prod-1', 'prod-2', 'prod-3'],
    contractStatus: 'preferred',
    fulfillmentHistory: [
      {
        id: 'rec-101',
        supplierId: 'sup-gva-mech',
        poNumber: 'PO-2026-081',
        orderDate: '2026-09-01',
        expectedDeliveryDate: '2026-09-15',
        actualDeliveryDate: '2026-09-13',
        leadTimeDays: 12,
        itemsCount: 15,
        contractedCost: 285000,
        actualCost: 283500,
        variancePercentage: -0.53,
        qualityScore: 100,
        status: 'early',
      },
      {
        id: 'rec-102',
        supplierId: 'sup-gva-mech',
        poNumber: 'PO-2026-094',
        orderDate: '2026-10-04',
        expectedDeliveryDate: '2026-10-18',
        actualDeliveryDate: '2026-10-17',
        leadTimeDays: 13,
        itemsCount: 10,
        contractedCost: 171000,
        actualCost: 171000,
        variancePercentage: 0.0,
        qualityScore: 99,
        status: 'on_time',
      },
    ],
  },
  {
    id: 'sup-valais-plat',
    name: 'Indus AutoID & Optical Scanners Co.',
    code: 'SUP-SCAN-BLR',
    category: '2D Barcode Scanners, RFID Tags & Label Media',
    contactName: 'Dr. Meenakshi Iyer',
    email: 'm.iyer@indus-autoid.in',
    phone: '+91 80 2234 8820',
    country: 'India',
    standardLeadTimeDays: 10,
    averageLeadTimeDays: 9.8,
    minOrderQuantity: 10,
    paymentTerms: 'Net 30 / LC',
    reliabilityScore: 99.4,
    onTimeDeliveryRate: 98.6,
    qualityInspectionRate: 100,
    costVariancePercentage: 1.2,
    linkedProductIds: ['prod-1', 'prod-2'],
    contractStatus: 'preferred',
    fulfillmentHistory: [
      {
        id: 'rec-201',
        supplierId: 'sup-valais-plat',
        poNumber: 'PO-2026-089',
        orderDate: '2026-09-15',
        expectedDeliveryDate: '2026-09-25',
        actualDeliveryDate: '2026-09-24',
        leadTimeDays: 9,
        itemsCount: 25,
        contractedCost: 95000,
        actualCost: 96140,
        variancePercentage: 1.2,
        qualityScore: 100,
        status: 'on_time',
      },
    ],
  },
  {
    id: 'sup-riviera-custody',
    name: 'Global Packaging & Thermal Roll Supply',
    code: 'SUP-MEDIA-MUM',
    category: '80mm Thermal Paper, Security Labels & Retail Packaging',
    contactName: 'Ramesh Deshmukh',
    email: 'r.deshmukh@globalpack.in',
    phone: '+91 22 4918 2000',
    country: 'India',
    standardLeadTimeDays: 7,
    averageLeadTimeDays: 7.4,
    minOrderQuantity: 50,
    paymentTerms: 'Net 15 INR',
    reliabilityScore: 94.6,
    onTimeDeliveryRate: 92.0,
    qualityInspectionRate: 98.0,
    costVariancePercentage: 0.8,
    linkedProductIds: ['prod-3', 'prod-4'],
    contractStatus: 'active',
    fulfillmentHistory: [
      {
        id: 'rec-301',
        supplierId: 'sup-riviera-custody',
        poNumber: 'PO-2026-072',
        orderDate: '2026-08-01',
        expectedDeliveryDate: '2026-08-08',
        actualDeliveryDate: '2026-08-09',
        leadTimeDays: 8,
        itemsCount: 100,
        contractedCost: 48000,
        actualCost: 48384,
        variancePercentage: 0.8,
        qualityScore: 98,
        status: 'delayed',
      },
    ],
  },
  {
    id: 'sup-quantum-compute',
    name: 'Helvetia Cloud & Edge Compute Systems',
    code: 'SUP-EDGE-ZRH',
    category: 'On-Premise Edge Servers, Routers & Gateway Appliances',
    contactName: 'Marcus Lindemann (VP Infrastructure)',
    email: 'm.lindemann@helvetia-compute.example',
    phone: '+41 44 990 1200',
    country: 'Switzerland',
    standardLeadTimeDays: 21,
    averageLeadTimeDays: 20.1,
    minOrderQuantity: 1,
    paymentTerms: 'Net 15 Bank Wire',
    reliabilityScore: 97.8,
    onTimeDeliveryRate: 96.5,
    qualityInspectionRate: 99.1,
    costVariancePercentage: -1.8,
    linkedProductIds: ['saas-1', 'saas-2'],
    contractStatus: 'preferred',
    fulfillmentHistory: [
      {
        id: 'rec-401',
        supplierId: 'sup-quantum-compute',
        poNumber: 'PO-2026-090',
        orderDate: '2026-09-20',
        expectedDeliveryDate: '2026-10-11',
        actualDeliveryDate: '2026-10-10',
        leadTimeDays: 20,
        itemsCount: 4,
        contractedCost: 320000,
        actualCost: 314240,
        variancePercentage: -1.8,
        qualityScore: 99,
        status: 'early',
      },
    ],
  },
];

export const INITIAL_BATCHES: InventoryBatch[] = [
  {
    id: 'batch-001',
    batchNumber: 'BATCH-2026-IN-01',
    productId: 'prod-1',
    variantId: 'var-horo-plat',
    locationId: 'loc-bom',
    quantity: 14,
    initialQuantity: 20,
    manufactureDate: '2026-02-14',
    expiryDate: '2026-11-28',
    warrantyDueYear: 2029,
    supplierId: 'sup-gva-mech',
    unitCost: 14500,
    landedCost: 15800,
    vaultSealId: 'LOT-BOM-99021',
    qualityCertificateNumber: 'BIS Hardware Cert #48102',
    status: 'urgent_fefo',
  },
  {
    id: 'batch-002',
    batchNumber: 'BATCH-2026-EU-02',
    productId: 'prod-1',
    variantId: 'var-horo-gold',
    locationId: 'loc-zrh',
    quantity: 8,
    initialQuantity: 12,
    manufactureDate: '2026-05-10',
    expiryDate: '2027-02-15',
    warrantyDueYear: 2029,
    supplierId: 'sup-gva-mech',
    unitCost: 15200,
    landedCost: 16500,
    vaultSealId: 'LOT-ZRH-88190',
    qualityCertificateNumber: 'ISO-9001 QA Cert #98124',
    status: 'active',
  },
  {
    id: 'batch-003',
    batchNumber: 'BATCH-2026-UK-03',
    productId: 'prod-1',
    variantId: 'var-horo-plat',
    locationId: 'loc-lon',
    quantity: 6,
    initialQuantity: 10,
    manufactureDate: '2026-08-01',
    expiryDate: '2027-05-30',
    warrantyDueYear: 2029,
    supplierId: 'sup-gva-mech',
    unitCost: 14800,
    landedCost: 16100,
    vaultSealId: 'LOT-LON-44120',
    qualityCertificateNumber: 'CE Compliance Cert #51902',
    status: 'active',
  },
  {
    id: 'batch-004',
    batchNumber: 'BATCH-2026-US-04',
    productId: 'prod-2',
    variantId: 'var-skelet-titan',
    locationId: 'loc-nyc',
    quantity: 12,
    initialQuantity: 15,
    manufactureDate: '2026-06-20',
    expiryDate: '2026-12-15',
    warrantyDueYear: 2029,
    supplierId: 'sup-valais-plat',
    unitCost: 4200,
    landedCost: 4650,
    vaultSealId: 'LOT-NYC-11204',
    qualityCertificateNumber: 'FCC Part-15QA #33981',
    status: 'urgent_fefo',
  },
  {
    id: 'batch-005',
    batchNumber: 'BATCH-2026-AE-05',
    productId: 'prod-2',
    variantId: 'var-skelet-plat',
    locationId: 'loc-dxb',
    quantity: 9,
    initialQuantity: 10,
    manufactureDate: '2026-07-15',
    expiryDate: '2027-04-10',
    warrantyDueYear: 2029,
    supplierId: 'sup-valais-plat',
    unitCost: 4900,
    landedCost: 5300,
    vaultSealId: 'LOT-DXB-77291',
    qualityCertificateNumber: 'GCC Compliance #34120',
    status: 'active',
  },
  {
    id: 'batch-006',
    batchNumber: 'BATCH-2026-FR-01',
    productId: 'prod-3',
    variantId: 'var-astro-meteorite',
    locationId: 'loc-par',
    quantity: 4,
    initialQuantity: 8,
    manufactureDate: '2026-03-30',
    expiryDate: '2026-11-22',
    warrantyDueYear: 2028,
    supplierId: 'sup-quantum-compute',
    unitCost: 28000,
    landedCost: 30400,
    vaultSealId: 'LOT-PAR-99381',
    qualityCertificateNumber: 'CE Edge Server #59102',
    status: 'urgent_fefo',
  },
];

export const INITIAL_VARIANTS: ProductVariantItem[] = [
  {
    id: 'var-horo-plat',
    productId: 'prod-1',
    name: 'Succezo Smart POS Pro · Dual-Screen WiFi + 4G',
    sku: 'SKU-SUZ-POS-PRO',
    finish: 'Matte Anodized Charcoal',
    material: 'Aluminum Chassis',
    priceDelta: 4500,
    stockByLocation: {
      'loc-gva': 4,
      'loc-zrh': 3,
      'loc-lon': 6,
      'loc-nyc': 0,
      'loc-dxb': 5,
      'loc-par': 2,
      'loc-bom': 14,
    },
    lowStockThreshold: 5,
    binLocation: 'VAULT-A1-01',
    binByLocation: {
      'loc-bom': 'VAULT-A1-01',
      'loc-gva': 'VAULT-A1-04',
      'loc-zrh': 'RACK-B2-02',
    },
  },
  {
    id: 'var-horo-gold',
    productId: 'prod-1',
    name: 'Succezo Countertop POS Lite · WiFi Edition',
    sku: 'SKU-SUZ-POS-LITE',
    finish: 'Satin Slate',
    material: 'Reinforced Polymer',
    priceDelta: 0,
    stockByLocation: {
      'loc-gva': 5,
      'loc-zrh': 8,
      'loc-lon': 4,
      'loc-nyc': 6,
      'loc-dxb': 5,
      'loc-par': 3,
      'loc-bom': 12,
    },
    lowStockThreshold: 4,
    binLocation: 'VAULT-A1-04',
    binByLocation: {
      'loc-bom': 'VAULT-A1-04',
      'loc-gva': 'RACK-B2-02',
    },
  },
  {
    id: 'var-skelet-titan',
    productId: 'prod-2',
    name: '2D Wireless Barcode & QR Scanner · USB/BT',
    sku: 'SKU-SUZ-SCAN-2D',
    finish: 'Industrial Graphite',
    material: 'IP54 Polycarbonate',
    priceDelta: 0,
    stockByLocation: {
      'loc-gva': 6,
      'loc-zrh': 4,
      'loc-lon': 3,
      'loc-nyc': 12,
      'loc-dxb': 5,
      'loc-par': 4,
      'loc-bom': 18,
    },
    lowStockThreshold: 5,
    binLocation: 'RACK-B2-02',
    binByLocation: {
      'loc-bom': 'RACK-B2-02',
      'loc-nyc': 'RACK-B2-04',
    },
  },
  {
    id: 'var-skelet-plat',
    productId: 'prod-2',
    name: 'Omnidirectional Countertop Scanner + NFC Dock',
    sku: 'SKU-SUZ-SCAN-NFC',
    finish: 'Brushed Steel Trim',
    material: 'Alloy + Gorilla Glass',
    priceDelta: 2200,
    stockByLocation: {
      'loc-gva': 3,
      'loc-zrh': 0,
      'loc-lon': 4,
      'loc-nyc': 2,
      'loc-dxb': 9,
      'loc-par': 2,
      'loc-bom': 7,
    },
    lowStockThreshold: 4,
    binLocation: 'RACK-B2-04',
    binByLocation: {
      'loc-bom': 'RACK-B2-04',
    },
  },
  {
    id: 'var-astro-meteorite',
    productId: 'prod-3',
    name: 'Succezo Local AI Edge Appliance (Ollama Ready)',
    sku: 'SKU-SUZ-EDGE-AI',
    finish: 'Rackmount Brushed Aluminum',
    material: '1U Anodized Steel',
    priceDelta: 15000,
    stockByLocation: {
      'loc-gva': 0,
      'loc-zrh': 2,
      'loc-lon': 1,
      'loc-nyc': 2,
      'loc-dxb': 1,
      'loc-par': 4,
      'loc-bom': 5,
    },
    lowStockThreshold: 2,
    binLocation: 'SHELF-C1-08',
    binByLocation: {
      'loc-bom': 'SHELF-C1-08',
      'loc-par': 'VAULT-A1-01',
    },
  },
];

export const INITIAL_REPLENISHMENT_ALERTS: ReplenishmentAlert[] = [
  {
    id: 'alert-01',
    productId: 'prod-1',
    productName: 'Succezo Smart POS Pro (Dual-Screen WiFi + 4G)',
    sku: 'SKU-SUZ-POS-PRO',
    locationId: 'loc-nyc',
    locationName: 'New York North America Hub',
    currentStock: 0,
    threshold: 5,
    suggestedPoUnits: 10,
    supplierId: 'sup-gva-mech',
    supplierName: 'Apex POS & Embedded Hardware Mfg Ltd',
    priority: 'critical',
    triggeredAt: '2026-11-07 14:30',
    status: 'pending',
  },
  {
    id: 'alert-02',
    productId: 'prod-2',
    productName: 'Omnidirectional Countertop Scanner + NFC Dock',
    sku: 'SKU-SUZ-SCAN-NFC',
    locationId: 'loc-zrh',
    locationName: 'Zurich Central Operations Office',
    currentStock: 0,
    threshold: 4,
    suggestedPoUnits: 8,
    supplierId: 'sup-valais-plat',
    supplierName: 'Indus AutoID & Optical Scanners Co.',
    priority: 'high',
    triggeredAt: '2026-11-08 06:15',
    status: 'pending',
  },
  {
    id: 'alert-03',
    productId: 'prod-3',
    productName: 'Succezo Local AI Edge Appliance (Ollama Ready)',
    sku: 'SKU-SUZ-EDGE-AI',
    locationId: 'loc-gva',
    locationName: 'Geneva European Logistics Hub',
    currentStock: 0,
    threshold: 2,
    suggestedPoUnits: 4,
    supplierId: 'sup-quantum-compute',
    supplierName: 'Helvetia Cloud & Edge Compute Systems',
    priority: 'critical',
    triggeredAt: '2026-11-08 07:00',
    status: 'pending',
  },
];

// Helper: First-Expiry-First-Out (FEFO) Sort
export function sortBatchesByFEFO(batches: InventoryBatch[]): InventoryBatch[] {
  return [...batches].sort((a, b) => {
    const dateA = new Date(a.expiryDate).getTime();
    const dateB = new Date(b.expiryDate).getTime();
    return dateA - dateB;
  });
}

// Helper: Calculate days remaining until warranty / calibration date
export function getDaysUntilExpiry(expiryDateStr: string): number {
  const now = new Date('2026-11-08');
  const target = new Date(expiryDateStr);
  const diffTime = target.getTime() - now.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}
