import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  AlertTriangle,
  Wallet,
  CalendarClock,
  FileSignature,
  Receipt,
  ArrowRight,
  TrendingUp,
  Activity,
  X,
  RefreshCw,
  Gauge,
  Boxes,
  TrendingDown,
  Bell,
  BellRing,
  Check,
  FileDown,
  FileSpreadsheet,
  Globe,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { sanitizeExternalUrl } from '../utils/urlSecurity';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ComplianceItem,
  CustomerProfile360,
  FinancialStatementsSnapshot,
  FounderNoteItem,
  JournalEntry,
  OrderItem,
  ProductItem,
  ProjectTaskItem,
  ProposalContractItem,
  RetainerSchedule,
  TenantBusinessProfile,
} from '../types';
import { useI18n } from '../i18n';
import { useIndustryBranding } from '../utils/industryBrandingPresets';
import { buildCockpitFinancialTrendSeries } from '../utils/cockpitFinancialTrend';
import {
  ActivityHeatmapDayCell,
  buildCockpitYtdActivityHeatmap,
  HeatmapActivityFilter,
} from '../utils/cockpitActivityHeatmap';
import { loadUgcSnapshot } from '../utils/offlineUgcDb';
import { authorizedFetch } from '../utils/apiClient';
import { useTheme } from '../utils/themeManager';
import { dispatchWorkspaceHandoff } from '../utils/workspaceFlowEngine';
import {
  buildCockpitOperationalAlerts,
  buildCockpitSectorMetricsOverlayData,
  buildCockpitSectorSummaryWidgets,
  buildCockpitStockDemandForecast,
  buildExecutiveIndustrySummaryReport,
  buildGroundedMarketPrompt,
  getIndustryTrendWatchProfile,
  getSectorModuleCustomization,
  LiveVerticalRecordInput,
  OperationalPushDispatchResult,
  SectorOperationalAlertItem,
  StockMovementInput,
  triggerOperationalPushNotification,
} from '../utils/sectorModuleCustomization';
import {
  downloadExecutiveIndustrySummaryCsv,
  downloadExecutiveIndustrySummaryPdf,
} from '../utils/executiveSummaryPdf';
import { IndustryKpiPanel } from './IndustryKpiPanel';
import { CockpitIndustryIntelligence } from './CockpitIndustryIntelligence';

interface SoloFounderCockpitProps {
  tenantProfile: TenantBusinessProfile;
  financialSnapshot: FinancialStatementsSnapshot;
  complianceItems: ComplianceItem[];
  retainers: RetainerSchedule[];
  proposals: ProposalContractItem[];
  notes: FounderNoteItem[];
  products?: ProductItem[];
  orders?: OrderItem[];
  customers?: CustomerProfile360[];
  entries?: JournalEntry[];
  tasks?: ProjectTaskItem[];
  onSaveNote: (note: FounderNoteItem) => Promise<void> | void;
  onDeleteNote: (noteId: string) => Promise<void> | void;
  onNavigateTab: (tab: string) => void;
  accentColor?: string;
}

const formatINR = (val: number) => `₹${(Number(val) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const formatCompactINR = (val: number): string => {
  const num = Number(val) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(1)}Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(1)}L`;
  if (abs >= 1_000) return `${sign}₹${Math.round(abs / 1_000)}K`;
  return `${sign}₹${Math.round(abs)}`;
};

interface TrendTooltipPayloadItem {
  dataKey?: string;
  value?: number;
  payload?: {
    label: string;
    revenue: number;
    expense: number;
    net: number;
  };
}

const CockpitFinancialTooltip: React.FC<{
  active?: boolean;
  payload?: TrendTooltipPayloadItem[];
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const row = payload[0].payload;
  return (
    <div className="px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-sm text-xs space-y-1">
      <div className="font-mono font-semibold text-neutral-950 dark:text-white border-b border-neutral-100 dark:border-neutral-800 pb-1">
        {row.label}
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-emerald-700 dark:text-emerald-400">Revenue</span>
        <span className="font-semibold text-neutral-950 dark:text-white">{formatINR(row.revenue)}</span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-rose-700 dark:text-rose-400">Expense</span>
        <span className="font-semibold text-neutral-950 dark:text-white">{formatINR(row.expense)}</span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums pt-1 border-t border-neutral-100 dark:border-neutral-800">
        <span className="text-neutral-500">Net</span>
        <span
          className={`font-bold ${
            row.net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
          }`}
        >
          {row.net >= 0 ? '+' : ''}
          {formatINR(row.net)}
        </span>
      </div>
    </div>
  );
};

