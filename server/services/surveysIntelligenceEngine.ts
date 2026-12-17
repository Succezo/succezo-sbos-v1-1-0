import crypto from 'crypto';

// ============================================================================
// Surveys (#22) — Builder, Branching, Anti-Bot, NPS/CSAT/CES, Sentiment & Closed-Loop Engine
// ============================================================================

export type SurveyQuestionType =
  | 'nps_0_10'
  | 'csat_1_5'
  | 'ces_1_7'
  | 'rating_stars'
  | 'single_choice'
  | 'multi_choice'
  | 'open_text'
  | 'matrix'
  | 'yes_no';

export interface SurveyBranchRule {
  id: string;
  operator: 'lte' | 'gte' | 'eq' | 'neq' | 'contains';
  value: string | number;
  jumpToQuestionId: string | 'END_SURVEY';
}

export interface SurveyQuestion {
  id: string;
  version: number;
  type: SurveyQuestionType;
  prompt: string;
  localizedPrompts?: Record<string, string>;
  required: boolean;
  options?: string[];
  minValue?: number;
  maxValue?: number;
  minLength?: number;
  maxLength?: number;
  branchRules?: SurveyBranchRule[];
  metricRole?: 'nps' | 'csat' | 'ces' | 'comment' | 'none';
}

export interface SurveyQuestionBankItem {
  id: string;
  tenantId: string;
  kind: 'question_bank';
  category: 'customer' | 'employee' | 'event' | 'product' | 'education' | 'service';
  question: SurveyQuestion;
  usageCount: number;
  [key: string]: unknown;
}

