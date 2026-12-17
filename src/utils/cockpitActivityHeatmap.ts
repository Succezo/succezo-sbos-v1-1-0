import {
  ComplianceItem,
  FounderNoteItem,
  JournalEntry,
  OrderItem,
  ProjectTaskItem,
} from '../types';

export type HeatmapActivityFilter = 'all' | 'sales' | 'tasks';

export interface ActivityHeatmapDayCell {
  dateIso: string; // YYYY-MM-DD
  inYtdWindow: boolean;
  dayOfWeek: number; // 0 = Sun .. 6 = Sat
  weekIndex: number;
  salesCount: number;
  salesRevenueINR: number;
  completedTasksCount: number;
  totalActivities: number;
  intensityLevel: 0 | 1 | 2 | 3 | 4;
}

export interface ActivityHeatmapWeekColumn {
  weekIndex: number;
  days: ActivityHeatmapDayCell[];
  monthLabel?: string;
}

export interface ActivityHeatmapPeakDay {
  dateIso: string;
  salesCount: number;
  salesRevenueINR: number;
  completedTasksCount: number;
  totalActivities: number;
}

export interface ActivityHeatmapResult {
  year: number;
  filterMode: HeatmapActivityFilter;
  ytdStartIso: string;
  referenceIso: string;
  weeks: ActivityHeatmapWeekColumn[];
  days: ActivityHeatmapDayCell[];
  totalSalesEvents: number;
  totalSalesRevenueINR: number;
  totalCompletedTasks: number;
  totalActivities: number;
  activeDaysCount: number;
  peakDay: ActivityHeatmapPeakDay | null;
  mostProductiveMonth: {
    monthKey: string;
    label: string;
    totalActivities: number;
    salesRevenueINR: number;
    completedTasksCount: number;
  } | null;
  mostProductiveWeekday: {
    weekday: string;
    totalActivities: number;
  } | null;
  currentStreakDays: number;
  longestStreakDays: number;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MS_PER_DAY = 86_400_000;

function parseIsoDateParts(input?: string | Date): { year: number; month: number; day: number } {
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return {
      year: input.getUTCFullYear(),
      month: input.getUTCMonth() + 1,
      day: input.getUTCDate(),
    };
  }
  if (typeof input === 'string') {
    const m = input.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const year = Number(m[1]);
      const month = Number(m[2]);
      const day = Number(m[3]);
      if (year >= 1970 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return { year, month, day };
      }
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

function toUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day);
}

function msToIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function normalizeDateIso(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function computeIntensityLevel(value: number, maxVal: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || maxVal <= 0) return 0;
  if (maxVal === 1) return 4;
  const ratio = value / maxVal;
  if (ratio >= 0.75) return 4;
  if (ratio >= 0.5) return 3;
  if (ratio >= 0.25) return 2;
  return 1;
}

