# AI Architecture: Grounded Intelligence & Cognitive Copilots

**SDK**: `@google/genai` (v0.1.1)  
**Primary Engine**: `gemini-3.8-flash` (High speed, structured JSON output, low latency)  
**Secondary Engine**: `gemini-2.5-flash` (Copywriting, pitch drafting, and rapid text generation)

---

## 1. Architectural Strategy & Grounding Guardrails

AI in the Business OS is designed strictly as an operational force multiplier, never as a generic chat gimmick. Every AI endpoint enforces:

1. **Deterministic Grounding**: The system prompt is dynamically injected with official business facts (provenance, salon locations, warranty clauses, stock numbers, supplier lead times, and compliance rules).
2. **Strict Schema Constraints**: Endpoints requesting data (sentiment scores, demand forecasts, headline variants) enforce `responseMimeType: "application/json"` or parse strict structured outputs.
3. **Graceful Fallbacks**: If external API calls exceed timeout limits or network errors occur, deterministic mathematical heuristic models supply immediate, high-fidelity business data so user workflows are never blocked.

---

## 2. Integrated AI Copilots by Domain

```
+----------------------------------------------------------------------------------------------------+
|                                    BUSINESS OS AI INTELLIGENCE TIER                                |
+----------------------------------------------------------------------------------------------------+

  [ E-Commerce & Retail ]  -->  [ AI Demand Forecasting & Reorder Engine ]
                                - Predicts stockout dates based on velocity
                                - Automatically drafts vendor purchase orders (POs)

  [ CRM & Client Relations] -->  [ AI Client Sentiment & Emotional Dimensions Scorer ]
                                - Evaluates customer chat history & ticket logs
                                - Computes score (0-100), trust index, and concierge action

  [ Marketing & Sales ]    -->  [ Gemini Copywriter & Omnichannel Pitch Generator ]
                                - Drafts luxury headline/subheadline variants
                                - Composes personalized WhatsApp & Email messages

  [ Customer Support ]     -->  [ Helpdesk Copilot ]
                                - Analyzes incoming ticket context
                                - Drafts polite, policy-aligned response drafts for agents

  [ Global Command Bar ]   -->  [ Natural Language Intent Parser ]
                                - Translates "Create invoice for Alexander ₹50k" into direct action
```

---

## 3. Heuristic Fallback Specifications

When the Gemini API is unreachable or rate-limited:
- **Demand Forecasting**: Uses standard statistical Moving Average (30-day sales rate) multiplied by vendor lead time + 20% safety stock buffer.
- **Sentiment Scoring**: Uses lexicon-based sentiment analysis evaluating positive words (e.g., "impressed", "pleased", "masterwork", "punctual") vs. risk words (e.g., "delay", "damaged", "unacceptable", "escalate").
- **Concierge Copywriting**: Uses deterministic, curated luxury copy templates tailored to the selected industry.
