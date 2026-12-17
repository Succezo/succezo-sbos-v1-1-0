import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Plus,
  AlertOctagon,
  Flame,
  Clock,
  MinusCircle,
  CheckCircle2,
  FileCheck2,
  RotateCcw,
  Search,
  ListChecks,
  PieChart as PieChartIcon,
  X,
  Download,
} from 'lucide-react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  BusinessEntityType,
  ComplianceCategory,
  ComplianceItem,
  CompliancePriorityLevel,
} from '../types';
import { INDUSTRY_PACKS, IndustryPackId } from '../data/industryPacks';
import {
  buildComplianceCsvReportRows,
  buildComplianceStatusDonutBreakdown,
  buildInitialComplianceSchedule,
  COMPLIANCE_REPORT_CSV_COLUMNS,
  CompliancePriorityTier,
  ComplianceStatusBucket,
  ComplianceStatusDonutSlice,
  getCompliancePriorityVisuals,
  markComplianceItemCompleted,
  markComplianceItemInProgress,
  matchesComplianceStatusBucket,
  prioritizeComplianceItems,
  reopenComplianceItem,
} from '../utils/compliancePriority';
import { useTheme } from '../utils/themeManager';
import { DataPortabilityBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson } from '../utils/dataPortability';

interface ComplianceCalendarModuleProps {
  tenantId: string;
  entityType: BusinessEntityType;
  industryPackId?: IndustryPackId;
  items: ComplianceItem[];
  onSaveItem: (item: ComplianceItem) => Promise<void> | void;
  accentColor?: string;
}

type ComplianceFilterView = 'pending' | 'completed' | 'all';
type PriorityFilterValue = 'all' | 'critical' | 'high' | 'medium' | 'low';

const formatINR = (val?: number) =>
  val && val > 0 ? `₹${val.toLocaleString('en-IN')}` : '—';

const formatCompletedTimestamp = (iso?: string) => {
  if (!iso) return 'Recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
};

function renderPriorityIcon(tier: CompliancePriorityTier, className: string) {
  switch (tier) {
    case 'critical':
      return <AlertOctagon className={className} />;
    case 'high':
      return <Flame className={className} />;
    case 'medium':
      return <Clock className={className} />;
    case 'low':
      return <MinusCircle className={className} />;
    case 'completed':
    default:
      return <FileCheck2 className={className} />;
  }
}

interface ComplianceDonutTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ComplianceStatusDonutSlice }>;
}

const ComplianceDonutTooltip: React.FC<ComplianceDonutTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const slice = payload[0].payload;
  return (
    <div className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-sm text-xs space-y-1">
      <div className="flex items-center gap-1.5 font-semibold text-neutral-950 dark:text-white">
        <span
          className="w-2.5 h-2.5 rounded-sm inline-block shrink-0"
          style={{ backgroundColor: slice.color }}
        />
        <span>{slice.label}</span>
      </div>
      <div className="font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
        {slice.count} obligation{slice.count === 1 ? '' : 's'} ({slice.percentage}%)
      </div>
      {slice.payableINR > 0 && (
        <div className="font-mono tabular-nums text-[11px] text-neutral-500">
          Est. Payable: ₹{slice.payableINR.toLocaleString('en-IN')}
        </div>
      )}
    </div>
  );
};

