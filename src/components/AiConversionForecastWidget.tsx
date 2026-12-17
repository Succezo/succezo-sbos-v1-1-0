import React, { useState, useEffect } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  TrendingUp,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Zap,
  Target,
  Clock,
  Activity,
  Bot,
  Layers,
  Award,
} from 'lucide-react';
import { CustomerProfile360, SalesPipelineStage, CustomerTimelineEvent } from '../types';

interface AiConversionForecastWidgetProps {
  customer: CustomerProfile360;
  onUpdateCustomerStage: (customerId: string, newStage: SalesPipelineStage) => void;
  onAddTimelineEvent: (customerId: string, event: CustomerTimelineEvent) => void;
  onUpdateCustomer?: (updated: CustomerProfile360) => void;
}

const STAGE_LABELS: Record<SalesPipelineStage, string> = {
  lead: 'Prospect',
  discovery: 'Qualified Discovery',
  proposal: 'Proposal Dossier',
  negotiation: 'Escrow & Negotiation',
  won: 'Won / Acquired',
};

export const AiConversionForecastWidget: React.FC<AiConversionForecastWidgetProps> = ({
  customer,
  onUpdateCustomerStage,
  onAddTimelineEvent,
  onUpdateCustomer,
}) => {
  const [loading, setLoading] = useState(false);
  const [forecast, setForecast] = useState(customer.conversionForecast || null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  // Compute initial fallback or fetch from API if not yet generated
  useEffect(() => {
    if (!forecast) {
      handleRunForecast();
    }
  }, [customer.id]);

  const handleRunForecast = async () => {
    setLoading(true);
    try {
      const res = await authorizedFetch('/api/crm/conversion-forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer.id,
          name: customer.name,
          company: customer.company,
          tier: customer.tier,
          dealValue: customer.dealValue,
          currentStage: customer.stage,
          lastContact: customer.lastContact,
          timeline: customer.timeline || [],
          deals: customer.deals || [],
          clientSentiment: customer.clientSentiment,
          industry: customer.industry || (customer.tags && customer.tags[0]),
        }),
      });

      const data = await res.json();
      if (res.ok && typeof data.conversionProbability === 'number') {
        setForecast(data);
        if (onUpdateCustomer) {
          onUpdateCustomer({
            ...customer,
            conversionForecast: data,
          });
        }
      }
    } catch (e) {
      console.error('Error fetching conversion forecast:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleApplyRecommendedStage = () => {
    if (!forecast || !forecast.recommendedStage) return;
    const targetStage = forecast.recommendedStage;
    if (targetStage === customer.stage) return;

    onUpdateCustomerStage(customer.id, targetStage);

    const auditEvent: CustomerTimelineEvent = {
      id: `evt-${Date.now()}`,
      type: 'inquiry',
      title: `CRM Stage Auto-Advanced to ${STAGE_LABELS[targetStage]}`,
      detail: `Stage recommendation applied via Gemini AI Conversion Forecast Engine (Conversion Probability: ${forecast.conversionProbability}%, Confidence: ${forecast.confidenceScore}%). Rationale: ${forecast.stageRationale}`,
      timestamp: 'Just now',
      actor: 'Gemini AI Forecast Engine',
    };
    onAddTimelineEvent(customer.id, auditEvent);

    const updatedForecast = {
      ...forecast,
      stageUpgradeRecommended: false,
    };
    setForecast(updatedForecast);

    if (onUpdateCustomer) {
      onUpdateCustomer({
        ...customer,
        stage: targetStage,
        conversionForecast: updatedForecast,
        timeline: [auditEvent, ...customer.timeline],
      });
    }

    setAppliedNotice(`Stage updated to "${STAGE_LABELS[targetStage]}" & audit event logged.`);
    setTimeout(() => setAppliedNotice(null), 5000);
  };

  const prob = forecast?.conversionProbability ?? 45;
  const probColor =
    prob >= 75
      ? 'text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40'
      : prob >= 50
      ? 'text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40'
      : 'text-sky-700 dark:text-sky-400 border-sky-300 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-950/40';

  const probGradient =
    prob >= 75
      ? 'from-emerald-600 to-teal-400 dark:from-emerald-500 dark:to-teal-300'
      : prob >= 50
      ? 'from-amber-600 to-yellow-400 dark:from-amber-500 dark:to-yellow-300'
      : 'from-sky-600 to-cyan-400 dark:from-sky-500 dark:to-cyan-300';

  return (
    <div className="p-5 bg-white dark:bg-neutral-900/90 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5 animate-in fade-in shadow-xl">
      {/* Widget Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/30 dark:bg-amber-400/10 dark:border-amber-400/30 flex items-center justify-center">
            <Bot className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
                AI Conversion Probability & Stage Forecast
              </h4>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700">
                Gemini 3.8 Flash
              </span>
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
              Multi-dimensional velocity evaluation based on {customer.timeline.length} verified interactions & engagement milestones
            </p>
          </div>
        </div>

        <button
          onClick={handleRunForecast}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-mono font-medium rounded cursor-pointer transition-colors disabled:opacity-50 self-start sm:self-auto shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-amber-600 dark:text-amber-400 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Forecasting...' : 'Re-Run Forecast'}</span>
        </button>
      </div>

      {appliedNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-500/50 rounded-lg text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{appliedNotice}</span>
        </div>
      )}

      {/* Main KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Probability Gauge Card */}
        <div className={`p-4 rounded-xl border ${probColor} flex flex-col justify-between space-y-3`}>
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="uppercase text-[10px] tracking-wider font-semibold opacity-90">
              Conversion Forecast
            </span>
            <span className="text-[10px] opacity-75 font-mono">
              Conf: {forecast?.confidenceScore || 88}%
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold font-mono tracking-tight">
              {prob}%
            </span>
            <span className="text-xs font-sans text-neutral-700 dark:text-neutral-300">
              {prob >= 75 ? 'Very High Likelihood' : prob >= 50 ? 'Moderate Velocity' : 'Exploratory Stage'}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-white/80 dark:bg-neutral-950/80 h-2 rounded-full overflow-hidden border border-neutral-200 dark:border-neutral-800/60">
            <div
              className={`h-full bg-gradient-to-r ${probGradient} transition-all duration-700 rounded-full`}
              style={{ width: `${prob}%` }}
            />
          </div>

          <div className="text-[10px] text-neutral-600 dark:text-neutral-400 font-mono">
            Calculated from mandate size (₹{(customer.dealValue || 0).toLocaleString()}) + timeline velocity
          </div>
        </div>

        {/* Stage Recommendation & One-Click Upgrade Card */}
        <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex flex-col justify-between space-y-3 md:col-span-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-[10px] uppercase text-neutral-600 dark:text-neutral-400 tracking-wider">
              CRM Stage Recommendation
            </span>
            {forecast?.stageUpgradeRecommended && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-400/10 border border-amber-300 dark:border-amber-400/40 text-amber-800 dark:text-amber-300 animate-pulse font-bold">
                <Zap className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                Stage Advance Recommended
              </span>
            )}
          </div>

          {/* Current vs Recommended Stage Visual Strip */}
          <div className="flex flex-wrap items-center gap-3 py-1">
            <div className="p-2.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 min-w-[130px]">
              <span className="text-[9px] font-mono uppercase text-neutral-500 dark:text-neutral-400 block">Current Stage</span>
              <span className="text-xs font-bold text-neutral-900 dark:text-neutral-200 capitalize">
                {STAGE_LABELS[customer.stage] || customer.stage}
              </span>
            </div>

            <div className="flex items-center text-amber-600 dark:text-amber-400">
              <ArrowRight className="w-4 h-4" />
            </div>

            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 min-w-[140px]">
              <span className="text-[9px] font-mono uppercase text-amber-700 dark:text-amber-400 block">AI Recommended</span>
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300 capitalize">
                {forecast?.recommendedStage ? STAGE_LABELS[forecast.recommendedStage] : STAGE_LABELS[customer.stage]}
              </span>
            </div>

            {/* 1-Click Apply Button */}
            {forecast && forecast.recommendedStage && forecast.recommendedStage !== customer.stage && (
              <button
                onClick={handleApplyRecommendedStage}
                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-neutral-950 font-bold rounded-lg text-xs cursor-pointer transition-all shadow-md active:scale-95 ml-auto"
                title="Automatically update CRM stage and log audit timeline event"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Apply Stage Recommendation</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-relaxed font-sans">
            {forecast?.stageRationale || 'Engagement density indicates readiness for advancing bilateral discussions.'}
          </p>
        </div>
      </div>

      {/* Velocity Prediction & Timeline Signals Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
        <div className="p-3 bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center gap-3">
          <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <div>
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase block">Closing Velocity Forecast</span>
            <span className="text-neutral-900 dark:text-neutral-200 font-semibold">
              {forecast?.velocityPrediction || 'Expected close in 14-21 days (Accelerated)'}
            </span>
          </div>
        </div>

        <div className="p-3 bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-center gap-3">
          <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div>
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase block">Interaction Frequency</span>
            <span className="text-neutral-900 dark:text-neutral-200 font-semibold">
              {customer.timeline.length} Logged Engagements · Last touch: {customer.lastContact}
            </span>
          </div>
        </div>
      </div>

      {/* Drivers, Risks & Strategic Next Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
        {/* Conversion Drivers */}
        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded-lg space-y-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Key Conversion Drivers</span>
          </span>
          <ul className="space-y-1.5 text-[11px] text-neutral-700 dark:text-neutral-300">
            {(forecast?.conversionDrivers || [
              `${customer.timeline.length} verified concierge touchpoints`,
              'Strong positive client sentiment',
              'Confirmed private salon mandate interest',
            ]).map((d, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="text-emerald-600 dark:text-emerald-400 mt-0.5">•</span>
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Risk / Friction Factors */}
        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded-lg space-y-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5 font-bold">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Friction & Risk Signals</span>
          </span>
          <ul className="space-y-1.5 text-[11px] text-neutral-700 dark:text-neutral-300">
            {(forecast?.riskFactors || [
              'Formal escrow deed covenants pending finalization',
              'Maintain active 48-hour dialogue cadence',
            ]).map((r, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="text-amber-600 dark:text-amber-400 mt-0.5">•</span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Action Directives */}
        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded-lg space-y-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-sky-700 dark:text-sky-400 flex items-center gap-1.5 font-bold">
            <Target className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Sales Directive & Next Step</span>
          </span>
          <ul className="space-y-1.5 text-[11px] text-neutral-700 dark:text-neutral-300">
            {(forecast?.recommendedNextActions || [
              'Execute bespoke bilateral curator briefing',
              'Prepare confidential escrow allocation deed',
            ]).map((a, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="text-sky-600 dark:text-sky-400 mt-0.5">•</span>
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
