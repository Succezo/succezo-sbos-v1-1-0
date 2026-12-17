import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  Play,
  Plus,
  Save,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { TenantBusinessProfile } from '../types';
import {
  deleteGbpReplyTemplate,
  GbpAutoReplyMatchItem,
  GbpAutoReplyRuleDto,
  GbpOverviewResponse,
  GbpReplyTemplateDto,
  GbpReputationReviewDto,
  GbpSentimentTarget,
  renderReplyTemplatePreview,
  runGbpAutoReplyBatch,
  saveGbpAutoReplyRules,
  saveGbpReplyTemplate,
} from '../services/googleBusinessProfileApi';

export interface ReputationAutoReplyPanelProps {
  tenantProfile: TenantBusinessProfile;
  businessTitle: string;
  reviews: GbpReputationReviewDto[];
  templates: GbpReplyTemplateDto[];
  rules: GbpAutoReplyRuleDto[];
  hasGoogleToken: boolean;
  onDataUpdated: (next: {
    reviews?: GbpReputationReviewDto[];
    templates?: GbpReplyTemplateDto[];
    rules?: GbpAutoReplyRuleDto[];
    analytics?: GbpOverviewResponse['analytics'];
  }) => void;
  onReloadOverview: () => Promise<void>;
  onNotice: (notice: { tone: 'ok' | 'warn' | 'err'; text: string }) => void;
}

const PANEL_CLS =
  'rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 backdrop-blur-md shadow-sm';
const INPUT_CLS =
  'px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#071636]/90 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-[#FF6B1A]/50';

const SENTIMENT_META: Record<
  GbpSentimentTarget,
  {
    label: string;
    starsLabel: string;
    minStars: 1 | 2 | 3 | 4 | 5;
    maxStars: 1 | 2 | 3 | 4 | 5;
    category: GbpReplyTemplateDto['category'];
    defaultRuleId: string;
    defaultRuleName: string;
    defaultMode: 'auto_publish' | 'approval_queue';
    defaultTone: string;
    colorClass: string;
    starterName: string;
    starterBody: string;
  }
> = {
  positive: {
    label: 'Positive',
    starsLabel: '4–5★ Reviews',
    minStars: 4,
    maxStars: 5,
    category: '5_star',
    defaultRuleId: 'rule-5star-auto',
    defaultRuleName: 'Positive Reviews (4–5★) Auto-Thank You',
    defaultMode: 'auto_publish',
    defaultTone: 'Professional & Warm',
    colorClass: 'text-teal-600 dark:text-teal-300',
    starterName: 'Positive Review — Thank You',
    starterBody:
      'Thank you so much, {{reviewer_name}}, for your {{star_rating}}-star review of {{location_name}}! We truly appreciate your support for {{business_name}} and look forward to welcoming you again.',
  },
  neutral: {
    label: 'Neutral',
    starsLabel: '3★ Reviews',
    minStars: 3,
    maxStars: 3,
    category: '3_star',
    defaultRuleId: 'rule-3star-neutral',
    defaultRuleName: 'Neutral Reviews (3★) Feedback Inquiry',
    defaultMode: 'approval_queue',
    defaultTone: 'Inquiry & Feedback',
    colorClass: 'text-amber-600 dark:text-amber-300',
    starterName: 'Neutral Review — Feedback Inquiry',
    starterBody:
      'Thank you for visiting {{location_name}} and sharing your honest {{star_rating}}-star review, {{reviewer_name}}. We would love to learn how we can make your next visit a 5-star experience—feel free to share details at {{support_email}}.',
  },
  negative: {
    label: 'Negative',
    starsLabel: '1–2★ Reviews',
    minStars: 1,
    maxStars: 2,
    category: '1_2_star',
    defaultRuleId: 'rule-1to3-escalate',
    defaultRuleName: 'Negative Reviews (1–2★) Apology & Inquiry Draft',
    defaultMode: 'approval_queue',
    defaultTone: 'Empathetic Resolution',
    colorClass: 'text-red-600 dark:text-red-400',
    starterName: 'Negative Review — Apology & Inquiry',
    starterBody:
      'Dear {{reviewer_name}}, we are very sorry that your recent experience at {{location_name}} fell short of expectations. Could you please reach out to our manager at {{support_phone}} or {{support_email}} so we can look into what happened and make this right?',
  },
};

const GBP_REPLY_MAX_CHARS = 4096;

const TEMPLATE_VARIABLES = [
  { token: '{{reviewer_name}}', label: 'Reviewer Name' },
  { token: '{{location_name}}', label: 'Location' },
  { token: '{{star_rating}}', label: 'Star Rating' },
  { token: '{{business_name}}', label: 'Business Name' },
  { token: '{{support_phone}}', label: 'Support Phone' },
  { token: '{{support_email}}', label: 'Support Email' },
];