export const ComplianceCalendarModule: React.FC<ComplianceCalendarModuleProps> = ({
  tenantId,
  entityType,
  industryPackId = 'solo_consultant',
  items,
  onSaveItem,
  accentColor = '#d97706',
}) => {
  const { isDark } = useTheme();
  const [viewFilter, setViewFilter] = useState<ComplianceFilterView>('pending');
  const [statusFilter, setStatusFilter] = useState<'all' | ComplianceStatusBucket>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilterValue>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ComplianceCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ComplianceCategory>('gst');
  const [priorityChoice, setPriorityChoice] = useState<'auto' | CompliancePriorityLevel>('auto');
  const [authority, setAuthority] = useState('GSTN / Income Tax');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [estimatedPayableINR, setEstimatedPayableINR] = useState('');
  const [notes, setNotes] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [proofInputMap, setProofInputMap] = useState<Record<string, string>>({});

  const todayIso = new Date().toISOString().slice(0, 10);
  const activePackName = INDUSTRY_PACKS[industryPackId]?.name || 'Business OS';

  const prioritizedAll = useMemo(
    () => prioritizeComplianceItems(items, todayIso),
    [items, todayIso]
  );

  const statusBreakdown = useMemo(
    () => buildComplianceStatusDonutBreakdown(prioritizedAll),
    [prioritizedAll]
  );

  const pendingItems = useMemo(
    () => prioritizedAll.filter((i) => i.effectiveStatus !== 'filed'),
    [prioritizedAll]
  );

  const completedItems = useMemo(
    () => prioritizedAll.filter((i) => i.effectiveStatus === 'filed'),
    [prioritizedAll]
  );

  const priorityCounts = useMemo(
    () => ({
      critical: pendingItems.filter((i) => i.priorityTier === 'critical').length,
      high: pendingItems.filter((i) => i.priorityTier === 'high').length,
      medium: pendingItems.filter((i) => i.priorityTier === 'medium').length,
      low: pendingItems.filter((i) => i.priorityTier === 'low').length,
    }),
    [pendingItems]
  );

  const pendingLiabilityINR = useMemo(
    () => pendingItems.reduce((sum, i) => sum + (i.estimatedPayableINR || 0), 0),
    [pendingItems]
  );

  const filteredItems = useMemo(() => {
    const base =
      statusFilter !== 'all'
        ? prioritizedAll.filter((item) => matchesComplianceStatusBucket(item, statusFilter))
        : viewFilter === 'pending'
        ? pendingItems
        : viewFilter === 'completed'
        ? completedItems
        : prioritizedAll;

    const q = searchQuery.trim().toLowerCase();
    return base.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && item.priorityTier !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.authority.toLowerCase().includes(q) ||
        item.priorityLevel.toLowerCase().includes(q) ||
        (item.notes || '').toLowerCase().includes(q) ||
        (item.referenceNumber || '').toLowerCase().includes(q)
      );
    });
  }, [
    statusFilter,
    viewFilter,
    pendingItems,
    completedItems,
    prioritizedAll,
    categoryFilter,
    priorityFilter,
    searchQuery,
  ]);

  const handleToggleStatusSlice = (bucket: ComplianceStatusBucket) => {
    if (statusFilter === bucket) {
      setStatusFilter('all');
      setViewFilter('all');
      return;
    }
    setStatusFilter(bucket);
    setPriorityFilter('all');
    setViewFilter(bucket === 'completed' ? 'completed' : 'pending');
  };

  const handleSeedStatutoryPresets = async () => {
    const presets = buildInitialComplianceSchedule(tenantId, entityType, industryPackId);
    let added = 0;
    for (const preset of presets) {
      if (!items.some((existing) => existing.id === preset.id)) {
        await onSaveItem(preset);
        added++;
      }
    }
    setNotice(
      added > 0
        ? `Added ${added} prioritized obligations tailored for ${activePackName} (${entityType}).`
        : `All standard obligations for ${activePackName} (${entityType}) are already active.`
    );
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: ComplianceItem = {
      id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      tenantId,
      title: title.trim(),
      category,
      authority: authority.trim() || 'Statutory Authority',
      applicableEntities: [entityType],
      dueDate,
      frequency: 'one_time',
      status: dueDate < todayIso ? 'overdue' : 'upcoming',
      priority: priorityChoice === 'auto' ? undefined : priorityChoice,
      estimatedPayableINR: estimatedPayableINR ? Number(estimatedPayableINR) : undefined,
      notes: notes.trim() || undefined,
    };
    await onSaveItem(item);
    setTitle('');
    setPriorityChoice('auto');
    setEstimatedPayableINR('');
    setNotes('');
    setShowAddForm(false);
    setStatusFilter('all');
    setViewFilter('pending');
    setPriorityFilter('all');
    setNotice(`Added "${item.title}" to Pending Priority Queue (Due ${item.dueDate}).`);
  };

  const handleMarkCompleted = async (item: ComplianceItem) => {
    const ref = (proofInputMap[item.id] || '').trim();
    const completedItem = markComplianceItemCompleted(item, {
      referenceNumber: ref || undefined,
      completedAt: new Date().toISOString(),
    });
    await onSaveItem(completedItem);
    setNotice(
      `Completed "${item.title}" at ${formatCompletedTimestamp(completedItem.completedAt)} (Ref: ${completedItem.referenceNumber}).`
    );
  };

  const handleMarkInProgress = async (item: ComplianceItem) => {
    const updated = markComplianceItemInProgress(item);
    await onSaveItem(updated);
    setNotice(`Moved "${item.title}" to In Progress.`);
  };

  const handleReopenItem = async (item: ComplianceItem) => {
    const reopened = reopenComplianceItem(item, todayIso);
    await onSaveItem(reopened);
    setNotice(`Moved "${item.title}" back to Pending Priority Queue.`);
  };

  const activeDonutSlice =
    statusFilter !== 'all'
      ? statusBreakdown.slices.find((s) => s.statusKey === statusFilter)
      : null;

  const isFilteredView =
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    categoryFilter !== 'all' ||
    searchQuery.trim().length > 0 ||
    viewFilter === 'completed';

  const handleExportComplianceCsv = () => {
    const sourceItems = isFilteredView ? filteredItems : prioritizedAll;
    const rows = buildComplianceCsvReportRows(sourceItems);
    if (rows.length === 0) {
      setNotice('No compliance obligations available to export in the selected view.');
      return;
    }
    const exportedCount = exportToCsv(
      `succezo-compliance-status-report-${todayIso}`,
      rows,
      COMPLIANCE_REPORT_CSV_COLUMNS
    );
    setNotice(
      `Exported ${exportedCount} compliance obligation${exportedCount === 1 ? '' : 's'} & status report to CSV.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 shrink-0" style={{ color: accentColor }} />
            <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100 tracking-tight">
              Compliance Priority Queue &amp; Statutory Ledger
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Color-coded obligations by priority (<strong className="text-rose-700 dark:text-rose-300">Critical</strong>,{' '}
            <strong className="text-amber-700 dark:text-amber-300">High</strong>,{' '}
            <strong className="text-sky-700 dark:text-sky-300">Medium</strong>,{' '}
            <strong className="text-slate-700 dark:text-slate-300">Low</strong>) for{' '}
            <strong className="text-neutral-900 dark:text-neutral-200">{activePackName}</strong> · Mark tasks completed with verified timestamps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSeedStatutoryPresets}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
          >
            <ListChecks className="w-3.5 h-3.5" style={{ color: accentColor }} />
            <span>Load Sector Obligations</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-xs font-semibold cursor-pointer hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showAddForm ? 'Close Form' : 'Add Obligation'}</span>
          </button>

          <button
            type="button"
            data-testid="compliance-export-csv-btn"
            onClick={handleExportComplianceCsv}
            disabled={prioritizedAll.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            title="Download compliance items and status report as CSV"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <DataPortabilityBar
            label="Compliance Register"
            count={items.length}
            onExportJson={() => exportToJson('succezo-compliance-register', prioritizedAll)}
            compact
          />
        </div>
      </div>

      {/* Status Breakdown Donut Chart (Recharts — Clickable Segment Filtering) */}
      <section
        data-testid="compliance-status-donut-panel"
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4" style={{ color: accentColor }} />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Compliance Status Breakdown
              </h3>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400">
                Interactive Filter
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Click any donut segment or status tile (<strong className="text-amber-700 dark:text-amber-300">Pending</strong>,{' '}
              <strong className="text-sky-700 dark:text-sky-300">In Progress</strong>, or{' '}
              <strong className="text-emerald-700 dark:text-emerald-300">Completed</strong>) to filter the obligations list below.
            </p>
          </div>

          {statusFilter !== 'all' && activeDonutSlice && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setViewFilter('all');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer self-start sm:self-auto"
            >
              <span>Filter: {activeDonutSlice.label}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Donut Chart */}
          <div className="lg:col-span-5 relative h-52 w-full">
            {statusBreakdown.totalCount === 0 ? (
              <div className="h-full flex items-center justify-center rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
                No obligations logged yet
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusBreakdown.chartSlices}
                      dataKey="count"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={statusBreakdown.chartSlices.length > 1 ? 3 : 0}
                      onClick={(_sector, index) => {
                        const target = statusBreakdown.chartSlices[index];
                        if (target) {
                          handleToggleStatusSlice(target.statusKey);
                        }
                      }}
                    >
                      {statusBreakdown.chartSlices.map((slice) => {
                        const isSelected = statusFilter === slice.statusKey;
                        const isDimmed = statusFilter !== 'all' && !isSelected;
                        return (
                          <Cell
                            key={slice.statusKey}
                            fill={slice.color}
                            fillOpacity={isDimmed ? 0.3 : 1}
                            stroke={isSelected ? (isDark ? '#ffffff' : '#0a0a0a') : 'none'}
                            strokeWidth={isSelected ? 2 : 0}
                            className="cursor-pointer outline-none"
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip content={<ComplianceDonutTooltip />} />
                  </PieChart>
                </ResponsiveContainer>

                {/* Center Summary Label */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white leading-none">
                    {activeDonutSlice
                      ? activeDonutSlice.count
                      : `${statusBreakdown.completionRatePercent}%`}
                  </span>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mt-1">
                    {activeDonutSlice
                      ? activeDonutSlice.label
                      : `${statusBreakdown.totalCount} Total`}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Clickable Status Breakdown Tiles (Sync 1:1 with Donut Segments) */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {statusBreakdown.slices.map((slice) => {
              const isSelected = statusFilter === slice.statusKey;
              return (
                <button
                  key={slice.statusKey}
                  type="button"
                  data-status-filter={slice.statusKey}
                  aria-pressed={isSelected}
                  onClick={() => handleToggleStatusSlice(slice.statusKey)}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'bg-neutral-100 dark:bg-neutral-900 border-neutral-900 dark:border-neutral-100'
                      : 'bg-neutral-50/70 dark:bg-neutral-900/40 border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-950 dark:text-white">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span>{slice.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-neutral-500">
                      {slice.percentage}%
                    </span>
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white">
                    {slice.count}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
                    {slice.description}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-neutral-700 dark:text-neutral-300 pt-1 border-t border-neutral-200/70 dark:border-neutral-800">
                    Est: {formatINR(slice.payableINR)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Color-Coded Priority Summary Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            setViewFilter('pending');
            setPriorityFilter(priorityFilter === 'critical' ? 'all' : 'critical');
          }}
          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
            priorityFilter === 'critical'
              ? 'bg-rose-100/90 dark:bg-rose-950/50 border-rose-400 dark:border-rose-700'
              : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60 hover:bg-rose-100/60 dark:hover:bg-rose-950/35'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-800 dark:text-rose-300">
            <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
            <span>Critical</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1 text-rose-900 dark:text-rose-200">
            {priorityCounts.critical}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            setViewFilter('pending');
            setPriorityFilter(priorityFilter === 'high' ? 'all' : 'high');
          }}
          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
            priorityFilter === 'high'
              ? 'bg-amber-100/90 dark:bg-amber-950/50 border-amber-400 dark:border-amber-700'
              : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60 hover:bg-amber-100/60 dark:hover:bg-amber-950/30'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            <Flame className="w-3.5 h-3.5 shrink-0" />
            <span>High</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1 text-amber-900 dark:text-amber-200">
            {priorityCounts.high}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            setViewFilter('pending');
            setPriorityFilter(priorityFilter === 'medium' ? 'all' : 'medium');
          }}
          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
            priorityFilter === 'medium'
              ? 'bg-sky-100/90 dark:bg-sky-950/50 border-sky-400 dark:border-sky-700'
              : 'bg-sky-50/70 dark:bg-sky-950/20 border-sky-200 dark:border-sky-900/60 hover:bg-sky-100/60 dark:hover:bg-sky-950/30'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-800 dark:text-sky-300">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Medium</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1 text-sky-900 dark:text-sky-200">
            {priorityCounts.medium}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            setViewFilter('pending');
            setPriorityFilter(priorityFilter === 'low' ? 'all' : 'low');
          }}
          className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
            priorityFilter === 'low'
              ? 'bg-slate-200/80 dark:bg-slate-800 border-slate-400 dark:border-slate-600'
              : 'bg-slate-50/80 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900/60'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <MinusCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Low</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1 text-slate-900 dark:text-slate-100">
            {priorityCounts.low}
          </div>
        </button>

        <div className="p-3.5 rounded-xl bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Pending Liability
          </div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1 text-neutral-950 dark:text-neutral-100">
            ₹{pendingLiabilityINR.toLocaleString('en-IN')}
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleToggleStatusSlice('completed')}
          className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/60 text-left hover:bg-emerald-50 dark:hover:bg-emerald-950/35 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
            <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
            <span>Completed</span>
          </div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1 text-emerald-900 dark:text-emerald-200">
            {completedItems.length}
          </div>
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-medium underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Add Obligation Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateItem}
          className="grid grid-cols-1 md:grid-cols-6 gap-3 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 text-xs"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Compliance Obligation Title *"
            className="md:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100"
          />
          <select
            value={priorityChoice}
            onChange={(e) =>
              setPriorityChoice(e.target.value as 'auto' | CompliancePriorityLevel)
            }
            aria-label="Obligation Priority"
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100"
          >
            <option value="auto">Priority: Auto by Due Date</option>
            <option value="Critical">Priority: Critical</option>
            <option value="High">Priority: High</option>
            <option value="Medium">Priority: Medium</option>
            <option value="Low">Priority: Low</option>
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ComplianceCategory)}
            aria-label="Obligation Category"
            className="px-2.5 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100"
          >
            <option value="gst">GST Filing</option>
            <option value="tds">TDS Return / Challan</option>
            <option value="advance_tax">Advance Tax</option>
            <option value="roc_mca">ROC / MCA</option>
            <option value="income_tax">Income Tax</option>
            <option value="license_renewal">Trade / FDA / License</option>
            <option value="domain_ssl">Domain / TLS Renewal</option>
            <option value="insurance">Business Insurance</option>
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums text-neutral-950 dark:text-neutral-100"
          />
          <input
            type="number"
            min="0"
            value={estimatedPayableINR}
            onChange={(e) => setEstimatedPayableINR(e.target.value)}
            placeholder="Est. Payable ₹"
            className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono tabular-nums text-neutral-950 dark:text-neutral-100"
          />
          <input
            type="text"
            value={authority}
            onChange={(e) => setAuthority(e.target.value)}
            placeholder="Authority (e.g. GSTN)"
            className="md:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Audit evidence or filing instructions (optional)"
            className="md:col-span-3 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-950 dark:text-neutral-100"
          />
          <button
            type="submit"
            style={{ backgroundColor: accentColor }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg font-semibold text-neutral-950 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save Item</span>
          </button>
        </form>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setViewFilter('pending');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === 'all' && viewFilter === 'pending'
                  ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              Pending Queue ({pendingItems.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setViewFilter('completed');
                setPriorityFilter('all');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === 'all' && viewFilter === 'completed'
                  ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              Completed ({completedItems.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setViewFilter('all');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === 'all' && viewFilter === 'all'
                  ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
              }`}
            >
              All ({prioritizedAll.length})
            </button>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
            {(['all', 'critical', 'high', 'medium', 'low'] as PriorityFilterValue[]).map(
              (tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setPriorityFilter(tier)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap capitalize ${
                    priorityFilter === tier
                      ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 shadow-sm'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-neutral-200'
                  }`}
                >
                  {tier === 'all' ? 'All Priorities' : tier}
                </button>
              )
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search obligation or authority..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-950 dark:text-neutral-100"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | ComplianceCategory)}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-950 dark:text-neutral-100"
          >
            <option value="all">All Categories</option>
            <option value="gst">GST</option>
            <option value="tds">TDS</option>
            <option value="advance_tax">Advance Tax</option>
            <option value="roc_mca">ROC / MCA</option>
            <option value="income_tax">Income Tax</option>
            <option value="license_renewal">Licenses &amp; Permits</option>
            <option value="domain_ssl">Domain / TLS</option>
            <option value="insurance">Insurance</option>
          </select>
        </div>
      </div>

      {/* Color-Coded Prioritized Obligations List */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <div className="p-8 text-center space-y-3 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-950">
            <div className="text-xs text-neutral-600 dark:text-neutral-400">
              {viewFilter === 'pending'
                ? 'All compliance obligations in your queue are completed or none match the selected filter.'
                : 'No compliance items match the current filter.'}
            </div>
            <button
              type="button"
              onClick={handleSeedStatutoryPresets}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap"
            >
              <ListChecks className="w-3.5 h-3.5" style={{ color: accentColor }} />
              <span>Populate Sector Obligations</span>
            </button>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isFiled = item.effectiveStatus === 'filed';
            const visuals = getCompliancePriorityVisuals(item.priorityTier);

            return (
              <div
                key={item.id}
                data-priority-tier={item.priorityTier}
                className={`p-4 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${visuals.rowBgClass} ${visuals.rowBorderClass}`}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${visuals.textClass}`}>
                      {renderPriorityIcon(item.priorityTier, 'w-3.5 h-3.5 shrink-0')}
                      <span>{item.priorityLabel}</span>
                    </span>
                    <span aria-hidden="true" className="text-neutral-400">·</span>
                    <span className="font-mono text-[11px] uppercase text-neutral-600 dark:text-neutral-400">
                      {item.category}
                    </span>
                    <span aria-hidden="true" className="text-neutral-400">·</span>
                    <span className="text-neutral-700 dark:text-neutral-300">{item.authority}</span>
                  </div>

                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                    {item.title}
                  </h3>

                  {item.notes && (
                    <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      {item.notes}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-700 dark:text-neutral-300 font-mono tabular-nums pt-0.5">
                    <span>Due: {item.dueDate}</span>
                    {item.estimatedPayableINR && item.estimatedPayableINR > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Est: {formatINR(item.estimatedPayableINR)}</span>
                      </>
                    )}
                    {isFiled && item.completedAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-800 dark:text-emerald-300 font-semibold">
                          Completed: {formatCompletedTimestamp(item.completedAt)}
                        </span>
                      </>
                    )}
                    {item.referenceNumber && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Ref: {item.referenceNumber}</span>
                      </>
                    )}
                  </div>
                </div>

                {!isFiled ? (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.effectiveStatus !== 'in_progress' && (
                      <button
                        type="button"
                        onClick={() => handleMarkInProgress(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 text-xs font-medium cursor-pointer hover:bg-sky-100 dark:hover:bg-sky-900/50 whitespace-nowrap shrink-0"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>In Progress</span>
                      </button>
                    )}
                    <input
                      type="text"
                      value={proofInputMap[item.id] || ''}
                      onChange={(e) =>
                        setProofInputMap((p) => ({ ...p, [item.id]: e.target.value }))
                      }
                      placeholder="ARN / Challan #"
                      aria-label={`Reference number for ${item.title}`}
                      className="w-36 px-2.5 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 font-mono text-xs text-neutral-950 dark:text-neutral-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleMarkCompleted(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold cursor-pointer hover:opacity-90 whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Completed</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReopenItem(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reopen</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
