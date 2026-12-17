import crypto from 'crypto';
import { Router } from 'express';
import { persistence } from '../persistence';
import { requireModuleEntitlement } from './moduleEntitlementService';
import { crossModuleEventBus } from './crossModuleEventBus';
import {
  analyzeCommentSentimentAndThemes,
  computeSurveyAnalytics,
  detectCompletionQualityFlags,
  evaluateSurveyBranching,
  exportSurveyResponsesCsv,
  maskEmailAddress,
  maskPiiInText,
  randomizeSurveyQuestions,
  SurveyDefinition,
  SurveyFollowUpCase,
  SurveyInvitationLink,
  SurveyQuestion,
  SurveyQuestionBankItem,
  SurveyResponseRecord,
  validateSurveyAnswers,
} from './surveysIntelligenceEngine';

// ============================================================================
// Surveys (#22) — Isolated Microservice Router (`/api/services/surveys/*`)
// Single-owner bucket: `surveysData` (owned by `blueprint-services` manifest)
// ============================================================================

const surveyRateBuckets = new Map<string, number[]>();

function checkSurveyRateLimit(key: string, maxPerMin = 15): boolean {
  const now = Date.now();
  const cutoff = now - 60_000;
  const list = (surveyRateBuckets.get(key) || []).filter((t) => t >= cutoff);
  if (list.length >= maxPerMin) {
    surveyRateBuckets.set(key, list);
    return false;
  }
  list.push(now);
  surveyRateBuckets.set(key, list);
  return true;
}

function listSurveyKind<T extends { id: string; tenantId: string; kind: string }>(
  tenantId: string,
  kind: string
): T[] {
  return persistence
    .listByTenant<T>('surveysData', tenantId)
    .filter((r) => r.kind === kind);
}

function getSurveyRecord<T extends { id: string; tenantId: string }>(
  tenantId: string,
  id: string
): T | null {
  const rec = persistence.getInTenant<T>('surveysData', tenantId, id);
  if (!rec || rec.tenantId !== tenantId) return null;
  return rec;
}

