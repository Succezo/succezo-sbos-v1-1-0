import { CustomerProfile360, SalesPipelineStage } from '../types';
import { getDefaultSectorCustomFieldsMap } from './sectorModuleCustomization';

export type CustomerImportFieldKey =
  | 'ignore'
  | 'name'
  | 'email'
  | 'phone'
  | 'company'
  | 'tier'
  | 'stage'
  | 'dealValue'
  | 'address'
  | 'assignedStaff'
  | 'acquisitionSource'
  | 'tags'
  | 'notes';

export interface BulkLeadTargetFieldMeta {
  key: CustomerImportFieldKey;
  label: string;
  required?: boolean;
}

export const BULK_LEAD_TARGET_FIELDS: BulkLeadTargetFieldMeta[] = [
  { key: 'ignore', label: 'Ignore Column' },
  { key: 'name', label: 'Full Name (name)', required: true },
  { key: 'email', label: 'Email Address (email)', required: true },
  { key: 'phone', label: 'Phone / Mobile (phone)', required: true },
  { key: 'company', label: 'Company / Organization (company)' },
  { key: 'tier', label: 'Tier (VIP / Enterprise / Patron / Prospect)' },
  { key: 'stage', label: 'Pipeline Stage (stage)' },
  { key: 'dealValue', label: 'Estimated Deal Value INR (dealValue)' },
  { key: 'address', label: 'Address / City (address)' },
  { key: 'assignedStaff', label: 'Assigned Staff (assignedStaff)' },
  { key: 'acquisitionSource', label: 'Lead Source (acquisitionSource)' },
  { key: 'tags', label: 'Tags (tags)' },
  { key: 'notes', label: 'Notes / Context (notes)' },
];

export interface ParsedCsvDocument {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseBulkLeadCsvText(csvText: string): ParsedCsvDocument {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { headers: [], rows: [] };
  }

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        matrix.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        matrix.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    matrix.push(currentRow);
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const rawHeaders = matrix[0].map((h, idx) => h.trim() || `Column_${idx + 1}`);
  const headers: string[] = [];
  const seenHeaderCounts = new Map<string, number>();

  for (const h of rawHeaders) {
    const count = seenHeaderCounts.get(h) || 0;
    seenHeaderCounts.set(h, count + 1);
    headers.push(count === 0 ? h : `${h} (${count + 1})`);
  }

  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const rowVals = matrix[r];
    if (rowVals.every((cell) => cell.trim() === '')) continue;
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = rowVals[idx] !== undefined ? rowVals[idx].trim() : '';
    });
    rows.push(obj);
  }

  return { headers, rows };
}