export interface SurveyDefinition {
  id: string;
  tenantId: string;
  kind: 'survey_def';
  title: string;
  description: string;
  category: 'customer' | 'employee' | 'event' | 'product' | 'education' | 'service';
  status: 'draft' | 'active' | 'paused' | 'closed';
  anonymous: boolean;
  privacyMasking: boolean;
  randomizeQuestions: boolean;
  supportedLocales: string[];
  questions: SurveyQuestion[];
  questionVersionHistory: Array<{
    questionId: string;
    version: number;
    prompt: string;
    changedAt: string;
  }>;
  expiresAt?: string;
  responseCap?: number;
  minExpectedCompletionSec: number;
  samplingMethodology: {
    targetPopulation: string;
    samplingFrame: string;
    marginOfErrorPercent: number;
    weightingGroups: Record<string, number>;
  };
  reminderSchedule: {
    enabled: boolean;
    cadenceDays: number;
    maxReminders: number;
    channel: 'email' | 'sms' | 'in_app';
    lastDispatchedAt?: string;
    totalSent: number;
  };
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface SurveyInvitationLink {
  id: string;
  tenantId: string;
  kind: 'invitation_link';
  surveyId: string;
  token: string;
  channel: 'email' | 'sms' | 'web_link' | 'qr_code' | 'in_app';
  recipientEmail?: string;
  recipientSegment?: string;
  status: 'sent' | 'opened' | 'completed' | 'expired';
  remindersSent: number;
  createdAt: string;
  [key: string]: unknown;
}

export interface SurveyResponseRecord {
  id: string;
  tenantId: string;
  kind: 'survey_response';
  surveyId: string;
  locale: string;
  anonymous: boolean;
  respondentEmail?: string;
  respondentName?: string;
  respondentSegment: string;
  respondentFingerprint: string;
  answers: Record<string, string | number | string[]>;
  questionVersionsUsed: Record<string, number>;
  npsScore?: number;
  csatScore?: number;
  cesScore?: number;
  verbatimComment?: string;
  maskedComment?: string;
  completionSeconds: number;
  qualityFlags: Array<'speeder' | 'straightliner' | 'duplicate_suspect' | 'clean'>;
  sentiment: {
    label: 'positive' | 'neutral' | 'negative';
    polarity: number;
    confidencePercent: number;
    themes: string[];
    humanValidated: boolean;
    validatedBy?: string;
    validatedAt?: string;
    overrideNote?: string;
  };
  submittedAt: string;
  [key: string]: unknown;
}

export interface SurveyFollowUpCase {
  id: string;
  tenantId: string;
  kind: 'followup_case';
  surveyId: string;
  responseId: string;
  title: string;
  severity: 'critical' | 'high' | 'medium';
  targetDomain: 'crm_case' | 'hr_task' | 'product_issue' | 'service_recovery';
  status: 'open' | 'in_progress' | 'resolved' | 'verified';
  owner: string;
  sourceExcerpt: string;
  busEventId?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

// ============================================================================
// Privacy Masking & Deterministic Sentiment/Theme Analyzer
// ============================================================================

export function maskPiiInText(raw: string): string {
  return String(raw || '')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[MASKED_EMAIL]')
    .replace(/(\+?\d[\d\s\-()]{7,}\d)/g, '[MASKED_PHONE]');
}

export function maskEmailAddress(email?: string): string | undefined {
  if (!email) return undefined;
  const parts = email.split('@');
  if (parts.length !== 2) return '[MASKED]';
  const local = parts[0];
  return `${local.slice(0, 2)}***@${parts[1]}`;
}

const POSITIVE_TERMS = [
  'excellent', 'great', 'fast', 'helpful', 'smooth', 'love', 'reliable', 'intuitive',
  'responsive', 'clear', 'easy', 'outstanding', 'seamless', 'resolved', 'thank',
];
const NEGATIVE_TERMS = [
  'slow', 'broken', 'delay', 'bug', 'frustrating', 'expensive', 'confusing', 'poor',
  'failed', 'unresponsive', 'terrible', 'cancel', 'issue', 'wait', 'rude', 'crash', 'missing',
];

const THEME_KEYWORDS: Record<string, string[]> = {
  Support: ['support', 'agent', 'ticket', 'help', 'responsive', 'wait', 'resolved', 'rude'],
  Onboarding: ['onboarding', 'setup', 'getting started', 'training', 'migration', 'smooth'],
  Pricing: ['price', 'pricing', 'expensive', 'cost', 'billing', 'invoice', 'value'],
  Performance: ['slow', 'fast', 'latency', 'crash', 'bug', 'broken', 'reliable', 'speed'],
  UX: ['intuitive', 'confusing', 'easy', 'design', 'interface', 'navigation', 'mobile'],
};

export function analyzeCommentSentimentAndThemes(
  comment: string,
  npsScore?: number,
  csatScore?: number
): {
  label: 'positive' | 'neutral' | 'negative';
  polarity: number;
  confidencePercent: number;
  themes: string[];
} {
  const lower = String(comment || '').toLowerCase();
  let posHits = 0;
  let negHits = 0;

  for (const w of POSITIVE_TERMS) {
    if (lower.includes(w)) posHits += 1;
  }
  for (const w of NEGATIVE_TERMS) {
    if (lower.includes(w)) negHits += 1;
  }

  const themes: string[] = [];
  for (const [theme, kws] of Object.entries(THEME_KEYWORDS)) {
    if (kws.some((kw) => lower.includes(kw))) themes.push(theme);
  }
  if (themes.length === 0 && lower.trim().length > 0) themes.push('General Experience');

  let scoreSignal = posHits - negHits;
  if (npsScore !== undefined) {
    if (npsScore >= 9) scoreSignal += 1.5;
    else if (npsScore <= 6) scoreSignal -= 1.5;
  }
  if (csatScore !== undefined) {
    if (csatScore >= 4) scoreSignal += 1;
    else if (csatScore <= 2) scoreSignal -= 1;
  }

  const label: 'positive' | 'neutral' | 'negative' =
    scoreSignal >= 0.75 ? 'positive' : scoreSignal <= -0.75 ? 'negative' : 'neutral';

  const polarity = Math.max(-1, Math.min(1, Math.round((scoreSignal / 4) * 100) / 100));
  const totalSignals = posHits + negHits + (npsScore !== undefined ? 1 : 0) + (csatScore !== undefined ? 1 : 0);
  const ambiguityPenalty = posHits > 0 && negHits > 0 ? 14 : 0;
  const confidencePercent = Math.max(
    45,
    Math.min(98, 62 + totalSignals * 8 - ambiguityPenalty)
  );

  return { label, polarity, confidencePercent, themes };
}

// ============================================================================
// Branching & Skip Logic + Deterministic Randomization + Validation
// ============================================================================

export function evaluateSurveyBranching(
  questions: SurveyQuestion[],
  answers: Record<string, string | number | string[]>
): {
  orderedQuestionIds: string[];
  skippedQuestionIds: string[];
  trace: Array<{ fromQuestionId: string; jumpedTo: string; reason: string }>;
} {
  const ordered: string[] = [];
  const skipped: string[] = [];
  const trace: Array<{ fromQuestionId: string; jumpedTo: string; reason: string }> = [];

  let i = 0;
  while (i < questions.length) {
    const q = questions[i];
    ordered.push(q.id);
    const ans = answers[q.id];
    let jumped = false;

    if (ans !== undefined && Array.isArray(q.branchRules)) {
      for (const rule of q.branchRules) {
        let match = false;
        if (rule.operator === 'lte') match = Number(ans) <= Number(rule.value);
        else if (rule.operator === 'gte') match = Number(ans) >= Number(rule.value);
        else if (rule.operator === 'eq') match = String(ans) === String(rule.value);
        else if (rule.operator === 'neq') match = String(ans) !== String(rule.value);
        else if (rule.operator === 'contains') {
          match = String(ans).toLowerCase().includes(String(rule.value).toLowerCase());
        }

        if (match) {
          trace.push({
            fromQuestionId: q.id,
            jumpedTo: rule.jumpToQuestionId,
            reason: `${q.id} (${ans}) ${rule.operator} ${rule.value}`,
          });
          if (rule.jumpToQuestionId === 'END_SURVEY') {
            for (let k = i + 1; k < questions.length; k++) skipped.push(questions[k].id);
            return { orderedQuestionIds: ordered, skippedQuestionIds: skipped, trace };
          }
          const targetIdx = questions.findIndex((x) => x.id === rule.jumpToQuestionId);
          if (targetIdx > i) {
            for (let k = i + 1; k < targetIdx; k++) skipped.push(questions[k].id);
            i = targetIdx;
            jumped = true;
            break;
          }
        }
      }
    }
    if (!jumped) i += 1;
  }

  return { orderedQuestionIds: ordered, skippedQuestionIds: skipped, trace };
}

export function randomizeSurveyQuestions(questions: SurveyQuestion[], seed: string): SurveyQuestion[] {
  const copy = [...questions];
  let hash = crypto.createHash('sha256').update(seed).digest();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = hash[i % hash.length] % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
    hash = crypto.createHash('sha256').update(hash).digest();
  }
  return copy;
}

export function validateSurveyAnswers(
  survey: SurveyDefinition,
  answers: Record<string, string | number | string[]>
): Array<{ questionId: string; message: string }> {
  const errors: Array<{ questionId: string; message: string }> = [];
  const branch = evaluateSurveyBranching(survey.questions, answers);
  const skipped = new Set(branch.skippedQuestionIds);

  for (const q of survey.questions) {
    if (skipped.has(q.id)) continue;
    const val = answers[q.id];
    const empty =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim() === '') ||
      (Array.isArray(val) && val.length === 0);

    if (q.required && empty) {
      errors.push({ questionId: q.id, message: `Question "${q.prompt}" is required.` });
      continue;
    }
    if (!empty) {
      if (q.type === 'nps_0_10' && (Number(val) < 0 || Number(val) > 10 || Number.isNaN(Number(val)))) {
        errors.push({ questionId: q.id, message: 'NPS score must be between 0 and 10.' });
      }
      if (q.type === 'csat_1_5' && (Number(val) < 1 || Number(val) > 5 || Number.isNaN(Number(val)))) {
        errors.push({ questionId: q.id, message: 'CSAT score must be between 1 and 5.' });
      }
      if (q.type === 'ces_1_7' && (Number(val) < 1 || Number(val) > 7 || Number.isNaN(Number(val)))) {
        errors.push({ questionId: q.id, message: 'CES score must be between 1 and 7.' });
      }
      if (typeof val === 'string' && q.minLength && val.trim().length < q.minLength) {
        errors.push({ questionId: q.id, message: `Response must be at least ${q.minLength} characters.` });
      }
    }
  }
  return errors;
}