export const SoloFounderCockpit: React.FC<SoloFounderCockpitProps> = ({
  tenantProfile,
  financialSnapshot,
  complianceItems,
  retainers,
  proposals,
  notes,
  products = [],
  orders = [],
  customers = [],
  entries = [],
  tasks,
  onSaveNote,
  onDeleteNote,
  onNavigateTab,
  accentColor = '#d97706',
}) => {
  const { locale } = useI18n();
  const { isDark } = useTheme();
  const branding = useIndustryBranding(tenantProfile, accentColor, locale);
  const SectorIcon = branding.icon;
  const effectiveAccent = branding.accentColor;
  const [noteKind, setNoteKind] = useState<FounderNoteItem['kind']>('priority');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDetail, setNoteDetail] = useState('');
  const [trendChartMode, setTrendChartMode] = useState<'bar' | 'area'>('bar');
  const [heatmapFilter, setHeatmapFilter] = useState<HeatmapActivityFilter>('all');
  const [selectedHeatmapDay, setSelectedHeatmapDay] = useState<ActivityHeatmapDayCell | null>(null);
  const [storedTasks, setStoredTasks] = useState<ProjectTaskItem[]>(() => {
    if (tasks) return tasks;
    try {
      const saved =
        localStorage.getItem('succezo_tasks_v1') || localStorage.getItem('sest_tasks_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore storage read failure
    }
    return [];
  });

  useEffect(() => {
    if (tasks) return;
    let active = true;
    loadUgcSnapshot<ProjectTaskItem[]>(tenantProfile.tenantId, 'tasks')
      .then((snap) => {
        if (active && snap?.data?.length) {
          setStoredTasks(snap.data);
        }
      })
      .catch(() => {});

    authorizedFetch('/api/tasks', {
      headers: { 'x-tenant-id': tenantProfile.tenantId },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.tasks) && data.tasks.length > 0) {
          setStoredTasks(data.tasks);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [tenantProfile.tenantId, tasks]);

  const effectiveTasks = tasks ?? storedTasks;

  const activeIndustryPackId = tenantProfile.industryPack || 'solo_consultant';
  const sectorCustomization = useMemo(
    () => getSectorModuleCustomization(activeIndustryPackId, locale),
    [activeIndustryPackId, locale]
  );

  const [sectorVerticalRecords, setSectorVerticalRecords] = useState<LiveVerticalRecordInput[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementInput[]>([]);
  const [stockDemandFilter, setStockDemandFilter] = useState<'alerts' | 'all'>('alerts');
  const [showSectorMetricsOverlay, setShowSectorMetricsOverlay] = useState(false);
  const [overlayLoading, setOverlayLoading] = useState(false);
  const [overlayError, setOverlayError] = useState<string | null>(null);
  const [overlayLastSyncedAt, setOverlayLastSyncedAt] = useState<string | null>(null);
  const [overlayVendorBills, setOverlayVendorBills] = useState<
    Array<{ netPayableINR?: number; tdsAmountINR?: number; status?: string }>
  >([]);
  const [overlayAgingSummary, setOverlayAgingSummary] = useState<{
    aging?: { receivables?: Record<string, number>; payables?: Record<string, number> };
    tax?: { netGstPayableINR?: number; tdsPayableTotalINR?: number };
  } | null>(null);

  const fetchLiveSectorMetrics = useCallback(async () => {
    setOverlayLoading(true);
    setOverlayError(null);
    const headers = { 'x-tenant-id': tenantProfile.tenantId };
    const allowedDomains = new Set([
      'manufacturing_bom',
      'real_estate_boq',
      'jewellery_bullion',
      'salon_studio',
      'hospitality',
      'pharma_health',
      'agro_dairy',
      'auto_electronics',
      'institution_logistics',
      'specialized_india',
    ]);
    const recordsUrl = allowedDomains.has(sectorCustomization.primaryVerticalTab)
      ? `/api/verticals/records?domain=${encodeURIComponent(sectorCustomization.primaryVerticalTab)}`
      : '/api/verticals/records';

    try {
      const [recRes, agingRes, billsRes, tasksRes, mvRes] = await Promise.allSettled([
        authorizedFetch(recordsUrl, { headers }),
        authorizedFetch('/api/finance/aging-tax-summary', { headers }),
        authorizedFetch('/api/procurement/vendor-bills', { headers }),
        authorizedFetch('/api/tasks', { headers }),
        authorizedFetch('/api/inventory/movements', { headers }),
      ]);

      let anySucceeded = false;

      if (recRes.status === 'fulfilled' && recRes.value.ok) {
        const recJson = await recRes.value.json();
        if (Array.isArray(recJson?.records)) {
          setSectorVerticalRecords(recJson.records);
          anySucceeded = true;
        }
      }
      if (agingRes.status === 'fulfilled' && agingRes.value.ok) {
        const agingJson = await agingRes.value.json();
        if (agingJson?.aging || agingJson?.tax) {
          setOverlayAgingSummary({ aging: agingJson.aging, tax: agingJson.tax });
          anySucceeded = true;
        }
      }
      if (billsRes.status === 'fulfilled' && billsRes.value.ok) {
        const billsJson = await billsRes.value.json();
        if (Array.isArray(billsJson?.vendorBills)) {
          setOverlayVendorBills(billsJson.vendorBills);
          anySucceeded = true;
        }
      }
      if (!tasks && tasksRes.status === 'fulfilled' && tasksRes.value.ok) {
        const tasksJson = await tasksRes.value.json();
        if (Array.isArray(tasksJson?.tasks)) {
          setStoredTasks(tasksJson.tasks);
          anySucceeded = true;
        }
      }
      if (mvRes.status === 'fulfilled' && mvRes.value.ok) {
        const mvJson = await mvRes.value.json();
        if (Array.isArray(mvJson?.movements)) {
          setStockMovements(mvJson.movements);
          anySucceeded = true;
        }
      }

      if (!anySucceeded) {
        setOverlayError('Live backend metrics unavailable; displaying current workspace state.');
      }
      setOverlayLastSyncedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    } catch {
      setOverlayError('Network error while refreshing live sector metrics.');
    } finally {
      setOverlayLoading(false);
    }
  }, [tenantProfile.tenantId, sectorCustomization.primaryVerticalTab, tasks]);

  useEffect(() => {
    let active = true;
    const allowedDomains = new Set([
      'manufacturing_bom',
      'real_estate_boq',
      'jewellery_bullion',
      'salon_studio',
      'hospitality',
      'pharma_health',
      'agro_dairy',
      'auto_electronics',
      'institution_logistics',
      'specialized_india',
    ]);
    const recordsUrl = allowedDomains.has(sectorCustomization.primaryVerticalTab)
      ? `/api/verticals/records?domain=${encodeURIComponent(sectorCustomization.primaryVerticalTab)}`
      : '/api/verticals/records';

    authorizedFetch(recordsUrl, { headers: { 'x-tenant-id': tenantProfile.tenantId } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.records)) {
          setSectorVerticalRecords(data.records);
        }
      })
      .catch(() => {});

    authorizedFetch('/api/inventory/movements', {
      headers: { 'x-tenant-id': tenantProfile.tenantId },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.movements)) {
          setStockMovements(data.movements);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [tenantProfile.tenantId, sectorCustomization.primaryVerticalTab]);

  useEffect(() => {
    if (!showSectorMetricsOverlay) return;
    void fetchLiveSectorMetrics();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSectorMetricsOverlay(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSectorMetricsOverlay, fetchLiveSectorMetrics]);

  const sectorSummary = useMemo(
    () =>
      buildCockpitSectorSummaryWidgets({
        industryPackId: activeIndustryPackId,
        products,
        orders,
        customers,
        proposals,
        retainers,
        tasks: effectiveTasks,
        complianceItems,
        financialSnapshot,
        entries,
        verticalRecords: sectorVerticalRecords,
      }),
    [
      activeIndustryPackId,
      products,
      orders,
      customers,
      proposals,
      retainers,
      effectiveTasks,
      complianceItems,
      financialSnapshot,
      entries,
      sectorVerticalRecords,
    ]
  );

  const sectorOverlayData = useMemo(
    () =>
      buildCockpitSectorMetricsOverlayData({
        industryPackId: activeIndustryPackId,
        verticalRecords: sectorVerticalRecords,
        financialSnapshot,
        products,
        orders,
        customers,
        tasks: effectiveTasks,
        complianceItems,
        retainers,
        vendorBills: overlayVendorBills,
        agingSummary: overlayAgingSummary,
      }),
    [
      activeIndustryPackId,
      sectorVerticalRecords,
      financialSnapshot,
      products,
      orders,
      customers,
      effectiveTasks,
      complianceItems,
      retainers,
      overlayVendorBills,
      overlayAgingSummary,
    ]
  );

  const stockDemandForecast = useMemo(
    () =>
      buildCockpitStockDemandForecast({
        industryPackId: activeIndustryPackId,
        products,
        orders,
        stockMovements,
        verticalRecords: sectorVerticalRecords,
      }),
    [activeIndustryPackId, products, orders, stockMovements, sectorVerticalRecords]
  );

  const visibleStockDemandRows = useMemo(() => {
    const filtered =
      stockDemandFilter === 'alerts'
        ? stockDemandForecast.items.filter((i) => i.riskLevel !== 'healthy')
        : stockDemandForecast.items;
    return filtered.slice(0, 6);
  }, [stockDemandForecast.items, stockDemandFilter]);

  const operationalAlerts = useMemo(
    () =>
      buildCockpitOperationalAlerts({
        industryPackId: activeIndustryPackId,
        products,
        orders,
        tasks: effectiveTasks,
        complianceItems,
        verticalRecords: sectorVerticalRecords,
        stockDemandSummary: stockDemandForecast,
        stockMovements,
      }),
    [
      activeIndustryPackId,
      products,
      orders,
      effectiveTasks,
      complianceItems,
      sectorVerticalRecords,
      stockDemandForecast,
      stockMovements,
    ]
  );

  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const [autoPushEnabled, setAutoPushEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`succezo_ops_autopush_${tenantProfile.tenantId}`);
      if (saved === 'false') return false;
    } catch {
      // Ignore storage error
    }
    return true;
  });

  const [acknowledgedAlertIds, setAcknowledgedAlertIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`succezo_ops_alert_ack_${tenantProfile.tenantId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
      }
    } catch {
      // Ignore storage error
    }
    return [];
  });

  const [showAcknowledgedAlerts, setShowAcknowledgedAlerts] = useState(false);
  const [dispatchedTags, setDispatchedTags] = useState<string[]>([]);
  const [lastPushReceipt, setLastPushReceipt] = useState<OperationalPushDispatchResult | null>(null);
  const dispatchedPushRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    try {
      localStorage.setItem(
        `succezo_ops_autopush_${tenantProfile.tenantId}`,
        autoPushEnabled ? 'true' : 'false'
      );
    } catch {
      // Ignore storage error
    }
  }, [tenantProfile.tenantId, autoPushEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `succezo_ops_alert_ack_${tenantProfile.tenantId}`,
        JSON.stringify(acknowledgedAlertIds)
      );
    } catch {
      // Ignore storage error
    }
  }, [tenantProfile.tenantId, acknowledgedAlertIds]);

  const handleDispatchOperationalPush = useCallback(
    async (alert: SectorOperationalAlertItem) => {
      const result = await triggerOperationalPushNotification(alert);
      setPushPermission(result.permission);
      dispatchedPushRef.current.add(`${activeIndustryPackId}:${alert.id}`);
      setDispatchedTags((prev) => (prev.includes(alert.pushTag) ? prev : [...prev, alert.pushTag]));
      setLastPushReceipt(result);
    },
    [activeIndustryPackId]
  );

  const handleRequestPushPermission = useCallback(async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') {
      setPushPermission('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setPushPermission(perm);
      if (perm === 'granted') {
        const firstUrgent =
          operationalAlerts.alerts.find((a) => !acknowledgedAlertIds.includes(a.id)) ||
          operationalAlerts.alerts[0];
        if (firstUrgent) {
          await handleDispatchOperationalPush(firstUrgent);
        }
      }
    } catch {
      setPushPermission(Notification.permission);
    }
  }, [operationalAlerts.alerts, acknowledgedAlertIds, handleDispatchOperationalPush]);

  const handleDispatchAllUrgent = useCallback(async () => {
    const targets = operationalAlerts.alerts.filter(
      (a) => !acknowledgedAlertIds.includes(a.id) && (a.severity === 'urgent' || a.severity === 'high')
    );
    const list = targets.length > 0 ? targets.slice(0, 3) : operationalAlerts.alerts.slice(0, 1);
    for (const item of list) {
      await handleDispatchOperationalPush(item);
    }
  }, [operationalAlerts.alerts, acknowledgedAlertIds, handleDispatchOperationalPush]);

  // Auto-dispatch urgent sector alerts once per session when browser push permission is granted
  useEffect(() => {
    if (!autoPushEnabled || pushPermission !== 'granted') return;
    const unnotifiedUrgent = operationalAlerts.alerts.filter(
      (a) =>
        a.severity === 'urgent' &&
        !acknowledgedAlertIds.includes(a.id) &&
        !dispatchedPushRef.current.has(`${activeIndustryPackId}:${a.id}`)
    );
    if (unnotifiedUrgent.length === 0) return;

    const topAlert = unnotifiedUrgent[0];
    dispatchedPushRef.current.add(`${activeIndustryPackId}:${topAlert.id}`);
    void triggerOperationalPushNotification(topAlert).then((result) => {
      setPushPermission(result.permission);
      setDispatchedTags((prev) =>
        prev.includes(topAlert.pushTag) ? prev : [...prev, topAlert.pushTag]
      );
      setLastPushReceipt(result);
    });
  }, [
    autoPushEnabled,
    pushPermission,
    operationalAlerts.alerts,
    acknowledgedAlertIds,
    activeIndustryPackId,
  ]);

  const visibleOperationalAlerts = useMemo(() => {
    if (showAcknowledgedAlerts) return operationalAlerts.alerts;
    return operationalAlerts.alerts.filter((a) => !acknowledgedAlertIds.includes(a.id));
  }, [operationalAlerts.alerts, acknowledgedAlertIds, showAcknowledgedAlerts]);

  const executiveSummary = useMemo(
    () =>
      buildExecutiveIndustrySummaryReport({
        industryPackId: activeIndustryPackId,
        tenantName: tenantProfile.businessName,
        gstin: tenantProfile.gstin,
        financialSnapshot,
        products,
        orders,
        customers,
        proposals,
        retainers,
        tasks: effectiveTasks,
        complianceItems,
        entries,
        verticalRecords: sectorVerticalRecords,
        stockMovements,
        stockDemandSummary: stockDemandForecast,
        operationalAlertsSummary: operationalAlerts,
        sectorSummary,
        sectorOverlayData,
      }),
    [
      activeIndustryPackId,
      tenantProfile.businessName,
      tenantProfile.gstin,
      financialSnapshot,
      products,
      orders,
      customers,
      proposals,
      retainers,
      effectiveTasks,
      complianceItems,
      entries,
      sectorVerticalRecords,
      stockMovements,
      stockDemandForecast,
      operationalAlerts,
      sectorSummary,
      sectorOverlayData,
    ]
  );

  const [execExportNotice, setExecExportNotice] = useState<string | null>(null);
  const [showExecSummaryPreview, setShowExecSummaryPreview] = useState(false);

  const handleExportExecPdf = useCallback(() => {
    const file = downloadExecutiveIndustrySummaryPdf(executiveSummary);
    setExecExportNotice(`Generated ${file}`);
  }, [executiveSummary]);

  const handleExportExecCsv = useCallback(() => {
    const count = downloadExecutiveIndustrySummaryCsv(executiveSummary);
    setExecExportNotice(
      `Exported Executive_Industry_Summary_${executiveSummary.industryPackId}_${executiveSummary.generatedDateLabel}.csv (${count} metrics)`
    );
  }, [executiveSummary]);

  const trendProfile = useMemo(
    () => getIndustryTrendWatchProfile(activeIndustryPackId),
    [activeIndustryPackId]
  );
  const [trendQueryInput, setTrendQueryInput] = useState('');
  const [trendLoading, setTrendLoading] = useState(false);
  const [trendError, setTrendError] = useState<string | null>(null);
  const [trendBrief, setTrendBrief] = useState<{
    text: string;
    provider: string;
    modelId: string;
    fallbackUsed: boolean;
    groundingSources: Array<{ title: string; uri: string }>;
    updatedAt: string;
    queryUsed: string;
  } | null>(null);

  const fetchGroundedIndustryTrends = useCallback(
    async (customQuery?: string) => {
      const prompt = buildGroundedMarketPrompt({
        industryPackId: activeIndustryPackId,
        queryText: customQuery,
        financialSnapshot,
        stockDemandSummary: stockDemandForecast,
      });
      setTrendLoading(true);
      setTrendError(null);
      try {
        const resp = await authorizedFetch('/api/gemini/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-tenant-id': tenantProfile.tenantId,
          },
          body: JSON.stringify({
            messages: [{ role: 'user', text: prompt }],
            templateContext: `${tenantProfile.businessName} (${trendProfile.packName})`,
            industryPackId: activeIndustryPackId,
            enableSearchGrounding: true,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data?.error || 'Unable to fetch market trend summary');
        }
        setTrendBrief({
          text: String(data?.text || '').trim(),
          provider: String(data?.provider || 'deterministic_fallback'),
          modelId: String(data?.modelId || 'gemini-4-hydrogen'),
          fallbackUsed: Boolean(data?.fallbackUsed),
          groundingSources: Array.isArray(data?.groundingSources) ? data.groundingSources : [],
          updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          queryUsed: customQuery || trendProfile.headline,
        });
      } catch (err: any) {
        setTrendError(err?.message || 'Market intelligence temporarily paused.');
      } finally {
        setTrendLoading(false);
      }
    },
    [
      activeIndustryPackId,
      financialSnapshot,
      stockDemandForecast,
      tenantProfile.tenantId,
      tenantProfile.businessName,
      trendProfile.packName,
      trendProfile.headline,
    ]
  );

  useEffect(() => {
    let active = true;
    const prompt = buildGroundedMarketPrompt({
      industryPackId: activeIndustryPackId,
      financialSnapshot,
      stockDemandSummary: stockDemandForecast,
    });
    setTrendLoading(true);
    setTrendError(null);
    authorizedFetch('/api/gemini/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tenant-id': tenantProfile.tenantId,
      },
      body: JSON.stringify({
        messages: [{ role: 'user', text: prompt }],
        templateContext: `${tenantProfile.businessName} (${trendProfile.packName})`,
        industryPackId: activeIndustryPackId,
        enableSearchGrounding: true,
      }),
    })
      .then(async (resp) => {
        const data = await resp.json();
        if (!active) return;
        if (!resp.ok) throw new Error(data?.error || 'Unable to load trends');
        setTrendBrief({
          text: String(data?.text || '').trim(),
          provider: String(data?.provider || 'deterministic_fallback'),
          modelId: String(data?.modelId || 'gemini-4-hydrogen'),
          fallbackUsed: Boolean(data?.fallbackUsed),
          groundingSources: Array.isArray(data?.groundingSources) ? data.groundingSources : [],
          updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          queryUsed: trendProfile.headline,
        });
      })
      .catch((err: any) => {
        if (active) setTrendError(err?.message || 'Unable to load market intelligence');
      })
      .finally(() => {
        if (active) setTrendLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeIndustryPackId, tenantProfile.tenantId, tenantProfile.businessName, trendProfile.packName, trendProfile.headline]);

  const handleOpenTrendsInAiChat = useCallback(
    (customPrompt?: string) => {
      if (typeof window === 'undefined') return;
      if (!customPrompt && trendBrief?.text) {
        window.dispatchEvent(
          new CustomEvent('succezo:ai-ask-grounded', {
            detail: {
              openDrawer: true,
              enableGrounding: true,
              prompt: `Live Market Analysis for ${trendProfile.packName}: ${trendProfile.headline}`,
              preloadedText: trendBrief.text,
              groundingSources: trendBrief.groundingSources,
            },
          })
        );
        return;
      }
      const prompt = buildGroundedMarketPrompt({
        industryPackId: activeIndustryPackId,
        queryText: customPrompt,
        financialSnapshot,
        stockDemandSummary: stockDemandForecast,
      });
      window.dispatchEvent(
        new CustomEvent('succezo:ai-ask-grounded', {
          detail: {
            openDrawer: true,
            enableGrounding: true,
            prompt,
          },
        })
      );
    },
    [
      activeIndustryPackId,
      financialSnapshot,
      stockDemandForecast,
      trendBrief,
      trendProfile.packName,
      trendProfile.headline,
    ]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  const financialTrend = useMemo(
    () =>
      buildCockpitFinancialTrendSeries({
        financialSnapshot,
        entries,
        monthsCount: 6,
      }),
    [financialSnapshot, entries]
  );

  const activityHeatmap = useMemo(
    () =>
      buildCockpitYtdActivityHeatmap({
        orders,
        entries,
        tasks: effectiveTasks,
        notes,
        complianceItems,
        filterMode: heatmapFilter,
      }),
    [orders, entries, effectiveTasks, notes, complianceItems, heatmapFilter]
  );

  const urgentCompliance = useMemo(() => {
    return complianceItems
      .filter((c) => c.status !== 'filed')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 5);
  }, [complianceItems]);

  const activeRetainersMRR = useMemo(() => {
    return retainers
      .filter((r) => r.status === 'active')
      .reduce((acc, r) => {
        if (r.frequency === 'monthly') return acc + r.amountINR;
        if (r.frequency === 'quarterly') return acc + Math.round(r.amountINR / 3);
        return acc + Math.round(r.amountINR / 12);
      }, 0);
  }, [retainers]);

  const openProposalsValue = useMemo(() => {
    return proposals
      .filter((p) => p.status === 'draft' || p.status === 'sent' || p.status === 'viewed')
      .reduce((acc, p) => acc + p.totalINR, 0);
  }, [proposals]);

  const monthlyBurnEstimate = useMemo(() => {
    return financialSnapshot.expenseTotal > 0 ? Math.round(financialSnapshot.expenseTotal / 12) : 0;
  }, [financialSnapshot.expenseTotal]);

  const runwayMonths = useMemo(() => {
    if (monthlyBurnEstimate <= 0 || financialSnapshot.cashAndBankBalance <= 0) return null;
    return Math.round((financialSnapshot.cashAndBankBalance / monthlyBurnEstimate) * 10) / 10;
  }, [financialSnapshot.cashAndBankBalance, monthlyBurnEstimate]);

  const gridStroke = isDark ? '#262626' : '#e5e5e5';
  const axisStroke = isDark ? '#525252' : '#a3a3a3';
  const tickFill = isDark ? '#a3a3a3' : '#525252';

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    const item: FounderNoteItem = {
      id: `fn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      tenantId: tenantProfile.tenantId,
      kind: noteKind,
      title: noteTitle.trim(),
      detail: noteDetail.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    await onSaveNote(item);
    setNoteTitle('');
    setNoteDetail('');
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <SectorIcon className="w-5 h-5" style={{ color: effectiveAccent }} />
            <h2 className="text-lg font-bold text-neutral-950 dark:text-neutral-100">
              {branding.terminology.cockpitHeadingPrefix} — {tenantProfile.businessName}
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Daily cash position, {branding.terminology.customerPlural.toLowerCase()} &amp; {branding.terminology.orderSingular.toLowerCase()} velocity, statutory due dates, and priorities for {branding.shortLabel}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            data-testid="open-sector-metrics-overlay"
            onClick={() => setShowSectorMetricsOverlay(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap shrink-0"
          >
            <Gauge className="w-3.5 h-3.5" style={{ color: effectiveAccent }} />
            <span>Sector Metrics</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('finance')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-medium cursor-pointer hover:border-neutral-400 dark:hover:border-neutral-600 whitespace-nowrap shrink-0"
          >
            <Receipt className="w-3.5 h-3.5" style={{ color: effectiveAccent }} />
            <span>Record Expense / Journal</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('contracts')}
            style={{ backgroundColor: effectiveAccent, color: branding.contrastTextOnAccent }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSignature className="w-3.5 h-3.5" />
            <span>New Agreement / Quote</span>
          </button>
        </div>
      </div>

      {/* Live Financial Metrics (Zero Fake Placeholder Totals) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500 flex items-center justify-between">
            <span>Cash &amp; Bank</span>
            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatINR(financialSnapshot.cashAndBankBalance)}</div>
          <div className="text-[11px] text-neutral-500">
            {runwayMonths !== null ? `Est. Runway: ${runwayMonths} mo` : 'Runway: N/A until burn logged'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Receivables / Payables</div>
          <div className="text-xl font-bold font-mono tabular-nums">
            {formatINR(financialSnapshot.accountsReceivableBalance)}
          </div>
          <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
            Payable: {formatINR(financialSnapshot.accountsPayableBalance)}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Net GST Liability</div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatINR(financialSnapshot.gstPayableNet)}</div>
          <div className="text-[11px] text-neutral-500">Output minus ITC ledger</div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Active Retainer MRR</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatINR(activeRetainersMRR)}
          </div>
          <div className="text-[11px] text-neutral-500">
            {retainers.filter((r) => r.status === 'active').length} active schedules
          </div>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 space-y-1">
          <div className="text-[10px] font-mono uppercase text-neutral-500">Open Proposals</div>
          <div className="text-xl font-bold font-mono tabular-nums">{formatINR(openProposalsValue)}</div>
          <div className="text-[11px] text-neutral-500">
            {proposals.filter((p) => p.status === 'signed').length} signed agreements
          </div>
        </div>
      </div>

      {/* Dynamic Sector-Specific Summary Widgets (Driven by active industryPackId) */}
      <section
        data-testid="cockpit-sector-summary-widgets"
        data-industry-pack={sectorSummary.packId}
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-2 min-w-0">
            <SectorIcon className="w-4 h-4 shrink-0" style={{ color: effectiveAccent }} />
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white truncate">
              {sectorSummary.sectionHeading}
            </h3>
            <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
              · {sectorSummary.shortLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab(sectorSummary.primaryVerticalTab)}
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <span>Open Sector Suite</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {sectorSummary.widgets.map((widget) => {
            const valueColor =
              widget.tone === 'emerald'
                ? 'text-emerald-700 dark:text-emerald-400'
                : widget.tone === 'amber'
                ? 'text-amber-700 dark:text-amber-400'
                : widget.tone === 'sky'
                ? 'text-sky-700 dark:text-sky-400'
                : 'text-neutral-950 dark:text-white';
            return (
              <div
                key={widget.id}
                className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                    {widget.title}
                  </div>
                  <div className={`text-lg font-bold font-mono tabular-nums ${valueColor}`}>
                    {widget.valueText}
                  </div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {widget.subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab(widget.targetTab)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-neutral-800 dark:text-neutral-200 hover:underline cursor-pointer self-start whitespace-nowrap"
                >
                  <span>{widget.actionLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sector-Specific Key Performance Indicator Cards (Driven by active industryPackId) */}
      <IndustryKpiPanel
        tenantProfile={tenantProfile}
        products={products}
        orders={orders}
        customers={customers}
        financialSnapshot={financialSnapshot}
        entries={entries}
        tasks={effectiveTasks}
        verticalRecords={sectorVerticalRecords}
        onNavigateTab={onNavigateTab}
      />

      {/* Predictive Stock Demand Widget (Historical Consumption + Active Sector Rules) */}
      <section
        data-testid="cockpit-stock-demand-widget"
        data-industry-pack={stockDemandForecast.packId}
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TrendingDown className="w-4 h-4 shrink-0" style={{ color: effectiveAccent }} />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Stock Demand
              </h3>
              <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                · {stockDemandForecast.sectorRule.ruleName} ({stockDemandForecast.sectorRule.safetyBufferDays}d buffer)
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Predictive replenishment signals combining historical order &amp; stock-out velocity with {stockDemandForecast.shortLabel} sector safety rules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-0.5 text-[11px] font-mono">
              <button
                type="button"
                data-testid="stock-demand-filter-alerts"
                onClick={() => setStockDemandFilter('alerts')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  stockDemandFilter === 'alerts'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                Alerts ({stockDemandForecast.impendingShortageCount})
              </button>
              <button
                type="button"
                data-testid="stock-demand-filter-all"
                onClick={() => setStockDemandFilter('all')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  stockDemandFilter === 'all'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                All SKUs ({stockDemandForecast.items.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab(stockDemandForecast.sectorRule.targetRestockTab)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{stockDemandForecast.sectorRule.shortageActionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Impending Shortages</div>
            <div
              className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                stockDemandForecast.criticalCount > 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : stockDemandForecast.warningCount > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {stockDemandForecast.impendingShortageCount} SKU{stockDemandForecast.impendingShortageCount === 1 ? '' : 's'}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
              {stockDemandForecast.criticalCount} critical · {stockDemandForecast.warningCount} warning
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Projected Daily Burn</div>
            <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {stockDemandForecast.totalDailyBurnUnits} u/day
            </div>
            <div className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
              {stockDemandForecast.sectorRule.velocityMultiplier}x {stockDemandForecast.shortLabel} multiplier
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Sector Safety Policy</div>
            <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {stockDemandForecast.sectorRule.safetyBufferDays} Days
            </div>
            <div className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
              Default lead {stockDemandForecast.sectorRule.reorderLeadDaysDefault}d · {stockDemandForecast.items.length} tracked
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Est. Restock Budget</div>
            <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {formatINR(stockDemandForecast.estimatedRestockBudgetINR)}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              To cover lead time + sector buffer
            </div>
          </div>
        </div>

        {/* Forecast Rows */}
        {stockDemandForecast.items.length === 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-3 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-900/40 text-xs text-neutral-600 dark:text-neutral-400">
            <div className="flex items-center gap-2">
              <Boxes className="w-4 h-4 text-neutral-500 shrink-0" />
              <span>Add catalog SKUs or POS items to unlock predictive Stock Demand alerts for {stockDemandForecast.shortLabel}.</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('pos')}
              className="text-xs font-semibold underline text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Open POS &amp; Inventory →
            </button>
          </div>
        ) : visibleStockDemandRows.length === 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
            <span>All {stockDemandForecast.items.length} inventory SKUs are safely stocked above the {stockDemandForecast.sectorRule.safetyBufferDays}-day {stockDemandForecast.shortLabel} threshold.</span>
            <button
              type="button"
              onClick={() => setStockDemandFilter('all')}
              className="text-xs font-semibold underline cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Inspect All SKUs →
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {visibleStockDemandRows.map((row) => {
              const riskTextClass =
                row.riskLevel === 'critical'
                  ? 'text-rose-700 dark:text-rose-400'
                  : row.riskLevel === 'warning'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400';
              const riskLabel =
                row.riskLevel === 'critical'
                  ? 'CRITICAL SHORTAGE'
                  : row.riskLevel === 'warning'
                  ? 'BUFFER BREACH'
                  : 'HEALTHY COVER';

              return (
                <div
                  key={row.productId}
                  data-testid="stock-demand-row"
                  data-risk-level={row.riskLevel}
                  className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-950 dark:text-white truncate">
                        {row.title}
                      </div>
                      <div className="text-[10px] font-mono text-neutral-500 mt-0.5">
                        {row.sku} · {row.category} · Lead {row.effectiveLeadTimeDays}d
                      </div>
                    </div>
                    <span className={`text-[10px] font-mono font-bold uppercase whitespace-nowrap shrink-0 ${riskTextClass}`}>
                      {riskLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-neutral-200/80 dark:border-neutral-800 font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] text-neutral-500">On Hand</div>
                      <div className="font-bold text-neutral-900 dark:text-neutral-100">
                        {row.currentStock} u
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-neutral-500">Burn Rate</div>
                      <div className="font-bold text-neutral-900 dark:text-neutral-100">
                        {row.dailyConsumptionRate}/day
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-neutral-500">Run-Out Est.</div>
                      <div className={`font-bold ${riskTextClass}`}>
                        {row.projectedDaysRemaining !== null
                          ? `${row.projectedDaysRemaining}d (${row.predictedShortageDate})`
                          : 'Stable'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-neutral-200/70 dark:border-neutral-800/80">
                    <span className="text-neutral-600 dark:text-neutral-400 truncate" title={row.shortageReason}>
                      {row.shortageReason}
                    </span>
                    {row.recommendedReorderQty > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          dispatchWorkspaceHandoff({
                            kind: 'restock_pos_sku',
                            sourceTab: 'cockpit',
                            targetTab: stockDemandForecast.sectorRule.targetRestockTab,
                            sku: row.sku || row.productId,
                            productTitle: row.title,
                            suggestedQuantity: row.recommendedReorderQty,
                          });
                          onNavigateTab(stockDemandForecast.sectorRule.targetRestockTab);
                        }}
                        className="font-mono font-semibold text-neutral-900 dark:text-neutral-100 hover:underline cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                      >
                        Restock +{row.recommendedReorderQty} u →
                      </button>
                    ) : (
                      <span className="font-mono text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                        Sufficient
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Operational Alert Widget with Time-Sensitive Sector Push Notifications */}
      <section
        data-testid="cockpit-operational-alert-widget"
        data-industry-pack={operationalAlerts.packId}
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <BellRing className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Operational Alert
              </h3>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 tabular-nums">
                {operationalAlerts.shortLabel} · {operationalAlerts.urgentCount} Urgent / {operationalAlerts.totalCount} Total
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Time-sensitive {operationalAlerts.packName} checks and stockout triggers with instant browser push notifications.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pushPermission === 'default' && (
              <button
                type="button"
                data-testid="enable-operational-push-btn"
                onClick={() => void handleRequestPushPermission()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Enable Push Notifications</span>
              </button>
            )}

            <button
              type="button"
              data-testid="toggle-autopush-btn"
              onClick={() => setAutoPushEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono cursor-pointer whitespace-nowrap shrink-0 ${
                autoPushEnabled
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
              }`}
            >
              <span>Auto-Push: {autoPushEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              data-testid="dispatch-urgent-pushes-btn"
              onClick={() => void handleDispatchAllUrgent()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Push Urgent Alerts</span>
            </button>
          </div>
        </div>

        {/* Live Push Delivery Confirmation Banner */}
        {lastPushReceipt && (
          <div
            data-testid="operational-push-receipt"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold text-neutral-950 dark:text-white">
                  Push Dispatched: {lastPushReceipt.title}
                </span>
                <span className="ml-2 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  via{' '}
                  {lastPushReceipt.deliveredVia === 'service_worker'
                    ? 'Service Worker Push'
                    : lastPushReceipt.deliveredVia === 'browser_notification'
                    ? 'Browser Notification'
                    : `In-App Alert Banner (permission: ${lastPushReceipt.permission})`}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastPushReceipt(null)}
              className="text-[11px] font-mono text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Dismiss Notice
            </button>
          </div>
        )}

        {/* Alert Cards */}
        {visibleOperationalAlerts.length === 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300">
            <span>All {operationalAlerts.shortLabel} operational alerts have been acknowledged.</span>
            <button
              type="button"
              onClick={() => {
                setAcknowledgedAlertIds([]);
                setShowAcknowledgedAlerts(false);
              }}
              className="text-xs font-semibold underline cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Restore Sector Alerts →
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {visibleOperationalAlerts.map((alert) => {
              const isAck = acknowledgedAlertIds.includes(alert.id);
              const wasDispatched = dispatchedTags.includes(alert.pushTag);
              const severityTextClass =
                alert.severity === 'urgent'
                  ? 'text-rose-700 dark:text-rose-400'
                  : alert.severity === 'high'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-neutral-600 dark:text-neutral-400';

              return (
                <div
                  key={alert.id}
                  data-testid="operational-alert-card"
                  data-alert-severity={alert.severity}
                  className={`p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 flex flex-col justify-between gap-2.5 ${
                    isAck ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-mono font-bold uppercase ${severityTextClass}`}>
                          {alert.severity}
                        </span>
                        <span className="text-[10px] font-mono text-neutral-400">·</span>
                        <span className="text-[10px] font-mono text-neutral-500 truncate">
                          {alert.sourceModuleLabel}
                        </span>
                      </div>
                      <h4 className="font-bold text-neutral-950 dark:text-white mt-0.5 leading-snug">
                        {alert.title}
                      </h4>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] font-mono font-semibold tabular-nums text-neutral-800 dark:text-neutral-200 whitespace-nowrap">
                        {alert.dueLabel}
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-neutral-500 whitespace-nowrap">
                        {alert.metricBadgeText}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                    {alert.message}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-200/80 dark:border-neutral-800">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="trigger-operational-push-btn"
                        onClick={() => void handleDispatchOperationalPush(alert)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Bell className="w-3 h-3" />
                        <span>{wasDispatched ? 'Re-Send Push' : 'Send Push Alert'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAcknowledgedAlertIds((prev) =>
                            prev.includes(alert.id)
                              ? prev.filter((x) => x !== alert.id)
                              : [...prev, alert.id]
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3 h-3" />
                        <span>{isAck ? 'Restore' : 'Acknowledge'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigateTab(alert.targetTab)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Open Module</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {acknowledgedAlertIds.length > 0 && (
          <div className="flex items-center justify-end text-[11px] font-mono text-neutral-500">
            <button
              type="button"
              onClick={() => setShowAcknowledgedAlerts((prev) => !prev)}
              className="underline hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            >
              {showAcknowledgedAlerts
                ? 'Hide Acknowledged Alerts'
                : `Show ${acknowledgedAlertIds.length} Acknowledged`}
            </button>
          </div>
        )}
      </section>

      {/* Executive Industry Summaries — One-Click PDF & CSV Generator */}
      <section
        data-testid="cockpit-executive-summary-widget"
        data-industry-pack={executiveSummary.industryPackId}
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <FileDown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Executive Industry Summaries
              </h3>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 tabular-nums">
                {executiveSummary.shortLabel} · {executiveSummary.reportId}
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {executiveSummary.executiveOverview}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="export-exec-summary-pdf-btn"
              onClick={handleExportExecPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export Executive PDF</span>
            </button>

            <button
              type="button"
              data-testid="export-exec-summary-csv-btn"
              onClick={handleExportExecCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export CSV Metrics</span>
            </button>
          </div>
        </div>

        {execExportNotice && (
          <div
            data-testid="exec-summary-export-notice"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 font-mono"
          >
            <span>{execExportNotice}</span>
            <button
              type="button"
              onClick={() => setExecExportNotice(null)}
              className="text-[11px] underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">
              {executiveSummary.headlineMetricLabel}
            </div>
            <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {executiveSummary.headlineMetricValue}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              Primary {executiveSummary.shortLabel} Benchmark
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Net Profit Margin</div>
            <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {executiveSummary.financialHighlights.profitMarginPercent}%
            </div>
            <div className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
              Net {formatCompactINR(executiveSummary.financialHighlights.netProfitINR)} / Rev {formatCompactINR(executiveSummary.financialHighlights.revenueINR)}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Compliance Readiness</div>
            <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {executiveSummary.complianceScorePercent}% Filed
            </div>
            <div className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
              {executiveSummary.urgentAlertsCount} Urgent · {executiveSummary.alertsCount} Active Alerts
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Aggregated KPIs</div>
            <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {executiveSummary.sectorMetrics.length} Rows Ready
            </div>
            <div className="text-[11px] font-mono tabular-nums text-neutral-500 mt-0.5">
              {executiveSummary.shortagesCount} Stock Risks Included
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1 text-[11px] font-mono">
          <span className="text-neutral-500">
            Includes financials, {executiveSummary.headlineMetricLabel}, Stock Demand &amp; compliance scores.
          </span>
          <button
            type="button"
            data-testid="toggle-exec-summary-preview-btn"
            onClick={() => setShowExecSummaryPreview((prev) => !prev)}
            className="underline text-neutral-800 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            {showExecSummaryPreview ? 'Hide Report Preview' : 'Preview Report Rows'}
          </button>
        </div>

        {showExecSummaryPreview && (
          <div
            data-testid="exec-summary-preview-table"
            className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800"
          >
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-neutral-50 dark:bg-neutral-900/80 text-[10px] font-mono uppercase text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <tr>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">KPI / Metric</th>
                  <th className="px-3 py-2">Current Value</th>
                  <th className="px-3 py-2">Target / Benchmark</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {executiveSummary.sectorMetrics.map((row, idx) => (
                  <tr key={`${row.section}-${row.metricLabel}-${idx}`} className="bg-white dark:bg-neutral-950">
                    <td className="px-3 py-2 font-mono text-[11px] text-neutral-500 whitespace-nowrap">
                      {row.section}
                    </td>
                    <td className="px-3 py-2 font-semibold text-neutral-950 dark:text-white">
                      {row.metricLabel}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
                      {row.formattedValue}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-neutral-500">
                      {row.benchmarkOrTarget}
                    </td>
                    <td
                      className={`px-3 py-2 font-mono text-[10px] font-bold uppercase whitespace-nowrap ${
                        row.status === 'critical'
                          ? 'text-rose-700 dark:text-rose-400'
                          : row.status === 'attention'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {row.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Industry Trend Analyst Widget — AI Chat Assistant + Live Search Grounding */}
      <section
        data-testid="cockpit-industry-trend-analyst-widget"
        data-industry-pack={trendProfile.packId}
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Industry Trend Analyst
              </h3>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400">
                {trendProfile.shortLabel} · Live Search Grounding
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {trendProfile.headline} — real-time commodity, rate, and booking signals bridged with AI Chat Assistant.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="refresh-industry-trends-btn"
              disabled={trendLoading}
              onClick={() => void fetchGroundedIndustryTrends(trendQueryInput.trim() || undefined)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${trendLoading ? 'animate-spin' : ''}`} />
              <span>{trendLoading ? 'Analyzing...' : 'Refresh Live Brief'}</span>
            </button>

            <button
              type="button"
              data-testid="trend-open-ai-chat-btn"
              onClick={() => handleOpenTrendsInAiChat(trendQueryInput.trim() || undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask in AI Chat Assistant</span>
            </button>
          </div>
        </div>

        {/* Tracked Market Drivers + Quick Query Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {trendProfile.suggestedQueries.map((q) => (
              <button
                key={q.id}
                type="button"
                disabled={trendLoading}
                onClick={() => void fetchGroundedIndustryTrends(q.prompt)}
                className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                {q.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 truncate">
            Tracking: {trendProfile.trackedDrivers.join(' · ')}
          </div>
        </div>

        {/* Custom Grounded Query Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!trendLoading && trendQueryInput.trim()) {
              void fetchGroundedIndustryTrends(trendQueryInput.trim());
            }
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={trendQueryInput}
            onChange={(e) => setTrendQueryInput(e.target.value)}
            placeholder={`Ask real-time ${trendProfile.shortLabel} question (e.g., MCX rates, supplier pricing, booking demand)...`}
            className="flex-1 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-none focus:border-neutral-500"
          />
          <button
            type="submit"
            disabled={trendLoading || !trendQueryInput.trim()}
            className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-semibold text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            Run Grounded Query
          </button>
        </form>

        {/* Trend Analyst Output Card */}
        {trendError ? (
          <div className="px-3 py-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-300">
            {trendError}
          </div>
        ) : trendBrief ? (
          <div
            data-testid="industry-trend-analyst-output"
            className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 space-y-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200/80 dark:border-neutral-800 text-[10px] font-mono text-neutral-500">
              <span>
                {trendBrief.provider === 'gemini' && !trendBrief.fallbackUsed
                  ? `LIVE GOOGLE SEARCH GROUNDED · ${trendBrief.modelId}`
                  : `SECTOR MARKET BENCHMARK BRIEF · ${trendProfile.packId}`}
              </span>
              <span className="tabular-nums">Updated {trendBrief.updatedAt}</span>
            </div>

            <div className="text-xs leading-relaxed text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap">
              {trendBrief.text}
            </div>

            {trendBrief.groundingSources.length > 0 && (
              <div className="pt-2 border-t border-neutral-200/80 dark:border-neutral-800 space-y-1.5">
                <div className="text-[10px] font-mono uppercase text-neutral-500">
                  Verified Grounding Sources
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {trendBrief.groundingSources.slice(0, 5).map((src) => {
                    const safeUri = sanitizeExternalUrl(src.uri);
                    if (!safeUri) return null;
                    return (
                      <a
                        key={safeUri}
                        href={safeUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] text-neutral-800 dark:text-neutral-200 hover:underline max-w-[240px]"
                        title={src.title}
                      >
                        <span className="truncate">{src.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="px-3 py-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 text-xs text-neutral-500 font-mono">
            Preparing {trendProfile.shortLabel} market intelligence briefing...
          </div>
        )}
      </section>

      {/* Monthly Revenue & Expense Trends Mini-Dashboard (Recharts + financialSnapshot) */}
      <section
        data-testid="cockpit-revenue-expense-mini-dashboard"
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Monthly Revenue &amp; Expense Trends
              </h3>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400">
                6M Snapshot
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Live P&amp;L trajectory derived from your double-entry financial snapshot and posted journal vouchers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-0.5 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setTrendChartMode('bar')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  trendChartMode === 'bar'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                Bars
              </button>
              <button
                type="button"
                onClick={() => setTrendChartMode('area')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  trendChartMode === 'area'
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                Trend
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('finance')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer whitespace-nowrap"
            >
              <span>Full Ledger</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Summary Strip directly from financialSnapshot */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-neutral-500">
              <span className="w-2 h-2 rounded-sm bg-emerald-600 inline-block" />
              <span>Total Revenue</span>
            </div>
            <div className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatINR(financialTrend.totalRevenue)}
            </div>
            {financialTrend.topRevenueAccount && (
              <div className="text-[11px] text-neutral-500 truncate mt-0.5">
                Top: {financialTrend.topRevenueAccount}
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-neutral-500">
              <span className="w-2 h-2 rounded-sm bg-rose-600 inline-block" />
              <span>Total Expenses</span>
            </div>
            <div className="text-base font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">
              {formatINR(financialTrend.totalExpense)}
            </div>
            {financialTrend.topExpenseAccount && (
              <div className="text-[11px] text-neutral-500 truncate mt-0.5">
                Top: {financialTrend.topExpenseAccount}
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Net Profit / Loss</div>
            <div
              className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                financialTrend.netProfitLoss >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {financialTrend.netProfitLoss >= 0 ? '+' : ''}
              {formatINR(financialTrend.netProfitLoss)}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              {financialSnapshot.isTrialBalanced ? 'Trial Balance Verified' : 'Review Ledger Balance'}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Operating Margin</div>
            <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {financialTrend.marginPercent !== null ? `${financialTrend.marginPercent}%` : 'N/A'}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              {financialTrend.activeMonthsCount} active month{financialTrend.activeMonthsCount === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        {/* Responsive Recharts Visualization */}
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {trendChartMode === 'bar' ? (
              <BarChart
                data={financialTrend.points}
                margin={{ top: 8, right: 12, left: -4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={axisStroke}
                  tick={{ fill: tickFill, fontSize: 11 }}
                />
                <YAxis
                  stroke={axisStroke}
                  tick={{ fill: tickFill, fontSize: 11 }}
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                  width={60}
                />
                <Tooltip content={<CockpitFinancialTooltip />} />
                <Bar
                  dataKey="revenue"
                  name="Revenue"
                  fill="#059669"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
                <Bar
                  dataKey="expense"
                  name="Expenses"
                  fill="#e11d48"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            ) : (
              <AreaChart
                data={financialTrend.points}
                margin={{ top: 8, right: 12, left: -4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={axisStroke}
                  tick={{ fill: tickFill, fontSize: 11 }}
                />
                <YAxis
                  stroke={axisStroke}
                  tick={{ fill: tickFill, fontSize: 11 }}
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                  width={60}
                />
                <Tooltip content={<CockpitFinancialTooltip />} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Revenue"
                  stroke="#059669"
                  fill="#059669"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Expenses"
                  stroke="#e11d48"
                  fill="#e11d48"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {financialTrend.totalRevenue === 0 && financialTrend.totalExpense === 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-900/40 text-xs text-neutral-600 dark:text-neutral-400">
            <span>No revenue or expense vouchers posted yet in this financial snapshot.</span>
            <button
              type="button"
              onClick={() => onNavigateTab('finance')}
              className="text-xs font-semibold underline text-neutral-900 dark:text-neutral-100 cursor-pointer self-start sm:self-auto"
            >
              Post first journal or expense →
            </button>
          </div>
        )}
      </section>

      {/* Year-to-Date Activity Heatmap (Sales + Completed Tasks & Filings) */}
      <section
        data-testid="cockpit-ytd-activity-heatmap"
        className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                {activityHeatmap.year} Year-to-Date Activity Heatmap
              </h3>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400">
                {activityHeatmap.ytdStartIso} → {activityHeatmap.referenceIso}
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Pinpoints your most productive business periods across sales orders, invoice bookings, completed tasks, and filed obligations.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-0.5 text-[11px] font-mono shrink-0 self-start sm:self-auto">
            {(
              [
                { id: 'all', label: 'All Activity' },
                { id: 'sales', label: 'Sales' },
                { id: 'tasks', label: 'Tasks' },
              ] as Array<{ id: HeatmapActivityFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setHeatmapFilter(opt.id);
                  setSelectedHeatmapDay(null);
                }}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  heatmapFilter === opt.id
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Productive Period Insights Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Most Productive Month</div>
            <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {activityHeatmap.mostProductiveMonth ? activityHeatmap.mostProductiveMonth.label : 'No activity yet'}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 font-mono tabular-nums">
              {activityHeatmap.mostProductiveMonth
                ? `${activityHeatmap.mostProductiveMonth.totalActivities} events · ${formatINR(activityHeatmap.mostProductiveMonth.salesRevenueINR)}`
                : 'Log sales or complete tasks'}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Peak Activity Day</div>
            <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
              {activityHeatmap.peakDay ? activityHeatmap.peakDay.dateIso : '—'}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 font-mono tabular-nums">
              {activityHeatmap.peakDay
                ? `${activityHeatmap.peakDay.salesCount} sales · ${activityHeatmap.peakDay.completedTasksCount} tasks`
                : '0 recorded events YTD'}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">Top Weekday &amp; Streak</div>
            <div className="text-base font-bold text-neutral-950 dark:text-white mt-0.5">
              {activityHeatmap.mostProductiveWeekday ? activityHeatmap.mostProductiveWeekday.weekday : '—'}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 font-mono tabular-nums">
              Current streak: {activityHeatmap.currentStreakDays}d · Best: {activityHeatmap.longestStreakDays}d
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] font-mono uppercase text-neutral-500">YTD Volume</div>
            <div className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {activityHeatmap.totalActivities} events ({activityHeatmap.activeDaysCount}d active)
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5 font-mono tabular-nums">
              {activityHeatmap.totalSalesEvents} sales · {activityHeatmap.totalCompletedTasks} completed tasks
            </div>
          </div>
        </div>

        {/* YTD Calendar Grid */}
        <div className="overflow-x-auto pb-1">
          <div className="inline-block min-w-full">
            {/* Month Labels */}
            <div className="flex items-center pl-8 mb-1.5 text-[10px] font-mono text-neutral-500 select-none">
              {activityHeatmap.weeks.map((week) => (
                <div key={`wk-hdr-${week.weekIndex}`} className="w-[15px] shrink-0 overflow-visible">
                  {week.monthLabel && <span className="whitespace-nowrap">{week.monthLabel}</span>}
                </div>
              ))}
            </div>

            <div className="flex items-start gap-1.5">
              {/* Day-of-week Labels */}
              <div className="grid grid-rows-7 gap-[3px] text-[10px] font-mono text-neutral-500 pr-1 pt-[1px] select-none shrink-0 w-7 text-right">
                <span className="h-[12px] leading-[12px]">&nbsp;</span>
                <span className="h-[12px] leading-[12px]">Mon</span>
                <span className="h-[12px] leading-[12px]">&nbsp;</span>
                <span className="h-[12px] leading-[12px]">Wed</span>
                <span className="h-[12px] leading-[12px]">&nbsp;</span>
                <span className="h-[12px] leading-[12px]">Fri</span>
                <span className="h-[12px] leading-[12px]">&nbsp;</span>
              </div>

              {/* Weekly Columns (Jan 1 -> Today) */}
              <div className="flex gap-[3px]">
                {activityHeatmap.weeks.map((week) => (
                  <div key={`wk-col-${week.weekIndex}`} className="grid grid-rows-7 gap-[3px]">
                    {week.days.map((day) => {
                      if (!day.inYtdWindow) {
                        return (
                          <div
                            key={day.dateIso}
                            aria-hidden="true"
                            className="w-[12px] h-[12px] opacity-0 pointer-events-none"
                          />
                        );
                      }

                      const isSelected = selectedHeatmapDay?.dateIso === day.dateIso;
                      const isTasksMode = heatmapFilter === 'tasks';
                      const levelClass =
                        day.intensityLevel === 0
                          ? 'bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800'
                          : isTasksMode
                          ? day.intensityLevel === 1
                            ? 'bg-sky-200 dark:bg-sky-950 border border-sky-300/70 dark:border-sky-900'
                            : day.intensityLevel === 2
                            ? 'bg-sky-400 dark:bg-sky-800 border border-sky-500/50 dark:border-sky-700'
                            : day.intensityLevel === 3
                            ? 'bg-sky-500 dark:bg-sky-600'
                            : 'bg-sky-700 dark:bg-sky-400'
                          : day.intensityLevel === 1
                          ? 'bg-emerald-200 dark:bg-emerald-950 border border-emerald-300/70 dark:border-emerald-900'
                          : day.intensityLevel === 2
                          ? 'bg-emerald-400 dark:bg-emerald-800 border border-emerald-500/50 dark:border-emerald-700'
                          : day.intensityLevel === 3
                          ? 'bg-emerald-500 dark:bg-emerald-600'
                          : 'bg-emerald-700 dark:bg-emerald-400';

                      return (
                        <button
                          key={day.dateIso}
                          type="button"
                          data-heatmap-date={day.dateIso}
                          data-intensity={day.intensityLevel}
                          onMouseEnter={() => setSelectedHeatmapDay(day)}
                          onFocus={() => setSelectedHeatmapDay(day)}
                          onClick={() =>
                            setSelectedHeatmapDay((prev) => (prev?.dateIso === day.dateIso ? null : day))
                          }
                          title={`${day.dateIso}: ${day.salesCount} sales (${formatINR(day.salesRevenueINR)}), ${day.completedTasksCount} completed tasks`}
                          aria-label={`${day.dateIso}: ${day.totalActivities} total activities`}
                          className={`w-[12px] h-[12px] rounded-[2px] cursor-pointer transition-transform ${levelClass} ${
                            isSelected ? 'ring-1 ring-offset-1 ring-neutral-950 dark:ring-white' : ''
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Selected Day Breakdown + Intensity Legend */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
            {selectedHeatmapDay ? (
              <>
                <span className="font-semibold text-neutral-950 dark:text-white">
                  {selectedHeatmapDay.dateIso}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Sales: {selectedHeatmapDay.salesCount} ({formatINR(selectedHeatmapDay.salesRevenueINR)})
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Completed Tasks: {selectedHeatmapDay.completedTasksCount}
                </span>
              </>
            ) : (
              <span>Hover or click any day square to inspect daily sales and task completions.</span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab(heatmapFilter === 'tasks' ? 'tasks' : 'pos')}
              className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:underline cursor-pointer"
            >
              {heatmapFilter === 'tasks' ? 'Open Task Tracker →' : 'Open POS & Sales →'}
            </button>
            <div className="flex items-center gap-1 text-[10px] font-mono text-neutral-500 select-none">
              <span>Less</span>
              <span className="w-[10px] h-[10px] rounded-[2px] bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800" />
              <span
                className={`w-[10px] h-[10px] rounded-[2px] ${
                  heatmapFilter === 'tasks' ? 'bg-sky-200 dark:bg-sky-950' : 'bg-emerald-200 dark:bg-emerald-950'
                }`}
              />
              <span
                className={`w-[10px] h-[10px] rounded-[2px] ${
                  heatmapFilter === 'tasks' ? 'bg-sky-400 dark:bg-sky-800' : 'bg-emerald-400 dark:bg-emerald-800'
                }`}
              />
              <span
                className={`w-[10px] h-[10px] rounded-[2px] ${
                  heatmapFilter === 'tasks' ? 'bg-sky-500 dark:bg-sky-600' : 'bg-emerald-500 dark:bg-emerald-600'
                }`}
              />
              <span
                className={`w-[10px] h-[10px] rounded-[2px] ${
                  heatmapFilter === 'tasks' ? 'bg-sky-700 dark:bg-sky-400' : 'bg-emerald-700 dark:bg-emerald-400'
                }`}
              />
              <span>More</span>
            </div>
          </div>
        </div>
      </section>

      {/* Conditional Industry Intelligence Operational Charts */}
      <CockpitIndustryIntelligence
        tenantProfile={tenantProfile}
        products={products}
        orders={orders}
        customers={customers}
        financialSnapshot={financialSnapshot}
        entries={entries}
        onNavigateTab={onNavigateTab}
      />

      {/* Main Split: Priorities & Decisions vs Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Founder Priorities, Decisions & Meeting Notes */}
        <div className="lg:col-span-2 space-y-4">
          <form onSubmit={handleAddNote} className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                Daily Focus, Decisions &amp; {branding.terminology.customerSingular} Notes
              </h3>
              <select value={noteKind} onChange={(e) => setNoteKind(e.target.value as any)} className="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800">
                <option value="priority">Daily Priority</option>
                <option value="weekly_target">Weekly Target</option>
                <option value="decision">Founder Decision Log</option>
                <option value="meeting_note">{branding.terminology.customerSingular} Call Note</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder={`Priority, ${branding.terminology.customerSingular.toLowerCase()} note, or weekly target...`}
                className="sm:col-span-2 px-3 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
              />
              <button
                type="submit"
                style={{ backgroundColor: effectiveAccent, color: branding.contrastTextOnAccent }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Item</span>
              </button>
            </div>
            <input
              type="text"
              value={noteDetail}
              onChange={(e) => setNoteDetail(e.target.value)}
              placeholder="Optional context, metric target, or follow-up note"
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800"
            />
          </form>

          <div className="space-y-2">
            {notes.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 text-xs text-neutral-500">
                No daily priorities or decisions logged yet. Add today's top focus above.
              </div>
            ) : (
              notes.map((n) => (
                <div key={n.id} className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => onSaveNote({ ...n, status: n.status === 'done' ? 'open' : 'done' })}
                      className="mt-0.5 cursor-pointer text-neutral-500 hover:text-emerald-600"
                    >
                      {n.status === 'done' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Circle className="w-4 h-4" />}
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800">
                          {n.kind.replace('_', ' ')}
                        </span>
                        <span className={`font-semibold ${n.status === 'done' ? 'line-through text-neutral-400' : ''}`}>
                          {n.title}
                        </span>
                      </div>
                      {n.detail && <p className="text-neutral-600 dark:text-neutral-400 mt-1">{n.detail}</p>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(n.id)}
                    className="p-1 text-neutral-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Upcoming Statutory Deadlines */}
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs h-fit">
          <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
            <h3 className="font-bold flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-amber-600" />
              <span>Upcoming Compliance</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('compliance')}
              className="text-[11px] font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {urgentCompliance.length === 0 ? (
            <p className="text-neutral-500 py-4 text-center">
              No pending filings. Populate statutory schedule in Compliance Calendar.
            </p>
          ) : (
            <div className="space-y-2.5">
              {urgentCompliance.map((c) => {
                const isOverdue = c.dueDate < todayIso;
                return (
                  <div key={c.id} className="p-2.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{c.title}</span>
                      {isOverdue && <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                    </div>
                    <div className="flex justify-between font-mono text-[10px] text-neutral-500">
                      <span>{c.authority}</span>
                      <span className={isOverdue ? 'text-rose-600 font-bold' : ''}>{c.dueDate}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Live Sector Metrics Overlay Modal */}
      {showSectorMetricsOverlay && (
        <div
          data-testid="cockpit-sector-metrics-overlay"
          data-industry-pack={sectorOverlayData.packId}
          role="dialog"
          aria-modal="true"
          aria-label={`${sectorOverlayData.shortLabel} Sector Metrics Overlay`}
          className="fixed inset-0 z-[80] bg-neutral-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowSectorMetricsOverlay(false);
            }
          }}
        >
          <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-2xl flex flex-col">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: effectiveAccent, color: branding.contrastTextOnAccent }}
                >
                  <Gauge className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    {sectorOverlayData.packName} · {sectorOverlayData.packId}
                  </div>
                  <h3 className="text-base font-bold text-neutral-950 dark:text-white truncate">
                    {sectorOverlayData.overlayTitle}
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    {sectorOverlayData.overlaySubtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="refresh-sector-metrics-overlay"
                  onClick={() => void fetchLiveSectorMetrics()}
                  disabled={overlayLoading}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${overlayLoading ? 'animate-spin' : ''}`} />
                  <span>{overlayLoading ? 'Syncing...' : 'Refresh'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSectorMetricsOverlay(false)}
                  aria-label="Close Sector Metrics Overlay"
                  className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-5">
              {/* Primary Headline Operational Indicator */}
              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-mono uppercase text-neutral-500 dark:text-neutral-400">
                    Primary Live Indicator · {sectorOverlayData.shortLabel}
                  </div>
                  <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    {sectorOverlayData.headlineMetricLabel}
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <div
                    className="text-2xl font-bold font-mono tabular-nums"
                    style={{ color: effectiveAccent }}
                  >
                    {sectorOverlayData.headlineMetricValue}
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    {overlayLastSyncedAt ? `Synced at ${overlayLastSyncedAt}` : 'Live workspace telemetry'}
                  </div>
                </div>
              </div>

              {overlayError && (
                <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{overlayError}</span>
                </div>
              )}

              {/* Real-Time Sector Operational Indicator Cards */}
              {overlayLoading && sectorVerticalRecords.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[0, 1, 2, 3].map((slot) => (
                    <div
                      key={slot}
                      className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 h-28 animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sectorOverlayData.indicators.map((indicator) => {
                    const valueToneClass =
                      indicator.tone === 'emerald'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : indicator.tone === 'amber'
                        ? 'text-amber-700 dark:text-amber-400'
                        : indicator.tone === 'sky'
                        ? 'text-sky-700 dark:text-sky-400'
                        : indicator.tone === 'rose'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-neutral-950 dark:text-white';
                    return (
                      <div
                        key={indicator.id}
                        data-testid={`sector-metric-card-${indicator.id}`}
                        className="p-4 rounded-xl bg-white dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                            {indicator.label}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
                            {indicator.benchmark}
                          </span>
                        </div>
                        <div className={`text-xl font-bold font-mono tabular-nums ${valueToneClass}`}>
                          {indicator.valueText}
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                          {indicator.detail}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Live Vertical Operational Records Breakdown */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                    Recent Live Vertical &amp; Settlement Entries
                  </h4>
                  <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {sectorOverlayData.recentRecords.length} fetched records
                  </span>
                </div>

                {sectorOverlayData.recentRecords.length === 0 ? (
                  <div className="p-5 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    No persisted vertical entries recorded for {sectorOverlayData.shortLabel} yet. Create a work order, BOQ bill, or karigar lot in {sectorOverlayData.shortLabel} Suite to stream row-level telemetry here.
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden bg-white dark:bg-neutral-900/40">
                    {sectorOverlayData.recentRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 shrink-0">
                              {rec.referenceCode}
                            </span>
                            <span className="font-medium text-neutral-950 dark:text-neutral-100 truncate">
                              {rec.title}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                            {rec.partyName} · <span className="capitalize">{rec.status}</span>
                          </div>
                        </div>
                        <div className="font-mono font-bold tabular-nums text-neutral-950 dark:text-white whitespace-nowrap shrink-0">
                          {rec.amountText}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 truncate">
                Sources: {sectorOverlayData.dataSources.join(' · ')}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSectorMetricsOverlay(false)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSectorMetricsOverlay(false);
                    onNavigateTab(sectorOverlayData.primaryVerticalTab);
                  }}
                  style={{ backgroundColor: effectiveAccent, color: branding.contrastTextOnAccent }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                >
                  <span>Open {sectorOverlayData.shortLabel} Suite</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

