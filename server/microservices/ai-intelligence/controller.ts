import { Router } from "express";
import { Type } from "@google/genai";
import { persistence } from "../../persistence";
import { getAiGatewayStatus, invokeHybridAiGateway } from "../../aiGateway";
import { aiRateLimiter } from "../../middleware/authPolicy";
import {
  buildIndustryContextualPlaybook,
  buildDeterministicIndustryAssistantReply,
} from "../../../src/utils/industryContextualAssistant";
import {
  BUSINESS_KNOWLEDGE_SUMMARY,
  getGeminiClient,
  sharedGeminiClient as ai,
} from "../_shared/runtimeHelpers";
import type { ModuleRuntimeContext } from "../../platform/registry/types";
import { createAiIntelligenceService } from "./service";

export function createAiIntelligenceController(ctx: ModuleRuntimeContext): Router {
  const router = Router();
  const service = createAiIntelligenceService(ctx);
  router.use((_req, res, next) => {
    res.setHeader("X-Service-Layer", service.moduleId);
    return next();
  });
  router.use("/gemini", aiRateLimiter);
  router.use("/ai", aiRateLimiter);
router.get('/ai/gateway/status', (_req, res) => {
  return res.json(getAiGatewayStatus());
});

router.post('/ai/gateway/chat', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const { prompt, taskType = 'copilot_chat', preferredProvider = 'auto', privacyPolicy } = req.body || {};
  if (!prompt || typeof prompt !== 'string') {
    return res.status(400).json({ error: 'Prompt string is required.' });
  }
  const result = await invokeHybridAiGateway(
    {
      tenantId,
      taskType,
      prompt: prompt.slice(0, 6000),
      preferredProvider,
      privacyPolicy,
      systemInstruction:
        'You are Succezo Business OS Copilot. Be accurate, concise, cite tenant data only when provided, and never fabricate external delivery or financial states.',
    },
    () =>
      `AI Gateway deterministic summary: Review active receivables, due tasks, and stock levels in your Succezo Cockpit. (No cloud/local LLM endpoint reachable for this tenant policy.)`
  );
  return res.json({ success: true, ...result });
});