export function buildCockpitYtdActivityHeatmap(params: {
  orders?: OrderItem[];
  entries?: JournalEntry[];
  tasks?: ProjectTaskItem[];
  notes?: FounderNoteItem[];
  complianceItems?: ComplianceItem[];
  filterMode?: HeatmapActivityFilter;
  referenceDate?: string | Date;
}): ActivityHeatmapResult {
  const {
    orders = [],
    entries = [],
    tasks = [],
    notes = [],
    complianceItems = [],
    filterMode = 'all',
    referenceDate,
  } = params;

  const refParts = parseIsoDateParts(referenceDate);
  const year = refParts.year;
  const ytdStartMs = toUtcMs(year, 1, 1);
  const referenceMs = toUtcMs(year, refParts.month, refParts.day);
  const ytdStartIso = msToIso(ytdStartMs);
  const referenceIso = msToIso(referenceMs);

  // Align grid to Sunday of week containing Jan 1 and Saturday of week containing referenceDate
  const startDow = new Date(ytdStartMs).getUTCDay();
  const gridStartMs = ytdStartMs - startDow * MS_PER_DAY;
  const endDow = new Date(referenceMs).getUTCDay();
  const gridEndMs = referenceMs + (6 - endDow) * MS_PER_DAY;

  const salesByDay = new Map<string, { count: number; revenue: number }>();
  const tasksByDay = new Map<string, number>();

  const recordSales = (iso: string | null, revenue: number) => {
    if (!iso || iso < ytdStartIso || iso > referenceIso) return;
    const prev = salesByDay.get(iso) || { count: 0, revenue: 0 };
    salesByDay.set(iso, {
      count: prev.count + 1,
      revenue: Math.round((prev.revenue + Math.max(0, Number(revenue) || 0)) * 100) / 100,
    });
  };

  const recordTask = (iso: string | null) => {
    if (!iso || iso < ytdStartIso || iso > referenceIso) return;
    tasksByDay.set(iso, (tasksByDay.get(iso) || 0) + 1);
  };

  const orderIdSet = new Set<string>();
  for (const order of orders) {
    orderIdSet.add(order.id);
    if (order.status === 'cancelled' || order.status === 'refunded') continue;
    const dateIso = normalizeDateIso(order.createdAt);
    recordSales(dateIso, Number(order.total || 0));
  }

  for (const entry of entries) {
    if (entry.status === 'reversed' || entry.referenceType === 'reversal') continue;
    // Skip duplicate sales invoice entries already tallied via orders array
    if (entry.referenceType === 'invoice' && entry.referenceId && orderIdSet.has(entry.referenceId)) {
      continue;
    }
    let incomeNet = 0;
    for (const line of entry.lines || []) {
      if (line.accountType === 'income') {
        incomeNet += Number(line.credit || 0) - Number(line.debit || 0);
      }
    }
    if (incomeNet > 0 || entry.referenceType === 'invoice') {
      const dateIso = normalizeDateIso(entry.entryDate || entry.createdAt);
      recordSales(dateIso, Math.max(0, incomeNet));
    }
  }

  for (const task of tasks) {
    if (task.status !== 'done') continue;
    recordTask(normalizeDateIso(task.dueDate || task.createdAt));
  }

  for (const note of notes) {
    if (note.status !== 'done') continue;
    recordTask(normalizeDateIso(note.dueDate || note.createdAt));
  }

  for (const comp of complianceItems) {
    if (comp.status !== 'filed') continue;
    recordTask(normalizeDateIso(comp.completedAt || comp.dueDate));
  }

  const metricForCell = (salesCount: number, completedTasksCount: number): number => {
    if (filterMode === 'sales') return salesCount;
    if (filterMode === 'tasks') return completedTasksCount;
    return salesCount + completedTasksCount;
  };

  // First pass: collect raw values and find max metric value for quantile scaling
  const rawCells: Array<{
    dateIso: string;
    inYtdWindow: boolean;
    dayOfWeek: number;
    weekIndex: number;
    salesCount: number;
    salesRevenueINR: number;
    completedTasksCount: number;
    totalActivities: number;
  }> = [];

  let maxMetricVal = 0;
  let totalDaysInGrid = Math.round((gridEndMs - gridStartMs) / MS_PER_DAY) + 1;
  totalDaysInGrid = Math.max(7, totalDaysInGrid);

  for (let i = 0; i < totalDaysInGrid; i += 1) {
    const ms = gridStartMs + i * MS_PER_DAY;
    const dateIso = msToIso(ms);
    const dayOfWeek = new Date(ms).getUTCDay();
    const weekIndex = Math.floor(i / 7);
    const inYtdWindow = ms >= ytdStartMs && ms <= referenceMs;

    const s = inYtdWindow ? salesByDay.get(dateIso) : undefined;
    const t = inYtdWindow ? tasksByDay.get(dateIso) || 0 : 0;
    const salesCount = s?.count || 0;
    const salesRevenueINR = s?.revenue || 0;
    const completedTasksCount = t;
    const totalActivities = salesCount + completedTasksCount;

    if (inYtdWindow) {
      const m = metricForCell(salesCount, completedTasksCount);
      if (m > maxMetricVal) maxMetricVal = m;
    }

    rawCells.push({
      dateIso,
      inYtdWindow,
      dayOfWeek,
      weekIndex,
      salesCount,
      salesRevenueINR,
      completedTasksCount,
      totalActivities,
    });
  }

  // Second pass: assign intensity levels, build columns, and calculate productivity analytics
  const weeksMap = new Map<number, ActivityHeatmapDayCell[]>();
  const ytdDays: ActivityHeatmapDayCell[] = [];

  let totalSalesEvents = 0;
  let totalSalesRevenueINR = 0;
  let totalCompletedTasks = 0;
  let totalActivities = 0;
  let activeDaysCount = 0;
  let peakDay: ActivityHeatmapPeakDay | null = null;
  let peakDayMetric = 0;

  const monthTotals = new Map<
    string,
    { label: string; totalActivities: number; metricScore: number; salesRevenueINR: number; completedTasksCount: number }
  >();
  const weekdayTotals = new Array<number>(7).fill(0);

  let runningStreak = 0;
  let longestStreakDays = 0;

  for (const raw of rawCells) {
    const activeMetric = raw.inYtdWindow
      ? metricForCell(raw.salesCount, raw.completedTasksCount)
      : 0;
    const cell: ActivityHeatmapDayCell = {
      ...raw,
      intensityLevel: raw.inYtdWindow ? computeIntensityLevel(activeMetric, maxMetricVal) : 0,
    };

    const weekArr = weeksMap.get(cell.weekIndex) || [];
    weekArr.push(cell);
    weeksMap.set(cell.weekIndex, weekArr);

    if (cell.inYtdWindow) {
      ytdDays.push(cell);
      totalSalesEvents += cell.salesCount;
      totalSalesRevenueINR = Math.round((totalSalesRevenueINR + cell.salesRevenueINR) * 100) / 100;
      totalCompletedTasks += cell.completedTasksCount;
      totalActivities += cell.totalActivities;

      if (activeMetric > 0) {
        activeDaysCount += 1;
        runningStreak += 1;
        if (runningStreak > longestStreakDays) {
          longestStreakDays = runningStreak;
        }
      } else {
        runningStreak = 0;
      }

      if (activeMetric > peakDayMetric || (activeMetric > 0 && peakDay === null)) {
        peakDayMetric = activeMetric;
        peakDay = {
          dateIso: cell.dateIso,
          salesCount: cell.salesCount,
          salesRevenueINR: cell.salesRevenueINR,
          completedTasksCount: cell.completedTasksCount,
          totalActivities: cell.totalActivities,
        };
      }

      const monthKey = cell.dateIso.slice(0, 7);
      const monthNum = Number(cell.dateIso.slice(5, 7));
      const mLabel = `${MONTH_SHORT[monthNum - 1] || 'Jan'} ${String(year).slice(-2)}`;
      const prevM = monthTotals.get(monthKey) || {
        label: mLabel,
        totalActivities: 0,
        metricScore: 0,
        salesRevenueINR: 0,
        completedTasksCount: 0,
      };
      monthTotals.set(monthKey, {
        label: mLabel,
        totalActivities: prevM.totalActivities + cell.totalActivities,
        metricScore: prevM.metricScore + activeMetric,
        salesRevenueINR: Math.round((prevM.salesRevenueINR + cell.salesRevenueINR) * 100) / 100,
        completedTasksCount: prevM.completedTasksCount + cell.completedTasksCount,
      });

      weekdayTotals[cell.dayOfWeek] += activeMetric;
    }
  }

  // Compute current streak ending at referenceDate (or yesterday if today hasn't logged yet)
  let currentStreakDays = 0;
  for (let i = ytdDays.length - 1; i >= 0; i -= 1) {
    const d = ytdDays[i];
    const m = metricForCell(d.salesCount, d.completedTasksCount);
    if (m > 0) {
      currentStreakDays += 1;
    } else if (i === ytdDays.length - 1) {
      // Allow today to still be empty without breaking streak from yesterday
      continue;
    } else {
      break;
    }
  }

  let mostProductiveMonth: ActivityHeatmapResult['mostProductiveMonth'] = null;
  let topMonthScore = 0;
  for (const [monthKey, stats] of monthTotals.entries()) {
    if (stats.metricScore > topMonthScore) {
      topMonthScore = stats.metricScore;
      mostProductiveMonth = {
        monthKey,
        label: stats.label,
        totalActivities: stats.totalActivities,
        salesRevenueINR: stats.salesRevenueINR,
        completedTasksCount: stats.completedTasksCount,
      };
    }
  }

  let mostProductiveWeekday: ActivityHeatmapResult['mostProductiveWeekday'] = null;
  let topWeekdayScore = 0;
  weekdayTotals.forEach((score, dow) => {
    if (score > topWeekdayScore) {
      topWeekdayScore = score;
      mostProductiveWeekday = {
        weekday: WEEKDAY_LONG[dow] || 'Monday',
        totalActivities: score,
      };
    }
  });

  // Assemble ordered week columns with month label markers on first week of each month
  const weeks: ActivityHeatmapWeekColumn[] = [];
  let lastMonthMarked = '';
  const weekKeys = Array.from(weeksMap.keys()).sort((a, b) => a - b);

  for (const wk of weekKeys) {
    const days = weeksMap.get(wk) || [];
    const firstYtdDayInWeek = days.find((d) => d.inYtdWindow && d.dateIso.endsWith('-01')) ||
      (wk === 0 ? days.find((d) => d.inYtdWindow) : undefined);

    let monthLabel: string | undefined;
    if (firstYtdDayInWeek) {
      const mKey = firstYtdDayInWeek.dateIso.slice(0, 7);
      if (mKey !== lastMonthMarked) {
        const mIdx = Number(firstYtdDayInWeek.dateIso.slice(5, 7)) - 1;
        monthLabel = MONTH_SHORT[mIdx];
        lastMonthMarked = mKey;
      }
    }

    weeks.push({
      weekIndex: wk,
      days,
      monthLabel,
    });
  }

  return {
    year,
    filterMode,
    ytdStartIso,
    referenceIso,
    weeks,
    days: ytdDays,
    totalSalesEvents,
    totalSalesRevenueINR,
    totalCompletedTasks,
    totalActivities,
    activeDaysCount,
    peakDay,
    mostProductiveMonth,
    mostProductiveWeekday,
    currentStreakDays,
    longestStreakDays,
  };
}
