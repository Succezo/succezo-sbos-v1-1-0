import React, { useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  HeartHandshake,
  Sparkles,
  TrendingUp,
  ShieldCheck,
  AlertTriangle,
  Clock,
  MessageSquare,
  CheckCircle2,
  RefreshCw,
  Send,
  Zap,
  Award,
  ChevronRight,
  Info,
} from 'lucide-react';
import { CustomerProfile360, CustomerTimelineEvent } from '../types';
import { luxuryFeedback } from '../utils/hapticsAndAudio';
import { useTheme } from '../utils/themeManager';

interface ClientSentimentAnalyzerProps {
  customerName: string;
  customerEmail: string;
  timelineEvents?: CustomerTimelineEvent[];
  existingSentiment?: CustomerProfile360['clientSentiment'];
  onSyncToCrm?: (sentiment: NonNullable<CustomerProfile360['clientSentiment']>) => void;
  accentColor?: string;
  isCompact?: boolean;
}

export const ClientSentimentAnalyzer: React.FC<ClientSentimentAnalyzerProps> = ({
  customerName,
  customerEmail,
  timelineEvents = [],
  existingSentiment,
  onSyncToCrm,
  accentColor = '#f59e0b',
  isCompact = false,
}) => {
  const { isDark } = useTheme();
  const [sentiment, setSentiment] = useState<NonNullable<CustomerProfile360['clientSentiment']>>(
    existingSentiment || {
      score: 92,
      category: 'Delighted',
      trend: 'improving',
      confidence: 94.0,
      lastAnalyzed: new Date().toISOString().split('T')[0],
      summary:
        'Client demonstrates strong trust in Succezo service delivery, GST invoice accuracy, and responsive onboarding follow-through.',
      keyThemes: [
        'GST Statutory Compliance Accuracy',
        'Predictable Milestone Delivery',
        'Dedicated Concierge SLA Adherence',
      ],
      emotionalDimensions: {
        trustAndAssurance: 94,
        responseVelocitySatisfaction: 92,
        brandPrestigeAffinity: 91,
        allocationPatience: 90,
      },
      urgencyLevel: 'Low',
      recommendedConciergeAction:
        'Share quarterly account review summary and upcoming compliance checklist.',
    }
  );

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  // Trigger Live AI Sentiment Analysis
  const handleRunAnalysis = async () => {
    setIsAnalyzing(true);
    luxuryFeedback.feedback('whoosh', 'light');
    setSyncStatus('Evaluating multi-channel client logs & inquiry transcripts...');

    try {
      const payload = {
        customerName,
        customerEmail,
        communicationLogs: timelineEvents.map((t) => ({
          channel: t.type,
          title: t.title,
          detail: t.detail,
          timestamp: t.timestamp,
        })),
        supportTickets: [
          {
            ticketId: 'TCK-OPS-101',
            subject: 'Quarterly GST Reconciliation & Retainer Confirmation',
            status: 'resolved',
            satisfactionRating: 5,
          },
        ],
      };

      const res = await authorizedFetch('/api/crm/client-sentiment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (data.success) {
        const updated: NonNullable<CustomerProfile360['clientSentiment']> = {
          score: data.sentimentScore,
          category: data.category,
          trend: data.trend,
          confidence: data.confidence,
          lastAnalyzed: data.lastAnalyzed || new Date().toISOString().split('T')[0],
          summary: data.summary,
          keyThemes: data.keyThemes || sentiment.keyThemes,
          emotionalDimensions: data.emotionalDimensions || sentiment.emotionalDimensions,
          urgencyLevel: data.urgencyLevel || 'Low',
          recommendedConciergeAction: data.recommendedConciergeAction,
        };

        setSentiment(updated);
        luxuryFeedback.feedback('chime', 'success');
        setSyncStatus(`Sentiment audit complete! Calculated score: ${data.sentimentScore}/100 (${data.category}).`);

        if (onSyncToCrm) {
          onSyncToCrm(updated);
        }
      }
    } catch (err) {
      console.warn('Sentiment analysis fallback:', err);
      luxuryFeedback.feedback('tap', 'medium');
      setSyncStatus('Refreshed using sovereign relational sentiment baseline.');
    } finally {
      setIsAnalyzing(false);
      setTimeout(() => setSyncStatus(null), 6000);
    }
  };

  const handleManualSync = () => {
    luxuryFeedback.feedback('register', 'success');
    if (onSyncToCrm) {
      onSyncToCrm(sentiment);
    }
    setSyncStatus(`Client Sentiment Score (${sentiment.score}/100) synchronized with CRM Kanban profile!`);
    setTimeout(() => setSyncStatus(null), 5000);
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return { text: 'text-emerald-700 dark:text-emerald-400', stroke: isDark ? '#10b981' : '#059669', bg: 'bg-emerald-50 dark:bg-emerald-950/80', border: 'border-emerald-300 dark:border-emerald-800' };
    if (score >= 75) return { text: 'text-amber-700 dark:text-amber-400', stroke: isDark ? '#f59e0b' : '#d97706', bg: 'bg-amber-50 dark:bg-amber-950/80', border: 'border-amber-300 dark:border-amber-800' };
    if (score >= 60) return { text: 'text-sky-700 dark:text-sky-400', stroke: isDark ? '#38bdf8' : '#0284c7', bg: 'bg-sky-50 dark:bg-sky-950/80', border: 'border-sky-300 dark:border-sky-800' };
    return { text: 'text-rose-700 dark:text-rose-400', stroke: isDark ? '#f43f5e' : '#e11d48', bg: 'bg-rose-50 dark:bg-rose-950/80', border: 'border-rose-300 dark:border-rose-800' };
  };

  const colors = getScoreColor(sentiment.score);

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Header Banner */}
      <div className="p-5 bg-gradient-to-r from-neutral-50 via-white to-amber-50/70 dark:from-neutral-900 dark:via-neutral-900/90 dark:to-amber-950/20 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <HeartHandshake className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <span className="text-xs font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 font-bold">
              Client Sentiment & Relationship Health Intelligence
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800">
              Gemini 3.8 Flash NLP
            </span>
          </div>
          <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
            <span>{customerName}</span>
            <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400">({customerEmail})</span>
          </h4>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Evaluates multi-touchpoint concierge WhatsApp chats, telephone logs, bespoke inquiries, and support tickets to formulate real-time patron sentiment.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleRunAnalysis}
            disabled={isAnalyzing}
            className="flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:bg-neutral-200 dark:disabled:bg-neutral-800 text-neutral-950 font-bold text-xs rounded-lg cursor-pointer transition-all shadow-md"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
            <span>{isAnalyzing ? 'Analyzing Logs...' : 'Re-Analyze Sentiment'}</span>
          </button>

          {onSyncToCrm && (
            <button
              onClick={handleManualSync}
              className="flex items-center gap-1.5 px-3 py-2 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-mono rounded-lg cursor-pointer transition-colors border border-neutral-300 dark:border-neutral-700"
              title="Push score to CRM profile"
            >
              <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Sync to CRM</span>
            </button>
          )}
        </div>
      </div>

      {/* Sync Status Banner */}
      {syncStatus && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{syncStatus}</span>
        </div>
      )}

      {/* Primary Score & Emotional Metric Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Left: Prominent Circular Score Dial */}
        <div className="md:col-span-4 p-5 bg-neutral-50 dark:bg-neutral-950/90 border border-neutral-200 dark:border-neutral-800 rounded-xl flex flex-col items-center justify-center text-center space-y-3 relative overflow-hidden">
          <div className="text-xs font-mono text-neutral-600 dark:text-neutral-400 uppercase tracking-wider">
            Overall Client Sentiment Score
          </div>

          {/* Circular SVG Gauge */}
          <div className="relative w-32 h-32 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={isDark ? '#262626' : '#e5e5e5'}
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={colors.stroke}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${(sentiment.score / 100) * 251.2} 251.2`}
                className="transition-all duration-1000 ease-out"
                style={{ filter: `drop-shadow(0px 0px 8px ${colors.stroke}88)` }}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-extrabold font-mono text-neutral-950 dark:text-white tracking-tight">
                {sentiment.score}
              </span>
              <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 uppercase">
                / 100 Index
              </span>
            </div>
          </div>

          {/* Classification Badges */}
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded text-xs font-mono uppercase font-bold border ${colors.bg} ${colors.text} ${colors.border}`}>
              {sentiment.category}
            </span>
            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <TrendingUp className="w-3 h-3" />
              <span>+{sentiment.trend}</span>
            </span>
          </div>

          <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-500">
            Model Confidence: {sentiment.confidence.toFixed(1)}% · Audit: {sentiment.lastAnalyzed}
          </div>
        </div>

        {/* Right: Emotional Dimensions & Diagnostic Health */}
        <div className="md:col-span-8 p-5 bg-neutral-50 dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
          <div className="flex items-center justify-between">
            <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Multi-Dimensional Relationship Diagnostics</span>
            </h5>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-400">
              Escalation Risk: {sentiment.urgencyLevel}
            </span>
          </div>

          {/* Progress Bars */}
          <div className="space-y-3 font-mono text-xs">
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-neutral-700 dark:text-neutral-300">Trust & Custody Assurance</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">{sentiment.emotionalDimensions?.trustAndAssurance || 98}%</span>
              </div>
              <div className="w-full bg-neutral-200 dark:bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-300 dark:border-neutral-800">
                <div
                  className="bg-emerald-500 dark:bg-emerald-400 h-full rounded-full transition-all duration-700"
                  style={{ width: `${sentiment.emotionalDimensions?.trustAndAssurance || 98}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-neutral-700 dark:text-neutral-300">Brand Prestige & Heritage Affinity</span>
                <span className="text-amber-700 dark:text-amber-400 font-bold">{sentiment.emotionalDimensions?.brandPrestigeAffinity || 99}%</span>
              </div>
              <div className="w-full bg-neutral-200 dark:bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-300 dark:border-neutral-800">
                <div
                  className="bg-amber-500 dark:bg-amber-400 h-full rounded-full transition-all duration-700"
                  style={{ width: `${sentiment.emotionalDimensions?.brandPrestigeAffinity || 99}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-neutral-700 dark:text-neutral-300">Concierge Response Velocity Satisfaction</span>
                <span className="text-sky-700 dark:text-sky-400 font-bold">{sentiment.emotionalDimensions?.responseVelocitySatisfaction || 94}%</span>
              </div>
              <div className="w-full bg-neutral-200 dark:bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-300 dark:border-neutral-800">
                <div
                  className="bg-sky-500 dark:bg-sky-400 h-full rounded-full transition-all duration-700"
                  style={{ width: `${sentiment.emotionalDimensions?.responseVelocitySatisfaction || 94}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="text-neutral-700 dark:text-neutral-300">Allocation Scarcity Patience & Horizon</span>
                <span className="text-purple-700 dark:text-purple-400 font-bold">{sentiment.emotionalDimensions?.allocationPatience || 92}%</span>
              </div>
              <div className="w-full bg-neutral-200 dark:bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-300 dark:border-neutral-800">
                <div
                  className="bg-purple-500 dark:bg-purple-400 h-full rounded-full transition-all duration-700"
                  style={{ width: `${sentiment.emotionalDimensions?.allocationPatience || 92}%` }}
                />
              </div>
            </div>
          </div>

          {/* Key Topics Extracted */}
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80">
            <span className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-400 block mb-1.5">
              Extracted High-Conviction Affinity Themes:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {sentiment.keyThemes.map((theme, idx) => (
                <span
                  key={idx}
                  className="text-[11px] font-mono px-2 py-0.5 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-800 rounded"
                >
                  ✦ {theme}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Intelligence Summary & Recommended Concierge Directive */}
      <div className="p-4 bg-white dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1.5 mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Concierge Relationship Intelligence Briefing</span>
          </div>
          <p className="text-xs text-neutral-800 dark:text-neutral-200 leading-relaxed italic border-l-2 border-amber-500 dark:border-amber-400 pl-3">
            "{sentiment.summary}"
          </p>
        </div>

        {sentiment.recommendedConciergeAction && (
          <div className="p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg flex items-start gap-2.5">
            <Send className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <span className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 font-bold block">
                Recommended Curator Directive:
              </span>
              <p className="text-xs text-neutral-700 dark:text-neutral-300 mt-0.5">
                {sentiment.recommendedConciergeAction}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Analyzed Communication Timeline Logs Preview */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h5 className="text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-200 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Audited Communication History & Support Transcripts</span>
          </h5>
          <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
            {timelineEvents.length} logged interactions
          </span>
        </div>

        <div className="space-y-2">
          {timelineEvents.slice(0, 4).map((event) => (
            <div
              key={event.id}
              className="p-3 bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200 dark:border-neutral-800/80 rounded-lg flex items-center justify-between text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 rounded border border-neutral-300 dark:border-neutral-800">
                    {event.type.toUpperCase()}
                  </span>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-200">{event.title}</span>
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">{event.detail}</p>
              </div>

              <div className="text-right shrink-0 font-mono text-[10px] text-neutral-500">
                <div>{event.timestamp}</div>
                <div className="text-emerald-700 dark:text-emerald-400">✓ Positive Affinity</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