router.post('/gemini/chat', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const {
      messages,
      templateContext,
      customKnowledge,
      knowledgeDocs,
      industryPackId,
      preferredProvider = 'auto',
      enableSearchGrounding = false,
    } = req.body || {};
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }

    const resolvedPackId =
      typeof industryPackId === 'string' && industryPackId.trim().length > 0
        ? industryPackId.trim()
        : 'solo_consultant';
    const industryPlaybook = buildIndustryContextualPlaybook(resolvedPackId);

    let knowledgeSection = BUSINESS_KNOWLEDGE_SUMMARY;
    if (Array.isArray(knowledgeDocs) && knowledgeDocs.length > 0) {
      const docsSummary = knowledgeDocs
        .map(
          (doc: any) =>
            `--- [DOCUMENT ID: ${doc.id} | CATEGORY: ${doc.category}] ---\nTITLE: ${doc.title}\nSUMMARY: ${doc.summary}\nCONTENT: ${doc.content}\nKEYWORDS: ${Array.isArray(doc.keywords) ? doc.keywords.join(', ') : ''}`
        )
        .join('\n\n');
      knowledgeSection = `${BUSINESS_KNOWLEDGE_SUMMARY}\n\nVERIFIED BUSINESS KNOWLEDGE REPOSITORY:\n${docsSummary}`;
    }

    const systemInstruction = `You are the Succezo Business OS Executive AI Concierge & Industry Contextual Assistant.
Your objective is to answer customer, prospect, and workspace operator inquiries with precision, grounded strictly in verified business facts, the active Industry Playbook, and the provided Knowledge Documents.${
      enableSearchGrounding
        ? '\nWhen live market rates, commodity prices, input costs, or sector demand trends are requested, ground your summary in current live web search findings and provide concise actionable margin, pricing, or procurement recommendations.'
        : ''
    }
Tone: Clear, authoritative, helpful, and concise. Never fabricate pricing, credentials, or external integration state.
Currency: Present amounts in Indian Rupees (₹ / INR) with Lakh/Crore notation when appropriate, or the customer's requested currency.

${industryPlaybook.systemPromptBlock}

${knowledgeSection}

${customKnowledge ? `ADDITIONAL BUSINESS CONTEXT:\n${customKnowledge}\n` : ''}

ACTIVE WORKSPACE CONTEXT: ${templateContext || 'Succezo Multi-Industry Business OS'} · Sector: ${industryPlaybook.sectorName}.`;

    const conversationTranscript = messages
      .map((m: { role: 'user' | 'model'; text: string }) => `${m.role === 'model' ? 'Assistant' : 'User'}: ${m.text}`)
      .join('\n');

    const lastUserText = String(messages.slice(-1)[0]?.text || '');
    const lastUserMsg = lastUserText.toLowerCase();
    const docs = Array.isArray(knowledgeDocs) ? knowledgeDocs : [];
    const matchedDoc = docs.find(
      (d: any) =>
        d.keywords?.some((k: string) => lastUserMsg.includes(String(k).toLowerCase())) ||
        (d.category && lastUserMsg.includes(String(d.category).toLowerCase())) ||
        d.title?.toLowerCase().split(' ').some((word: string) => word.length > 4 && lastUserMsg.includes(word))
    );

    const gw = await invokeHybridAiGateway(
      {
        tenantId,
        taskType: 'copilot_chat',
        prompt: conversationTranscript,
        systemInstruction,
        preferredProvider,
        enableSearchGrounding: Boolean(enableSearchGrounding),
      },
      () => {
        const contextualReply = buildDeterministicIndustryAssistantReply({
          packId: industryPlaybook.packId,
          userMessage: lastUserText,
        });
        if (contextualReply) {
          return contextualReply;
        }
        if (enableSearchGrounding || lastUserMsg.includes('market') || lastUserMsg.includes('trend') || lastUserMsg.includes('rate')) {
          const topSop = industryPlaybook.suggestedSops[0];
          const topComp = industryPlaybook.complianceChecklist[0];
          return `${industryPlaybook.sectorName} Market & Operational Watch (Sector Benchmark Brief — configure GEMINI_API_KEY for real-time web grounding):\n\n• Cost & Margin Focus: Monitor supplier lead times, GST ITC timing, and working capital buffer alongside ${topComp?.title || 'statutory controls'}.\n• Demand & Execution Priority: Align pricing and capacity to ${topSop?.title || 'core SOPs'} for ${industryPlaybook.customerTermPlural.toLowerCase()}.\n• Next Step: Review your Cockpit Stock Demand and Operational Alert cards before locking weekly procurement.`;
        }
        if (matchedDoc) {
          return `Based on our verified workspace knowledge (*${matchedDoc.title}*):\n\n${matchedDoc.content}`;
        }
        return `I am ready to help with inquiries for **${industryPlaybook.sectorName}** (${templateContext || 'Succezo Business OS'}). Ask me for daily SOPs, regulatory compliance checklists, ${industryPlaybook.customerTermPlural.toLowerCase()} workflows, GST invoicing, or catalog availability.`;
      }
    );

    return res.json({
      text: gw.text,
      provider: gw.provider,
      modelId: gw.modelId,
      fallbackUsed: gw.fallbackUsed,
      groundingSources: gw.groundingSources || [],
      industryContext: {
        packId: industryPlaybook.packId,
        sectorName: industryPlaybook.sectorName,
      },
    });
  } catch (error: any) {
    console.error('Chat Gateway Error:', error);
    return res.status(500).json({
      error: error.message || 'Failed to process concierge request.',
    });
  }
});