function normalizeHeaderToken(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const COLUMN_ALIAS_MAP: Array<{ field: CustomerImportFieldKey; tokens: string[] }> = [
  {
    field: 'name',
    tokens: ['name', 'fullname', 'contactname', 'leadname', 'customername', 'patronname', 'clientname', 'person'],
  },
  {
    field: 'email',
    tokens: ['email', 'emailaddress', 'workemail', 'mail', 'contactemail', 'primaryemail'],
  },
  {
    field: 'phone',
    tokens: ['phone', 'phonenumber', 'mobile', 'mobilenumber', 'tel', 'telephone', 'whatsapp', 'contactnumber', 'cell'],
  },
  {
    field: 'company',
    tokens: ['company', 'companyname', 'organization', 'org', 'business', 'businessname', 'firm', 'account', 'office'],
  },
  {
    field: 'tier',
    tokens: ['tier', 'viptier', 'customertier', 'segment', 'category', 'prioritytier'],
  },
  {
    field: 'stage',
    tokens: ['stage', 'pipelinestage', 'dealstage', 'status', 'leadstage'],
  },
  {
    field: 'dealValue',
    tokens: ['dealvalue', 'value', 'estimatedvalue', 'budget', 'mandatevalue', 'amount', 'revenue', 'dealvalueinr', 'expectedvalue'],
  },
  {
    field: 'address',
    tokens: ['address', 'city', 'location', 'billingaddress', 'street', 'region'],
  },
  {
    field: 'assignedStaff',
    tokens: ['assignedstaff', 'owner', 'rep', 'salesrep', 'curator', 'assignedto', 'staff'],
  },
  {
    field: 'acquisitionSource',
    tokens: ['acquisitionsource', 'source', 'leadsource', 'channel', 'campaign', 'origin'],
  },
  {
    field: 'tags',
    tokens: ['tags', 'labels', 'keywords', 'interests'],
  },
  {
    field: 'notes',
    tokens: ['notes', 'note', 'remarks', 'comments', 'description', 'message', 'requirement'],
  },
];

export function autoDetectCsvColumnMapping(
  headers: string[]
): Record<string, CustomerImportFieldKey> {
  const mapping: Record<string, CustomerImportFieldKey> = {};
  const usedTargets = new Set<CustomerImportFieldKey>();

  for (const header of headers) {
    const token = normalizeHeaderToken(header);
    let matched: CustomerImportFieldKey = 'ignore';

    for (const rule of COLUMN_ALIAS_MAP) {
      if (usedTargets.has(rule.field)) continue;
      if (rule.tokens.includes(token)) {
        matched = rule.field;
        usedTargets.add(rule.field);
        break;
      }
    }

    // Partial match pass if no exact token match was found
    if (matched === 'ignore') {
      for (const rule of COLUMN_ALIAS_MAP) {
        if (usedTargets.has(rule.field)) continue;
        if (rule.tokens.some((t) => t.length >= 4 && token.includes(t))) {
          matched = rule.field;
          usedTargets.add(rule.field);
          break;
        }
      }
    }

    mapping[header] = matched;
  }

  return mapping;
}

export interface ContactValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  normalizedName: string;
  normalizedEmail: string;
  normalizedPhone: string;
  phoneDigitsKey: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

export function normalizePhoneDigits(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function validateLeadContactInfo(input: {
  name?: string;
  email?: string;
  phone?: string;
}): ContactValidationResult {
  const normalizedName = String(input.name || '').trim();
  const normalizedEmail = String(input.email || '').trim().toLowerCase();
  const rawPhone = String(input.phone || '').trim();
  const phoneDigitsOnly = rawPhone.replace(/\D/g, '');
  const errors: string[] = [];
  const warnings: string[] = [];

  if (normalizedName.length < 2) {
    errors.push('Contact name is missing or too short (min 2 chars).');
  }

  if (!normalizedEmail && !rawPhone) {
    errors.push('At least one valid email address or phone number is required.');
  }

  if (normalizedEmail) {
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      errors.push(`Invalid email format "${normalizedEmail}".`);
    }
  } else if (rawPhone) {
    warnings.push('Missing email — record relies on phone contact only.');
  }

  if (rawPhone) {
    if (/[a-zA-Z]{2,}/.test(rawPhone)) {
      errors.push(`Phone contains non-numeric text "${rawPhone}".`);
    } else if (phoneDigitsOnly.length < 7 || phoneDigitsOnly.length > 15) {
      errors.push(`Phone "${rawPhone}" must have 7–15 digits.`);
    }
  } else if (normalizedEmail) {
    warnings.push('Missing phone number.');
  }

  const normalizedPhone = rawPhone
    ? phoneDigitsOnly.length === 10
      ? `+91 ${phoneDigitsOnly.slice(0, 5)} ${phoneDigitsOnly.slice(5)}`
      : rawPhone
    : '';

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    normalizedName,
    normalizedEmail,
    normalizedPhone,
    phoneDigitsKey: normalizePhoneDigits(rawPhone),
  };
}

function normalizeCustomerTier(
  rawTier: string | undefined,
  fallback: CustomerProfile360['tier']
): CustomerProfile360['tier'] {
  const clean = String(rawTier || '').trim().toLowerCase();
  if (clean.includes('vip')) return 'VIP';
  if (clean.includes('enterprise') || clean.includes('b2b') || clean.includes('corp')) return 'Enterprise';
  if (clean.includes('patron')) return 'Patron';
  if (clean.includes('prospect') || clean.includes('lead')) return 'Prospect';
  return fallback;
}

