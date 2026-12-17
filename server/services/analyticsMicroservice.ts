import type { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  buildDriverDecomposition,
  buildEnterpriseCohorts,
  buildEnterpriseFunnel,
  buildSeededDrillThroughRows,
  computeLinearForecastSeries,
  evaluateFiveDataQualityGates,
  evaluateSeasonalityAnomaly,
  formatControlledExport,
  generateAnalyticsId,
  type AnalyticsDashboardConfig,
  type AnalyticsDomainKey,
  type AnalyticsIncidentAlert,
  type AnalyticsIngestionBatch,
  type AnalyticsRoleScope,
  type AnalyticsScheduledReport,
  type SemanticMetricDefinition,
} from './analyticsIntelligenceEngine';

function listAnaKind<T extends { id: string; tenantId: string; kind?: string }>(tenantId: string, kind: string): T[] {
  return persistence
    .listByTenant<T>('analyticsData', tenantId)
    .filter((r) => r.kind === kind);
}

function getAnaRecord<T extends { id: string; tenantId: string }>(tenantId: string, id: string): T | null {
  return persistence.getInTenant<T>('analyticsData', tenantId, id);
}

function ensureSeededAnalyticsData(tenantId: string): void {
  if (listAnaKind<SemanticMetricDefinition>(tenantId, 'metric').length > 0) return;
  const nowIso = new Date().toISOString();

  const metrics: SemanticMetricDefinition[] = [
    {
      id: `anm-${tenantId}-arr`,
      tenantId,
      kind: 'metric',
      code: 'FIN_NET_REVENUE_MRR',
      name: 'Net Monthly Recurring Revenue',
      domain: 'financial',
      certified: true,
      owner: 'VP Finance',
      stewardEmail: 'finance-bi@workspace.local',
      formula: 'SUM(recognized_mrr) - SUM(churn_mrr) + SUM(expansion_mrr)',
      grain: 'month, tenant, segment',
      numerator: 'Recognized + Expansion - Churned MRR',
      denominator: '1 (Currency Total)',
      exclusions: ['test_accounts', 'uncollected_draft_invoices', 'refunded_voids'],
      unit: 'currency',
      currentValue: 642500,
      previousValue: 598200,
      targetValue: 630000,
      seasonalBaseline: 618000,
      seasonalStdDev: 18500,
      freshnessSlaMinutes: 60,
      lastRefreshedAt: nowIso,
      lineage: {
        sourceSystems: ['accounting', 'billing', 'ecommerce'],
        transformations: ['stg_gl_postings', 'int_mrr_waterfall', 'mart_finance_kpis'],
        certifiedDataset: 'certified.finance_mrr_daily',
        downstreamDashboards: ['Executive Revenue Cockpit', 'CFO Reconciliation Board'],
      },
      alertPolicy: {
        enabled: true,
        warningThresholdPct: 6,
        criticalThresholdPct: 12,
        direction: 'below_baseline',
        routeToIncidentModule: true,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `anm-${tenantId}-winrate`,
      tenantId,
      kind: 'metric',
      code: 'SLS_WIN_RATE_PCT',
      name: 'Enterprise Sales Win Rate',
      domain: 'sales',
      certified: true,
      owner: 'Head of Revenue Operations',
      stewardEmail: 'revops@workspace.local',
      formula: 'COUNT(closed_won_opps) / NULLIF(COUNT(closed_won_opps + closed_lost_opps), 0) * 100',
      grain: 'week, region, sales_rep',
      numerator: 'Closed-Won Opportunities',
      denominator: 'All Closed Opportunities',
      exclusions: ['duplicate_leads', 'partner_sandbox_deals'],
      unit: 'percent',
      currentValue: 34.8,
      previousValue: 31.6,
      targetValue: 33.0,
      seasonalBaseline: 32.5,
      seasonalStdDev: 2.1,
      freshnessSlaMinutes: 45,
      lastRefreshedAt: nowIso,
      lineage: {
        sourceSystems: ['crm', 'sales'],
        transformations: ['stg_opportunities', 'mart_sales_funnel'],
        certifiedDataset: 'certified.sales_pipeline_funnel',
        downstreamDashboards: ['Executive Revenue Cockpit', 'Sales Velocity Board'],
      },
      alertPolicy: {
        enabled: true,
        warningThresholdPct: 8,
        criticalThresholdPct: 15,
        direction: 'below_baseline',
        routeToIncidentModule: true,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `anm-${tenantId}-nrr`,
      tenantId,
      kind: 'metric',
      code: 'CUS_NET_RETENTION_PCT',
      name: 'Net Dollar Retention (NRR)',
      domain: 'customer',
      certified: true,
      owner: 'VP Customer Success',
      stewardEmail: 'cs-analytics@workspace.local',
      formula: '(Starting_ARR + Expansion_ARR - Contraction_ARR - Churn_ARR) / Starting_ARR * 100',
      grain: 'cohort_month, segment',
      numerator: 'Retained + Expansion Cohort ARR',
      denominator: 'Starting Cohort ARR',
      exclusions: ['trial_workspaces', 'internal_demo_tenants'],
      unit: 'percent',
      currentValue: 121.4,
      previousValue: 118.9,
      targetValue: 120.0,
      seasonalBaseline: 119.0,
      seasonalStdDev: 3.2,
      freshnessSlaMinutes: 120,
      lastRefreshedAt: nowIso,
      lineage: {
        sourceSystems: ['crm', 'billing', 'surveys'],
        transformations: ['stg_subscriptions', 'mart_cohort_retention'],
        certifiedDataset: 'certified.customer_cohort_nrr',
        downstreamDashboards: ['Executive Revenue Cockpit', 'Retention & Cohorts'],
      },
      alertPolicy: {
        enabled: true,
        warningThresholdPct: 5,
        criticalThresholdPct: 10,
        direction: 'below_baseline',
        routeToIncidentModule: true,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `anm-${tenantId}-ops-sla`,
      tenantId,
      kind: 'metric',
      code: 'OPS_FULFILLMENT_SLA_PCT',
      name: 'On-Time Fulfillment SLA',
      domain: 'operational',
      certified: true,
      owner: 'COO Operations',
      stewardEmail: 'ops-bi@workspace.local',
      formula: 'COUNT(orders_delivered_within_sla) / NULLIF(COUNT(total_shipped_orders), 0) * 100',
      grain: 'day, warehouse, carrier',
      numerator: 'Orders Delivered Within SLA',
      denominator: 'Total Shipped Orders',
      exclusions: ['customer_requested_holds'],
      unit: 'percent',
      currentValue: 98.4,
      previousValue: 97.9,
      targetValue: 98.0,
      seasonalBaseline: 98.1,
      seasonalStdDev: 0.9,
      freshnessSlaMinutes: 30,
      lastRefreshedAt: nowIso,
      lineage: {
        sourceSystems: ['ecommerce', 'pos', 'inventory'],
        transformations: ['stg_shipments', 'mart_ops_sla'],
        certifiedDataset: 'certified.operations_fulfillment_sla',
        downstreamDashboards: ['Operations & Supply Chain'],
      },
      alertPolicy: {
        enabled: true,
        warningThresholdPct: 3,
        criticalThresholdPct: 6,
        direction: 'below_baseline',
        routeToIncidentModule: true,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `anm-${tenantId}-inv-turn`,
      tenantId,
      kind: 'metric',
      code: 'INV_TURNOVER_RATIO',
      name: 'Inventory Turnover Ratio',
      domain: 'inventory',
      certified: true,
      owner: 'Supply Chain Director',
      stewardEmail: 'inventory@workspace.local',
      formula: 'Annualized_COGS / Average_Inventory_Valuation',
      grain: 'month, warehouse, category',
      numerator: 'Annualized COGS',
      denominator: 'Average Inventory Value',
      exclusions: ['quarantined_damaged_stock'],
      unit: 'ratio',
      currentValue: 7.4,
      previousValue: 6.9,
      targetValue: 7.2,
      seasonalBaseline: 7.0,
      seasonalStdDev: 0.45,
      freshnessSlaMinutes: 180,
      lastRefreshedAt: nowIso,
      lineage: {
        sourceSystems: ['inventory', 'accounting'],
        transformations: ['stg_stock_ledger', 'mart_inventory_turns'],
        certifiedDataset: 'certified.inventory_turnover_monthly',
        downstreamDashboards: ['Operations & Supply Chain'],
      },
      alertPolicy: {
        enabled: true,
        warningThresholdPct: 10,
        criticalThresholdPct: 18,
        direction: 'below_baseline',
        routeToIncidentModule: true,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `anm-${tenantId}-wf-util`,
      tenantId,
      kind: 'metric',
      code: 'WKF_UTILIZATION_PCT',
      name: 'Workforce Billable Utilization',
      domain: 'workforce',
      certified: true,
      owner: 'VP People & Delivery',
      stewardEmail: 'people-bi@workspace.local',
      formula: 'SUM(billable_hours) / NULLIF(SUM(available_capacity_hours), 0) * 100',
      grain: 'week, department',
      numerator: 'Billable Delivery Hours',
      denominator: 'Net Available Capacity Hours',
      exclusions: ['statutory_holidays', 'approved_pto'],
      unit: 'percent',
      currentValue: 84.6,
      previousValue: 82.1,
      targetValue: 85.0,
      seasonalBaseline: 83.5,
      seasonalStdDev: 2.4,
      freshnessSlaMinutes: 120,
      lastRefreshedAt: nowIso,
      lineage: {
        sourceSystems: ['hr-hcm', 'payroll', 'booking'],
        transformations: ['stg_timesheets', 'mart_workforce_capacity'],
        certifiedDataset: 'certified.workforce_utilization_weekly',
        downstreamDashboards: ['People & Service Operations'],
      },
      alertPolicy: {
        enabled: true,
        warningThresholdPct: 7,
        criticalThresholdPct: 14,
        direction: 'below_baseline',
        routeToIncidentModule: false,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: `anm-${tenantId}-svc-mttr`,
      tenantId,
      kind: 'metric',
      code: 'SVC_MTTR_HOURS',
      name: 'Service Desk Mean Time to Resolution',
      domain: 'service',
      certified: true,
      owner: 'VP Support Operations',
      stewardEmail: 'service-bi@workspace.local',
      formula: 'AVG(resolved_at - opened_at) IN HOURS',
      grain: 'day, priority, queue',
      numerator: 'Total Ticket Resolution Hours',
      denominator: 'Resolved Ticket Count',
      exclusions: ['spam_tickets', 'auto_closed_duplicates'],
      unit: 'hours',
      currentValue: 3.4,
      previousValue: 4.1,
      targetValue: 4.0,
      seasonalBaseline: 3.9,
      seasonalStdDev: 0.6,
      freshnessSlaMinutes: 30,
      lastRefreshedAt: nowIso,
      lineage: {
        sourceSystems: ['helpdesk', 'booking', 'surveys'],
        transformations: ['stg_support_cases', 'mart_service_sla'],
        certifiedDataset: 'certified.service_mttr_daily',
        downstreamDashboards: ['People & Service Operations'],
      },
      alertPolicy: {
        enabled: true,
        warningThresholdPct: 15,
        criticalThresholdPct: 30,
        direction: 'above_baseline',
        routeToIncidentModule: true,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const dashboards: AnalyticsDashboardConfig[] = [
    {
      id: `andash-${tenantId}-exec`,
      tenantId,
      kind: 'dashboard',
      name: 'Executive Revenue & Growth Cockpit',
      roleScope: 'executive',
      domain: 'all',
      certified: true,
      description: 'Board-ready KPI scorecard with revenue forecasting, cohort NRR, conversion funnel, and variance driver decomposition.',
      defaultFilters: { period: '90d', segment: 'All', region: 'All' },
      metricCodes: ['FIN_NET_REVENUE_MRR', 'SLS_WIN_RATE_PCT', 'CUS_NET_RETENTION_PCT', 'OPS_FULFILLMENT_SLA_PCT'],
      widgets: [
        { id: 'w-rev-forecast', title: 'Revenue Trend & Seasonality Forecast', chartType: 'area', dataset: 'certified.finance_mrr_daily' },
        { id: 'w-funnel', title: 'Conversion Funnel', chartType: 'funnel', dataset: 'certified.sales_pipeline_funnel' },
        { id: 'w-cohorts', title: 'Cohort Retention Matrix', chartType: 'cohort', dataset: 'certified.customer_cohort_nrr' },
        { id: 'w-drivers', title: 'Revenue Driver Decomposition', chartType: 'waterfall', dataset: 'certified.finance_mrr_daily' },
      ],
      exportPolicy: { allowCsv: true, allowJson: true, maxRows: 500, redactPii: true },
      updatedAt: nowIso,
    },
    {
      id: `andash-${tenantId}-ops`,
      tenantId,
      kind: 'dashboard',
      name: 'Operations, Inventory & Service SLA Board',
      roleScope: 'operations',
      domain: 'operational',
      certified: true,
      description: 'Real-time fulfillment SLA, inventory turns, workforce utilization, and support MTTR monitoring.',
      defaultFilters: { period: '30d', segment: 'All', region: 'All' },
      metricCodes: ['OPS_FULFILLMENT_SLA_PCT', 'INV_TURNOVER_RATIO', 'WKF_UTILIZATION_PCT', 'SVC_MTTR_HOURS'],
      widgets: [
        { id: 'w-ops-sla', title: 'Fulfillment & Service SLA', chartType: 'bar', dataset: 'certified.operations_fulfillment_sla' },
        { id: 'w-inv-turn', title: 'Inventory Turnover Velocity', chartType: 'area', dataset: 'certified.inventory_turnover_monthly' },
      ],
      exportPolicy: { allowCsv: true, allowJson: true, maxRows: 250, redactPii: true },
      updatedAt: nowIso,
    },
  ];

  const batches: AnalyticsIngestionBatch[] = [
    {
      id: `anbatch-${tenantId}-fin`,
      tenantId,
      kind: 'ingestion_batch',
      dataset: 'certified.finance_mrr_daily',
      domain: 'financial',
      mode: 'incremental',
      recordsIngested: 6420,
      recordsTransformed: 6412,
      rejectedRecords: 8,
      reconciledSourceTotal: 642500,
      reconciledTargetTotal: 642500,
      reconciliationDelta: 0,
      reconciliationStatus: 'matched',
      durationMs: 410,
      completedAt: nowIso,
    },
    {
      id: `anbatch-${tenantId}-ops`,
      tenantId,
      kind: 'ingestion_batch',
      dataset: 'certified.operations_fulfillment_sla',
      domain: 'operational',
      mode: 'incremental',
      recordsIngested: 5980,
      recordsTransformed: 5976,
      rejectedRecords: 4,
      reconciledSourceTotal: 1842,
      reconciledTargetTotal: 1842,
      reconciliationDelta: 0,
      reconciliationStatus: 'matched',
      durationMs: 325,
      completedAt: nowIso,
    },
  ];

  const schedules: AnalyticsScheduledReport[] = [
    {
      id: `ansched-${tenantId}-exec-weekly`,
      tenantId,
      kind: 'scheduled_report',
      name: 'Monday Executive KPI Pack',
      dashboardId: dashboards[0].id,
      format: 'csv',
      cadence: 'weekly',
      recipients: ['ceo@workspace.local', 'cfo@workspace.local'],
      parameters: { period: '90d', segment: 'Enterprise', region: 'All' },
      active: true,
      lastRunAt: nowIso,
      lastRowCount: 8,
      createdAt: nowIso,
    },
  ];

  metrics.forEach((m) => persistence.upsertInTenant('analyticsData', m));
  dashboards.forEach((d) => persistence.upsertInTenant('analyticsData', d));
  batches.forEach((b) => persistence.upsertInTenant('analyticsData', b));
  schedules.forEach((s) => persistence.upsertInTenant('analyticsData', s));
}

export function attachAnalyticsMicroserviceRoutes(router: Router): void {
  // Overview snapshot across all 4 submodules
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededAnalyticsData(tenantId);

    const metrics = listAnaKind<SemanticMetricDefinition>(tenantId, 'metric');
    const dashboards = listAnaKind<AnalyticsDashboardConfig>(tenantId, 'dashboard');
    const batches = listAnaKind<AnalyticsIngestionBatch>(tenantId, 'ingestion_batch');
    const alerts = listAnaKind<AnalyticsIncidentAlert>(tenantId, 'metric_alert');
    const scheduledReports = listAnaKind<AnalyticsScheduledReport>(tenantId, 'scheduled_report');
    const qualityGates = evaluateFiveDataQualityGates({ metrics, batches });

    const domainSummaries = (
      ['operational', 'customer', 'financial', 'inventory', 'sales', 'workforce', 'service'] as AnalyticsDomainKey[]
    ).map((domain) => {
      const domMetrics = metrics.filter((m) => m.domain === domain);
      return {
        domain,
        metricCount: domMetrics.length,
        certifiedCount: domMetrics.filter((m) => m.certified).length,
        primaryMetric: domMetrics[0] || null,
      };
    });

    const historicalSeries = [
      { period: '2026-04', actual: 512000, seasonalFactor: 0.98 },
      { period: '2026-05', actual: 538400, seasonalFactor: 1.0 },
      { period: '2026-06', actual: 556900, seasonalFactor: 1.01 },
      { period: '2026-07', actual: 579200, seasonalFactor: 0.99 },
      { period: '2026-08', actual: 598200, seasonalFactor: 1.02 },
      { period: '2026-09', actual: 642500, seasonalFactor: 1.04 },
    ];
    const forecastSeries = computeLinearForecastSeries(historicalSeries, ['2026-10', '2026-11', '2026-12']);

    return res.json({
      ok: true,
      tenantId,
      summary: {
        certifiedMetrics: metrics.filter((m) => m.certified).length,
        totalMetrics: metrics.length,
        dashboards: dashboards.length,
        passingQualityGates: qualityGates.filter((g) => g.status === 'pass').length,
        totalQualityGates: qualityGates.length,
        openAlerts: alerts.filter((a) => a.status === 'open').length,
        scheduledReports: scheduledReports.length,
        reconciledBatches: batches.filter((b) => b.reconciliationStatus === 'matched').length,
      },
      domainSummaries,
      metrics,
      dashboards,
      qualityGates,
      alerts,
      scheduledReports,
      batches,
      cohorts: buildEnterpriseCohorts(),
      funnel: buildEnterpriseFunnel(),
      forecastSeries,
      driverDecomposition: buildDriverDecomposition(),
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `analytics.cockpit` — Role-aware Dashboards, Drill-Through, Self-Service
  // ==========================================================================
  router.post(
    '/dashboards',
    requireModuleEntitlement('analytics', 'analytics.cockpit'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededAnalyticsData(tenantId);
      const name = String(req.body?.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Dashboard name is required.' });

      const roleScope = (req.body?.roleScope || 'executive') as AnalyticsRoleScope;
      const domain = (req.body?.domain || 'all') as AnalyticsDomainKey | 'all';
      const nowIso = new Date().toISOString();

      const dashboard: AnalyticsDashboardConfig = {
        id: generateAnalyticsId('andash'),
        tenantId,
        kind: 'dashboard',
        name,
        roleScope,
        domain,
        certified: Boolean(req.body?.certified ?? false),
        description: String(req.body?.description || 'Role-governed self-service analytics board.'),
        defaultFilters: {
          period: req.body?.defaultFilters?.period || '90d',
          segment: String(req.body?.defaultFilters?.segment || 'All'),
          region: String(req.body?.defaultFilters?.region || 'All'),
        },
        metricCodes: Array.isArray(req.body?.metricCodes) ? req.body.metricCodes.map(String) : ['FIN_NET_REVENUE_MRR'],
        widgets: Array.isArray(req.body?.widgets)
          ? req.body.widgets
          : [{ id: 'w-custom-1', title: `${name} Trend`, chartType: 'area', dataset: 'certified.finance_mrr_daily' }],
        exportPolicy: {
          allowCsv: true,
          allowJson: true,
          maxRows: Math.min(1000, Math.max(10, Number(req.body?.exportPolicy?.maxRows || 250))),
          redactPii: req.body?.exportPolicy?.redactPii !== false,
        },
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('analyticsData', dashboard);
      return res.status(201).json({ ok: true, dashboard });
    }
  );

  // Drill-through reporting & controlled self-service dataset exploration
  router.get(
    '/drill-through',
    requireModuleEntitlement('analytics', 'analytics.cockpit'),
    (req, res) => {
      const domain = typeof req.query.domain === 'string' && req.query.domain !== 'all' ? req.query.domain : null;
      const segment = typeof req.query.segment === 'string' && req.query.segment !== 'All' ? req.query.segment : null;
      const region = typeof req.query.region === 'string' && req.query.region !== 'All' ? req.query.region : null;
      const redactPii = req.query.redactPii !== 'false';

      let rows = buildSeededDrillThroughRows();
      if (domain) rows = rows.filter((r) => r.domain === domain);
      if (segment) rows = rows.filter((r) => r.segment.toLowerCase() === segment.toLowerCase());
      if (region) rows = rows.filter((r) => r.region.toLowerCase() === region.toLowerCase());

      const safeRows = rows.map((r) =>
        redactPii
          ? { ...r, ownerEmail: r.ownerEmail.replace(/^[^@]+/, '***'), customerPhone: '[REDACTED_PII]' }
          : r
      );

      return res.json({
        ok: true,
        filters: { domain: domain || 'all', segment: segment || 'All', region: region || 'All' },
        piiRedacted: redactPii,
        totalRows: safeRows.length,
        rows: safeRows,
      });
    }
  );

  // Controlled Self-Service Query over certified datasets
  router.post(
    '/self-service/query',
    requireModuleEntitlement('analytics', 'analytics.cockpit'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededAnalyticsData(tenantId);
      const dataset = String(req.body?.dataset || 'certified.finance_mrr_daily');
      const requestedColumns = Array.isArray(req.body?.columns) ? req.body.columns.map(String) : ['entityName', 'domain', 'primaryAmount', 'status'];
      const restrictedCols = ['customerPhone', 'ssn', 'bankAccount', 'passwordHash'];
      const blocked = requestedColumns.filter((c: string) => restrictedCols.includes(c));
      if (blocked.length > 0) {
        return res.status(403).json({
          code: 'RESTRICTED_COLUMN_BLOCKED',
          error: `Self-service query blocked restricted PII/sensitive columns: ${blocked.join(', ')}.`,
          blockedColumns: blocked,
        });
      }

      const domainFilter = typeof req.body?.domain === 'string' && req.body.domain !== 'all' ? req.body.domain : null;
      const maxRows = Math.min(200, Math.max(1, Number(req.body?.limit || 50)));
      const rows = buildSeededDrillThroughRows()
        .filter((r) => !domainFilter || r.domain === domainFilter)
        .slice(0, maxRows)
        .map((row) => {
          const projected: Record<string, unknown> = {};
          requestedColumns.forEach((col: string) => {
            if (col in row) projected[col] = (row as unknown as Record<string, unknown>)[col];
          });
          return projected;
        });

      return res.json({
        ok: true,
        dataset,
        certifiedDataset: dataset.startsWith('certified.'),
        rowCount: rows.length,
        columns: requestedColumns,
        rows,
      });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `analytics.catalogue` — Certified Semantic Metric Catalogue & Lineage
  // ==========================================================================
  router.post(
    '/metrics',
    requireModuleEntitlement('analytics', 'analytics.catalogue'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededAnalyticsData(tenantId);

      const code = String(req.body?.code || '').trim().toUpperCase();
      const name = String(req.body?.name || '').trim();
      const formula = String(req.body?.formula || '').trim();
      if (!code || !name || !formula) {
        return res.status(400).json({ error: 'code, name, and formula are required for a semantic metric.' });
      }
      const nowIso = new Date().toISOString();
      const metric: SemanticMetricDefinition = {
        id: generateAnalyticsId('anm'),
        tenantId,
        kind: 'metric',
        code,
        name,
        domain: (req.body?.domain || 'operational') as AnalyticsDomainKey,
        certified: Boolean(req.body?.certified ?? true),
        owner: String(req.body?.owner || req.auth?.email || 'Data Steward'),
        stewardEmail: String(req.body?.stewardEmail || req.auth?.email || 'steward@workspace.local'),
        formula,
        grain: String(req.body?.grain || 'day, tenant'),
        numerator: String(req.body?.numerator || 'Metric Numerator'),
        denominator: String(req.body?.denominator || 'Metric Denominator'),
        exclusions: Array.isArray(req.body?.exclusions) ? req.body.exclusions.map(String) : ['test_records'],
        unit: (req.body?.unit || 'count') as SemanticMetricDefinition['unit'],
        currentValue: Number(req.body?.currentValue ?? 100),
        previousValue: Number(req.body?.previousValue ?? 95),
        targetValue: Number(req.body?.targetValue ?? 100),
        seasonalBaseline: Number(req.body?.seasonalBaseline ?? 98),
        seasonalStdDev: Number(req.body?.seasonalStdDev ?? 5),
        freshnessSlaMinutes: Math.max(5, Number(req.body?.freshnessSlaMinutes || 60)),
        lastRefreshedAt: nowIso,
        lineage: {
          sourceSystems: Array.isArray(req.body?.sourceSystems) ? req.body.sourceSystems.map(String) : ['crm'],
          transformations: Array.isArray(req.body?.transformations) ? req.body.transformations.map(String) : ['stg_source', 'mart_kpi'],
          certifiedDataset: String(req.body?.certifiedDataset || `certified.${code.toLowerCase()}`),
          downstreamDashboards: ['Executive Revenue & Growth Cockpit'],
        },
        alertPolicy: {
          enabled: true,
          warningThresholdPct: Number(req.body?.warningThresholdPct || 10),
          criticalThresholdPct: Number(req.body?.criticalThresholdPct || 20),
          direction: (req.body?.direction || 'both') as SemanticMetricDefinition['alertPolicy']['direction'],
          routeToIncidentModule: true,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('analyticsData', metric);
      return res.status(201).json({ ok: true, metric });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `analytics.industry` — 7 Domain Analytics, Ingestion, Incremental Refresh, Reconciliation & 5 Quality Gates
  // ==========================================================================
  router.post(
    '/ingestion/refresh',
    requireModuleEntitlement('analytics', 'analytics.industry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededAnalyticsData(tenantId);

      const domain = (req.body?.domain || 'financial') as AnalyticsDomainKey;
      const dataset = String(req.body?.dataset || `certified.${domain}_daily_mart`);
      const mode = req.body?.mode === 'full_backfill' ? 'full_backfill' : 'incremental';
      const recordsIngested = Math.max(10, Number(req.body?.recordsIngested || 1250));
      const rejectedRecords = Math.max(0, Number(req.body?.rejectedRecords || 2));
      const sourceTotal = Number(req.body?.reconciledSourceTotal ?? 642500);
      const targetTotal = Number(req.body?.reconciledTargetTotal ?? sourceTotal);
      const delta = Number((sourceTotal - targetTotal).toFixed(2));
      const nowIso = new Date().toISOString();

      const batch: AnalyticsIngestionBatch = {
        id: generateAnalyticsId('anbatch'),
        tenantId,
        kind: 'ingestion_batch',
        dataset,
        domain,
        mode,
        recordsIngested,
        recordsTransformed: Math.max(0, recordsIngested - rejectedRecords),
        rejectedRecords,
        reconciledSourceTotal: sourceTotal,
        reconciledTargetTotal: targetTotal,
        reconciliationDelta: delta,
        reconciliationStatus: Math.abs(delta) <= 0.01 ? 'matched' : 'variance_flagged',
        durationMs: 280,
        completedAt: nowIso,
      };
      persistence.upsertInTenant('analyticsData', batch);

      // Update freshness timestamp for metrics in this domain
      const metrics = listAnaKind<SemanticMetricDefinition>(tenantId, 'metric');
      metrics
        .filter((m) => m.domain === domain)
        .forEach((m) => {
          persistence.upsertInTenant('analyticsData', { ...m, lastRefreshedAt: nowIso, updatedAt: nowIso });
        });

      const refreshedMetrics = listAnaKind<SemanticMetricDefinition>(tenantId, 'metric');
      const allBatches = listAnaKind<AnalyticsIngestionBatch>(tenantId, 'ingestion_batch');
      const qualityGates = evaluateFiveDataQualityGates({ metrics: refreshedMetrics, batches: allBatches });

      return res.status(201).json({
        ok: true,
        batch,
        qualityGates,
      });
    }
  );

  router.get(
    '/quality-gates',
    requireModuleEntitlement('analytics', 'analytics.industry'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededAnalyticsData(tenantId);
      const metrics = listAnaKind<SemanticMetricDefinition>(tenantId, 'metric');
      const batches = listAnaKind<AnalyticsIngestionBatch>(tenantId, 'ingestion_batch');
      const qualityGates = evaluateFiveDataQualityGates({ metrics, batches });
      return res.json({ ok: true, qualityGates });
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `analytics.executive` — Anomaly Alerts + Incident Linkage, Exports & Scheduled Reports
  // ==========================================================================
  router.post(
    '/alerts/evaluate',
    requireModuleEntitlement('analytics', 'analytics.executive'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededAnalyticsData(tenantId);
      const metricCode = String(req.body?.metricCode || '').trim().toUpperCase();
      const metrics = listAnaKind<SemanticMetricDefinition>(tenantId, 'metric');
      const metric = metrics.find((m) => m.code === metricCode);
      if (!metric) return res.status(404).json({ error: `Metric '${metricCode}' not found.` });

      const observedValue = Number(req.body?.observedValue ?? metric.currentValue);
      const evaluation = evaluateSeasonalityAnomaly({
        observedValue,
        seasonalBaseline: metric.seasonalBaseline,
        seasonalStdDev: metric.seasonalStdDev,
        warningThresholdPct: metric.alertPolicy.warningThresholdPct,
        criticalThresholdPct: metric.alertPolicy.criticalThresholdPct,
        direction: metric.alertPolicy.direction,
      });

      if (evaluation.severity === 'normal') {
        return res.json({ ok: true, triggered: false, evaluation, metric });
      }

      const linkedIncidentId = `INC-${Date.now().toString(36).toUpperCase()}`;
      const alert: AnalyticsIncidentAlert = {
        id: generateAnalyticsId('analert'),
        tenantId,
        kind: 'metric_alert',
        metricCode: metric.code,
        metricName: metric.name,
        domain: metric.domain,
        severity: evaluation.severity,
        observedValue,
        seasonalBaseline: metric.seasonalBaseline,
        deviationZScore: evaluation.zScore,
        deviationPct: evaluation.deviationPct,
        status: 'open',
        linkedIncidentId,
        triggeredAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('analyticsData', alert);

      if (metric.alertPolicy.routeToIncidentModule) {
        await crossModuleEventBus.publish({
          tenantId,
          sourceModule: 'analytics',
          targetModule: 'notifications',
          eventType: 'analytics.kpi.anomaly_detected',
          summary: `${evaluation.severity.toUpperCase()} anomaly on ${metric.code} (${evaluation.deviationPct}% vs seasonal baseline) -> ${linkedIncidentId}`,
          payload: { alertId: alert.id, linkedIncidentId, metricCode: metric.code, observedValue },
          actorUid: req.auth?.email || req.auth?.uid || 'analytics-watchdog',
        });
      }

      return res.status(201).json({ ok: true, triggered: true, evaluation, alert });
    }
  );

  router.post(
    '/alerts/:alertId/status',
    requireModuleEntitlement('analytics', 'analytics.executive'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      const alert = getAnaRecord<AnalyticsIncidentAlert>(tenantId, String(req.params.alertId || ''));
      if (!alert || alert.kind !== 'metric_alert') return res.status(404).json({ error: 'Alert not found.' });
      const nextStatus = req.body?.status === 'resolved' ? 'resolved' : 'acknowledged';
      const updated: AnalyticsIncidentAlert = {
        ...alert,
        status: nextStatus,
        resolvedAt: nextStatus === 'resolved' ? new Date().toISOString() : alert.resolvedAt,
      };
      persistence.upsertInTenant('analyticsData', updated);
      return res.json({ ok: true, alert: updated });
    }
  );

  // Parameterized Export with Export Controls (maxRows & PII redaction)
  router.post(
    '/exports/run',
    requireModuleEntitlement('analytics', 'analytics.executive'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededAnalyticsData(tenantId);
      const format = req.body?.format === 'json' ? 'json' : 'csv';
      const domain = typeof req.body?.domain === 'string' && req.body.domain !== 'all' ? req.body.domain : null;
      const maxRows = Math.min(500, Math.max(1, Number(req.body?.maxRows || 100)));
      const redactPii = req.body?.redactPii !== false;

      let rows = buildSeededDrillThroughRows();
      if (domain) rows = rows.filter((r) => r.domain === domain);

      const exported = formatControlledExport({ rows, format, maxRows, redactPii });
      return res.json({ ok: true, ...exported });
    }
  );

  // Scheduled Parameterized Reports CRUD
  router.post(
    '/scheduled-reports',
    requireModuleEntitlement('analytics', 'analytics.executive'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededAnalyticsData(tenantId);
      const name = String(req.body?.name || '').trim();
      if (!name) return res.status(400).json({ error: 'Report name is required.' });

      const report: AnalyticsScheduledReport = {
        id: generateAnalyticsId('ansched'),
        tenantId,
        kind: 'scheduled_report',
        name,
        dashboardId: String(req.body?.dashboardId || `andash-${tenantId}-exec`),
        format: req.body?.format === 'json' || req.body?.format === 'pdf_summary' ? req.body.format : 'csv',
        cadence: req.body?.cadence === 'daily' || req.body?.cadence === 'monthly' ? req.body.cadence : 'weekly',
        recipients: Array.isArray(req.body?.recipients)
          ? req.body.recipients.map(String)
          : [req.auth?.email || 'analytics@workspace.local'],
        parameters: req.body?.parameters && typeof req.body.parameters === 'object' ? req.body.parameters : { period: '90d' },
        active: true,
        lastRunAt: new Date().toISOString(),
        lastRowCount: buildSeededDrillThroughRows().length,
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('analyticsData', report);
      return res.status(201).json({ ok: true, report });
    }
  );
}
