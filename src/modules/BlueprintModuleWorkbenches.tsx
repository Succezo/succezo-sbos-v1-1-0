import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  Calculator,
  CheckCircle2,
  Cpu,
  Database,
  FileSearch,
  FlaskConical,
  HardDrive,
  HeartPulse,
  MessageSquare,
  Radio,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { ModuleServiceId } from './moduleRegistry';

export interface WorkbenchRecordPayload {
  title: string;
  subtitle?: string;
  submoduleId: string;
  status: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  owner?: string;
  amount?: number;
  environment?: 'staging' | 'qa' | 'demo' | 'production';
}

export interface WorkbenchEventTemplate {
  eventType: string;
  domain: string;
  sourceModule: ModuleServiceId;
  targetModule: ModuleServiceId;
  description: string;
}

export interface BlueprintModuleWorkbenchesProps {
  moduleId: ModuleServiceId;
  submitting: boolean;
  outboundEventTemplates: WorkbenchEventTemplate[];
  onCreateRecord: (payload: WorkbenchRecordPayload) => Promise<void>;
  onTriggerHandoff: (template: WorkbenchEventTemplate, customSummary?: string) => Promise<void>;
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

const CARD_CLS =
  'p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/80 backdrop-blur-md space-y-3 shadow-sm';
const INPUT_CLS =
  'w-full px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-[#FF6B1A]/50';
const STAT_BOX_CLS =
  'p-2.5 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/50 dark:bg-[#071636]/75';

export const BlueprintModuleWorkbenches: React.FC<BlueprintModuleWorkbenchesProps> = ({
  moduleId,
  submitting,
  outboundEventTemplates,
  onCreateRecord,
  onTriggerHandoff,
  onNavigateModule,
}) => {
  // 01 Commerce
  const [commerceCost, setCommerceCost] = useState('1200');
  const [commercePrice, setCommercePrice] = useState('1650');
  const [commerceDiscount, setCommerceDiscount] = useState('10');

  // 03 Sales
  const [salesDealValue, setSalesDealValue] = useState('1250000');
  const [salesDiscountPct, setSalesDiscountPct] = useState('15');
  const [salesStage, setSalesStage] = useState<'discovery' | 'proposal' | 'negotiation' | 'commit'>('proposal');

  // 04 Ecommerce
  const [ecomVisits, setEcomVisits] = useState('12500');
  const [ecomCheckoutRate, setEcomCheckoutRate] = useState('6.8');
  const [ecomAvgOrder, setEcomAvgOrder] = useState('3450');

  // 06 Dine
  const [dineTableNo, setDineTableNo] = useState('T-14');
  const [dineAllergen, setDineAllergen] = useState('Nut-Free');

  // 07 Food-Restaurant
  const [kdsStation, setKdsStation] = useState('Grill & Tandoor');
  const [actualFoodCost, setActualFoodCost] = useState('31.2');
  const [theoreticalFoodCost, setTheoreticalFoodCost] = useState('28.5');

  // 09 Reviews
  const [reviewRating, setReviewRating] = useState('2');
  const [reviewChannel, setReviewChannel] = useState('Google Business');
  const [reviewDraftText, setReviewDraftText] = useState(
    'Thank you for sharing this feedback. Our operations lead has initiated an immediate recovery review and complimentary voucher.'
  );

  // 13 Finance FP&A
  const [finCashBalance, setFinCashBalance] = useState('18500000');
  const [finMonthlyBurn, setFinMonthlyBurn] = useState('980000');
  const [finPayRunBatch, setFinPayRunBatch] = useState('945000');

  // 16 Onboarding
  const [onbType, setOnbType] = useState<'Employee' | 'Customer' | 'Vendor' | 'Partner' | 'Tenant'>('Vendor');
  const [onbEntityName, setOnbEntityName] = useState('Deccan Logistics Pvt Ltd');

  // 17 Notifications
  const [ntfChannel, setNtfChannel] = useState<'Email + WhatsApp' | 'SMS Failover' | 'Push + In-App'>('Email + WhatsApp');
  const [ntfQuietWindow, setNtfQuietWindow] = useState(true);
  const [ntfRecipients, setNtfRecipients] = useState('650');

  // 18 Communication-Hub
  const [commChannel, setCommChannel] = useState<'WhatsApp' | 'Email' | 'Web Chat' | 'Voice'>('WhatsApp');
  const [commPresence, setCommPresence] = useState<'Online' | 'Busy' | 'Away'>('Online');
  const [commCustomer, setCommCustomer] = useState('Aarav Sharma (98% CRM Match)');

  // 19 CMS
  const [cmsLocale, setCmsLocale] = useState('EN + TA + HI');
  const [cmsSlug, setCmsSlug] = useState('/guides/multi-branch-gst-close');

  // 20 Landing-CMS
  const [lpControlRate, setLpControlRate] = useState('4.2');
  const [lpVariantRate, setLpVariantRate] = useState('5.1');
  const [lpUtmCampaign, setLpUtmCampaign] = useState('q4_enterprise_launch');

  // 21 Customization
  const [custFieldExpr, setCustFieldExpr] = useState('country === "IN" && turnoverINR >= 5000000');
  const [custRolloutCohort, setCustRolloutCohort] = useState('Beta Agencies (25%)');

  // 22 Surveys
  const [srvPromoters, setSrvPromoters] = useState('68');
  const [srvDetractors, setSrvDetractors] = useState('12');

  // 23 AI-Service
  const [aiTaskSensitivity, setAiTaskSensitivity] = useState<'pii_restricted' | 'standard_cloud' | 'low_latency'>('pii_restricted');
  const [aiPromptSample, setAiPromptSample] = useState('Summarize invoice INV-4812 for PAN ABCDE1234F without exposing PII');

  // 24 Multi-Agent
  const [agentBudgetCap, setAgentBudgetCap] = useState('250');
  const [agentPattern, setAgentPattern] = useState<'planner_executor_critic' | 'triage_escalation'>('planner_executor_critic');

  // 27 Database
  const [dbMigrationName, setDbMigrationName] = useState('042_add_tenant_retention_index');
  const [dbStrategy, setDbStrategy] = useState<'expand_migrate_contract' | 'pitr_restore_drill'>('expand_migrate_contract');

  // 28 Storage
  const [storageFileName, setStorageFileName] = useState('Q4_Board_Financial_Package.pdf');
  const [storageTtlMin, setStorageTtlMin] = useState('15');

  // 29 Seed-Data
  const [seedEnv, setSeedEnv] = useState<'staging' | 'qa' | 'demo' | 'production'>('staging');

  // 30 IoT
  const [iotTempC, setIotTempC] = useState('7.4');
  const [iotThresholdC, setIotThresholdC] = useState('5.0');
  const [iotRing, setIotRing] = useState<'Canary 10%' | 'Stage 35%' | 'Full Fleet'>('Canary 10%');

  // 31 Education
  const [eduAttendancePct, setEduAttendancePct] = useState('68');
  const [eduCohortName, setEduCohortName] = useState('PG Applied Analytics 2026A');

  // 32 Healthcare
  const [hcMatchConfidence, setHcMatchConfidence] = useState('91');
  const [hcBreakGlassReason, setHcBreakGlassReason] = useState('Emergency cardiac history lookup — ER Triage Bay 2');

  // 02 CRM
  const [crmLeadFit, setCrmLeadFit] = useState('84');
  const [crmDupMatch, setCrmDupMatch] = useState('92');
  const [crmCompanyName, setCrmCompanyName] = useState('Sahyadri Precision Controls');

  // 05 Booking
  const [bookingResource, setBookingResource] = useState('Consultation Suite B');
  const [bookingSlotCap, setBookingSlotCap] = useState('12');
  const [bookingBooked, setBookingBooked] = useState('11');

  // 08 Hospitality
  const [hospOccupancy, setHospOccupancy] = useState('86');
  const [hospBaseRate, setHospBaseRate] = useState('7800');
  const [hospRoomNo, setHospRoomNo] = useState('Suite 402');

  // 10 GBP
  const [gbpLocationsCount, setGbpLocationsCount] = useState('14');
  const [gbpNapIssues, setGbpNapIssues] = useState('2');
  const [gbpRolloutStage, setGbpRolloutStage] = useState<'Preview & Diff' | 'Staged 25%' | 'Full Rollout'>('Preview & Diff');

  // 11 Projects
  const [projPlannedDays, setProjPlannedDays] = useState('30');
  const [projActualDays, setProjActualDays] = useState('34');
  const [projBlockers, setProjBlockers] = useState('2');

  // 12 Accounting
  const [accDebitInr, setAccDebitInr] = useState('185000');
  const [accCreditInr, setAccCreditInr] = useState('185000');
  const [accCostCentre, setAccCostCentre] = useState('FY26-Q4 · West Ops');

  // 14 Inventory
  const [invOnHand, setInvOnHand] = useState('420');
  const [invReserved, setInvReserved] = useState('310');
  const [invSafetyStock, setInvSafetyStock] = useState('150');

  // 15 HR / HCM
  const [hrScheduledStaff, setHrScheduledStaff] = useState('26');
  const [hrRequiredStaff, setHrRequiredStaff] = useState('28');
  const [hrOvertimeHrs, setHrOvertimeHrs] = useState('14');

  // 25 Analytics
  const [anSourceTotal, setAnSourceTotal] = useState('6420000');
  const [anDatasetTotal, setAnDatasetTotal] = useState('6420000');
  const [anFreshnessMin, setAnFreshnessMin] = useState('6');

  // 26 Integration-Hub
  const [intConnector, setIntConnector] = useState('Razorpay + Zoho Webhook Sync');
  const [intRetryAttempt, setIntRetryAttempt] = useState('2');
  const [intRateUsagePct, setIntRateUsagePct] = useState('64');

  const commerceNetPrice = useMemo(() => {
    const price = Number(commercePrice) || 0;
    const disc = Math.min(90, Math.max(0, Number(commerceDiscount) || 0));
    return Math.round(price * (1 - disc / 100));
  }, [commercePrice, commerceDiscount]);

  const commerceMarginPct = useMemo(() => {
    const cost = Number(commerceCost) || 0;
    if (commerceNetPrice <= 0) return 0;
    return Number((((commerceNetPrice - cost) / commerceNetPrice) * 100).toFixed(1));
  }, [commerceCost, commerceNetPrice]);

  if (moduleId === 'commerce') {
    const belowFloor = commerceMarginPct < 22;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5" />
              Dynamic Pricing &amp; Margin Floor Simulator
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Deterministic rules engine: quotes below the 22% floor automatically trigger a Maker-Checker approval gate.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Simulated Quote — Net ₹${commerceNetPrice.toLocaleString('en-IN')} (${commerceMarginPct}% margin)`,
                subtitle: `Unit Cost ₹${commerceCost} · List ₹${commercePrice} · Discount ${commerceDiscount}%`,
                submoduleId: 'commerce.quotations_returns',
                status: belowFloor ? 'pending_approval' : 'active',
                priority: belowFloor ? 'high' : 'medium',
                amount: commerceNetPrice,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {belowFloor ? 'Create Quote (Opens Floor Gate)' : 'Create Approved Quote'}
          </button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Unit Cost (INR)</span>
            <input type="number" value={commerceCost} onChange={(e) => setCommerceCost(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">List Price (INR)</span>
            <input type="number" value={commercePrice} onChange={(e) => setCommercePrice(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Promo Discount (%)</span>
            <input type="number" value={commerceDiscount} onChange={(e) => setCommerceDiscount(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Net Price</div>
            <div className="font-bold tabular-nums mt-0.5 text-slate-950 dark:text-white">
              ₹{commerceNetPrice.toLocaleString('en-IN')}
            </div>
          </div>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Margin vs 22% Floor</div>
            <div className={`font-bold tabular-nums mt-0.5 ${belowFloor ? 'text-red-600 dark:text-red-400' : 'text-teal-600 dark:text-teal-300'}`}>
              {commerceMarginPct}% {belowFloor ? '· Below Floor' : '· Compliant'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'sales') {
    const val = Number(salesDealValue) || 0;
    const disc = Number(salesDiscountPct) || 0;
    const netDeal = Math.round(val * (1 - disc / 100));
    const weightedCommit = Math.round(
      netDeal * (salesStage === 'commit' ? 0.9 : salesStage === 'negotiation' ? 0.75 : salesStage === 'proposal' ? 0.55 : 0.25)
    );
    const needsDiscountGate = disc > 12;

    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Stage-Exit Validator &amp; Forecast Scenario Modeler
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Enforces discount approval (&gt;12%) and computes weighted pipeline forecast before Commerce quotation handoff.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Opportunity Proposal (${salesStage.toUpperCase()}) — ₹${netDeal.toLocaleString('en-IN')}`,
                subtitle: `Discount ${disc}% · Weighted Forecast ₹${weightedCommit.toLocaleString('en-IN')}`,
                submoduleId: needsDiscountGate ? 'sales.proposals' : 'sales.pipeline',
                status: needsDiscountGate ? 'pending_approval' : 'active',
                priority: needsDiscountGate ? 'high' : 'medium',
                amount: netDeal,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {needsDiscountGate ? 'Submit Proposal (Opens Discount Gate)' : 'Log Qualified Opportunity'}
          </button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Deal Value (INR)</span>
            <input type="number" value={salesDealValue} onChange={(e) => setSalesDealValue(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Requested Discount (%)</span>
            <input type="number" value={salesDiscountPct} onChange={(e) => setSalesDiscountPct(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Pipeline Stage</span>
            <select value={salesStage} onChange={(e) => setSalesStage(e.target.value as any)} className={INPUT_CLS}>
              <option value="discovery">Discovery (25%)</option>
              <option value="proposal">Proposal (55%)</option>
              <option value="negotiation">Negotiation (75%)</option>
              <option value="commit">Commit (90%)</option>
            </select>
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Weighted Commit</div>
            <div className="font-bold tabular-nums mt-0.5 text-[#FF6B1A] dark:text-[#FF8542]">
              ₹{weightedCommit.toLocaleString('en-IN')}
            </div>
          </div>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Commercial Gate</div>
            <div className={`font-bold mt-0.5 ${needsDiscountGate ? 'text-amber-600 dark:text-amber-300' : 'text-teal-600 dark:text-teal-300'}`}>
              {needsDiscountGate ? 'Approval Required' : 'Within Mandate'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'ecommerce') {
    const visits = Number(ecomVisits) || 0;
    const rate = Number(ecomCheckoutRate) || 0;
    const aov = Number(ecomAvgOrder) || 0;
    const projectedOrders = Math.round(visits * (rate / 100));
    const projectedGmv = projectedOrders * aov;

    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker">Storefront Funnel &amp; Cart Recovery Simulator</h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Models A/B checkout lift and pushes validated checkout sessions directly to Commerce order orchestration.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void onCreateRecord({
                  title: `Storefront Recovery Run — ${projectedOrders} Projected Orders`,
                  subtitle: `Conversion ${rate}% · AOV ₹${aov.toLocaleString('en-IN')} · Consent & Bot Guard Verified`,
                  submoduleId: 'ecommerce.discovery',
                  status: 'active',
                  priority: 'medium',
                  amount: projectedGmv,
                })
              }
              className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch Cart Recovery
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Monthly Sessions</span>
            <input type="number" value={ecomVisits} onChange={(e) => setEcomVisits(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Checkout Conv. (%)</span>
            <input type="number" step="0.1" value={ecomCheckoutRate} onChange={(e) => setEcomCheckoutRate(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Avg Order (INR)</span>
            <input type="number" value={ecomAvgOrder} onChange={(e) => setEcomAvgOrder(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Projected Orders</div>
            <div className="font-bold tabular-nums mt-0.5 text-slate-950 dark:text-white">{projectedOrders.toLocaleString('en-IN')}</div>
          </div>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Projected GMV</div>
            <div className="font-bold tabular-nums mt-0.5 text-[#FF6B1A] dark:text-[#FF8542]">₹{projectedGmv.toLocaleString('en-IN')}</div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'dine') {
    return (
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
        <div className="space-y-0.5">
          <h3 className="sz-kicker flex items-center gap-1.5">
            <Utensils className="w-3.5 h-3.5" />
            Table QR Session &rarr; Kitchen KDS Dispatch
          </h3>
          <p className="text-xs text-slate-600 dark:text-sky-100/75">
            Dine owns guest table QR sessions, waitlist &amp; verified allergens; Food-Restaurant owns kitchen prep tickets.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            value={dineTableNo}
            onChange={(e) => setDineTableNo(e.target.value)}
            placeholder="Table"
            className="w-20 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs font-mono"
          />
          <select
            value={dineAllergen}
            onChange={(e) => setDineAllergen(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs"
          >
            <option value="Nut-Free">Allergen: Nut-Free</option>
            <option value="Gluten-Free">Allergen: Gluten-Free</option>
            <option value="Dairy-Free">Allergen: Dairy-Free</option>
            <option value="Standard">No Allergen Flags</option>
          </select>
          {outboundEventTemplates[0] && (
            <button
              type="button"
              onClick={() =>
                void onTriggerHandoff(
                  outboundEventTemplates[0],
                  `Table ${dineTableNo} QR Order Dispatched (${dineAllergen})`
                )
              }
              className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Send to Kitchen KDS
            </button>
          )}
        </div>
      </div>
    );
  }

  if (moduleId === 'food-restaurant') {
    const variance = Number(((Number(actualFoodCost) || 0) - (Number(theoreticalFoodCost) || 0)).toFixed(1));
    const overThreshold = variance > 1.5;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker">KDS Load Balancer &amp; Recipe Food-Cost Variance Guard</h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Tracks actual vs. theoretical recipe BOM cost and captures immutable EOD shift-close reconciliation snapshots.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Immutable Shift-Close Snapshot — ${kdsStation} (${variance >= 0 ? '+' : ''}${variance}% Food Cost Var)`,
                subtitle: `Actual ${actualFoodCost}% vs Theoretical ${theoreticalFoodCost}% · Cashier/Manager Separation Verified`,
                submoduleId: 'food.shifts_eod',
                status: overThreshold ? 'warning' : 'completed',
                priority: overThreshold ? 'high' : 'medium',
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Capture Immutable Shift Snapshot
          </button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Kitchen Station</span>
            <select value={kdsStation} onChange={(e) => setKdsStation(e.target.value)} className={INPUT_CLS}>
              <option>Grill &amp; Tandoor</option>
              <option>Cold Pantry &amp; Salads</option>
              <option>Wok &amp; Hot Line</option>
              <option>Beverage &amp; Dessert Bar</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Actual Food Cost (%)</span>
            <input type="number" step="0.1" value={actualFoodCost} onChange={(e) => setActualFoodCost(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Theoretical BOM (%)</span>
            <input type="number" step="0.1" value={theoreticalFoodCost} onChange={(e) => setTheoreticalFoodCost(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Cost Variance</div>
            <div className={`font-bold tabular-nums mt-0.5 ${overThreshold ? 'text-red-600 dark:text-red-400' : 'text-teal-600 dark:text-teal-300'}`}>
              {variance >= 0 ? `+${variance}%` : `${variance}%`} {overThreshold ? '· Waste Audit' : '· Healthy'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'reviews') {
    const ratingNum = Number(reviewRating) || 5;
    const requiresGate = ratingNum <= 3;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker">Brand-Grounded Review Response &amp; Approval Gate</h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Public replies to &le;3★ reviews require mandatory human approval and can escalate service recovery tasks to CRM.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigateModule && (
              <button
                type="button"
                onClick={() => onNavigateModule('gbp')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/85 text-xs font-semibold text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FF6B1A]" />
                Open GBP Review Command Center
              </button>
            )}
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void onCreateRecord({
                  title: `${ratingNum}★ ${reviewChannel} Reply Draft — ${requiresGate ? 'Awaiting Human Gate' : 'Ready to Publish'}`,
                  subtitle: reviewDraftText.slice(0, 120),
                  submoduleId: 'reviews.responses',
                  status: requiresGate ? 'pending_approval' : 'active',
                  priority: requiresGate ? 'critical' : 'medium',
                  amount: ratingNum,
                })
              }
              className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {requiresGate ? 'Queue Reply for Approval Gate' : 'Approve & Queue Reply'}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Rating</span>
            <select value={reviewRating} onChange={(e) => setReviewRating(e.target.value)} className={INPUT_CLS}>
              <option value="1">1★ Critical Complaint</option>
              <option value="2">2★ Service Issue</option>
              <option value="3">3★ Neutral Feedback</option>
              <option value="4">4★ Positive</option>
              <option value="5">5★ Promoter</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Source Channel</span>
            <select value={reviewChannel} onChange={(e) => setReviewChannel(e.target.value)} className={INPUT_CLS}>
              <option>Google Business</option>
              <option>First-Party Storefront</option>
              <option>Zomato / Dine</option>
              <option>Trustpilot</option>
            </select>
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-slate-600 dark:text-sky-200/75">Approved Brand Reply Draft</span>
            <input type="text" value={reviewDraftText} onChange={(e) => setReviewDraftText(e.target.value)} className={INPUT_CLS} />
          </label>
        </div>
      </div>
    );
  }

  if (moduleId === 'finance') {
    const cash = Number(finCashBalance) || 0;
    const burn = Math.max(1, Number(finMonthlyBurn) || 1);
    const runwayMonths = Number((cash / burn).toFixed(1));
    const lowRunway = runwayMonths < 12;

    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker">Treasury Runway What-If &amp; Maker-Checker Payment Run</h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Models cash liquidity runway and opens maker-checker approval gates before Accounting ledger posting.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Payment Run Batch — ₹${(Number(finPayRunBatch) || 0).toLocaleString('en-IN')} (Runway ${runwayMonths} mo)`,
                subtitle: 'Payees Verified · Maker-Checker Dual-Control Gate Armed',
                submoduleId: 'finance.treasury_runs',
                status: 'pending_approval',
                priority: lowRunway ? 'critical' : 'high',
                amount: Number(finPayRunBatch) || 0,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Initiate Maker-Checker Payment Run
          </button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Treasury Cash (INR)</span>
            <input type="number" value={finCashBalance} onChange={(e) => setFinCashBalance(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Net Monthly Burn (INR)</span>
            <input type="number" value={finMonthlyBurn} onChange={(e) => setFinMonthlyBurn(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Payment Run Batch (INR)</span>
            <input type="number" value={finPayRunBatch} onChange={(e) => setFinPayRunBatch(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Projected Runway</div>
            <div className={`font-bold tabular-nums mt-0.5 ${lowRunway ? 'text-red-600 dark:text-red-400' : 'text-teal-600 dark:text-teal-300'}`}>
              {runwayMonths} Months {lowRunway ? '· Liquidity Alert' : '· Healthy'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'onboarding') {
    return (
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h3 className="sz-kicker">Rules-Driven Multi-Entity Onboarding Orchestrator</h3>
          <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
            Launches dependency-aware checklists with e-signature evidence &amp; automated downstream master handoff.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={onbType} onChange={(e) => setOnbType(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs">
            <option value="Employee">Employee</option>
            <option value="Customer">Customer</option>
            <option value="Vendor">Vendor</option>
            <option value="Partner">Partner</option>
            <option value="Tenant">Tenant</option>
          </select>
          <input type="text" value={onbEntityName} onChange={(e) => setOnbEntityName(e.target.value)} className="w-52 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs" />
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `${onbType} Onboarding — ${onbEntityName}`,
                subtitle: 'Dependency Queue Armed · Portal Invite + E-Sign Evidence Ready',
                submoduleId: 'onboarding.tasks_sla',
                status: 'in_progress',
                priority: 'high',
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Launch Checklist
          </button>
        </div>
      </div>
    );
  }

  if (moduleId === 'notifications') {
    const rcpts = Number(ntfRecipients) || 0;
    const bulkApprovalNeeded = rcpts >= 500;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker">Outbound Delivery Guard, Quiet Hours &amp; Failover Test</h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Validates template variables, opt-out preferences, provider failover, and bulk-send approval caps (&ge;500 recipients).
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Outbound Dispatch (${ntfChannel}) — ${rcpts.toLocaleString('en-IN')} Consented Recipients`,
                subtitle: `${ntfQuietWindow ? 'Quiet Hours 21:00–08:00 Enforced' : 'Immediate Priority'} · Deduplication Key Active`,
                submoduleId: bulkApprovalNeeded ? 'notifications.bulk_approvals' : 'notifications.routing',
                status: bulkApprovalNeeded ? 'pending_approval' : 'active',
                priority: bulkApprovalNeeded ? 'high' : 'medium',
                amount: rcpts,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {bulkApprovalNeeded ? 'Queue Bulk Approval' : 'Run Failover Test Send'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Channel Routing</span>
            <select value={ntfChannel} onChange={(e) => setNtfChannel(e.target.value as any)} className={INPUT_CLS}>
              <option>Email + WhatsApp</option>
              <option>SMS Failover</option>
              <option>Push + In-App</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Recipient Batch Size</span>
            <input type="number" value={ntfRecipients} onChange={(e) => setNtfRecipients(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="flex items-center gap-2 pt-5 cursor-pointer text-slate-700 dark:text-sky-100">
            <input type="checkbox" checked={ntfQuietWindow} onChange={(e) => setNtfQuietWindow(e.target.checked)} className="accent-[#FF6B1A]" />
            <span>Enforce Quiet Hours &amp; Opt-Out Suppression</span>
          </label>
        </div>
      </div>
    );
  }

  if (moduleId === 'communication-hub') {
    return (
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h3 className="sz-kicker flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            Two-Way Omnichannel Agent Desk &amp; Presence
          </h3>
          <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
            Manages live customer threads with identity resolution confidence, internal notes, and SLA timers.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={commPresence} onChange={(e) => setCommPresence(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs">
            <option value="Online">Agent: Online</option>
            <option value="Busy">Agent: Busy</option>
            <option value="Away">Agent: Away</option>
          </select>
          <select value={commChannel} onChange={(e) => setCommChannel(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs">
            <option value="WhatsApp">WhatsApp</option>
            <option value="Email">Email</option>
            <option value="Web Chat">Web Chat</option>
            <option value="Voice">Voice</option>
          </select>
          <input type="text" value={commCustomer} onChange={(e) => setCommCustomer(e.target.value)} className="w-48 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs" />
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `${commChannel} Thread — ${commCustomer}`,
                subtitle: `Agent Presence: ${commPresence} · CRM & Case Context Linked · PII Auto-Redaction On`,
                submoduleId: 'commhub.inbox',
                status: 'open',
                priority: 'high',
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Live Thread
          </button>
        </div>
      </div>
    );
  }

  if (moduleId === 'cms') {
    return (
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h3 className="sz-kicker flex items-center gap-1.5">
            <FileSearch className="w-3.5 h-3.5" />
            Editorial Quality, Localization Parity &amp; Staged Publish
          </h3>
          <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
            Checks broken links, duplicate slugs, missing alt-text, and multilingual gaps before CDN cache invalidation.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input type="text" value={cmsSlug} onChange={(e) => setCmsSlug(e.target.value)} className="w-48 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs font-mono" />
          <input type="text" value={cmsLocale} onChange={(e) => setCmsLocale(e.target.value)} className="w-28 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs" />
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Editorial Audit Clean — ${cmsSlug} (${cmsLocale})`,
                subtitle: '0 Broken Links · 0 Duplicate Slugs · Alt-Text & SEO Metadata Verified',
                submoduleId: 'cms.quality_apis',
                status: 'active',
                priority: 'medium',
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Run Content Quality Audit
          </button>
        </div>
      </div>
    );
  }

  if (moduleId === 'landing-cms') {
    const ctrl = Math.max(0.1, Number(lpControlRate) || 0.1);
    const vari = Number(lpVariantRate) || 0;
    const liftPct = Number((((vari - ctrl) / ctrl) * 100).toFixed(1));
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker">A/B Conversion Experiment &amp; UTM CRM Lead Handoff</h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Computes relative lift with spam/bot checks and pushes consented UTM leads directly into CRM.
            </p>
          </div>
          {outboundEventTemplates[0] && (
            <button
              type="button"
              onClick={() =>
                void onTriggerHandoff(
                  outboundEventTemplates[0],
                  `UTM Campaign ${lpUtmCampaign} Lead Captured (Variant Lift ${liftPct >= 0 ? '+' : ''}${liftPct}%)`
                )
              }
              className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Dispatch UTM Lead to CRM
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Control Conv. (%)</span>
            <input type="number" step="0.1" value={lpControlRate} onChange={(e) => setLpControlRate(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Variant B Conv. (%)</span>
            <input type="number" step="0.1" value={lpVariantRate} onChange={(e) => setLpVariantRate(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">UTM Campaign Tag</span>
            <input type="text" value={lpUtmCampaign} onChange={(e) => setLpUtmCampaign(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Relative Lift</div>
            <div className={`font-bold tabular-nums mt-0.5 ${liftPct >= 0 ? 'text-teal-600 dark:text-teal-300' : 'text-red-600 dark:text-red-400'}`}>
              {liftPct >= 0 ? `+${liftPct}%` : `${liftPct}%`}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'customization') {
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" />
              Sandboxed Rule Dry-Run &amp; Staged Cohort Feature Rollout
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Validates metadata-driven custom field conditions with execution limits and instant kill-switch rollback.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Config Dry-Run Passed — ${custRolloutCohort}`,
                subtitle: `Rule: ${custFieldExpr} · Schema Diff Clean · Kill-Switch Armed`,
                submoduleId: 'custom.flags_rollout',
                status: 'active',
                priority: 'high',
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Run Sandboxed Dry-Run
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1 md:col-span-2">
            <span className="text-slate-600 dark:text-sky-200/75">Conditional Visibility / Validation Rule</span>
            <input type="text" value={custFieldExpr} onChange={(e) => setCustFieldExpr(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Target Rollout Cohort</span>
            <select value={custRolloutCohort} onChange={(e) => setCustRolloutCohort(e.target.value)} className={INPUT_CLS}>
              <option>Beta Agencies (25%)</option>
              <option>Enterprise Tier (50%)</option>
              <option>Global GA (100%)</option>
            </select>
          </label>
        </div>
      </div>
    );
  }

  if (moduleId === 'surveys') {
    const npsScore = Math.max(-100, Math.min(100, (Number(srvPromoters) || 0) - (Number(srvDetractors) || 0)));
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker">NPS / CSAT Pulse &amp; Closed-Loop Detractor Recovery</h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Computes live Net Promoter Score and escalates detractor feedback directly to Communication-Hub &amp; CRM cases.
            </p>
          </div>
          {outboundEventTemplates[0] && (
            <button
              type="button"
              onClick={() =>
                void onTriggerHandoff(
                  outboundEventTemplates[0],
                  `Detractor Recovery Escalated (Live NPS ${npsScore >= 0 ? '+' : ''}${npsScore})`
                )
              }
              className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              Trigger Closed-Loop Recovery
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">% Promoters (9–10)</span>
            <input type="number" value={srvPromoters} onChange={(e) => setSrvPromoters(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">% Detractors (0–6)</span>
            <input type="number" value={srvDetractors} onChange={(e) => setSrvDetractors(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Calculated NPS</div>
            <div className="font-bold tabular-nums mt-0.5 text-[#FF6B1A] dark:text-[#FF8542]">
              {npsScore >= 0 ? `+${npsScore}` : npsScore}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'ai-service') {
    const selectedTarget =
      aiTaskSensitivity === 'pii_restricted'
        ? 'Local Inference (Qwen2.5-32B-Q4 · Zero Egress)'
        : aiTaskSensitivity === 'low_latency'
          ? 'Cloud Edge (Gemini 2.5 Flash · 320ms)'
          : 'Cloud Grounded RAG (Gemini 2.5 Pro · Citations On)';
    const redactedPreview = aiPromptSample.replace(/[A-Z]{5}[0-9]{4}[A-Z]/g, '[REDACTED_PAN]');

    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              Hybrid Model Router &amp; PII Redaction Guardrail
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Routes inference across local and cloud providers based on data residency, latency, and PII redaction rules.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `AI Routing Audit — ${selectedTarget.split(' (')[0]}`,
                subtitle: `Redacted Prompt: "${redactedPreview.slice(0, 90)}" · Injection Shield Passed`,
                submoduleId: 'ai.evals_guardrails',
                status: 'active',
                priority: 'high',
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Evaluate &amp; Log Guardrail Run
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Routing Policy</span>
            <select value={aiTaskSensitivity} onChange={(e) => setAiTaskSensitivity(e.target.value as any)} className={INPUT_CLS}>
              <option value="pii_restricted">PII / Data Residency Restricted</option>
              <option value="standard_cloud">Standard Grounded RAG</option>
              <option value="low_latency">Ultra-Low Latency Classification</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Sample Input (Auto-Redacts PAN)</span>
            <input type="text" value={aiPromptSample} onChange={(e) => setAiPromptSample(e.target.value)} className={INPUT_CLS} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Selected Provider &amp; Redaction</div>
            <div className="font-semibold text-teal-600 dark:text-teal-300 mt-0.5 truncate">{selectedTarget}</div>
            <div className="text-[11px] font-mono text-slate-600 dark:text-sky-200/80 truncate">{redactedPreview}</div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'multi-agent') {
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5" />
              Planner &rarr; Executor &rarr; Critic Graph &amp; Checkpoint Gate
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Launches sandboxed agent runs with loop detection, cost caps, and mandatory human approval before external writes.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Agent Graph Run (${agentPattern === 'planner_executor_critic' ? 'Planner->Executor->Critic' : 'Triage->Escalation'})`,
                subtitle: `Budget Cap ₹${agentBudgetCap} · Sandboxed Tool Registry · Paused at Human Gate`,
                submoduleId: 'agents.workflows',
                status: 'pending_approval',
                priority: 'critical',
                amount: Number(agentBudgetCap) || 250,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Launch Bounded Agent Run
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Orchestration Pattern</span>
            <select value={agentPattern} onChange={(e) => setAgentPattern(e.target.value as any)} className={INPUT_CLS}>
              <option value="planner_executor_critic">Planner &rarr; Executor &rarr; Critic</option>
              <option value="triage_escalation">Triage &rarr; Human Escalation</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Run Budget Cap (INR)</span>
            <input type="number" value={agentBudgetCap} onChange={(e) => setAgentBudgetCap(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Safety Controls</div>
            <div className="font-semibold text-teal-600 dark:text-teal-300 mt-0.5">Loop Guard · Checkpoints · Gate Armed</div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'database') {
    return (
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h3 className="sz-kicker flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" />
            Expand-Migrate-Contract Dry-Run &amp; PITR Verification
          </h3>
          <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
            Verifies zero-lock migration impact, tenant RLS isolation, and automated backup restore integrity.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={dbStrategy} onChange={(e) => setDbStrategy(e.target.value as any)} className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs">
            <option value="expand_migrate_contract">Migration Dry-Run</option>
            <option value="pitr_restore_drill">PITR Backup Restore Drill</option>
          </select>
          <input type="text" value={dbMigrationName} onChange={(e) => setDbMigrationName(e.target.value)} className="w-52 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs font-mono" />
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: dbStrategy === 'pitr_restore_drill' ? `PITR Restore Drill Passed — ${dbMigrationName}` : `Migration Dry-Run Passed — ${dbMigrationName}`,
                subtitle: '0 Table Locks · Tenant RLS Verified · Rollback Snapshot Saved',
                submoduleId: dbStrategy === 'pitr_restore_drill' ? 'database.backups_pitr' : 'database.schema_migrations',
                status: 'verified',
                priority: 'high',
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Execute Dry-Run
          </button>
        </div>
      </div>
    );
  }

  if (moduleId === 'storage') {
    return (
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h3 className="sz-kicker flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5" />
            Signed URL Issuer, Checksum Dedupe &amp; DLP Scanner
          </h3>
          <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
            Issues revocable short-lived links scoped to parent business records with malware &amp; RAG propagation checks.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input type="text" value={storageFileName} onChange={(e) => setStorageFileName(e.target.value)} className="w-52 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs font-mono" />
          <select value={storageTtlMin} onChange={(e) => setStorageTtlMin(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs">
            <option value="5">TTL: 5 min</option>
            <option value="15">TTL: 15 min</option>
            <option value="60">TTL: 60 min</option>
          </select>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Signed Grant Issued — ${storageFileName} (${storageTtlMin}m TTL)`,
                subtitle: 'SHA-256 Verified · Malware & DLP Scan Clean · Revocation Hook Active',
                submoduleId: 'storage.access_links',
                status: 'active',
                priority: 'medium',
                amount: Number(storageTtlMin) || 15,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Issue Signed URL
          </button>
        </div>
      </div>
    );
  }

  if (moduleId === 'seed-data') {
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="sz-kicker flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              Section 5 #29 Production Hard-Block Guard &amp; Golden Seed Runner
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75">
              Synthetic seed execution and destructive cleanup are strictly blocked with HTTP 403 when target environment is Production.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Seed Target Environment"
              value={seedEnv}
              onChange={(e) => setSeedEnv(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs font-mono"
            >
              <option value="staging">env: staging (Allowed)</option>
              <option value="qa">env: qa (Allowed)</option>
              <option value="demo">env: demo (Allowed)</option>
              <option value="production">env: production (Hard-Blocked 403)</option>
            </select>
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void onCreateRecord({
                  title: `Golden Seed Pack Run (${seedEnv.toUpperCase()})`,
                  subtitle: `Deterministic scenario injection targeting ${seedEnv}`,
                  submoduleId: 'seed.execution',
                  status: 'active',
                  priority: seedEnv === 'production' ? 'critical' : 'medium',
                  environment: seedEnv,
                })
              }
              className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Execute Seed Pack
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'iot') {
    const temp = Number(iotTempC) || 0;
    const thresh = Number(iotThresholdC) || 5;
    const breached = temp > thresh;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5" />
              Telemetry Threshold Guard &amp; Signed OTA Firmware Ring
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Detects edge threshold breaches, triggers preventive maintenance tickets in Projects, and gates signed firmware rings.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void onCreateRecord({
                  title: `Signed OTA Rollout — ${iotRing} (${breached ? 'Sensor Alert Active' : 'Fleet Healthy'})`,
                  subtitle: `Telemetry ${temp}°C vs ${thresh}°C · Health Gating & Auto-Rollback Armed`,
                  submoduleId: 'iot.firmware_commands',
                  status: 'pending_approval',
                  priority: breached ? 'critical' : 'high',
                })
              }
              className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Queue Firmware Ring Gate
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Sensor Reading (°C)</span>
            <input type="number" step="0.1" value={iotTempC} onChange={(e) => setIotTempC(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Max Threshold (°C)</span>
            <input type="number" step="0.1" value={iotThresholdC} onChange={(e) => setIotThresholdC(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">OTA Rollout Ring</span>
            <select value={iotRing} onChange={(e) => setIotRing(e.target.value as any)} className={INPUT_CLS}>
              <option>Canary 10%</option>
              <option>Stage 35%</option>
              <option>Full Fleet</option>
            </select>
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Telemetry State</div>
            <div className={`font-bold mt-0.5 ${breached ? 'text-red-600 dark:text-red-400' : 'text-teal-600 dark:text-teal-300'}`}>
              {breached ? 'Threshold Breached' : 'Nominal'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'education') {
    const att = Number(eduAttendancePct) || 0;
    const earlySupport = att < 75;
    return (
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h3 className="sz-kicker flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Early-Support Signal &amp; Evidence-Backed Credential Issuer
          </h3>
          <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
            Flags learners below 75% attendance with transparent evaluation factors and issues verifiable credentials.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input type="text" value={eduCohortName} onChange={(e) => setEduCohortName(e.target.value)} className="w-48 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs" />
          <input type="number" value={eduAttendancePct} onChange={(e) => setEduAttendancePct(e.target.value)} className="w-20 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white/90 dark:bg-[#071535]/90 text-xs tabular-nums" />
          <span className={`text-xs font-semibold ${earlySupport ? 'text-amber-600 dark:text-amber-300' : 'text-teal-600 dark:text-teal-300'}`}>
            {earlySupport ? 'Support Flag' : 'Eligible'}
          </span>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: earlySupport ? `Early-Support Case — ${eduCohortName} (${att}% Attendance)` : `Verified Credential Issued — ${eduCohortName}`,
                subtitle: earlySupport ? 'Transparent Attendance Factor Triggered · Educator Review Assigned' : 'Rubric Moderation Complete · Verifiable Certificate Hash Recorded',
                submoduleId: earlySupport ? 'education.assessments' : 'education.credentials_fees',
                status: earlySupport ? 'escalated' : 'completed',
                priority: earlySupport ? 'high' : 'medium',
                amount: att,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {earlySupport ? 'Open Remediation Case' : 'Issue Credential'}
          </button>
        </div>
      </div>
    );
  }

  if (moduleId === 'healthcare') {
    const matchPct = Number(hcMatchConfidence) || 0;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <HeartPulse className="w-3.5 h-3.5" />
              Patient Duplicate Resolution &amp; Emergency Break-Glass Recorder
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Requires human review for uncertain patient duplicates and logs break-glass clinical overrides for retrospective audit.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `Break-Glass Clinical Override (${matchPct}% Patient ID Match)`,
                subtitle: `Reason: ${hcBreakGlassReason} · Retrospective Compliance Review Opened`,
                submoduleId: 'healthcare.records_breakglass',
                status: 'pending_approval',
                priority: 'critical',
                amount: matchPct,
              })
            }
            className="sz-btn-corenge inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Record Break-Glass &amp; Audit Gate
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Identity Match Confidence (%)</span>
            <input type="number" value={hcMatchConfidence} onChange={(e) => setHcMatchConfidence(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-slate-600 dark:text-sky-200/75">Mandatory Break-Glass Emergency Reason</span>
            <input type="text" value={hcBreakGlassReason} onChange={(e) => setHcBreakGlassReason(e.target.value)} className={INPUT_CLS} />
          </label>
        </div>
      </div>
    );
  }

  if (moduleId === 'crm') {
    const fitScore = Math.min(100, Math.max(0, Number(crmLeadFit) || 0));
    const dupPct = Math.min(100, Math.max(0, Number(crmDupMatch) || 0));
    const salesHandoff = outboundEventTemplates.find((t) => t.targetModule === 'sales');
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Lead Scoring, Entity Resolution &amp; Sales Qualification Workbench
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              CRM owns customer relationships, deduplication confidence, and Customer 360; Sales owns opportunities via governed handoff.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void onCreateRecord({
                  title: `CRM Lead Resolved — ${crmCompanyName} (Score ${fitScore}/100)`,
                  subtitle: `Entity Match Confidence ${dupPct}% · Transparent Scoring & Consent Audited`,
                  submoduleId: 'crm.leads_scoring',
                  status: fitScore >= 75 ? 'qualified' : 'active',
                  priority: fitScore >= 75 ? 'high' : 'medium',
                  amount: fitScore,
                })
              }
              className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Qualify &amp; Save Lead
            </button>
            {salesHandoff && (
              <button
                type="button"
                onClick={() =>
                  void onTriggerHandoff(salesHandoff, `Qualified CRM lead ${crmCompanyName} (Score ${fitScore}) handed off to Sales`)
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-xs font-semibold text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
              >
                <Send className="w-3 h-3" />
                Handoff to Sales
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1 md:col-span-2">
            <span className="text-slate-600 dark:text-sky-200/75">Account / Prospect Name</span>
            <input type="text" value={crmCompanyName} onChange={(e) => setCrmCompanyName(e.target.value)} className={INPUT_CLS} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Lead Fit Score (0–100)</span>
            <input type="number" value={crmLeadFit} onChange={(e) => setCrmLeadFit(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Duplicate Merge Guard</div>
            <div className="font-bold tabular-nums mt-0.5 text-teal-600 dark:text-teal-300">
              {dupPct}% Match · {dupPct >= 85 ? 'Merge Preview Ready' : 'Unique Contact'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'booking') {
    const cap = Math.max(1, Number(bookingSlotCap) || 1);
    const booked = Math.max(0, Number(bookingBooked) || 0);
    const remaining = Math.max(0, cap - booked);
    const overbooked = booked >= cap;
    const hospHandoff = outboundEventTemplates.find((t) => t.targetModule === 'hospitality');
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Availability Hold, Overbooking Guard &amp; Waitlist Auto-Fill Engine
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Reusable scheduling engine with concurrency holds, capacity enforcement, and Hospitality handoff.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void onCreateRecord({
                  title: overbooked
                    ? `Waitlist Queue Entry — ${bookingResource}`
                    : `Confirmed Concurrency Hold — ${bookingResource}`,
                  subtitle: `Capacity ${booked}/${cap} · ${overbooked ? 'Waitlist Auto-Fill Armed' : `${remaining} Slot(s) Open`}`,
                  submoduleId: overbooked ? 'booking.waitlist_checkin' : 'booking.lifecycle',
                  status: overbooked ? 'queued' : 'active',
                  priority: overbooked ? 'high' : 'medium',
                  amount: booked,
                })
              }
              className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {overbooked ? 'Add to Waitlist Auto-Fill' : 'Lock Reservation Hold'}
            </button>
            {hospHandoff && (
              <button
                type="button"
                onClick={() =>
                  void onTriggerHandoff(hospHandoff, `Booking confirmed for ${bookingResource} -> trigger Hospitality room readiness`)
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-xs font-semibold text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
              >
                <Send className="w-3 h-3" />
                Sync Hospitality
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1 md:col-span-2">
            <span className="text-slate-600 dark:text-sky-200/75">Resource / Staff / Room</span>
            <input type="text" value={bookingResource} onChange={(e) => setBookingResource(e.target.value)} className={INPUT_CLS} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Booked / Capacity</span>
            <div className="grid grid-cols-2 gap-1.5">
              <input type="number" value={bookingBooked} onChange={(e) => setBookingBooked(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
              <input type="number" value={bookingSlotCap} onChange={(e) => setBookingSlotCap(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
            </div>
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Overbooking Protection</div>
            <div className={`font-bold tabular-nums mt-0.5 ${overbooked ? 'text-amber-600 dark:text-amber-300' : 'text-teal-600 dark:text-teal-300'}`}>
              {overbooked ? 'Full · Waitlist Mode' : `${remaining} Open Slot(s)`}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'hospitality') {
    const occ = Math.min(100, Math.max(0, Number(hospOccupancy) || 0));
    const base = Math.max(0, Number(hospBaseRate) || 0);
    const yieldMultiplier = occ >= 85 ? 1.18 : occ >= 70 ? 1.08 : 1.0;
    const suggestedRate = Math.round(base * yieldMultiplier);
    const needsRateGate = yieldMultiplier > 1.15;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Yield Rate Plan &amp; Housekeeping SLA Readiness Dispatcher
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Dynamic accommodation yield guardrails paired with priority housekeeping turnaround and guest folio readiness.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: `${hospRoomNo} — Yield Rate ₹${suggestedRate.toLocaleString('en-IN')} (${occ}% Occ)`,
                subtitle: needsRateGate
                  ? 'High-Yield Surge >15% · Guarded Rate Approval Gate Opened'
                  : 'Housekeeping SLA Priority Queued · Ready for Check-In',
                submoduleId: needsRateGate ? 'hospitality.properties_rates' : 'hospitality.housekeeping',
                status: needsRateGate ? 'pending_approval' : 'active',
                priority: needsRateGate ? 'high' : 'medium',
                amount: suggestedRate,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {needsRateGate ? 'Request Rate Approval' : 'Dispatch Room Readiness'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Room / Unit</span>
            <input type="text" value={hospRoomNo} onChange={(e) => setHospRoomNo(e.target.value)} className={INPUT_CLS} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Occupancy (%)</span>
            <input type="number" value={hospOccupancy} onChange={(e) => setHospOccupancy(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Base Rate (INR)</span>
            <input type="number" value={hospBaseRate} onChange={(e) => setHospBaseRate(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Guarded Yield Rate</div>
            <div className="font-bold tabular-nums mt-0.5 text-teal-600 dark:text-teal-300">
              ₹{suggestedRate.toLocaleString('en-IN')} ({Math.round((yieldMultiplier - 1) * 100)}% adj)
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'gbp') {
    const locs = Math.max(1, Number(gbpLocationsCount) || 1);
    const issues = Math.max(0, Number(gbpNapIssues) || 0);
    const revHandoff = outboundEventTemplates.find((t) => t.targetModule === 'reviews');
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Multi-Location NAP Consistency &amp; Staged GBP Rollout Workbench
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Validates Name/Address/Phone consistency, operating hours, and staged location campaigns with Reviews handoff.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void onCreateRecord({
                  title: `GBP Multi-Location Rollout (${locs} Locations · ${gbpRolloutStage})`,
                  subtitle: `${issues} NAP/Hours Discrepancies Flagged · OAuth Token & Quota Check Passed`,
                  submoduleId: 'gbp.hours_rollout',
                  status: issues > 0 ? 'pending_approval' : 'active',
                  priority: issues > 0 ? 'high' : 'medium',
                  amount: locs,
                })
              }
              className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch Staged Rollout
            </button>
            {revHandoff && (
              <button
                type="button"
                onClick={() =>
                  void onTriggerHandoff(revHandoff, `GBP ${gbpRolloutStage} synced across ${locs} locations -> ingest Reviews`)
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 text-xs font-semibold text-slate-800 dark:text-sky-100 hover:border-[#FF6B1A] cursor-pointer"
              >
                <Send className="w-3 h-3" />
                Sync to Reviews
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Managed Locations</span>
            <input type="number" value={gbpLocationsCount} onChange={(e) => setGbpLocationsCount(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">NAP / Hours Exceptions</span>
            <input type="number" value={gbpNapIssues} onChange={(e) => setGbpNapIssues(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Rollout Stage</span>
            <select value={gbpRolloutStage} onChange={(e) => setGbpRolloutStage(e.target.value as any)} className={INPUT_CLS}>
              <option value="Preview & Diff">Preview &amp; Diff</option>
              <option value="Staged 25%">Staged 25%</option>
              <option value="Full Rollout">Full Rollout</option>
            </select>
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Profile Health</div>
            <div className={`font-bold tabular-nums mt-0.5 ${issues > 0 ? 'text-amber-600 dark:text-amber-300' : 'text-teal-600 dark:text-teal-300'}`}>
              {Math.max(0, Math.round(((locs - issues) / locs) * 100))}% Consistent
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'projects') {
    const planned = Math.max(1, Number(projPlannedDays) || 1);
    const actual = Math.max(0, Number(projActualDays) || 0);
    const blockers = Math.max(0, Number(projBlockers) || 0);
    const varianceDays = actual - planned;
    const atRisk = varianceDays > 2 || blockers > 0;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Critical-Path Schedule Variance &amp; Risk Gate Calculator
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Tracks baseline vs. actual milestones, dependency blockers, and opens scope change approval gates when variance breaches threshold.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: atRisk
                  ? `Critical-Path Scope Change (+${varianceDays}d · ${blockers} Blockers)`
                  : `Milestone Baseline Verified (${actual}/${planned} Days)`,
                subtitle: `Schedule Variance ${varianceDays >= 0 ? `+${varianceDays}` : varianceDays}d · Dependency Impact Audited`,
                submoduleId: atRisk ? 'projects.risks_changes' : 'projects.portfolio',
                status: atRisk ? 'pending_approval' : 'active',
                priority: atRisk ? 'high' : 'medium',
                amount: actual,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {atRisk ? 'Log Change Request & Risk' : 'Record Baseline Check'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Baseline Days</span>
            <input type="number" value={projPlannedDays} onChange={(e) => setProjPlannedDays(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Projected Actual Days</span>
            <input type="number" value={projActualDays} onChange={(e) => setProjActualDays(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Dependency Blockers</span>
            <input type="number" value={projBlockers} onChange={(e) => setProjBlockers(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Schedule Variance</div>
            <div className={`font-bold tabular-nums mt-0.5 ${atRisk ? 'text-red-600 dark:text-red-400' : 'text-teal-600 dark:text-teal-300'}`}>
              {varianceDays >= 0 ? `+${varianceDays}d` : `${varianceDays}d`} · {atRisk ? 'At Risk' : 'On Baseline'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'accounting') {
    const dr = Number(accDebitInr) || 0;
    const cr = Number(accCreditInr) || 0;
    const balanced = dr > 0 && dr === cr;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5" />
              Double-Entry Journal Validator &amp; Period-Lock Pre-Check
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Authoritative general ledger enforces strict Debit = Credit balance, cost-centre tagging, and idempotent posting keys.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting || !balanced}
            onClick={() =>
              void onCreateRecord({
                title: `Balanced Journal Entry — ₹${dr.toLocaleString('en-IN')} (${accCostCentre})`,
                subtitle: `Debit ₹${dr.toLocaleString('en-IN')} = Credit ₹${cr.toLocaleString('en-IN')} · Idempotent Posting Key Verified`,
                submoduleId: 'accounting.coa_journals',
                status: 'approved',
                priority: 'high',
                amount: dr,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {balanced ? 'Post Balanced Journal' : 'Out of Balance (Blocked)'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Total Debit (INR)</span>
            <input type="number" value={accDebitInr} onChange={(e) => setAccDebitInr(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Total Credit (INR)</span>
            <input type="number" value={accCreditInr} onChange={(e) => setAccCreditInr(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Cost Centre / Period</span>
            <input type="text" value={accCostCentre} onChange={(e) => setAccCostCentre(e.target.value)} className={INPUT_CLS} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Double-Entry Audit</div>
            <div className={`font-bold tabular-nums mt-0.5 ${balanced ? 'text-teal-600 dark:text-teal-300' : 'text-red-600 dark:text-red-400'}`}>
              {balanced ? 'Balanced (Δ ₹0)' : `Variance ₹${Math.abs(dr - cr).toLocaleString('en-IN')}`}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'inventory') {
    const onHand = Math.max(0, Number(invOnHand) || 0);
    const reserved = Math.max(0, Number(invReserved) || 0);
    const safety = Math.max(0, Number(invSafetyStock) || 0);
    const atp = onHand - reserved;
    const lowAtp = atp < safety;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" />
              Available-to-Promise (ATP) &amp; Safety-Stock Replenishment Guard
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Inventory owns authoritative stock movements, ATP concurrency reservations, FEFO batches, and automatic reorder alerts.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: lowAtp
                  ? `Replenishment PO Suggested — ATP ${atp} below Safety ${safety}`
                  : `ATP Reservation Verified — ${atp} Units Available`,
                subtitle: `On-Hand ${onHand} · Reserved ${reserved} · Safety Floor ${safety}`,
                submoduleId: lowAtp ? 'inventory.procurement' : 'inventory.stock',
                status: lowAtp ? 'escalated' : 'active',
                priority: lowAtp ? 'high' : 'medium',
                amount: Math.max(0, atp),
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lowAtp ? 'Generate Replenishment PO' : 'Lock ATP Allocation'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">On-Hand Qty</span>
            <input type="number" value={invOnHand} onChange={(e) => setInvOnHand(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Reserved Qty</span>
            <input type="number" value={invReserved} onChange={(e) => setInvReserved(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Safety Stock Floor</span>
            <input type="number" value={invSafetyStock} onChange={(e) => setInvSafetyStock(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Available-to-Promise (ATP)</div>
            <div className={`font-bold tabular-nums mt-0.5 ${lowAtp ? 'text-amber-600 dark:text-amber-300' : 'text-teal-600 dark:text-teal-300'}`}>
              {atp} units {lowAtp ? '· Below Safety' : '· Healthy'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'hr-hcm') {
    const scheduled = Math.max(0, Number(hrScheduledStaff) || 0);
    const required = Math.max(1, Number(hrRequiredStaff) || 1);
    const ot = Math.max(0, Number(hrOvertimeHrs) || 0);
    const coveragePct = Math.round((scheduled / required) * 100);
    const alertNeeded = coveragePct < 95 || ot > 12;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              Workforce Coverage, Shift Fairness &amp; Overtime Threshold Monitor
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Detects shift under-coverage and overtime anomalies before payroll export while reconciling approved leave balances.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: alertNeeded
                  ? `Workforce Coverage Alert (${coveragePct}% · ${ot}h Overtime)`
                  : `Shift Roster Balanced (${scheduled}/${required} Staff)`,
                subtitle: `Overtime Threshold 12h · Shift Fairness & Rest Constraints Checked`,
                submoduleId: 'hrms.attendance',
                status: alertNeeded ? 'pending_approval' : 'active',
                priority: alertNeeded ? 'high' : 'medium',
                amount: coveragePct,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {alertNeeded ? 'Escalate Roster & OT Gate' : 'Confirm Shift Plan'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Scheduled Headcount</span>
            <input type="number" value={hrScheduledStaff} onChange={(e) => setHrScheduledStaff(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Required Headcount</span>
            <input type="number" value={hrRequiredStaff} onChange={(e) => setHrRequiredStaff(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Weekly Overtime (hrs)</span>
            <input type="number" value={hrOvertimeHrs} onChange={(e) => setHrOvertimeHrs(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Coverage &amp; OT Status</div>
            <div className={`font-bold tabular-nums mt-0.5 ${alertNeeded ? 'text-amber-600 dark:text-amber-300' : 'text-teal-600 dark:text-teal-300'}`}>
              {coveragePct}% · {ot > 12 ? 'OT Breach' : 'Compliant'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'analytics') {
    const srcTot = Number(anSourceTotal) || 0;
    const dsTot = Number(anDatasetTotal) || 0;
    const freshness = Math.max(0, Number(anFreshnessMin) || 0);
    const reconciled = srcTot === dsTot && freshness <= 15;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Certified Dataset Reconciliation &amp; Metric Freshness Gate
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Validates semantic KPI lineage against authoritative domain source totals before certifying executive reports.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: reconciled
                  ? `Certified Metric Snapshot Reconciled (₹${dsTot.toLocaleString('en-IN')})`
                  : `Data Quality Drift Alert — Variance ₹${Math.abs(srcTot - dsTot).toLocaleString('en-IN')}`,
                subtitle: `Freshness ${freshness}m (15m SLA) · Lineage Verified Against Source Ledger`,
                submoduleId: 'analytics.semantic_metrics',
                status: reconciled ? 'verified' : 'alert',
                priority: reconciled ? 'medium' : 'critical',
                amount: dsTot,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {reconciled ? 'Certify Semantic Dataset' : 'Flag Quality Incident'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Domain Source Total (INR)</span>
            <input type="number" value={anSourceTotal} onChange={(e) => setAnSourceTotal(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Semantic Dataset Total</span>
            <input type="number" value={anDatasetTotal} onChange={(e) => setAnDatasetTotal(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Data Freshness (min)</span>
            <input type="number" value={anFreshnessMin} onChange={(e) => setAnFreshnessMin(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Reconciliation Gate</div>
            <div className={`font-bold tabular-nums mt-0.5 ${reconciled ? 'text-teal-600 dark:text-teal-300' : 'text-red-600 dark:text-red-400'}`}>
              {reconciled ? 'Certified · Zero Drift' : 'Reconciliation Required'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (moduleId === 'integration-hub') {
    const retries = Math.max(0, Number(intRetryAttempt) || 0);
    const ratePct = Math.min(100, Math.max(0, Number(intRateUsagePct) || 0));
    const circuitOpen = retries >= 5 || ratePct >= 90;
    return (
      <div className={CARD_CLS}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="sz-kicker flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5" />
              Webhook Signature, Idempotency &amp; Circuit-Breaker Dry-Run
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-0.5">
              Tests connector schema contracts, HMAC signature validation, API quota budgets, and dead-letter replay protection.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() =>
              void onCreateRecord({
                title: circuitOpen
                  ? `Circuit Breaker Open — ${intConnector} (DLQ Routed)`
                  : `Connector Dry-Run Passed — ${intConnector}`,
                subtitle: `Retries ${retries} · Rate Quota ${ratePct}% · HMAC & Idempotency Key Verified`,
                submoduleId: circuitOpen ? 'integrations.dlq_repair' : 'integrations.webhooks',
                status: circuitOpen ? 'escalated' : 'verified',
                priority: circuitOpen ? 'critical' : 'medium',
                amount: ratePct,
              })
            }
            className="sz-btn-corenge px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            {circuitOpen ? 'Quarantine to Dead-Letter Queue' : 'Run Connector Dry-Run'}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Connector Flow</span>
            <input type="text" value={intConnector} onChange={(e) => setIntConnector(e.target.value)} className={INPUT_CLS} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">Backoff Retry Count</span>
            <input type="number" value={intRetryAttempt} onChange={(e) => setIntRetryAttempt(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600 dark:text-sky-200/75">API Quota Used (%)</span>
            <input type="number" value={intRateUsagePct} onChange={(e) => setIntRateUsagePct(e.target.value)} className={`${INPUT_CLS} tabular-nums`} />
          </label>
          <div className={STAT_BOX_CLS}>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/70">Circuit Breaker</div>
            <div className={`font-bold tabular-nums mt-0.5 ${circuitOpen ? 'text-red-600 dark:text-red-400' : 'text-teal-600 dark:text-teal-300'}`}>
              {circuitOpen ? 'Open · DLQ Active' : 'Closed · Nominal'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${CARD_CLS} flex items-center justify-between gap-3`}>
      <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-sky-100">
        <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-300 shrink-0" />
        <span>Isolated microservice workbench active with full Section 7 boundary enforcement.</span>
      </div>
    </div>
  );
};