function normalizePipelineStage(
  rawStage: string | undefined,
  fallback: SalesPipelineStage
): SalesPipelineStage {
  const clean = String(rawStage || '').trim().toLowerCase();
  if (clean === 'won' || clean.includes('closed won') || clean.includes('converted')) return 'won';
  if (clean.includes('negotiat')) return 'negotiation';
  if (clean.includes('propos') || clean.includes('quote')) return 'proposal';
  if (clean.includes('discov') || clean.includes('qualif')) return 'discovery';
  if (clean === 'lead' || clean.includes('new') || clean.includes('inquir')) return 'lead';
  return fallback;
}

function parseDealValueNumber(rawVal: string | undefined): number {
  if (!rawVal) return 0;
  const cleaned = String(rawVal).replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

export interface EvaluatedBulkLeadRow {
  rowIndex: number;
  raw: Record<string, string>;
  status: 'ready' | 'duplicate' | 'invalid';
  validation: ContactValidationResult;
  duplicateReason?: string;
  customer: CustomerProfile360 | null;
}

export interface BulkLeadImportEvaluation {
  totalRows: number;
  readyCount: number;
  duplicateCount: number;
  invalidCount: number;
  rows: EvaluatedBulkLeadRow[];
  readyCustomers: CustomerProfile360[];
}

export function evaluateBulkLeadCsvImport(params: {
  rows: Record<string, string>[];
  mapping: Record<string, CustomerImportFieldKey>;
  existingCustomers: CustomerProfile360[];
  industryPackId?: string;
  defaultTier?: CustomerProfile360['tier'];
  defaultStage?: SalesPipelineStage;
  defaultAssignedStaff?: string;
}): BulkLeadImportEvaluation {
  const {
    rows,
    mapping,
    existingCustomers,
    industryPackId,
    defaultTier = 'Prospect',
    defaultStage = 'lead',
    defaultAssignedStaff = 'Account Team',
  } = params;

  const existingEmails = new Set(
    existingCustomers
      .map((c) => String(c.email || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const existingPhones = new Set(
    existingCustomers
      .map((c) => normalizePhoneDigits(c.phone || ''))
      .filter((d) => d.length >= 7)
  );

  const batchEmails = new Set<string>();
  const batchPhones = new Set<string>();
  const evaluatedRows: EvaluatedBulkLeadRow[] = [];
  const readyCustomers: CustomerProfile360[] = [];

  rows.forEach((rawRow, idx) => {
    const mappedValues: Partial<Record<CustomerImportFieldKey, string>> = {};
    for (const [csvCol, targetField] of Object.entries(mapping)) {
      if (targetField === 'ignore') continue;
      const val = String(rawRow[csvCol] ?? '').trim();
      if (!val) continue;
      if (!mappedValues[targetField]) {
        mappedValues[targetField] = val;
      }
    }

    const validation = validateLeadContactInfo({
      name: mappedValues.name,
      email: mappedValues.email,
      phone: mappedValues.phone,
    });

    if (!validation.valid) {
      evaluatedRows.push({
        rowIndex: idx + 1,
        raw: rawRow,
        status: 'invalid',
        validation,
        customer: null,
      });
      return;
    }

    let duplicateReason: string | undefined;
    if (validation.normalizedEmail && existingEmails.has(validation.normalizedEmail)) {
      duplicateReason = `Email "${validation.normalizedEmail}" already exists in CRM.`;
    } else if (validation.phoneDigitsKey.length >= 7 && existingPhones.has(validation.phoneDigitsKey)) {
      duplicateReason = `Phone "${validation.normalizedPhone}" matches an existing CRM contact.`;
    } else if (validation.normalizedEmail && batchEmails.has(validation.normalizedEmail)) {
      duplicateReason = `Duplicate email "${validation.normalizedEmail}" inside CSV upload.`;
    } else if (validation.phoneDigitsKey.length >= 7 && batchPhones.has(validation.phoneDigitsKey)) {
      duplicateReason = `Duplicate phone "${validation.normalizedPhone}" inside CSV upload.`;
    }

    const tier = normalizeCustomerTier(mappedValues.tier, defaultTier);
    const stage = normalizePipelineStage(mappedValues.stage, defaultStage);
    const dealValue = parseDealValueNumber(mappedValues.dealValue) || 50000;
    const company =
      mappedValues.company || `${validation.normalizedName} Enterprise`;
    const parsedTags = mappedValues.tags
      ? mappedValues.tags
          .split(/[;|]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : ['Bulk CSV Import'];
    if (!parsedTags.includes('Bulk CSV Import')) {
      parsedTags.push('Bulk CSV Import');
    }

    const nowIso = new Date().toISOString();
    const customer: CustomerProfile360 = {
      id: `cust-csv-${Date.now().toString(36)}-${idx + 1}`,
      name: validation.normalizedName,
      email:
        validation.normalizedEmail ||
        `${validation.phoneDigitsKey || idx + 1}@lead.succezo.local`,
      phone: validation.normalizedPhone || 'Not provided',
      company,
      tier,
      lifetimeValue: 0,
      stage,
      dealValue,
      preferredCurrency: 'INR',
      expectedCloseDate: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
      acquisitionSource: mappedValues.acquisitionSource || 'CSV Bulk Lead Import',
      address: mappedValues.address || '',
      assignedStaff: mappedValues.assignedStaff || defaultAssignedStaff,
      tags: parsedTags,
      notes: mappedValues.notes || 'Imported via CRM Bulk Lead CSV Importer.',
      lastContact: 'Just now',
      leadScore: validation.normalizedEmail && validation.normalizedPhone ? 76 : 62,
      sectorCustomFields: getDefaultSectorCustomFieldsMap(industryPackId),
      deals: [
        {
          id: `deal-csv-${Date.now().toString(36)}-${idx + 1}`,
          title: `${company} Lead Mandate`,
          value: dealValue,
          probability: stage === 'won' ? 100 : stage === 'negotiation' ? 80 : stage === 'proposal' ? 60 : stage === 'discovery' ? 35 : 20,
          stage,
          expectedClose: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
        },
      ],
      timeline: [
        {
          id: `evt-csv-${Date.now().toString(36)}-${idx + 1}`,
          type: 'inquiry',
          title: 'Lead Imported via CSV Bulk Upload',
          detail: `Validated contact (${validation.normalizedEmail || validation.normalizedPhone}) from CSV row #${idx + 1}.`,
          timestamp: nowIso,
          actor: mappedValues.assignedStaff || defaultAssignedStaff,
        },
      ],
    };

    if (duplicateReason) {
      evaluatedRows.push({
        rowIndex: idx + 1,
        raw: rawRow,
        status: 'duplicate',
        validation,
        duplicateReason,
        customer,
      });
      return;
    }

    if (validation.normalizedEmail) batchEmails.add(validation.normalizedEmail);
    if (validation.phoneDigitsKey.length >= 7) batchPhones.add(validation.phoneDigitsKey);

    readyCustomers.push(customer);
    evaluatedRows.push({
      rowIndex: idx + 1,
      raw: rawRow,
      status: 'ready',
      validation,
      customer,
    });
  });

  const duplicateCount = evaluatedRows.filter((r) => r.status === 'duplicate').length;
  const invalidCount = evaluatedRows.filter((r) => r.status === 'invalid').length;

  return {
    totalRows: rows.length,
    readyCount: readyCustomers.length,
    duplicateCount,
    invalidCount,
    rows: evaluatedRows,
    readyCustomers,
  };
}

export function buildSampleBulkLeadCsvTemplate(): string {
  const lines = [
    'Full Name,Work Email,Mobile Number,Company,Tier,Pipeline Stage,Deal Value,City,Lead Source,Tags,Notes',
    '"Rohan Kulkarni","rohan.kulkarni@apexforge.in","+91 98201 44556","Apex Forge Precision","Enterprise","discovery","240000","Pune","Trade Expo 2026","Machining;Q4","Requested multi-unit quotation and CNC schedule"',
    '"Nandini Iyer","nandini@bloomwellness.in","+91 98450 77889","Bloom Holistic Spa","VIP","proposal","120000","Bengaluru","Referral","Wellness;Retainer","Looking for annual membership & POS billing setup"',
    '"Kabir Malhotra","kabir@northstarinfra.com","+91 98112 33001","Northstar Developers","Patron","lead","480000","Gurugram","Website Inquiry","Real Estate;BOQ","Need site BOQ tracking across 3 active towers"',
  ];
  return '\uFEFF' + lines.join('\r\n');
}
