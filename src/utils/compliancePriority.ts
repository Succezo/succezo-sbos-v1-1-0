import {
  BusinessEntityType,
  ComplianceCategory,
  ComplianceItem,
  CompliancePriorityLevel,
} from '../types';
import type { IndustryPackId } from '../data/industryPacks';
import { buildIndustryContextualPlaybook } from './industryContextualAssistant';
import type { CsvColumnDef } from './dataPortability';

export type CompliancePriorityTier =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'completed';

export interface PrioritizedComplianceItem extends ComplianceItem {
  effectiveStatus: 'overdue' | 'upcoming' | 'in_progress' | 'filed';
  daysRemaining: number;
  priorityRank: number;
  priorityTier: CompliancePriorityTier;
  priorityLevel: CompliancePriorityLevel | 'Completed';
  priorityLabel: string;
}

export interface CompliancePriorityVisualScheme {
  tier: CompliancePriorityTier;
  label: CompliancePriorityLevel | 'Completed';
  rowBgClass: string;
  rowBorderClass: string;
  textClass: string;
  badgeBgClass: string;
  badgeBorderClass: string;
}

export function getCompliancePriorityVisuals(
  tier: CompliancePriorityTier
): CompliancePriorityVisualScheme {
  switch (tier) {
    case 'critical':
      return {
        tier: 'critical',
        label: 'Critical',
        rowBgClass: 'bg-rose-50/75 dark:bg-rose-950/25 hover:bg-rose-50 dark:hover:bg-rose-950/35',
        rowBorderClass: 'border-rose-200 dark:border-rose-900/70',
        textClass: 'text-rose-800 dark:text-rose-300',
        badgeBgClass: 'bg-rose-100/90 dark:bg-rose-950/60',
        badgeBorderClass: 'border-rose-300 dark:border-rose-800',
      };
    case 'high':
      return {
        tier: 'high',
        label: 'High',
        rowBgClass: 'bg-amber-50/75 dark:bg-amber-950/20 hover:bg-amber-50 dark:hover:bg-amber-950/30',
        rowBorderClass: 'border-amber-200 dark:border-amber-900/60',
        textClass: 'text-amber-800 dark:text-amber-300',
        badgeBgClass: 'bg-amber-100/90 dark:bg-amber-950/60',
        badgeBorderClass: 'border-amber-300 dark:border-amber-800',
      };
    case 'medium':
      return {
        tier: 'medium',
        label: 'Medium',
        rowBgClass: 'bg-sky-50/65 dark:bg-sky-950/20 hover:bg-sky-50 dark:hover:bg-sky-950/30',
        rowBorderClass: 'border-sky-200 dark:border-sky-900/60',
        textClass: 'text-sky-800 dark:text-sky-300',
        badgeBgClass: 'bg-sky-100/90 dark:bg-sky-950/60',
        badgeBorderClass: 'border-sky-300 dark:border-sky-800',
      };
    case 'low':
      return {
        tier: 'low',
        label: 'Low',
        rowBgClass: 'bg-slate-50/70 dark:bg-slate-900/35 hover:bg-slate-100/70 dark:hover:bg-slate-900/50',
        rowBorderClass: 'border-slate-200 dark:border-slate-800',
        textClass: 'text-slate-700 dark:text-slate-300',
        badgeBgClass: 'bg-slate-100 dark:bg-slate-900',
        badgeBorderClass: 'border-slate-300 dark:border-slate-700',
      };
    case 'completed':
    default:
      return {
        tier: 'completed',
        label: 'Completed',
        rowBgClass: 'bg-emerald-50/50 dark:bg-emerald-950/15 hover:bg-emerald-50/75 dark:hover:bg-emerald-950/25',
        rowBorderClass: 'border-emerald-200 dark:border-emerald-900/50',
        textClass: 'text-emerald-800 dark:text-emerald-300',
        badgeBgClass: 'bg-emerald-100/80 dark:bg-emerald-950/50',
        badgeBorderClass: 'border-emerald-300 dark:border-emerald-800',
      };
  }
}