function ensureSeededSurveysData(tenantId: string): void {
  if (listSurveyKind<SurveyDefinition>(tenantId, 'survey_def').length > 0) return;

  const nowIso = new Date().toISOString();
  const prevMonthIso = new Date(Date.now() - 35 * 24 * 3600 * 1000).toISOString();
  const futureExpiry = new Date(Date.now() + 45 * 24 * 3600 * 1000).toISOString();

  // 1. Question Bank
  const bankItems: SurveyQuestionBankItem[] = [
    {
      id: `sqb-${tenantId}-nps`,
      tenantId,
      kind: 'question_bank',
      category: 'customer',
      usageCount: 4,
      question: {
        id: 'q-nps',
        version: 2,
        type: 'nps_0_10',
        prompt: 'How likely are you to recommend our platform to a colleague?',
        localizedPrompts: {
          en: 'How likely are you to recommend our platform to a colleague?',
          es: '¿Qué probabilidad hay de que recomiendes nuestra plataforma?',
          hi: 'आप हमारे प्लेटफ़ॉर्म की सिफ़ारिश करने की कितनी संभावना रखते हैं?',
        },
        required: true,
        minValue: 0,
        maxValue: 10,
        metricRole: 'nps',
        branchRules: [
          { id: 'br-detractor', operator: 'lte', value: 6, jumpToQuestionId: 'q-detractor-reason' },
        ],
      },
    },
    {
      id: `sqb-${tenantId}-csat`,
      tenantId,
      kind: 'question_bank',
      category: 'service',
      usageCount: 3,
      question: {
        id: 'q-csat',
        version: 1,
        type: 'csat_1_5',
        prompt: 'How satisfied were you with your recent onboarding and support experience?',
        localizedPrompts: {
          en: 'How satisfied were you with your recent onboarding and support experience?',
          es: '¿Qué tan satisfecho estás con tu experiencia reciente de soporte?',
        },
        required: true,
        minValue: 1,
        maxValue: 5,
        metricRole: 'csat',
      },
    },
    {
      id: `sqb-${tenantId}-ces`,
      tenantId,
      kind: 'question_bank',
      category: 'product',
      usageCount: 2,
      question: {
        id: 'q-ces',
        version: 1,
        type: 'ces_1_7',
        prompt: 'How easy was it to complete your workflow today? (1 = Very Difficult, 7 = Very Easy)',
        required: false,
        minValue: 1,
        maxValue: 7,
        metricRole: 'ces',
      },
    },
    {
      id: `sqb-${tenantId}-emp`,
      tenantId,
      kind: 'question_bank',
      category: 'employee',
      usageCount: 1,
      question: {
        id: 'q-emp-pulse',
        version: 1,
        type: 'rating_stars',
        prompt: 'How supported do you feel by your team leadership this quarter?',
        required: true,
        minValue: 1,
        maxValue: 5,
        metricRole: 'none',
      },
    },
  ];
  for (const b of bankItems) persistence.upsertInTenant('surveysData', b);

  // 2. Seed Primary Customer Experience Survey + Anonymous Employee Pulse Survey
  const cxSurvey: SurveyDefinition = {
    id: `srv-${tenantId}-cx-q4`,
    tenantId,
    kind: 'survey_def',
    title: 'Q4 Customer Experience & Loyalty Pulse (NPS + CSAT + CES)',
    description: 'Post-onboarding and quarterly customer sentiment tracker with automated detractor recovery.',
    category: 'customer',
    status: 'active',
    anonymous: false,
    privacyMasking: true,
    randomizeQuestions: false,
    supportedLocales: ['en', 'es', 'hi'],
    questions: [
      bankItems[0].question,
      bankItems[1].question,
      bankItems[2].question,
      {
        id: 'q-detractor-reason',
        version: 1,
        type: 'open_text',
        prompt: 'What could we improve to earn a higher score next time?',
        localizedPrompts: {
          en: 'What could we improve to earn a higher score next time?',
          es: '¿Qué podemos mejorar la próxima vez?',
        },
        required: false,
        minLength: 5,
        metricRole: 'comment',
      },
    ],
    questionVersionHistory: [
      { questionId: 'q-nps', version: 1, prompt: 'Would you recommend us to friends?', changedAt: prevMonthIso },
      { questionId: 'q-nps', version: 2, prompt: 'How likely are you to recommend our platform to a colleague?', changedAt: nowIso },
    ],
    expiresAt: futureExpiry,
    responseCap: 500,
    minExpectedCompletionSec: 12,
    samplingMethodology: {
      targetPopulation: 'Active paying customer accounts (>30 days tenure)',
      samplingFrame: 'Stratified random sample across Enterprise (1.5x weight) and SMB (1.0x weight)',
      marginOfErrorPercent: 3.2,
      weightingGroups: { enterprise: 1.5, mid_market: 1.2, smb: 1.0 },
    },
    reminderSchedule: {
      enabled: true,
      cadenceDays: 5,
      maxReminders: 2,
      channel: 'email',
      lastDispatchedAt: nowIso,
      totalSent: 42,
    },
    createdAt: prevMonthIso,
    updatedAt: nowIso,
  };

  const empSurvey: SurveyDefinition = {
    id: `srv-${tenantId}-emp-anon`,
    tenantId,
    kind: 'survey_def',
    title: 'Anonymous Quarterly Employee Engagement Survey',
    description: 'Zero-PII anonymous staff feedback survey linked to HR improvement tasks.',
    category: 'employee',
    status: 'active',
    anonymous: true,
    privacyMasking: true,
    randomizeQuestions: true,
    supportedLocales: ['en', 'hi'],
    questions: [
      bankItems[3].question,
      {
        id: 'q-emp-comment',
        version: 1,
        type: 'open_text',
        prompt: 'Share any candid feedback on tooling, workload, or culture.',
        required: false,
        metricRole: 'comment',
      },
    ],
    questionVersionHistory: [],
    expiresAt: futureExpiry,
    responseCap: 300,
    minExpectedCompletionSec: 10,
    samplingMethodology: {
      targetPopulation: 'All full-time & contract employees',
      samplingFrame: 'Census survey (100% population)',
      marginOfErrorPercent: 2.0,
      weightingGroups: { engineering: 1.0, operations: 1.0, sales: 1.0 },
    },
    reminderSchedule: {
      enabled: true,
      cadenceDays: 7,
      maxReminders: 2,
      channel: 'in_app',
      totalSent: 18,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  persistence.upsertInTenant('surveysData', cxSurvey);
  persistence.upsertInTenant('surveysData', empSurvey);

  // 3. Invitation Links
  const inv1: SurveyInvitationLink = {
    id: `sinv-${tenantId}-1`,
    tenantId,
    kind: 'invitation_link',
    surveyId: cxSurvey.id,
    token: `inv_${crypto.randomBytes(6).toString('hex')}`,
    channel: 'email',
    recipientEmail: 'ops-director@northstar.example',
    recipientSegment: 'enterprise',
    status: 'completed',
    remindersSent: 0,
    createdAt: nowIso,
  };
  const inv2: SurveyInvitationLink = {
    id: `sinv-${tenantId}-2`,
    tenantId,
    kind: 'invitation_link',
    surveyId: empSurvey.id,
    token: `inv_${crypto.randomBytes(6).toString('hex')}`,
    channel: 'qr_code',
    recipientSegment: 'engineering',
    status: 'sent',
    remindersSent: 1,
    createdAt: nowIso,
  };
  persistence.upsertInTenant('surveysData', inv1);
  persistence.upsertInTenant('surveysData', inv2);

  // 4. Seed Longitudinal & Versioned Responses
  const seedComments = [
    {
      id: `sres-${tenantId}-1`,
      email: 'ananya.rao@enterprise-co.com',
      name: 'Ananya Rao',
      seg: 'enterprise',
      nps: 10,
      csat: 5,
      ces: 7,
      comment: 'Onboarding was smooth and support resolved our integration questions fast!',
      sec: 64,
      qVer: 1,
      ts: prevMonthIso,
      validated: true,
    },
    {
      id: `sres-${tenantId}-2`,
      email: 'vikram.shah@retail-grid.io',
      name: 'Vikram Shah',
      seg: 'enterprise',
      nps: 4,
      csat: 2,
      ces: 3,
      comment: 'Billing invoice export was slow and our support ticket waited 2 days — reach me at vikram.shah@retail-grid.io.',
      sec: 92,
      qVer: 2,
      ts: nowIso,
      validated: false,
    },
    {
      id: `sres-${tenantId}-3`,
      email: 'sara.lim@growthlabs.sg',
      name: 'Sara Lim',
      seg: 'mid_market',
      nps: 9,
      csat: 5,
      ces: 6,
      comment: 'Intuitive interface and reliable performance across our regional branches.',
      sec: 55,
      qVer: 2,
      ts: nowIso,
      validated: true,
    },
    {
      id: `sres-${tenantId}-4`,
      email: 'carlos.mendez@smb-logistics.es',
      name: 'Carlos Mendez',
      seg: 'smb',
      nps: 7,
      csat: 4,
      ces: 5,
      comment: 'Good product overall, pricing tiers could be clearer during renewal.',
      sec: 48,
      qVer: 2,
      ts: nowIso,
      validated: false,
    },
  ];

  for (const item of seedComments) {
    const sent = analyzeCommentSentimentAndThemes(item.comment, item.nps, item.csat);
    const rec: SurveyResponseRecord = {
      id: item.id,
      tenantId,
      kind: 'survey_response',
      surveyId: cxSurvey.id,
      locale: 'en',
      anonymous: false,
      respondentEmail: item.email,
      respondentName: item.name,
      respondentSegment: item.seg,
      respondentFingerprint: crypto.createHash('sha256').update(item.email).digest('hex').slice(0, 16),
      answers: {
        'q-nps': item.nps,
        'q-csat': item.csat,
        'q-ces': item.ces,
        'q-detractor-reason': item.comment,
      },
      questionVersionsUsed: { 'q-nps': item.qVer, 'q-csat': 1, 'q-ces': 1 },
      npsScore: item.nps,
      csatScore: item.csat,
      cesScore: item.ces,
      verbatimComment: item.comment,
      maskedComment: maskPiiInText(item.comment),
      completionSeconds: item.sec,
      qualityFlags: ['clean'],
      sentiment: {
        ...sent,
        humanValidated: item.validated,
        validatedBy: item.validated ? 'cx-analyst@workspace' : undefined,
        validatedAt: item.validated ? nowIso : undefined,
      },
      submittedAt: item.ts,
    };
    persistence.upsertInTenant('surveysData', rec);
  }

  // 5. Seed Closed-Loop Follow-up Case for Detractor
  const followUp: SurveyFollowUpCase = {
    id: `scase-${tenantId}-1`,
    tenantId,
    kind: 'followup_case',
    surveyId: cxSurvey.id,
    responseId: `sres-${tenantId}-2`,
    title: 'Detractor Recovery: Billing Export Latency & Support SLA Delay',
    severity: 'critical',
    targetDomain: 'crm_case',
    status: 'in_progress',
    owner: 'Customer Success Escalations',
    sourceExcerpt: maskPiiInText(seedComments[1].comment),
    busEventId: 'evt-seed-detractor-1',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  persistence.upsertInTenant('surveysData', followUp);
}

export function attachSurveysMicroserviceRoutes(router: Router): void {
  // Unified Surveys Overview
  router.get('/overview', (req, res) => {
    const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
    ensureSeededSurveysData(tenantId);

    const surveys = listSurveyKind<SurveyDefinition>(tenantId, 'survey_def');
    const questionBank = listSurveyKind<SurveyQuestionBankItem>(tenantId, 'question_bank');
    const invitations = listSurveyKind<SurveyInvitationLink>(tenantId, 'invitation_link');
    const responses = listSurveyKind<SurveyResponseRecord>(tenantId, 'survey_response').sort((a, b) =>
      b.submittedAt.localeCompare(a.submittedAt)
    );
    const cases = listSurveyKind<SurveyFollowUpCase>(tenantId, 'followup_case').sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    const primarySurvey = surveys[0];
    const primaryResponses = primarySurvey
      ? responses.filter((r) => r.surveyId === primarySurvey.id)
      : [];
    const primaryAnalytics = primarySurvey
      ? computeSurveyAnalytics({ survey: primarySurvey, responses: primaryResponses })
      : null;

    // Mask respondent email in overview when privacyMasking is active
    const safeResponses = responses.map((r) => {
      const parent = surveys.find((s) => s.id === r.surveyId);
      const mask = parent?.privacyMasking || parent?.anonymous || r.anonymous;
      return {
        ...r,
        respondentEmail: r.anonymous ? undefined : mask ? maskEmailAddress(r.respondentEmail) : r.respondentEmail,
        verbatimComment: mask ? r.maskedComment : r.verbatimComment,
      };
    });

    return res.json({
      ok: true,
      tenantId,
      surveys,
      questionBank,
      invitations,
      responses: safeResponses,
      cases,
      primaryAnalytics,
      summary: {
        totalSurveys: surveys.length,
        activeSurveys: surveys.filter((s) => s.status === 'active').length,
        totalResponses: responses.length,
        nps: primaryAnalytics?.nps ?? 0,
        weightedNps: primaryAnalytics?.weightedNps ?? 0,
        csatPercent: primaryAnalytics?.csatPercent ?? 0,
        cesAverage: primaryAnalytics?.cesAverage ?? 0,
        openCases: cases.filter((c) => c.status !== 'resolved' && c.status !== 'verified').length,
      },
    });
  });

  // ==========================================================================
  // SUBMODULE 1: `surveys.builder` — Survey Builder, Question Bank, Branching, Randomization, Versioning
  // ==========================================================================

  router.post(
    '/definitions',
    requireModuleEntitlement('surveys', 'surveys.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const body = req.body || {};
      const title = String(body.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Survey title is required.' });

      const nowIso = new Date().toISOString();
      const questions: SurveyQuestion[] =
        Array.isArray(body.questions) && body.questions.length > 0
          ? body.questions.map((q: any, idx: number) => ({
              id: String(q.id || `q-${idx + 1}`),
              version: Number(q.version || 1),
              type: q.type || 'nps_0_10',
              prompt: String(q.prompt || `Question ${idx + 1}`).trim(),
              localizedPrompts: q.localizedPrompts && typeof q.localizedPrompts === 'object' ? q.localizedPrompts : undefined,
              required: q.required !== false,
              options: Array.isArray(q.options) ? q.options.map(String) : undefined,
              minValue: q.minValue !== undefined ? Number(q.minValue) : undefined,
              maxValue: q.maxValue !== undefined ? Number(q.maxValue) : undefined,
              minLength: q.minLength !== undefined ? Number(q.minLength) : undefined,
              branchRules: Array.isArray(q.branchRules) ? q.branchRules : undefined,
              metricRole: q.metricRole || (q.type === 'nps_0_10' ? 'nps' : q.type === 'csat_1_5' ? 'csat' : q.type === 'ces_1_7' ? 'ces' : q.type === 'open_text' ? 'comment' : 'none'),
            }))
          : [
              {
                id: 'q-nps',
                version: 1,
                type: 'nps_0_10',
                prompt: 'How likely are you to recommend us?',
                required: true,
                minValue: 0,
                maxValue: 10,
                metricRole: 'nps',
              },
              {
                id: 'q-comment',
                version: 1,
                type: 'open_text',
                prompt: 'Tell us what drove your score.',
                required: false,
                metricRole: 'comment',
              },
            ];

      const survey: SurveyDefinition = {
        id: `srv-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'survey_def',
        title,
        description: String(body.description || '').trim(),
        category: ['customer', 'employee', 'event', 'product', 'education', 'service'].includes(body.category)
          ? body.category
          : 'customer',
        status: ['draft', 'active', 'paused', 'closed'].includes(body.status) ? body.status : 'active',
        anonymous: Boolean(body.anonymous),
        privacyMasking: body.privacyMasking !== false,
        randomizeQuestions: Boolean(body.randomizeQuestions),
        supportedLocales: Array.isArray(body.supportedLocales) && body.supportedLocales.length > 0
          ? body.supportedLocales.map(String)
          : ['en'],
        questions,
        questionVersionHistory: questions.map((q) => ({
          questionId: q.id,
          version: q.version,
          prompt: q.prompt,
          changedAt: nowIso,
        })),
        expiresAt: typeof body.expiresAt === 'string' && body.expiresAt ? body.expiresAt : undefined,
        responseCap: body.responseCap !== undefined && Number(body.responseCap) > 0 ? Number(body.responseCap) : undefined,
        minExpectedCompletionSec: Math.max(1, Number(body.minExpectedCompletionSec || 10)),
        samplingMethodology: {
          targetPopulation: String(body.samplingMethodology?.targetPopulation || 'All active respondents'),
          samplingFrame: String(body.samplingMethodology?.samplingFrame || 'Stratified random distribution'),
          marginOfErrorPercent: Number(body.samplingMethodology?.marginOfErrorPercent || 3.5),
          weightingGroups:
            body.samplingMethodology?.weightingGroups && typeof body.samplingMethodology.weightingGroups === 'object'
              ? body.samplingMethodology.weightingGroups
              : { enterprise: 1.5, smb: 1.0 },
        },
        reminderSchedule: {
          enabled: body.reminderSchedule?.enabled !== false,
          cadenceDays: Number(body.reminderSchedule?.cadenceDays || 5),
          maxReminders: Number(body.reminderSchedule?.maxReminders || 2),
          channel: body.reminderSchedule?.channel || 'email',
          totalSent: 0,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('surveysData', survey);
      return res.status(201).json({ ok: true, survey });
    }
  );

  // Update Question Prompt (Increments Question Version for Side-by-Side Comparison)
  router.patch(
    '/definitions/:surveyId/questions/:questionId',
    requireModuleEntitlement('surveys', 'surveys.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const survey = getSurveyRecord<SurveyDefinition>(tenantId, String(req.params.surveyId || ''));
      if (!survey || survey.kind !== 'survey_def') return res.status(404).json({ error: 'Survey not found.' });

      const qId = String(req.params.questionId || '');
      const nowIso = new Date().toISOString();
      let found = false;
      const nextQuestions = survey.questions.map((q) => {
        if (q.id !== qId) return q;
        found = true;
        const nextPrompt = typeof req.body?.prompt === 'string' && req.body.prompt.trim() ? req.body.prompt.trim() : q.prompt;
        const nextVersion = nextPrompt !== q.prompt ? (q.version || 1) + 1 : q.version;
        return {
          ...q,
          prompt: nextPrompt,
          version: nextVersion,
          localizedPrompts: req.body?.localizedPrompts
            ? { ...(q.localizedPrompts || {}), ...req.body.localizedPrompts }
            : q.localizedPrompts,
          branchRules: Array.isArray(req.body?.branchRules) ? req.body.branchRules : q.branchRules,
        };
      });
      if (!found) return res.status(404).json({ error: 'Question not found in survey.' });

      const updatedQ = nextQuestions.find((q) => q.id === qId)!;
      const updated: SurveyDefinition = {
        ...survey,
        questions: nextQuestions,
        questionVersionHistory: [
          ...(survey.questionVersionHistory || []),
          { questionId: qId, version: updatedQ.version, prompt: updatedQ.prompt, changedAt: nowIso },
        ],
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('surveysData', updated);
      return res.json({ ok: true, survey: updated, question: updatedQ });
    }
  );

  // Preview Branching & Randomization Flow
  router.post(
    '/definitions/:surveyId/preview-flow',
    requireModuleEntitlement('surveys', 'surveys.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const survey = getSurveyRecord<SurveyDefinition>(tenantId, String(req.params.surveyId || ''));
      if (!survey || survey.kind !== 'survey_def') return res.status(404).json({ error: 'Survey not found.' });

      const sampleAnswers =
        req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
      const locale = String(req.body?.locale || 'en');
      const seed = String(req.body?.seed || 'preview-seed');
      const flow = evaluateSurveyBranching(survey.questions, sampleAnswers);
      const orderedQuestions = survey.randomizeQuestions
        ? randomizeSurveyQuestions(survey.questions, seed)
        : survey.questions;

      return res.json({
        ok: true,
        locale,
        randomized: survey.randomizeQuestions,
        orderedQuestions: orderedQuestions.map((q) => ({
          id: q.id,
          type: q.type,
          prompt: q.localizedPrompts?.[locale] || q.prompt,
        })),
        branching: flow,
      });
    }
  );

  // Add to Question Bank
  router.post(
    '/definitions/question-bank',
    requireModuleEntitlement('surveys', 'surveys.builder'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const body = req.body || {};
      if (!body.prompt || !String(body.prompt).trim()) {
        return res.status(400).json({ error: 'Question prompt is required.' });
      }
      const item: SurveyQuestionBankItem = {
        id: `sqb-${crypto.randomBytes(4).toString('hex')}`,
        tenantId,
        kind: 'question_bank',
        category: body.category || 'customer',
        usageCount: 0,
        question: {
          id: `qb-${crypto.randomBytes(3).toString('hex')}`,
          version: 1,
          type: body.type || 'csat_1_5',
          prompt: String(body.prompt).trim(),
          required: body.required !== false,
          options: Array.isArray(body.options) ? body.options.map(String) : undefined,
          metricRole: body.metricRole || 'none',
        },
      };
      persistence.upsertInTenant('surveysData', item);
      return res.status(201).json({ ok: true, bankItem: item });
    }
  );

  // ==========================================================================
  // SUBMODULE 2: `surveys.distribution` — Invitations, Reminders, Caps, Expiry, Anti-Bot & Response Intake
  // ==========================================================================

  router.post(
    '/invitations',
    requireModuleEntitlement('surveys', 'surveys.distribution'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const surveyId = String(req.body?.surveyId || '');
      const survey = getSurveyRecord<SurveyDefinition>(tenantId, surveyId);
      if (!survey || survey.kind !== 'survey_def') return res.status(404).json({ error: 'Survey not found.' });

      const inv: SurveyInvitationLink = {
        id: `sinv-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'invitation_link',
        surveyId,
        token: `inv_${crypto.randomBytes(8).toString('hex')}`,
        channel: ['email', 'sms', 'web_link', 'qr_code', 'in_app'].includes(req.body?.channel)
          ? req.body.channel
          : 'email',
        recipientEmail: survey.anonymous ? undefined : (typeof req.body?.recipientEmail === 'string' ? req.body.recipientEmail.trim() : undefined),
        recipientSegment: String(req.body?.recipientSegment || 'smb'),
        status: 'sent',
        remindersSent: 0,
        createdAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('surveysData', inv);
      return res.status(201).json({
        ok: true,
        invitation: inv,
        shareUrl: `/surveys/${survey.id}/respond?token=${inv.token}`,
      });
    }
  );

  // Dispatch Scheduled Reminders
  router.post(
    '/invitations/:surveyId/send-reminders',
    requireModuleEntitlement('surveys', 'surveys.distribution'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const survey = getSurveyRecord<SurveyDefinition>(tenantId, String(req.params.surveyId || ''));
      if (!survey || survey.kind !== 'survey_def') return res.status(404).json({ error: 'Survey not found.' });

      const pending = listSurveyKind<SurveyInvitationLink>(tenantId, 'invitation_link').filter(
        (i) =>
          i.surveyId === survey.id &&
          (i.status === 'sent' || i.status === 'opened') &&
          i.remindersSent < (survey.reminderSchedule?.maxReminders || 2)
      );
      const nowIso = new Date().toISOString();
      for (const inv of pending) {
        persistence.upsertInTenant('surveysData', { ...inv, remindersSent: inv.remindersSent + 1 });
      }
      const updatedSurvey: SurveyDefinition = {
        ...survey,
        reminderSchedule: {
          ...survey.reminderSchedule,
          lastDispatchedAt: nowIso,
          totalSent: (survey.reminderSchedule?.totalSent || 0) + pending.length,
        },
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('surveysData', updatedSurvey);
      return res.json({ ok: true, remindersDispatched: pending.length, survey: updatedSurvey });
    }
  );

  // Submit Survey Response (Expiry, Response Cap, Anti-Bot, Rate Limit, Duplicate Detection, Quality Flags, Privacy Masking, Sentiment & Auto Detractor Follow-up)
  router.post(
    '/invitations/:surveyId/responses',
    requireModuleEntitlement('surveys', 'surveys.distribution'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const survey = getSurveyRecord<SurveyDefinition>(tenantId, String(req.params.surveyId || ''));
      if (!survey || survey.kind !== 'survey_def') return res.status(404).json({ error: 'Survey not found.' });

      const body = req.body || {};

      // 1. Expiry Management Check
      if (survey.expiresAt && Date.parse(survey.expiresAt) < Date.now()) {
        return res.status(410).json({
          code: 'SURVEY_EXPIRED',
          error: `Survey expired on ${survey.expiresAt}.`,
        });
      }
      if (survey.status === 'closed' || survey.status === 'paused') {
        return res.status(409).json({
          code: 'SURVEY_NOT_ACCEPTING',
          error: `Survey is currently ${survey.status}.`,
        });
      }

      // 2. Response Cap Enforcement
      const existingResponses = listSurveyKind<SurveyResponseRecord>(tenantId, 'survey_response').filter(
        (r) => r.surveyId === survey.id
      );
      if (survey.responseCap && existingResponses.length >= survey.responseCap) {
        return res.status(409).json({
          code: 'RESPONSE_CAP_REACHED',
          error: `Survey has reached its response cap (${survey.responseCap}).`,
        });
      }

      // 3. Anti-Bot Honeypot & Rate Control
      if (body._hp && String(body._hp).trim().length > 0) {
        return res.status(422).json({ code: 'BOT_DETECTED', error: 'Automated bot submission rejected.' });
      }
      const fpSource = String(body.respondentFingerprint || body.respondentEmail || req.ip || 'anon');
      if (!checkSurveyRateLimit(`${tenantId}:${survey.id}:${fpSource}`, 15)) {
        return res.status(429).json({ code: 'RATE_LIMITED', error: 'Submission rate limit exceeded.' });
      }

      // 4. Question Validation (respecting Skip/Branching Logic)
      const answers: Record<string, string | number | string[]> =
        body.answers && typeof body.answers === 'object' ? body.answers : {};
      const valErrors = validateSurveyAnswers(survey, answers);
      if (valErrors.length > 0) {
        return res.status(422).json({
          code: 'VALIDATION_FAILED',
          error: valErrors[0].message,
          errors: valErrors,
        });
      }

      // 5. Duplicate Response Detection
      const fingerprint = crypto
        .createHash('sha256')
        .update(`${survey.id}:${fpSource.trim().toLowerCase()}`)
        .digest('hex')
        .slice(0, 16);
      const duplicateDetected = existingResponses.some((r) => r.respondentFingerprint === fingerprint);
      if (duplicateDetected && body.rejectDuplicates === true) {
        return res.status(409).json({
          code: 'DUPLICATE_RESPONSE',
          error: 'A response from this respondent has already been recorded.',
        });
      }

      // 6. Extract NPS, CSAT, CES & Verbatim Comment
      let npsScore: number | undefined;
      let csatScore: number | undefined;
      let cesScore: number | undefined;
      let verbatimComment = '';
      const questionVersionsUsed: Record<string, number> = {};

      for (const q of survey.questions) {
        questionVersionsUsed[q.id] = q.version || 1;
        const val = answers[q.id];
        if (val === undefined) continue;
        if (q.metricRole === 'nps' || q.type === 'nps_0_10') npsScore = Number(val);
        if (q.metricRole === 'csat' || q.type === 'csat_1_5') csatScore = Number(val);
        if (q.metricRole === 'ces' || q.type === 'ces_1_7') cesScore = Number(val);
        if (q.metricRole === 'comment' || q.type === 'open_text') {
          verbatimComment = [verbatimComment, String(val)].filter(Boolean).join(' ');
        }
      }

      const completionSeconds = Math.max(1, Number(body.completionSeconds || 30));
      const qualityFlags = detectCompletionQualityFlags({
        survey,
        answers,
        completionSeconds,
        duplicateDetected,
      });

      const sentimentAnalysis = analyzeCommentSentimentAndThemes(
        verbatimComment,
        npsScore,
        csatScore
      );
      const maskedComment = maskPiiInText(verbatimComment);
      const isAnon = survey.anonymous || Boolean(body.anonymous);
      const nowIso = new Date().toISOString();

      const responseRecord: SurveyResponseRecord = {
        id: `sres-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'survey_response',
        surveyId: survey.id,
        locale: String(body.locale || 'en'),
        anonymous: isAnon,
        respondentEmail: isAnon ? undefined : (typeof body.respondentEmail === 'string' ? body.respondentEmail.trim() : undefined),
        respondentName: isAnon ? undefined : (typeof body.respondentName === 'string' ? body.respondentName.trim() : undefined),
        respondentSegment: String(body.respondentSegment || 'smb'),
        respondentFingerprint: fingerprint,
        answers,
        questionVersionsUsed,
        npsScore,
        csatScore,
        cesScore,
        verbatimComment: survey.privacyMasking ? maskedComment : verbatimComment,
        maskedComment,
        completionSeconds,
        qualityFlags,
        sentiment: {
          ...sentimentAnalysis,
          humanValidated: false,
        },
        submittedAt: nowIso,
      };
      persistence.upsertInTenant('surveysData', responseRecord);

      // 7. Auto-create Closed-Loop Follow-up Case on Detractor (NPS <= 6 or CSAT <= 2)
      let autoFollowUpCase: SurveyFollowUpCase | null = null;
      const isDetractor =
        (npsScore !== undefined && npsScore <= 6) ||
        (csatScore !== undefined && csatScore <= 2);

      if (isDetractor) {
        const targetDomain: SurveyFollowUpCase['targetDomain'] =
          survey.category === 'employee'
            ? 'hr_task'
            : survey.category === 'product'
            ? 'product_issue'
            : 'crm_case';

        const busRes = await crossModuleEventBus.publish({
          tenantId,
          sourceModule: 'surveys',
          targetModule: 'communication-hub',
          eventType: 'surveys.detractor.flagged',
          summary: `Detractor feedback flagged in "${survey.title}" (NPS=${npsScore ?? 'n/a'}, CSAT=${csatScore ?? 'n/a'})`,
          payload: {
            surveyId: survey.id,
            responseId: responseRecord.id,
            npsScore,
            csatScore,
            targetDomain,
            themes: sentimentAnalysis.themes,
          },
          idempotencyKey: `srv-detractor-${tenantId}-${responseRecord.id}`,
          actorUid: req.auth?.email || req.auth?.uid || 'survey-engine',
        });

        autoFollowUpCase = {
          id: `scase-${crypto.randomBytes(5).toString('hex')}`,
          tenantId,
          kind: 'followup_case',
          surveyId: survey.id,
          responseId: responseRecord.id,
          title: `Detractor Follow-Up: ${sentimentAnalysis.themes[0] || 'Low Score Recovery'}`,
          severity: (npsScore !== undefined && npsScore <= 3) || csatScore === 1 ? 'critical' : 'high',
          targetDomain,
          status: 'open',
          owner: targetDomain === 'hr_task' ? 'People Operations' : 'Customer Success Desk',
          sourceExcerpt: maskedComment || `Score alert (NPS: ${npsScore ?? '—'}, CSAT: ${csatScore ?? '—'})`,
          busEventId: busRes.event?.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        persistence.upsertInTenant('surveysData', autoFollowUpCase);
      }

      return res.status(201).json({
        ok: true,
        duplicateDetected,
        response: responseRecord,
        autoFollowUpCase,
      });
    }
  );

  // ==========================================================================
  // SUBMODULE 3: `surveys.analytics` — NPS/CSAT/CES, Weighted Metrics, Longitudinal Trends, Human Sentiment Validation & Exports
  // ==========================================================================

  router.get(
    '/analytics/:surveyId',
    requireModuleEntitlement('surveys', 'surveys.analytics'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const survey = getSurveyRecord<SurveyDefinition>(tenantId, String(req.params.surveyId || ''));
      if (!survey || survey.kind !== 'survey_def') return res.status(404).json({ error: 'Survey not found.' });

      const responses = listSurveyKind<SurveyResponseRecord>(tenantId, 'survey_response').filter(
        (r) => r.surveyId === survey.id
      );
      const analytics = computeSurveyAnalytics({ survey, responses });
      return res.json({
        ok: true,
        surveyId: survey.id,
        samplingMethodology: survey.samplingMethodology,
        analytics,
      });
    }
  );

  // Human Validation / Override of Sentiment & Themes
  router.patch(
    '/analytics/responses/:responseId/validate-sentiment',
    requireModuleEntitlement('surveys', 'surveys.analytics'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const existing = getSurveyRecord<SurveyResponseRecord>(
        tenantId,
        String(req.params.responseId || '')
      );
      if (!existing || existing.kind !== 'survey_response') {
        return res.status(404).json({ error: 'Survey response not found.' });
      }

      const nextLabel = ['positive', 'neutral', 'negative'].includes(req.body?.label)
        ? req.body.label
        : existing.sentiment.label;
      const nextThemes = Array.isArray(req.body?.themes)
        ? req.body.themes.map(String)
        : existing.sentiment.themes;

      const updated: SurveyResponseRecord = {
        ...existing,
        sentiment: {
          ...existing.sentiment,
          label: nextLabel,
          themes: nextThemes,
          confidencePercent: 100,
          humanValidated: true,
          validatedBy: req.auth?.email || req.auth?.uid || 'cx-analyst',
          validatedAt: new Date().toISOString(),
          overrideNote: typeof req.body?.overrideNote === 'string' ? req.body.overrideNote.trim() : undefined,
        },
      };
      persistence.upsertInTenant('surveysData', updated);
      return res.json({ ok: true, response: updated });
    }
  );

  // Export Responses (JSON or Privacy-Masked CSV)
  router.get(
    '/analytics/:surveyId/export',
    requireModuleEntitlement('surveys', 'surveys.analytics'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const survey = getSurveyRecord<SurveyDefinition>(tenantId, String(req.params.surveyId || ''));
      if (!survey || survey.kind !== 'survey_def') return res.status(404).json({ error: 'Survey not found.' });

      const responses = listSurveyKind<SurveyResponseRecord>(tenantId, 'survey_response').filter(
        (r) => r.surveyId === survey.id
      );
      const format = String(req.query.format || 'csv').toLowerCase();
      if (format === 'json') {
        return res.json({
          ok: true,
          surveyId: survey.id,
          privacyMaskingApplied: survey.privacyMasking,
          count: responses.length,
          rows: responses.map((r) => ({
            ...r,
            respondentEmail: survey.anonymous || r.anonymous ? undefined : survey.privacyMasking ? maskEmailAddress(r.respondentEmail) : r.respondentEmail,
            verbatimComment: survey.privacyMasking ? r.maskedComment : r.verbatimComment,
          })),
        });
      }

      const csv = exportSurveyResponsesCsv(survey, responses);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="survey-${survey.id}-responses.csv"`);
      return res.send(csv);
    }
  );

  // ==========================================================================
  // SUBMODULE 4: `surveys.closed_loop` — Follow-Up Actions & Closed-Loop Case Conversion (CRM / HR / Product / Service)
  // ==========================================================================

  router.post(
    '/actions/cases',
    requireModuleEntitlement('surveys', 'surveys.closed_loop'),
    async (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const body = req.body || {};
      const responseId = String(body.responseId || '');
      const resp = getSurveyRecord<SurveyResponseRecord>(tenantId, responseId);
      if (!resp || resp.kind !== 'survey_response') {
        return res.status(404).json({ error: 'Source survey response not found.' });
      }

      const targetDomain: SurveyFollowUpCase['targetDomain'] = [
        'crm_case',
        'hr_task',
        'product_issue',
        'service_recovery',
      ].includes(body.targetDomain)
        ? body.targetDomain
        : 'crm_case';

      const nowIso = new Date().toISOString();
      const busRes = await crossModuleEventBus.publish({
        tenantId,
        sourceModule: 'surveys',
        targetModule: 'communication-hub',
        eventType: 'surveys.detractor.flagged',
        summary: `Closed-loop ${targetDomain} created from survey response ${resp.id}`,
        payload: {
          responseId: resp.id,
          surveyId: resp.surveyId,
          targetDomain,
          title: String(body.title || 'Feedback Follow-Up Case'),
        },
        idempotencyKey: `srv-case-${tenantId}-${resp.id}-${Date.now()}`,
        actorUid: req.auth?.email || req.auth?.uid || 'cx-lead',
      });

      const record: SurveyFollowUpCase = {
        id: `scase-${crypto.randomBytes(5).toString('hex')}`,
        tenantId,
        kind: 'followup_case',
        surveyId: resp.surveyId,
        responseId: resp.id,
        title: String(body.title || `Closed-Loop Recovery (${targetDomain})`).trim(),
        severity: ['critical', 'high', 'medium'].includes(body.severity) ? body.severity : 'high',
        targetDomain,
        status: 'open',
        owner: String(body.owner || 'Service Recovery Team').trim(),
        sourceExcerpt: resp.maskedComment || resp.verbatimComment || 'Converted from survey response',
        busEventId: busRes.event?.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistence.upsertInTenant('surveysData', record);
      return res.status(201).json({ ok: true, caseRecord: record });
    }
  );

  router.patch(
    '/actions/cases/:caseId',
    requireModuleEntitlement('surveys', 'surveys.closed_loop'),
    (req, res) => {
      const tenantId = req.tenantId || req.auth?.tenantId || 'default-workspace';
      ensureSeededSurveysData(tenantId);
      const existing = getSurveyRecord<SurveyFollowUpCase>(tenantId, String(req.params.caseId || ''));
      if (!existing || existing.kind !== 'followup_case') {
        return res.status(404).json({ error: 'Follow-up case not found.' });
      }
      const nextStatus = ['open', 'in_progress', 'resolved', 'verified'].includes(req.body?.status)
        ? req.body.status
        : existing.status;
      const updated: SurveyFollowUpCase = {
        ...existing,
        status: nextStatus,
        owner: typeof req.body?.owner === 'string' && req.body.owner.trim() ? req.body.owner.trim() : existing.owner,
        updatedAt: new Date().toISOString(),
      };
      persistence.upsertInTenant('surveysData', updated);
      return res.json({ ok: true, caseRecord: updated });
    }
  );
}