// 2. Instant AI Copywriter (via Hybrid AI Gateway)
router.post('/gemini/generate-copy', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const { industry = 'B2B Operations & SaaS', tone = 'Executive & Clear', targetAudience = 'Business founders and enterprise teams' } = req.body || {};

    const prompt = `Generate 3 high-converting headlines and accompanying subheadlines for a brand in the following industry: "${industry}".
Tone: ${tone}.
Target Audience: ${targetAudience}.
Format strictly as JSON with an array of objects containing 'headline' and 'subheadline'.`;

    const gw = await invokeHybridAiGateway(
      {
        tenantId,
        taskType: 'copy_drafting',
        prompt,
        jsonMimeType: true,
      },
      () =>
        JSON.stringify([
          {
            headline: `Built for Modern ${industry} Teams`,
            subheadline: `Unify GST invoicing, client pipelines, bookings, and accounting inside one tenant-isolated Business OS.`,
          },
          {
            headline: `Clarity Across Revenue, Stock & Operations`,
            subheadline: `Real-time financial visibility tailored for ${targetAudience} without spreadsheet overhead.`,
          },
          {
            headline: `Scale With Verifiable Operational Rigor`,
            subheadline: `Deploy local-first offline resilience, automated workflows, and transparent client portals in minutes.`,
          },
        ])
    );

    let parsed: any = [];
    try {
      parsed = JSON.parse(gw.text || '[]');
    } catch {
      parsed = [];
    }
    return res.json({ suggestions: parsed, provider: gw.provider, fallbackUsed: gw.fallbackUsed });
  } catch (error: any) {
    console.error('Copy Generation Error:', error);
    return res.status(500).json({
      error: error.message || 'Failed to generate copy.',
    });
  }
});

// 3. Omnichannel Dispatch (Real Gateway When Configured; Honest Sandbox/Unconfigured Status Otherwise)
router.post('/analytics/business-insights', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const { timeframe = '30D', orders = [], leads = [] } = req.body || {};
    const persistedOrders = persistence.listByTenant('orders', tenantId);
    const persistedCustomers = persistence.listByTenant('customers', tenantId);
    const validOrders = Array.isArray(orders) && orders.length > 0 ? orders : persistedOrders;
    const validLeads = Array.isArray(leads) && leads.length > 0 ? leads : persistedCustomers;

    const totalRevenue = validOrders.reduce(
      (acc: number, o: any) => acc + Number(o.total || o.recomputedTotal || 0),
      0
    );
    const totalOrders = validOrders.length;
    const aov = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const activeDispatches = validOrders.filter((o: any) => o.status === 'processing' || o.status === 'shipped').length;
    const conversionRate =
      validLeads.length > 0 ? Number(((totalOrders / validLeads.length) * 100).toFixed(1)) : 0;

    // Aggregate real revenue trends by bucket
    const trendBuckets: Record<string, { revenue: number; orders: number }> = {};
    for (const o of validOrders) {
      const rawDate = String(o.createdAt || o.updatedAt || '');
      const label = rawDate ? rawDate.slice(0, 10) : 'Current';
      if (!trendBuckets[label]) trendBuckets[label] = { revenue: 0, orders: 0 };
      trendBuckets[label].revenue += Number(o.total || o.recomputedTotal || 0);
      trendBuckets[label].orders += 1;
    }
    const salesTrends = Object.entries(trendBuckets).map(([period, val]) => ({
      period,
      revenue: Math.round(val.revenue),
      orders: val.orders,
    }));

    // Aggregate carrier distribution
    const carrierMap: Record<string, number> = {};
    for (const o of validOrders) {
      const cName = String(o.carrier || o.paymentMethod || 'Standard Dispatch');
      carrierMap[cName] = (carrierMap[cName] || 0) + 1;
    }
    const carrierVolumes = Object.entries(carrierMap).map(([carrier, count]) => ({
      carrier,
      count,
      share: totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0,
    }));

    // Aggregate lead / customer acquisition sources
    const sourceMap: Record<string, number> = {};
    for (const l of validLeads) {
      const src = String(l.source || l.stage || l.tier || 'Direct Workspace');
      sourceMap[src] = (sourceMap[src] || 0) + 1;
    }
    const acquisitionSources = Object.entries(sourceMap).map(([source, count]) => ({
      source,
      count,
    }));

    // Cohort LTV breakdown by tier/stage
    const cohortMap: Record<string, { revenue: number; clients: number }> = {};
    for (const c of persistedCustomers) {
      const cohort = String(c.tier || c.stage || 'Standard');
      if (!cohortMap[cohort]) cohortMap[cohort] = { revenue: 0, clients: 0 };
      cohortMap[cohort].clients += 1;
      cohortMap[cohort].revenue += Number(c.lifetimeValue || c.totalSpend || 0);
    }
    const cohortLtv = Object.entries(cohortMap).map(([cohort, data]) => ({
      cohort,
      clients: data.clients,
      avgLtv: data.clients > 0 ? Math.round(data.revenue / data.clients) : 0,
    }));

    return res.json({
      timeframe,
      tenantId,
      source: 'computed_tenant_ledger_and_orders',
      kpis: {
        totalRevenue,
        totalOrders,
        aov,
        activeDispatches,
        conversionRate,
      },
      salesTrends,
      carrierVolumes,
      acquisitionSources,
      cohortLtv,
      generatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to compute business insights.' });
  }
});