function diffDaysIso(targetIso: string, referenceIso: string): number {
  const target = new Date(`${targetIso.slice(0, 10)}T00:00:00Z`).getTime();
  const ref = new Date(`${referenceIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(target) || !Number.isFinite(ref)) return 0;
  return Math.round((target - ref) / 86_400_000);
}

function resolvePriorityFromOverride(
  priority: CompliancePriorityLevel,
  daysRemaining: number,
  effectiveStatus: 'overdue' | 'upcoming' | 'in_progress'
): Pick<
  PrioritizedComplianceItem,
  'priorityRank' | 'priorityTier' | 'priorityLevel' | 'priorityLabel'
> {
  const scheduleSuffix =
    daysRemaining < 0
      ? `Overdue ${Math.abs(daysRemaining)}d`
      : daysRemaining === 0
      ? 'Due Today'
      : `Due in ${daysRemaining}d`;

  switch (priority) {
    case 'Critical':
      return {
        priorityRank: 1,
        priorityTier: 'critical',
        priorityLevel: 'Critical',
        priorityLabel: `Critical · ${effectiveStatus === 'overdue' ? scheduleSuffix : scheduleSuffix}`,
      };
    case 'High':
      return {
        priorityRank: 2,
        priorityTier: 'high',
        priorityLevel: 'High',
        priorityLabel: `High · ${scheduleSuffix}`,
      };
    case 'Medium':
      return {
        priorityRank: 3,
        priorityTier: 'medium',
        priorityLevel: 'Medium',
        priorityLabel: `Medium · ${scheduleSuffix}`,
      };
    case 'Low':
    default:
      return {
        priorityRank: 4,
        priorityTier: 'low',
        priorityLevel: 'Low',
        priorityLabel: `Low · ${scheduleSuffix}`,
      };
  }
}

export function prioritizeComplianceItems(
  items: ComplianceItem[],
  referenceDateIso: string = new Date().toISOString().slice(0, 10)
): PrioritizedComplianceItem[] {
  const enriched = items.map((item): PrioritizedComplianceItem => {
    const daysRemaining = diffDaysIso(item.dueDate, referenceDateIso);
    if (item.status === 'filed') {
      return {
        ...item,
        effectiveStatus: 'filed',
        daysRemaining,
        priorityRank: 5,
        priorityTier: 'completed',
        priorityLevel: 'Completed',
        priorityLabel: 'Completed',
      };
    }

    const effectiveStatus: 'overdue' | 'upcoming' | 'in_progress' =
      daysRemaining < 0 || item.status === 'overdue'
        ? 'overdue'
        : item.status === 'in_progress'
        ? 'in_progress'
        : 'upcoming';

    if (item.priority) {
      const explicit = resolvePriorityFromOverride(
        item.priority,
        daysRemaining,
        effectiveStatus
      );
      return {
        ...item,
        effectiveStatus,
        daysRemaining,
        ...explicit,
      };
    }

    if (effectiveStatus === 'overdue') {
      const overdueDays = Math.abs(Math.min(daysRemaining, -1));
      return {
        ...item,
        effectiveStatus: 'overdue',
        daysRemaining,
        priorityRank: 1,
        priorityTier: 'critical',
        priorityLevel: 'Critical',
        priorityLabel: `Critical · Overdue ${overdueDays}d`,
      };
    }

    if (daysRemaining <= 7) {
      return {
        ...item,
        effectiveStatus,
        daysRemaining,
        priorityRank: 2,
        priorityTier: 'high',
        priorityLevel: 'High',
        priorityLabel:
          daysRemaining === 0
            ? 'High · Due Today'
            : `High · Due in ${daysRemaining}d`,
      };
    }

    if (item.status === 'in_progress' || daysRemaining <= 30) {
      return {
        ...item,
        effectiveStatus,
        daysRemaining,
        priorityRank: 3,
        priorityTier: 'medium',
        priorityLevel: 'Medium',
        priorityLabel: `Medium · Due in ${daysRemaining}d`,
      };
    }

    return {
      ...item,
      effectiveStatus: 'upcoming',
      daysRemaining,
      priorityRank: 4,
      priorityTier: 'low',
      priorityLevel: 'Low',
      priorityLabel: `Low · Due in ${daysRemaining}d`,
    };
  });

  return enriched.sort((a, b) => {
    if (a.priorityRank !== b.priorityRank) {
      return a.priorityRank - b.priorityRank;
    }
    if (a.effectiveStatus === 'filed' && b.effectiveStatus === 'filed') {
      return (b.completedAt || '').localeCompare(a.completedAt || '');
    }
    const dateCmp = a.dueDate.localeCompare(b.dueDate);
    if (dateCmp !== 0) return dateCmp;
    return (b.estimatedPayableINR || 0) - (a.estimatedPayableINR || 0);
  });
}

export function getPendingPrioritizedComplianceItems(
  items: ComplianceItem[],
  referenceDateIso: string = new Date().toISOString().slice(0, 10)
): PrioritizedComplianceItem[] {
  return prioritizeComplianceItems(items, referenceDateIso).filter(
    (item) => item.effectiveStatus !== 'filed'
  );
}

export function markComplianceItemCompleted(
  item: ComplianceItem,
  options?: {
    referenceNumber?: string;
    proofNote?: string;
    completedAt?: string;
  }
): ComplianceItem {
  const timestamp = options?.completedAt || new Date().toISOString();
  const cleanRef = (options?.referenceNumber || '').trim();
  const cleanProof = (options?.proofNote || '').trim();
  return {
    ...item,
    status: 'filed',
    completedAt: timestamp,
    referenceNumber:
      cleanRef || item.referenceNumber || `ARN-${Date.now().toString().slice(-6)}`,
    proofNote: cleanProof || item.proofNote || 'Marked completed in Compliance Priority Queue',
  };
}

export function reopenComplianceItem(
  item: ComplianceItem,
  referenceDateIso: string = new Date().toISOString().slice(0, 10)
): ComplianceItem {
  const isOverdue = item.dueDate < referenceDateIso;
  const { completedAt: _removed, ...rest } = item;
  return {
    ...rest,
    status: isOverdue ? 'overdue' : 'upcoming',
  };
}

export type ComplianceStatusBucket = 'pending' | 'in_progress' | 'completed';

export interface ComplianceStatusDonutSlice {
  statusKey: ComplianceStatusBucket;
  label: 'Pending' | 'In Progress' | 'Completed';
  description: string;
  count: number;
  payableINR: number;
  percentage: number;
  color: string;
}

export interface ComplianceStatusDonutBreakdown {
  slices: ComplianceStatusDonutSlice[];
  chartSlices: ComplianceStatusDonutSlice[];
  totalCount: number;
  completionRatePercent: number;
}

export function matchesComplianceStatusBucket(
  item: PrioritizedComplianceItem,
  bucket: 'all' | ComplianceStatusBucket
): boolean {
  if (bucket === 'all') return true;
  if (bucket === 'completed') return item.effectiveStatus === 'filed';
  if (bucket === 'in_progress') return item.effectiveStatus === 'in_progress';
  return item.effectiveStatus === 'upcoming' || item.effectiveStatus === 'overdue';
}

export function buildComplianceStatusDonutBreakdown(
  items: PrioritizedComplianceItem[]
): ComplianceStatusDonutBreakdown {
  let pendingCount = 0;
  let pendingPayable = 0;
  let inProgressCount = 0;
  let inProgressPayable = 0;
  let completedCount = 0;
  let completedPayable = 0;

  for (const item of items) {
    const payable = Number(item.estimatedPayableINR || 0);
    if (item.effectiveStatus === 'filed') {
      completedCount += 1;
      completedPayable += payable;
    } else if (item.effectiveStatus === 'in_progress') {
      inProgressCount += 1;
      inProgressPayable += payable;
    } else {
      pendingCount += 1;
      pendingPayable += payable;
    }
  }

  const totalCount = items.length;
  const pct = (count: number) =>
    totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;

  const slices: ComplianceStatusDonutSlice[] = [
    {
      statusKey: 'pending',
      label: 'Pending',
      description: 'Upcoming & overdue filings',
      count: pendingCount,
      payableINR: pendingPayable,
      percentage: pct(pendingCount),
      color: '#d97706',
    },
    {
      statusKey: 'in_progress',
      label: 'In Progress',
      description: 'Reconciliation & filing underway',
      count: inProgressCount,
      payableINR: inProgressPayable,
      percentage: pct(inProgressCount),
      color: '#0284c7',
    },
    {
      statusKey: 'completed',
      label: 'Completed',
      description: 'Verified with ARN & timestamp',
      count: completedCount,
      payableINR: completedPayable,
      percentage: pct(completedCount),
      color: '#059669',
    },
  ];

  return {
    slices,
    chartSlices: slices.filter((s) => s.count > 0),
    totalCount,
    completionRatePercent: pct(completedCount),
  };
}

export function markComplianceItemInProgress(item: ComplianceItem): ComplianceItem {
  const { completedAt: _removed, ...rest } = item;
  return {
    ...rest,
    status: 'in_progress',
  };
}

export interface ComplianceCsvReportRow {
  priorityLevel: string;
  statusBucket: 'Pending' | 'In Progress' | 'Completed';
  effectiveStatus: 'overdue' | 'upcoming' | 'in_progress' | 'filed';
  daysRemaining: number;
  title: string;
  category: ComplianceCategory;
  authority: string;
  dueDate: string;
  estimatedPayableINR: number;
  completedAt: string;
  referenceNumber: string;
  notes: string;
}

export const COMPLIANCE_REPORT_CSV_COLUMNS: CsvColumnDef<ComplianceCsvReportRow>[] = [
  { key: 'priorityLevel', label: 'Priority' },
  { key: 'statusBucket', label: 'Report Status' },
  { key: 'effectiveStatus', label: 'Schedule Status' },
  { key: 'daysRemaining', label: 'Days Remaining' },
  { key: 'title', label: 'Obligation' },
  { key: 'category', label: 'Category' },
  { key: 'authority', label: 'Authority' },
  { key: 'dueDate', label: 'Due Date' },
  { key: 'estimatedPayableINR', label: 'Est Payable (INR)' },
  { key: 'completedAt', label: 'Completed Timestamp' },
  { key: 'referenceNumber', label: 'Reference / ARN' },
  { key: 'notes', label: 'Notes' },
];

export function buildComplianceCsvReportRows(
  items: PrioritizedComplianceItem[]
): ComplianceCsvReportRow[] {
  return items.map((item) => {
    const statusBucket: ComplianceCsvReportRow['statusBucket'] =
      item.effectiveStatus === 'filed'
        ? 'Completed'
        : item.effectiveStatus === 'in_progress'
        ? 'In Progress'
        : 'Pending';

    return {
      priorityLevel: item.priorityLevel,
      statusBucket,
      effectiveStatus: item.effectiveStatus,
      daysRemaining: item.daysRemaining,
      title: item.title,
      category: item.category,
      authority: item.authority,
      dueDate: item.dueDate,
      estimatedPayableINR: Number(item.estimatedPayableINR || 0),
      completedAt: item.completedAt || '',
      referenceNumber: item.referenceNumber || '',
      notes: item.notes || '',
    };
  });
}

function addDaysIso(baseDate: Date, deltaDays: number): string {
  const next = new Date(baseDate.getTime() + deltaDays * 86_400_000);
  return next.toISOString().slice(0, 10);
}

function inferComplianceCategory(title: string, authority: string): ComplianceCategory {
  const text = `${title} ${authority}`.toLowerCase();
  if (text.includes('gst') || text.includes('e-way') || text.includes('sac')) return 'gst';
  if (text.includes('tds') || text.includes('26q') || text.includes('pmla')) return 'tds';
  if (text.includes('advance tax')) return 'advance_tax';
  if (text.includes('mca') || text.includes('roc') || text.includes('director')) return 'roc_mca';
  if (text.includes('income tax') || text.includes('itr')) return 'income_tax';
  if (text.includes('insurance')) return 'insurance';
  if (text.includes('domain') || text.includes('ssl') || text.includes('tls')) return 'domain_ssl';
  return 'license_renewal';
}

export function buildInitialComplianceSchedule(
  tenantId: string,
  entityType: BusinessEntityType,
  industryPackId?: IndustryPackId,
  baseDate: Date = new Date()
): ComplianceItem[] {
  const y = baseDate.getFullYear();
  const items: ComplianceItem[] = [
    {
      id: `comp-${tenantId}-tds-monthly`,
      tenantId,
      title: 'TDS Monthly Challan Deposit (Sec 194C / 194J / 194H)',
      category: 'tds',
      authority: 'Income Tax Dept (TRACES)',
      applicableEntities: ['sole_proprietorship', 'opc', 'llp', 'pvt_ltd', 'partnership'],
      dueDate: addDaysIso(baseDate, -2),
      frequency: 'monthly',
      status: 'overdue',
      priority: 'Critical',
      estimatedPayableINR: 18500,
      notes: 'Verify vendor PAN status and deposit deducted TDS via Challan ITNS 281.',
    },
    {
      id: `comp-${tenantId}-gstr1`,
      tenantId,
      title: 'GSTR-1 Outward Supplies Return',
      category: 'gst',
      authority: 'GSTN India',
      applicableEntities: ['sole_proprietorship', 'opc', 'llp', 'pvt_ltd', 'partnership'],
      dueDate: addDaysIso(baseDate, 4),
      frequency: 'monthly',
      status: 'upcoming',
      priority: 'High',
      estimatedPayableINR: 42000,
      notes: 'Invoice-level B2B/B2C outward supply reporting due 11th of succeeding month.',
    },
    {
      id: `comp-${tenantId}-gstr3b`,
      tenantId,
      title: 'GSTR-3B Monthly Tax Payment & ITC Offset',
      category: 'gst',
      authority: 'GSTN India',
      applicableEntities: ['sole_proprietorship', 'opc', 'llp', 'pvt_ltd', 'partnership'],
      dueDate: addDaysIso(baseDate, 13),
      frequency: 'monthly',
      status: 'in_progress',
      priority: 'Medium',
      estimatedPayableINR: 28400,
      notes: 'Reconcile GSTR-2B Input Tax Credit and Sec 17(5) blocked credit reversals.',
    },
    {
      id: `comp-${tenantId}-advtax`,
      tenantId,
      title: 'Advance Tax Quarterly Installment',
      category: 'advance_tax',
      authority: 'Income Tax India',
      applicableEntities: ['sole_proprietorship', 'opc', 'llp', 'pvt_ltd', 'partnership', 'freelancer'],
      dueDate: addDaysIso(baseDate, 42),
      frequency: 'quarterly',
      status: 'upcoming',
      priority: 'Low',
      estimatedPayableINR: 35000,
      notes: 'Quarterly installment when estimated annual tax liability exceeds Rs. 10,000.',
    },
  ];

  if (entityType === 'opc' || entityType === 'pvt_ltd' || entityType === 'llp') {
    items.push({
      id: `comp-${tenantId}-roc-kyc`,
      tenantId,
      title:
        entityType === 'llp'
          ? 'LLP Form 11 / DIR-3 KYC Annual Filing'
          : 'MCA DIR-3 KYC & AOC-4 / MGT-7A Compliance',
      category: 'roc_mca',
      authority: 'Ministry of Corporate Affairs (MCA)',
      applicableEntities: ['opc', 'pvt_ltd', 'llp'],
      dueDate: `${y}-09-30`,
      frequency: 'annual',
      status: 'upcoming',
      priority: 'Low',
      notes: 'Annual director KYC & financial statements filing.',
    });
  }

  const playbook = buildIndustryContextualPlaybook(industryPackId);
  playbook.complianceChecklist.slice(0, 2).forEach((rule, idx) => {
    items.push({
      id: `comp-${tenantId}-${playbook.packId}-${rule.id}`,
      tenantId,
      title: rule.title,
      category: inferComplianceCategory(rule.title, rule.authority),
      authority: rule.authority,
      applicableEntities: [entityType],
      dueDate: addDaysIso(baseDate, idx === 0 ? 5 : 18),
      frequency: 'monthly',
      status: 'upcoming',
      priority: idx === 0 ? 'High' : 'Medium',
      notes: `${rule.mandatoryRule} Action: ${rule.verificationAction}`,
    });
  });

  return items;
}
