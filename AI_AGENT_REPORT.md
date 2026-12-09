# AI_AGENT_REPORT.md — TRACEBACK AI

TRACEBACK AI implements **5 specialised backend AI agents** coordinated by **1 lightweight deterministic coordinator** (`Investigation Orchestrator`). All AI model calls execute exclusively on the backend using `@google/genai` (`gemini-2.5-flash`) with Zod schema validation.

---

## 1. Specialised Agents (5)

| # | Agent | Source File | Primary Responsibility & Tools | Verified Execution Evidence |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Vision Agent** | `server/src/services/agents/visionAgent.ts` + `visionService.ts` | Extracts visible category, colours, brand/logo, material, markings, distinctive features, and uncertainty notes. Checks SHA-256 `AIAnalyses` cache before calling Gemini Vision. Rejects malformed JSON via `GeminiVisionOutputSchema`. | Tested in `coreMatchingPipeline.test.ts` (cache hit & miss) and `negativeScenarios.test.ts` (timeout → explicit `FAILED` status, zero fake attributes). |
| 2 | **Investigation Agent** | `server/src/services/agents/investigationAgent.ts` | Audits available evidence (image analysis, description length, geo-coordinates) and selects `VISUAL_AND_CONTEXT` or `TEXT_AND_CONTEXT`. | Verified in `orchestratorAndNotifications.test.ts` (`AgentExecutions` step 2). |
| 3 | **Matching Agent** | `server/src/services/agents/matchingAgent.ts` + `hybridMatcher.ts` | Queries active opposite-type candidates, computes 5-factor heuristic scores (`30/25/20/15/10`) + optional Gemini semantic comparison, enforces Contradiction Gate (`<= 35%` cap), persists deduplicated `MatchCandidates`. | Verified in `matchingScore.test.ts`, `contradictionGate.test.ts`, `coreMatchingPipeline.test.ts`, and `evalMatching.ts`. |
| 4 | **Verification Agent** | `server/src/services/agents/verificationAgent.ts` + `claimService.ts` | Generates item-specific private verification questions (`expectedAnswerProtected` marked `select: false`), scores answers with Gemini or deterministic evidence fallback, enforces 3-attempt lock, and routes cases to `STAFF_REVIEW`. | Verified in `ownershipVerificationAndRecovery.test.ts` (non-leakage, 3-attempt lock, mandatory staff review). |
| 5 | **Notification Agent** | `server/src/services/agents/notificationAgent.ts` | Consumes 10 domain events (`MATCH_CANDIDATE_CREATED`, `OWNERSHIP_CLAIM_CREATED`, `VERIFICATION_REQUIRED`, `VERIFICATION_COMPLETED`, `REVIEW_REQUIRED`, `CLAIM_APPROVED`, `CLAIM_REJECTED`, `HANDOVER_SCHEDULED`, `ITEM_RECOVERED`, `INVESTIGATION_UPDATED`). Validates active recipients, checks `Users.notificationPreferences`, enforces `dedupKey` idempotency, applies bounded retries (`max 2`), and provides deep links (`actionUrl`). | Verified in `orchestratorAndNotifications.test.ts` (deduplication, opt-out suppression, reviewer alert routing, `AgentExecutions` step 4) and `negativeScenarios.test.ts` (invalid recipient rejection). |

---

## 2. Coordinator (1)

- **Investigation Orchestrator** (`server/src/services/agents/orchestrator.ts`) — Coordinator (not counted as a 6th specialised agent).
- Executes `VisionAgent` → `InvestigationAgent` → `MatchingAgent` → `NotificationAgent` in a strict acyclic sequence with an in-process per-report idempotency lock (`activeLocks`), latency tracking, partial-failure handling (`PARTIAL_FAILURE`), and real `Investigations` + `AgentExecutions` persistence.