// 7. Indian Payment Gateway Orchestrator (Real Env Credentials Only; Zero Hardcoded Merchant Keys)
router.post('/gemini/marketing-pitch', async (req, res) => {
  const tenantId = req.tenantId || 'default-workspace';
  const { clientName, clientTier, productInterest, targetChannel, brandTone } = req.body || {};

  const prompt = `Draft a personalized B2B/client outreach message on behalf of a Succezo Business OS tenant:
- Recipient: ${clientName || 'Valued Client'}
- Segment: ${clientTier || 'Active Client'}
- Offering: ${productInterest || 'Business Advisory & Implementation'}
- Channel: ${targetChannel || 'WhatsApp'}
- Tone: ${brandTone || 'Clear, Respectful, Professional'}
${BUSINESS_KNOWLEDGE_SUMMARY}
Output only the message text without promotional clichés or markdown headers.`;

  const gatewayRes = await invokeHybridAiGateway(
    {
      tenantId,
      taskType: 'copy_drafting',
      prompt,
    },
    () =>
      `Hello ${clientName || 'there'}, following up regarding ${productInterest || 'your upcoming inquiry'}. Let us know a convenient time to review the proposal and timeline.`
  );
  return res.json({
    pitch: gatewayRes.text,
    provider: gatewayRes.provider,
    modelId: gatewayRes.modelId,
  });
});