const SUPPORTED_TEMPLATE_VAR_SET = new Set([
  'reviewer_name',
  'location_name',
  'star_rating',
  'business_name',
  'support_phone',
  'support_email',
]);

const TONE_OPTIONS = [
  'Professional & Warm',
  'Empathetic Resolution',
  'Inquiry & Feedback',
  'Friendly Local',
  'Concise & Direct',
];

function getRuleSentiment(rule: GbpAutoReplyRuleDto): GbpSentimentTarget {
  if (
    rule.sentimentTarget === 'positive' ||
    rule.sentimentTarget === 'neutral' ||
    rule.sentimentTarget === 'negative'
  ) {
    return rule.sentimentTarget;
  }
  if (rule.maxStars <= 2) return 'negative';
  if (rule.minStars === 3 && rule.maxStars === 3) return 'neutral';
  return 'positive';
}

function getTemplateSentiment(tpl: GbpReplyTemplateDto): GbpSentimentTarget {
  if (
    tpl.sentimentTarget === 'positive' ||
    tpl.sentimentTarget === 'neutral' ||
    tpl.sentimentTarget === 'negative'
  ) {
    return tpl.sentimentTarget;
  }
  if (tpl.category === '1_2_star') return 'negative';
  if (tpl.category === '3_star') return 'neutral';
  return 'positive';
}