export function detectCompletionQualityFlags(params: {
  survey: SurveyDefinition;
  answers: Record<string, string | number | string[]>;
  completionSeconds: number;
  duplicateDetected: boolean;
}): Array<'speeder' | 'straightliner' | 'duplicate_suspect' | 'clean'> {
  const flags: Array<'speeder' | 'straightliner' | 'duplicate_suspect' | 'clean'> = [];
  if (params.completionSeconds < (params.survey.minExpectedCompletionSec || 12)) {
    flags.push('speeder');
  }
  const numericAnswers = Object.values(params.answers).filter((v) => typeof v === 'number') as number[];
  if (numericAnswers.length >= 3 && new Set(numericAnswers).size === 1) {
    flags.push('straightliner');
  }
  if (params.duplicateDetected) {
    flags.push('duplicate_suspect');
  }
  if (flags.length === 0) flags.push('clean');
  return flags;
}

// ============================================================================
// NPS, CSAT, CES, Weighted Metrics, Version Comparison, Longitudinal Trends & Traceable Themes
// ============================================================================

export function computeSurveyAnalytics(params: {
  survey: SurveyDefinition;
  responses: SurveyResponseRecord[];
}) {
  const { survey, responses } = params;
  const npsResponses = responses.filter((r) => typeof r.npsScore === 'number');
  const csatResponses = responses.filter((r) => typeof r.csatScore === 'number');
  const cesResponses = responses.filter((r) => typeof r.cesScore === 'number');

  // Unweighted NPS
  const promoters = npsResponses.filter((r) => (r.npsScore ?? 0) >= 9).length;
  const passives = npsResponses.filter((r) => (r.npsScore ?? 0) >= 7 && (r.npsScore ?? 0) <= 8).length;
  const detractors = npsResponses.filter((r) => (r.npsScore ?? 0) <= 6).length;
  const nps =
    npsResponses.length > 0
      ? Math.round(((promoters - detractors) / npsResponses.length) * 100)
      : 0;

  // Weighted NPS using samplingMethodology.weightingGroups
  const weights = survey.samplingMethodology?.weightingGroups || {};
  let weightedNum = 0;
  let weightedDen = 0;
  for (const r of npsResponses) {
    const w = weights[r.respondentSegment] ?? 1.0;
    const score = (r.npsScore ?? 0) >= 9 ? 100 : (r.npsScore ?? 0) <= 6 ? -100 : 0;
    weightedNum += score * w;
    weightedDen += w;
  }
  const weightedNps = weightedDen > 0 ? Math.round(weightedNum / weightedDen) : nps;

  // CSAT (% 4-5) & CES (avg 1-7)
  const csatSatisfied = csatResponses.filter((r) => (r.csatScore ?? 0) >= 4).length;
  const csatPercent =
    csatResponses.length > 0 ? Math.round((csatSatisfied / csatResponses.length) * 1000) / 10 : 0;
  const cesAverage =
    cesResponses.length > 0
      ? Math.round((cesResponses.reduce((s, r) => s + (r.cesScore ?? 0), 0) / cesResponses.length) * 100) / 100
      : 0;

  // Longitudinal trends grouped by YYYY-MM
  const monthBuckets = new Map<string, SurveyResponseRecord[]>();
  for (const r of responses) {
    const period = (r.submittedAt || new Date().toISOString()).slice(0, 7);
    const list = monthBuckets.get(period) || [];
    list.push(r);
    monthBuckets.set(period, list);
  }
  const longitudinalTrends = Array.from(monthBuckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, list]) => {
      const npsL = list.filter((x) => typeof x.npsScore === 'number');
      const p = npsL.filter((x) => (x.npsScore ?? 0) >= 9).length;
      const d = npsL.filter((x) => (x.npsScore ?? 0) <= 6).length;
      const csatL = list.filter((x) => typeof x.csatScore === 'number');
      const csatSat = csatL.filter((x) => (x.csatScore ?? 0) >= 4).length;
      return {
        period,
        responses: list.length,
        nps: npsL.length > 0 ? Math.round(((p - d) / npsL.length) * 100) : 0,
        csatPercent: csatL.length > 0 ? Math.round((csatSat / csatL.length) * 1000) / 10 : 0,
      };
    });

  // Question Version Comparison
  const questionVersionComparison = survey.questions.map((q) => {
    const byVer = new Map<number, number[]>();
    for (const r of responses) {
      const v = r.questionVersionsUsed?.[q.id] || 1;
      const ans = r.answers[q.id];
      if (typeof ans === 'number') {
        const arr = byVer.get(v) || [];
        arr.push(ans);
        byVer.set(v, arr);
      }
    }
    const versions = Array.from(byVer.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([version, vals]) => ({
        version,
        count: vals.length,
        average: Math.round((vals.reduce((s, n) => s + n, 0) / vals.length) * 100) / 100,
      }));
    return {
      questionId: q.id,
      prompt: q.prompt,
      currentVersion: q.version,
      versions,
      deltaLatestVsPrev:
        versions.length >= 2
          ? Math.round((versions[versions.length - 1].average - versions[versions.length - 2].average) * 100) / 100
          : 0,
    };
  });

  // Theme Aggregation with Source-Comment Traceability
  const themeMap = new Map<
    string,
    {
      theme: string;
      count: number;
      positive: number;
      neutral: number;
      negative: number;
      avgConfidence: number;
      sourceComments: Array<{ responseId: string; excerpt: string; sentiment: string; humanValidated: boolean }>;
    }
  >();

  for (const r of responses) {
    const excerpt = survey.privacyMasking ? r.maskedComment || '' : r.verbatimComment || '';
    for (const theme of r.sentiment?.themes || []) {
      const cur = themeMap.get(theme) || {
        theme,
        count: 0,
        positive: 0,
        neutral: 0,
        negative: 0,
        avgConfidence: 0,
        sourceComments: [],
      };
      cur.count += 1;
      cur[r.sentiment.label] += 1;
      cur.avgConfidence += r.sentiment.confidencePercent || 70;
      if (excerpt) {
        cur.sourceComments.push({
          responseId: r.id,
          excerpt,
          sentiment: r.sentiment.label,
          humanValidated: r.sentiment.humanValidated,
        });
      }
      themeMap.set(theme, cur);
    }
  }

  const themes = Array.from(themeMap.values())
    .map((t) => ({
      ...t,
      avgConfidence: t.count > 0 ? Math.round(t.avgConfidence / t.count) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const qualitySummary = {
    clean: responses.filter((r) => r.qualityFlags.includes('clean')).length,
    speeders: responses.filter((r) => r.qualityFlags.includes('speeder')).length,
    straightliners: responses.filter((r) => r.qualityFlags.includes('straightliner')).length,
    duplicates: responses.filter((r) => r.qualityFlags.includes('duplicate_suspect')).length,
  };

  return {
    totalResponses: responses.length,
    nps,
    weightedNps,
    promoters,
    passives,
    detractors,
    csatPercent,
    cesAverage,
    avgCompletionSeconds:
      responses.length > 0
        ? Math.round(responses.reduce((s, r) => s + (r.completionSeconds || 0), 0) / responses.length)
        : 0,
    humanValidatedCount: responses.filter((r) => r.sentiment?.humanValidated).length,
    longitudinalTrends,
    questionVersionComparison,
    themes,
    qualitySummary,
  };
}

export function exportSurveyResponsesCsv(
  survey: SurveyDefinition,
  responses: SurveyResponseRecord[]
): string {
  const escape = (v: unknown): string => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'responseId',
    'submittedAt',
    'locale',
    'segment',
    'respondent',
    'npsScore',
    'csatScore',
    'cesScore',
    'sentiment',
    'confidencePercent',
    'humanValidated',
    'themes',
    'qualityFlags',
    'comment',
  ];
  const rows = responses.map((r) => {
    const respondent =
      survey.anonymous || r.anonymous
        ? 'ANONYMOUS'
        : survey.privacyMasking
        ? maskEmailAddress(r.respondentEmail) || 'MASKED'
        : r.respondentEmail || r.respondentName || 'Identified';
    const comment = survey.privacyMasking ? r.maskedComment || '' : r.verbatimComment || '';
    return [
      r.id,
      r.submittedAt,
      r.locale,
      r.respondentSegment,
      respondent,
      r.npsScore ?? '',
      r.csatScore ?? '',
      r.cesScore ?? '',
      r.sentiment?.label || '',
      r.sentiment?.confidencePercent ?? '',
      r.sentiment?.humanValidated ? 'yes' : 'no',
      (r.sentiment?.themes || []).join(';'),
      (r.qualityFlags || []).join(';'),
      comment,
    ]
      .map(escape)
      .join(',');
  });
  return [header.join(','), ...rows].join('\n');
}