// 11. Multi-Channel Campaign Dispatcher (Honest Unconfigured Draft vs Configured Dispatch)
router.post('/ai/generate-copy', async (req, res) => {
  try {
    const tenantId = req.tenantId || 'default-workspace';
    const {
      type = 'hero',
      templateId = 'saas',
      industryLabel = 'Business Operations & Advisory',
      siteName = 'Succezo Business OS',
      tone = 'executive',
      customDirectives = '',
    } = req.body || {};

    const isLuxuryPack = templateId === 'horology' || templateId === 'luxury_horology' || templateId === 'couture';

    const buildFallbackPayload = () => {
      if (type === 'hero') {
        return {
          eyebrow: `${siteName} · ${industryLabel}`,
          headline: isLuxuryPack
            ? 'Timeless Engineering & Private Bespoke Craft'
            : `${siteName} — Unified Operations, GST Billing & Client Delivery`,
          subheadline: isLuxuryPack
            ? `Precision-crafted bespoke editions backed by transparent custody, scheduled private viewings, and dedicated specialist support.`
            : `Run accounting, GST invoicing, appointments, projects, inventory, and client portals from one cohesive operating platform built for modern businesses.`,
          primaryCtaText: 'Book Consultation',
          primaryCtaAction: 'contact',
          secondaryCtaText: 'Explore Capabilities',
          stats: [
            { value: '100%', label: 'GST & Ledger Accuracy', context: 'Balanced double-entry controls' },
            { value: '23', label: 'Regional Languages', context: 'English, Tamil & Scheduled India packs' },
            { value: '24/7', label: 'Offline Continuity', context: 'IndexedDB queue + idempotent sync' },
          ],
        };
      }
      if (type === 'testimonials') {
        return {
          testimonials: [
            {
              quote: `Moving invoicing, appointments, and client tracking into ${siteName} cut our weekly reconciliation overhead in half.`,
              author: 'Ananya Sundaram',
              role: 'Managing Partner',
              company: 'Kaveri Advisory Associates',
              metricHighlight: '2.4x faster monthly close',
            },
            {
              quote: `Our field team records deliveries and invoices offline, and everything reconciles cleanly once reconnected.`,
              author: 'Rohan Deshmukh',
              role: 'Operations Director',
              company: 'Deccan Supply Networks',
              metricHighlight: 'Zero duplicate ledger entries',
            },
            {
              quote: `Clear GST reporting, instant UPI links, and disciplined workflow automations gave our small team enterprise control.`,
              author: 'Meera Krishnan',
              role: 'Founder',
              company: 'Southern Precision Systems',
              metricHighlight: '99.2% on-time collections',
            },
          ],
        };
      }
      return {
        title: `Operating With Financial & Inventory Clarity in ${industryLabel}`,
        category: industryLabel,
        excerpt: `Practical architecture for unifying GST billing, real-time stock movements, and automated client follow-ups inside ${siteName}.`,
        readTime: '5 min read',
        author: 'Raghavendra Rao',
        authorRole: `Principal Systems Architect · ${siteName}`,
        content: `Modern growing businesses rarely fail for lack of effort—they slow down when invoicing, inventory counts, client appointments, and team tasks live in disconnected spreadsheets.\n\nWhen every POS sale or project milestone posts straight to a balanced double-entry journal and updates an immutable stock movement ledger, founders gain immediate visibility into true cashflow and working capital.\n\nWith tenant-isolated workflows and offline-resilient queues, ${siteName} keeps teams shipping reliably across branches and mobile networks.`,
      };
    };

    const prompt =
      type === 'hero'
        ? `Generate Hero section JSON for brand "${siteName}" in industry "${industryLabel}" (tone: ${tone}). Directives: ${customDirectives || 'Clear, grounded, conversion-focused.'}. Return JSON: { "eyebrow", "headline", "subheadline", "primaryCtaText", "primaryCtaAction", "secondaryCtaText", "stats": [{"value","label","context"}] }`
        : type === 'testimonials'
          ? `Generate 3 realistic customer testimonials JSON for "${siteName}" (${industryLabel}). Directives: ${customDirectives}. Return JSON: { "testimonials": [{"quote","author","role","company","metricHighlight"}] }`
          : `Generate an editorial article JSON for "${siteName}" (${industryLabel}). Directives: ${customDirectives}. Return JSON: { "title","category","excerpt","readTime","author","authorRole","content" }`;

    const gw = await invokeHybridAiGateway(
      {
        tenantId,
        taskType: 'copy_drafting',
        prompt,
        jsonMimeType: true,
      },
      () => JSON.stringify(buildFallbackPayload())
    );

    let parsed: any = null;
    try {
      parsed = JSON.parse(gw.text || '{}');
    } catch {
      parsed = buildFallbackPayload();
    }

    return res.json({
      success: true,
      source: gw.provider,
      modelId: gw.modelId,
      fallbackUsed: gw.fallbackUsed,
      type,
      data: parsed,
      generatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to generate copy.' });
  }
});

// 18.7 Omnichannel Post Dispatcher (Checks Real OAuth Vault Connections; Zero Fake Impressions)
router.get('/gemini/status', (_req, res) => {
  return res.json({
    configured: Boolean(process.env.GEMINI_API_KEY),
    model: 'gemini-4-hydrogen',
    gateway: getAiGatewayStatus(),
  });
});

router.post('/gemini/lms-assist', async (req, res) => {
  try {
    const {
      task = 'outline',
      topic = '',
      learningPathTitle = '',
      resourceNames = [],
    } = req.body || {};

    if (!topic && (!Array.isArray(resourceNames) || resourceNames.length === 0)) {
      return res.status(400).json({ error: 'Provide a topic or mapped resource name.' });
    }

    const prompt = `You are an instructional architect for Succezo Academy LMS.
Learning Path: ${learningPathTitle || 'Executive Operations'}
Task Mode: ${task}
Focus Topic: ${topic || 'Mapped Google Workspace Materials'}
Attached Resources: ${Array.isArray(resourceNames) ? resourceNames.join(', ') : ''}

Return strictly valid JSON:
{
  "title": string,
  "summary": string,
  "keyTakeaways": string[],
  "quizQuestions": [
    {
      "prompt": string,
      "options": string[],
      "correctIndex": number,
      "explanation": string
    }
  ]
}`;

    const response = await getGeminiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json({
      success: true,
      model: 'gemini-4-hydrogen',
      ...parsed,
    });
  } catch (error: any) {
    return res.status(502).json({
      error: error?.message || 'Unable to reach Gemini AI service.',
    });
  }
});

// ----------------------------------------------------------------------
// 25. Enterprise Extensions: DRM Agreements, Zero-Trust HRMS, Hierarchy/Leaves & Extended ERP
// ----------------------------------------------------------------------

// 25a. DRM Agreements Versioning, Sealing & Tamper Verification
  return router;
}
