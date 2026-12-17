# ADR-AI-001: Hybrid AI Provider Strategy (Gemini + Local Ollama + Deterministic Fallback)

- **Status**: Accepted & Implemented
- **Date**: 2026-11-14

## Decision

Implement `server/aiGateway.ts` (`invokeHybridAiGateway`, `selectProviderChain`, `getAiGatewayStatus`) behind server-only routes (`/api/ai/gateway/status`, `/api/ai/gateway/chat`, and server AI endpoints) so client bundles never hold LLM secrets:

1. **Privacy & Policy Controls (`AiPrivacyPolicy`)**:
   - `disabled`: Returns `deterministic_fallback` immediately with zero external calls.
   - `local_only`: Routes strictly to configured `OLLAMA_BASE_URL` (`/api/chat`); falls back deterministically if local Ollama is unreachable.
   - `hybrid_anonymized` (default): Routes routine classification, translation, and drafting tasks (`classification`, `translation`, `copy_drafting`) to Ollama first (when `OLLAMA_BASE_URL` is configured) for zero marginal token cost and local residency, with automatic failover to Gemini (`gemini-2.5-flash` via `@google/genai`).
   - `cloud_allowed`: Routes reasoning/chat tasks to Gemini first with Ollama failover.
2. **Resilience & Metering**:
   - Separate 60-second circuit breakers for Ollama and Gemini after 3 consecutive errors.
   - Every invocation logs latency, provider, model ID, task type, and estimated tokens into `persistence.recordAiUsage(...)`.
   - High-impact capability execution invoked by AI (`tier_3_business_impacting` / `tier_4_high_impact_approval`) is blocked with `HTTP 409` unless `humanConfirmed: true` is supplied.