export const ReputationAutoReplyPanel: React.FC<ReputationAutoReplyPanelProps> = ({
  tenantProfile,
  businessTitle,
  reviews,
  templates,
  rules,
  hasGoogleToken,
  onDataUpdated,
  onReloadOverview,
  onNotice,
}) => {
  const [sentimentListFilter, setSentimentListFilter] = useState<'all' | GbpSentimentTarget>('all');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    () => templates[0]?.id || null
  );
  const [formName, setFormName] = useState<string>(() => templates[0]?.name || '');
  const [formSentiment, setFormSentiment] = useState<GbpSentimentTarget>(() =>
    templates[0] ? getTemplateSentiment(templates[0]) : 'positive'
  );
  const [formTone, setFormTone] = useState<string>(
    () => templates[0]?.tone || 'Professional & Warm'
  );
  const [formLanguage, setFormLanguage] = useState<string>(() => templates[0]?.language || 'English');
  const [formBody, setFormBody] = useState<string>(
    () => templates[0]?.body || SENTIMENT_META.positive.starterBody
  );

  const [savingTemplate, setSavingTemplate] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [runningPreview, setRunningPreview] = useState(false);
  const [executingBatch, setExecutingBatch] = useState(false);
  const [previewMatches, setPreviewMatches] = useState<GbpAutoReplyMatchItem[] | null>(null);
  const [pendingDeleteTemplate, setPendingDeleteTemplate] = useState<GbpReplyTemplateDto | null>(
    null
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const initializedFromPropsRef = useRef<boolean>(templates.length > 0);

  useEffect(() => {
    if (!initializedFromPropsRef.current && templates.length > 0) {
      initializedFromPropsRef.current = true;
      const first = templates[0];
      setEditingTemplateId(first.id);
      setFormName(first.name);
      setFormSentiment(getTemplateSentiment(first));
      setFormTone(first.tone || 'Professional & Warm');
      setFormLanguage(first.language || 'English');
      setFormBody(first.body);
    }
  }, [templates]);

  // Build unified sentiment lane rules from persisted rules
  const sentimentLaneRules = useMemo(() => {
    const pickRule = (sentiment: GbpSentimentTarget): GbpAutoReplyRuleDto => {
      const existing = rules.find(
        (r) => !r.starOnlyMatch && getRuleSentiment(r) === sentiment
      );
      if (existing) return existing;
      const meta = SENTIMENT_META[sentiment];
      const fallbackTpl = templates.find((t) => getTemplateSentiment(t) === sentiment);
      return {
        id: meta.defaultRuleId,
        name: meta.defaultRuleName,
        enabled: false,
        sentimentTarget: sentiment,
        templateId: fallbackTpl?.id,
        minStars: meta.minStars,
        maxStars: meta.maxStars,
        delayMinutes: sentiment === 'negative' ? 0 : 15,
        actionMode: meta.defaultMode,
        useGeminiAi: false,
        tone: fallbackTpl?.tone || meta.defaultTone,
        templateText: fallbackTpl?.body || meta.starterBody,
        triggeredCount: 0,
      };
    };

    return {
      positive: pickRule('positive'),
      neutral: pickRule('neutral'),
      negative: pickRule('negative'),
    };
  }, [rules, templates]);

  const unrepliedBySentiment = useMemo(() => {
    const counts: Record<GbpSentimentTarget, number> = { positive: 0, neutral: 0, negative: 0 };
    for (const r of reviews) {
      if (r.publishedReply) continue;
      if (r.starRating >= 4) counts.positive += 1;
      else if (r.starRating === 3) counts.neutral += 1;
      else counts.negative += 1;
    }
    return counts;
  }, [reviews]);

  const totalActionableUnreplied = useMemo(() => {
    let sum = 0;
    (['positive', 'neutral', 'negative'] as GbpSentimentTarget[]).forEach((s) => {
      if (sentimentLaneRules[s].enabled) {
        sum += unrepliedBySentiment[s];
      }
    });
    return sum;
  }, [sentimentLaneRules, unrepliedBySentiment]);

  const filteredTemplates = useMemo(() => {
    if (sentimentListFilter === 'all') return templates;
    return templates.filter((t) => getTemplateSentiment(t) === sentimentListFilter);
  }, [templates, sentimentListFilter]);

  const sampleReviewForPreview = useMemo(() => {
    const match = reviews.find((r) => {
      if (formSentiment === 'positive') return r.starRating >= 4;
      if (formSentiment === 'neutral') return r.starRating === 3;
      return r.starRating <= 2;
    });
    if (match) {
      return {
        reviewerName: match.reviewerName,
        locationName: match.locationName,
        starRating: match.starRating,
        comment: match.comment,
      };
    }
    return {
      reviewerName:
        formSentiment === 'positive'
          ? 'Ananya Sharma'
          : formSentiment === 'neutral'
            ? 'Rohan Kulkarni'
            : 'Siddharth Mehta',
      locationName: `${businessTitle} — Flagship Branch`,
      starRating: formSentiment === 'positive' ? 5 : formSentiment === 'neutral' ? 3 : 2,
      comment:
        formSentiment === 'positive'
          ? 'Seamless service and attentive staff from booking to checkout.'
          : formSentiment === 'neutral'
            ? 'Good service overall, though weekend wait times could be shorter.'
            : 'Had to wait longer than expected for my confirmed appointment slot.',
    };
  }, [reviews, formSentiment, businessTitle]);

  const liveRenderedPreview = useMemo(
    () =>
      renderReplyTemplatePreview(formBody, {
        reviewerName: sampleReviewForPreview.reviewerName,
        locationName: sampleReviewForPreview.locationName,
        starRating: sampleReviewForPreview.starRating,
        businessName: businessTitle,
        supportPhone: tenantProfile.supportPhone,
        supportEmail: tenantProfile.supportEmail,
      }),
    [formBody, sampleReviewForPreview, businessTitle, tenantProfile.supportPhone, tenantProfile.supportEmail]
  );

  const templateValidation = useMemo(() => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const trimmedName = formName.trim();
    const trimmedBody = formBody.trim();

    if (trimmedName.length > 0 && trimmedName.length < 2) {
      errors.push('Template name must be at least 2 characters.');
    } else if (trimmedName.length > 120) {
      errors.push('Template name cannot exceed 120 characters.');
    }

    if (
      trimmedName.length >= 2 &&
      templates.some(
        (t) => t.id !== editingTemplateId && t.name.trim().toLowerCase() === trimmedName.toLowerCase()
      )
    ) {
      warnings.push(`Another template is already named "${trimmedName}". Consider using a unique name.`);
    }

    if (trimmedBody.length > 0 && trimmedBody.length < 5) {
      errors.push('Reply template body must be at least 5 characters.');
    } else if (trimmedBody.length > GBP_REPLY_MAX_CHARS) {
      errors.push(
        `Reply template exceeds Google Business Profile's ${GBP_REPLY_MAX_CHARS.toLocaleString()}-character limit.`
      );
    }

    const openBraces = (trimmedBody.match(/\{\{/g) || []).length;
    const closeBraces = (trimmedBody.match(/\}\}/g) || []).length;
    if (openBraces !== closeBraces) {
      errors.push('Template body has unbalanced "{{ }}" merge variable braces.');
    } else {
      const unknownVars: string[] = [];
      const regex = /\{\{\s*([^}]+?)\s*\}\}/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(trimmedBody)) !== null) {
        const key = match[1].trim().toLowerCase();
        if (!SUPPORTED_TEMPLATE_VAR_SET.has(key) && !unknownVars.includes(key)) {
          unknownVars.push(key);
        }
      }
      if (unknownVars.length > 0) {
        warnings.push(
          `Unrecognized merge variable(s): ${unknownVars.map((v) => `{{${v}}}`).join(', ')}. Supported: reviewer_name, location_name, star_rating, business_name, support_phone, support_email.`
        );
      }
    }

    const canSubmit = trimmedName.length >= 2 && trimmedBody.length >= 5 && errors.length === 0;
    return { errors, warnings, canSubmit, bodyLength: trimmedBody.length };
  }, [formName, formBody, templates, editingTemplateId]);

  const loadTemplateIntoEditor = (tpl: GbpReplyTemplateDto) => {
    setEditingTemplateId(tpl.id);
    setFormName(tpl.name);
    setFormSentiment(getTemplateSentiment(tpl));
    setFormTone(tpl.tone || 'Professional & Warm');
    setFormLanguage(tpl.language || 'English');
    setFormBody(tpl.body);
  };

  const startNewTemplate = (sentiment: GbpSentimentTarget = 'positive') => {
    const meta = SENTIMENT_META[sentiment];
    setEditingTemplateId(null);
    setFormName('');
    setFormSentiment(sentiment);
    setFormTone(meta.defaultTone);
    setFormLanguage('English');
    setFormBody(meta.starterBody);
  };

  const insertVariableToken = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setFormBody((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`);
      return;
    }
    const start = el.selectionStart ?? formBody.length;
    const end = el.selectionEnd ?? formBody.length;
    const next = `${formBody.slice(0, start)}${token}${formBody.slice(end)}`;
    setFormBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + token.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const persistSentimentRulePatch = async (
    sentiment: GbpSentimentTarget,
    patch: Partial<GbpAutoReplyRuleDto>
  ) => {
    setSavingRules(true);
    try {
      const currentLane = sentimentLaneRules[sentiment];
      const nextLane: GbpAutoReplyRuleDto = {
        ...currentLane,
        ...patch,
        sentimentTarget: sentiment,
      };
      // If templateId changed, sync templateText & tone from the selected template
      if (patch.templateId) {
        const linked = templates.find((t) => t.id === patch.templateId);
        if (linked) {
          nextLane.templateText = linked.body;
          nextLane.tone = linked.tone;
        }
      }

      const otherRules = rules.filter(
        (r) => r.id !== nextLane.id && (r.starOnlyMatch || getRuleSentiment(r) !== sentiment)
      );
      const saved = await saveGbpAutoReplyRules([...otherRules, nextLane]);
      onDataUpdated({ rules: saved });
      onNotice({
        tone: 'ok',
        text: `Updated ${SENTIMENT_META[sentiment].label} Auto-Reply rule (${nextLane.enabled ? (nextLane.actionMode === 'auto_publish' ? 'Auto-Publish Active' : 'Draft Approval Active') : 'Paused'}).`,
      });
    } catch (err: any) {
      onNotice({ tone: 'err', text: err?.message || 'Unable to save auto-reply policy.' });
    } finally {
      setSavingRules(false);
    }
  };

  const handleSaveTemplate = async (alsoBindToSentimentRule = false) => {
    const trimmedName = formName.trim();
    const trimmedBody = formBody.trim();
    if (!trimmedName || !trimmedBody) {
      onNotice({
        tone: 'warn',
        text: 'Please provide both a template name and reply message body.',
      });
      return;
    }
    if (templateValidation.errors.length > 0) {
      onNotice({
        tone: 'err',
        text: templateValidation.errors[0],
      });
      return;
    }

    setSavingTemplate(true);
    try {
      const existing = editingTemplateId
        ? templates.find((t) => t.id === editingTemplateId)
        : undefined;
      const savedTpl = await saveGbpReplyTemplate({
        id: existing?.id,
        name: trimmedName,
        sentimentTarget: formSentiment,
        category: SENTIMENT_META[formSentiment].category,
        tone: formTone,
        language: formLanguage.trim() || 'English',
        body: trimmedBody,
        usageCount: existing?.usageCount || 0,
        createdAt: existing?.createdAt,
      });

      const nextTemplates = existing
        ? templates.map((t) => (t.id === savedTpl.id ? savedTpl : t))
        : [savedTpl, ...templates];

      onDataUpdated({ templates: nextTemplates });
      setEditingTemplateId(savedTpl.id);

      // Keep any rule already linked to this template synchronized, or bind if requested
      const currentLane = sentimentLaneRules[formSentiment];
      if (alsoBindToSentimentRule || currentLane.templateId === savedTpl.id) {
        const updatedLane: GbpAutoReplyRuleDto = {
          ...currentLane,
          enabled: alsoBindToSentimentRule ? true : currentLane.enabled,
          templateId: savedTpl.id,
          templateText: savedTpl.body,
          tone: savedTpl.tone,
          sentimentTarget: formSentiment,
        };
        const otherRules = rules.filter(
          (r) => r.id !== updatedLane.id && (r.starOnlyMatch || getRuleSentiment(r) !== formSentiment)
        );
        const savedRules = await saveGbpAutoReplyRules([...otherRules, updatedLane]);
        onDataUpdated({ templates: nextTemplates, rules: savedRules });
      }

      onNotice({
        tone: 'ok',
        text: alsoBindToSentimentRule
          ? `Saved "${savedTpl.name}" and activated it for ${SENTIMENT_META[formSentiment].label} auto-replies.`
          : `Saved sentiment reply template "${savedTpl.name}".`,
      });
    } catch (err: any) {
      onNotice({ tone: 'err', text: err?.message || 'Failed to save reply template.' });
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!pendingDeleteTemplate) return;
    const target = pendingDeleteTemplate;
    setPendingDeleteTemplate(null);
    try {
      await deleteGbpReplyTemplate(target.id);
      const remaining = templates.filter((t) => t.id !== target.id);
      onDataUpdated({ templates: remaining });
      if (editingTemplateId === target.id) {
        if (remaining[0]) {
          loadTemplateIntoEditor(remaining[0]);
        } else {
          startNewTemplate('positive');
        }
      }
      onNotice({ tone: 'ok', text: `Deleted reply template "${target.name}".` });
    } catch (err: any) {
      onNotice({ tone: 'err', text: err?.message || 'Failed to delete template.' });
    }
  };

  const handleOpenBatchPreview = async () => {
    setRunningPreview(true);
    try {
      const res = await runGbpAutoReplyBatch({
        dryRun: true,
        businessName: businessTitle,
        supportPhone: tenantProfile.supportPhone,
        supportEmail: tenantProfile.supportEmail,
      });
      if (res.matchedCount === 0) {
        onNotice({
          tone: 'warn',
          text: 'No unreplied reviews currently match your enabled sentiment auto-reply rules.',
        });
      } else {
        setPreviewMatches(res.matches);
      }
    } catch (err: any) {
      onNotice({ tone: 'err', text: err?.message || 'Unable to preview auto-reply matches.' });
    } finally {
      setRunningPreview(false);
    }
  };

  const handleExecuteBatchAutoReply = async () => {
    setExecutingBatch(true);
    try {
      const res = await runGbpAutoReplyBatch({
        dryRun: false,
        businessName: businessTitle,
        supportPhone: tenantProfile.supportPhone,
        supportEmail: tenantProfile.supportEmail,
      });
      setPreviewMatches(null);
      onDataUpdated({
        reviews: res.reviews,
        templates: res.templates,
        rules: res.rules,
        analytics: res.analytics,
      });
      const summaryParts = [
        res.autoPublishedCount > 0 ? `${res.autoPublishedCount} auto-published` : null,
        res.queuedDraftCount > 0 ? `${res.queuedDraftCount} queued for manager approval` : null,
        res.googleSyncedCount > 0 ? `${res.googleSyncedCount} synced live to Google API` : null,
      ].filter(Boolean);
      onNotice({
        tone: 'ok',
        text: `Auto-Reply completed: ${summaryParts.join(' · ') || 'No updates needed'}.`,
      });
      await onReloadOverview();
    } catch (err: any) {
      onNotice({ tone: 'err', text: err?.message || 'Auto-Reply execution failed.' });
    } finally {
      setExecutingBatch(false);
    }
  };

  return (
    <div data-testid="reputation-auto-reply-panel" className="space-y-5">
      {/* Sentiment Auto-Reply Policies (Positive / Neutral / Negative) */}
      <section className={`${PANEL_CLS} overflow-hidden`}>
        <div className="p-4 sm:p-5 border-b border-blue-100/80 dark:border-sky-300/15 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 max-w-2xl">
            <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white">
              Sentiment Auto-Reply Rules
            </h3>
            <p className="text-xs text-slate-600 dark:text-sky-100/75">
              Assign response templates to Positive, Neutral, and Negative Google Business reviews and choose whether to auto-publish or stage a draft for human review.
            </p>
          </div>

          <button
            type="button"
            disabled={runningPreview || savingRules}
            onClick={() => void handleOpenBatchPreview()}
            className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {runningPreview
              ? 'Scanning Reviews...'
              : `Preview & Run Auto-Reply (${totalActionableUnreplied})`}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-blue-100/80 dark:divide-sky-300/15">
          {(['positive', 'neutral', 'negative'] as GbpSentimentTarget[]).map((sentiment) => {
            const meta = SENTIMENT_META[sentiment];
            const rule = sentimentLaneRules[sentiment];
            const matchingTemplates = templates.filter(
              (t) => getTemplateSentiment(t) === sentiment
            );
            const unrepliedCount = unrepliedBySentiment[sentiment];

            return (
              <div key={sentiment} className="p-4 sm:p-5 space-y-3.5">
                {/* Lane Header & Active Switch */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold ${meta.colorClass}`}>
                        {meta.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-sky-300/30">
                        ·
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-sky-200/75">
                        {meta.starsLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-sky-200/70">
                      {unrepliedCount} unreplied · {rule.triggeredCount || 0} runs
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    disabled={savingRules}
                    onClick={() =>
                      void persistSentimentRulePatch(sentiment, { enabled: !rule.enabled })
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      rule.enabled
                        ? 'border-teal-400/50 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-200'
                        : 'border-slate-300 dark:border-sky-300/25 bg-slate-50 dark:bg-[#071636] text-slate-600 dark:text-sky-200/70'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    {rule.enabled ? 'Active' : 'Paused'}
                  </button>
                </div>

                {/* Delivery Mode & Delay */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-slate-600 dark:text-sky-200/75">
                      Action Mode
                    </span>
                    <select
                      aria-label={`${meta.label} auto-reply action mode`}
                      value={rule.actionMode}
                      disabled={savingRules}
                      onChange={(e) =>
                        void persistSentimentRulePatch(sentiment, {
                          actionMode:
                            e.target.value === 'auto_publish' ? 'auto_publish' : 'approval_queue',
                        })
                      }
                      className={`${INPUT_CLS} w-full`}
                    >
                      <option value="auto_publish">Auto-Publish</option>
                      <option value="approval_queue">Draft for Approval</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-slate-600 dark:text-sky-200/75">
                      Response Delay
                    </span>
                    <select
                      aria-label={`${meta.label} response delay`}
                      value={String(rule.delayMinutes ?? 15)}
                      disabled={savingRules}
                      onChange={(e) =>
                        void persistSentimentRulePatch(sentiment, {
                          delayMinutes: Number(e.target.value),
                        })
                      }
                      className={`${INPUT_CLS} w-full`}
                    >
                      <option value="0">Instant (0m)</option>
                      <option value="5">5 min delay</option>
                      <option value="15">15 min delay</option>
                      <option value="30">30 min delay</option>
                    </select>
                  </label>
                </div>

                {/* Linked Sentiment Template Selector */}
                <label className="block space-y-1">
                  <span className="block text-[11px] font-medium text-slate-600 dark:text-sky-200/75">
                    Assigned Template
                  </span>
                  <select
                    aria-label={`${meta.label} assigned reply template`}
                    value={rule.templateId || matchingTemplates[0]?.id || ''}
                    disabled={savingRules}
                    onChange={(e) =>
                      void persistSentimentRulePatch(sentiment, { templateId: e.target.value })
                    }
                    className={`${INPUT_CLS} w-full`}
                  >
                    {matchingTemplates.length === 0 ? (
                      <option value="">No {meta.label.toLowerCase()} template yet</option>
                    ) : (
                      matchingTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <p className="text-xs leading-relaxed text-slate-600 dark:text-sky-100/75 line-clamp-2">
                  {(matchingTemplates.find((t) => t.id === rule.templateId)?.body ||
                    rule.templateText ||
                    meta.starterBody)}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sentiment Reply Template Library + Composer */}
      <section className={`${PANEL_CLS} overflow-hidden`}>
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-blue-100/80 dark:divide-sky-300/15">
          {/* Left Column (5 cols): Saved Sentiment Templates */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="p-4 border-b border-blue-100/80 dark:border-sky-300/15 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                    Reply Templates ({templates.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-sky-200/70">
                    Select a template to edit or create a new sentiment response.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    startNewTemplate(
                      sentimentListFilter === 'all' ? 'positive' : sentimentListFilter
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-blue-50/70 dark:bg-[#071636] text-slate-900 dark:text-white text-xs font-semibold hover:border-[#FF6B1A] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#FF6B1A]" />
                  New Template
                </button>
              </div>

              <div className="inline-flex items-center p-0.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-blue-50/70 dark:bg-[#071636]/80">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'positive', label: 'Positive' },
                    { id: 'neutral', label: 'Neutral' },
                    { id: 'negative', label: 'Negative' },
                  ] as const
                ).map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setSentimentListFilter(seg.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      sentimentListFilter === seg.id
                        ? 'bg-white dark:bg-[#143373] text-slate-950 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-sky-100/75'
                    }`}
                  >
                    {seg.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTemplates.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-slate-500 dark:text-sky-200/70">
                  No templates defined for this sentiment yet.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    startNewTemplate(
                      sentimentListFilter === 'all' ? 'positive' : sentimentListFilter
                    )
                  }
                  className="text-xs font-semibold text-[#FF6B1A] dark:text-[#FF8542] hover:underline cursor-pointer"
                >
                  Create your first template
                </button>
              </div>
            ) : (
              <div className="divide-y divide-blue-100/80 dark:divide-sky-300/15 max-h-[540px] overflow-y-auto">
                {filteredTemplates.map((tpl) => {
                  const s = getTemplateSentiment(tpl);
                  const meta = SENTIMENT_META[s];
                  const isSelected = editingTemplateId === tpl.id;
                  const isAssignedDefault = sentimentLaneRules[s].templateId === tpl.id;

                  return (
                    <div
                      key={tpl.id}
                      className={`p-4 transition-colors ${
                        isSelected
                          ? 'bg-blue-50/75 dark:bg-[#102960]/70'
                          : 'hover:bg-blue-50/40 dark:hover:bg-[#0e2556]/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => loadTemplateIntoEditor(tpl)}
                          className="text-left space-y-1 flex-1 min-w-0 cursor-pointer"
                        >
                          <div className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white truncate">
                            {tpl.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-sky-200/70">
                            <span className={`font-semibold ${meta.colorClass}`}>
                              {meta.label}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{tpl.tone}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">Used {tpl.usageCount || 0}×</span>
                            {isAssignedDefault && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#FF6B1A] dark:text-[#FF8542] font-semibold">
                                  Active Rule Default
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-sky-100/80 line-clamp-2 pt-0.5">
                            {tpl.body}
                          </p>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="Edit template"
                            aria-label={`Edit ${tpl.name}`}
                            onClick={() => loadTemplateIntoEditor(tpl)}
                            className="p-1.5 rounded-md text-slate-500 dark:text-sky-200/75 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Duplicate template"
                            aria-label={`Duplicate ${tpl.name}`}
                            onClick={() => {
                              setEditingTemplateId(null);
                              setFormName(`${tpl.name} (Copy)`);
                              setFormSentiment(s);
                              setFormTone(tpl.tone);
                              setFormLanguage(tpl.language);
                              setFormBody(tpl.body);
                            }}
                            className="p-1.5 rounded-md text-slate-500 dark:text-sky-200/75 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete template"
                            aria-label={`Delete ${tpl.name}`}
                            onClick={() => setPendingDeleteTemplate(tpl)}
                            className="p-1.5 rounded-md text-slate-500 dark:text-sky-200/75 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column (7 cols): Sentiment Template Editor & Live Customer Preview */}
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {editingTemplateId ? 'Edit Sentiment Template' : 'Create Sentiment Template'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-sky-200/70">
                  Insert personalization variables so every Google review reply sounds natural and specific.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-sky-200/70">Starter:</span>
                {(['positive', 'neutral', 'negative'] as GbpSentimentTarget[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      const meta = SENTIMENT_META[s];
                      setFormSentiment(s);
                      setFormTone(meta.defaultTone);
                      setFormBody(meta.starterBody);
                      if (!formName.trim()) setFormName(meta.starterName);
                    }}
                    className="font-semibold text-[#FF6B1A] dark:text-[#FF8542] hover:underline cursor-pointer"
                  >
                    {SENTIMENT_META[s].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700 dark:text-sky-100/85">
                  Template Name
                </span>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Positive 5-Star Thank You or Negative Review Inquiry"
                  className={`${INPUT_CLS} w-full`}
                />
              </label>

              <label className="space-y-1">
                <span className="block text-xs font-medium text-slate-700 dark:text-sky-100/85">
                  Target Review Sentiment
                </span>
                <select
                  value={formSentiment}
                  onChange={(e) => setFormSentiment(e.target.value as GbpSentimentTarget)}
                  className={`${INPUT_CLS} w-full`}
                >
                  <option value="positive">Positive (4–5★ — Thank You &amp; Gratitude)</option>
                  <option value="neutral">Neutral (3★ — Feedback Inquiry)</option>
                  <option value="negative">Negative (1–2★ — Apology &amp; Recovery Inquiry)</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-slate-700 dark:text-sky-100/85">
                    Tone
                  </span>
                  <select
                    value={formTone}
                    onChange={(e) => setFormTone(e.target.value)}
                    className={`${INPUT_CLS} w-full`}
                  >
                    {TONE_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-xs font-medium text-slate-700 dark:text-sky-100/85">
                    Language
                  </span>
                  <input
                    type="text"
                    value={formLanguage}
                    onChange={(e) => setFormLanguage(e.target.value)}
                    placeholder="English"
                    className={`${INPUT_CLS} w-full`}
                  />
                </label>
              </div>
            </div>

            {/* Dynamic Variable Insertion Bar */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-sky-100/85">
                    Reply Template Body
                  </span>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      templateValidation.bodyLength > GBP_REPLY_MAX_CHARS
                        ? 'text-red-600 dark:text-red-400 font-semibold'
                        : 'text-slate-500 dark:text-sky-200/70'
                    }`}
                  >
                    {templateValidation.bodyLength.toLocaleString()} / {GBP_REPLY_MAX_CHARS.toLocaleString()} chars
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {TEMPLATE_VARIABLES.map((v) => (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => insertVariableToken(v.token)}
                      className="px-2 py-1 rounded-md border border-blue-200/80 dark:border-sky-300/20 bg-blue-50/70 dark:bg-[#071636] text-[11px] font-mono text-slate-700 dark:text-sky-100 hover:border-[#FF6B1A] whitespace-nowrap cursor-pointer"
                    >
                      + {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                ref={textareaRef}
                rows={4}
                maxLength={GBP_REPLY_MAX_CHARS + 200}
                value={formBody}
                onChange={(e) => setFormBody(e.target.value)}
                placeholder="Write your reusable Google Business review reply template..."
                className={`${INPUT_CLS} w-full resize-y leading-relaxed ${
                  templateValidation.errors.length > 0
                    ? 'border-red-400 dark:border-red-400/70 focus:ring-red-400/40'
                    : ''
                }`}
              />

              {templateValidation.errors.length > 0 && (
                <div
                  role="alert"
                  className="text-xs text-red-600 dark:text-red-400 space-y-0.5"
                >
                  {templateValidation.errors.map((errMsg) => (
                    <div key={errMsg}>{errMsg}</div>
                  ))}
                </div>
              )}

              {templateValidation.warnings.length > 0 && (
                <div className="text-xs text-amber-700 dark:text-amber-300 space-y-0.5">
                  {templateValidation.warnings.map((warnMsg) => (
                    <div key={warnMsg}>{warnMsg}</div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Rendered Preview Against a Real Matching Review */}
            <div className="pt-3 border-t border-blue-100/80 dark:border-sky-300/15 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Live Customer Preview
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-sky-200/70">
                  {sampleReviewForPreview.reviewerName} · {sampleReviewForPreview.starRating}★ ·{' '}
                  {sampleReviewForPreview.locationName}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-sky-100/90 bg-blue-50/50 dark:bg-[#071636]/75 p-3 rounded-lg border border-blue-100/80 dark:border-sky-300/15">
                {liveRenderedPreview || 'Type a template body above to preview the live customer message.'}
              </p>
            </div>

            {/* Editor Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={savingTemplate || !templateValidation.canSubmit}
                onClick={() => void handleSaveTemplate(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-blue-50/70 dark:bg-[#071636] text-slate-900 dark:text-white text-xs font-semibold hover:border-[#FF6B1A] whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-300" />
                Save &amp; Set as {SENTIMENT_META[formSentiment].label} Default
              </button>

              <button
                type="button"
                disabled={savingTemplate || !templateValidation.canSubmit}
                onClick={() => void handleSaveTemplate(false)}
                className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingTemplate
                  ? 'Saving...'
                  : editingTemplateId
                    ? 'Update Template'
                    : 'Save Template'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Auto-Reply Execution Preview & Confirmation Modal */}
      {previewMatches && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gbp-autoreply-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-2xl rounded-xl border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] p-5 space-y-4 shadow-2xl text-slate-900 dark:text-sky-50 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h4
                  id="gbp-autoreply-preview-title"
                  className="text-base font-bold text-slate-950 dark:text-white"
                >
                  Confirm Auto-Reply Batch ({previewMatches.length}{' '}
                  {previewMatches.length === 1 ? 'Review' : 'Reviews'})
                </h4>
                <p className="text-xs text-slate-600 dark:text-sky-100/75">
                  Review each matched response below before executing.{' '}
                  {hasGoogleToken
                    ? 'Auto-Publish items linked to live Google reviews will post directly via the Google Business Profile API.'
                    : 'Auto-Publish items will be recorded in your Reputation ledger; Draft items will await manual approval.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMatches(null)}
                aria-label="Close preview"
                className="p-1 text-slate-500 hover:text-slate-900 dark:text-sky-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto divide-y divide-blue-100/80 dark:divide-sky-300/15 border border-blue-100 dark:border-sky-300/20 rounded-lg">
              {previewMatches.map((m) => (
                <div key={m.reviewId} className="p-3.5 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-slate-950 dark:text-white">
                      <span>{m.reviewerName}</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono tabular-nums">
                        {m.starRating}
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      </span>
                      <span className={SENTIMENT_META[m.sentimentTarget].colorClass}>
                        {SENTIMENT_META[m.sentimentTarget].label}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        m.actionMode === 'auto_publish'
                          ? 'text-teal-600 dark:text-teal-300'
                          : 'text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {m.actionMode === 'auto_publish'
                        ? 'Will Auto-Publish'
                        : 'Will Queue Approval Draft'}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-sky-200/70">
                    Template: {m.templateName} · {m.locationName}
                  </div>
                  <p className="text-slate-700 dark:text-sky-100/90 leading-relaxed bg-blue-50/50 dark:bg-[#071636]/75 p-2.5 rounded-md">
                    {m.renderedReply}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPreviewMatches(null)}
                className="px-3.5 py-2 rounded-lg border border-blue-200 dark:border-sky-300/25 text-xs font-semibold text-slate-700 dark:text-sky-100 hover:bg-slate-50 dark:hover:bg-[#12316f] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executingBatch}
                onClick={() => void handleExecuteBatchAutoReply()}
                className="sz-btn-corenge px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {executingBatch ? 'Running Auto-Reply...' : 'Confirm & Execute Auto-Reply'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Template Modal */}
      {pendingDeleteTemplate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gbp-delete-tpl-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#0b204d] p-5 space-y-4 shadow-2xl text-slate-900 dark:text-sky-50">
            <div className="space-y-1">
              <h4 id="gbp-delete-tpl-title" className="text-base font-bold text-slate-950 dark:text-white">
                Delete template "{pendingDeleteTemplate.name}"?
              </h4>
              <p className="text-xs text-slate-600 dark:text-sky-100/75">
                This permanently removes the template from your Reputation Management library. Already published replies are unaffected.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteTemplate(null)}
                className="px-3.5 py-2 rounded-lg border border-blue-200 dark:border-sky-300/25 text-xs font-semibold text-slate-700 dark:text-sky-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteTemplate()}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
