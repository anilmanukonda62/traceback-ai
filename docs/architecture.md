# Architecture Documentation — TRACEBACK AI

## 1. High-Level System Architecture

TRACEBACK AI is structured as a modular TypeScript monorepo (`shared`, `server`, `client`) packaged into a single deployable Node.js container:

- **`shared/` (`@traceback/shared`)**: Canonical item categories (`ITEM_CATEGORIES`), the 13-state recovery workflow (`RECOVERY_STATES` + `ALLOWED_RECOVERY_TRANSITIONS`), Zod validation schemas, and shared API DTO interfaces.
- **`server/` (`@traceback/server`)**: Express REST API under `/api/v1/*`, Mongoose models, security middlewares (JWT `httpOnly` cookie auth, double-submit CSRF token + `Origin` check, RBAC, tiered rate limiters, Multer + magic-byte validation), `@google/genai` integration, Hybrid Matching Engine, Multi-Agent Orchestrator, and SPA static asset server in production.
- **`client/` (`@traceback/client`)**: React 18 + TypeScript + Vite SPA styled in a dark investigative intelligence palette, using TanStack Query, React Hook Form + Zod, and Leaflet + OpenStreetMap.

---

## 2. Backend Multi-Agent System

An acyclic, deterministic backend **Investigation Orchestrator** (`server/src/services/agents/orchestrator.ts`) coordinates five specialised agents with per-report idempotency locking, bounded retries, timeouts, and real `Investigations` + `AgentExecutions` persistence:

1. **`VisionAgent` (`visionAgent.ts`)**:
   - Tools: `ImageMetadataService`, `GeminiVisionService`, `AnalysisPersistenceService`
   - Checks `AIAnalyses` by `{ imageHash, promptVersion, status: 'COMPLETED' }` before invoking Gemini Vision (`gemini-2.5-flash`).
   - Validates output against `GeminiVisionOutputSchema` (Zod).
2. **`InvestigationAgent` (`investigationAgent.ts`)**:
   - Tools: `ReportRetrievalService`, `EvidenceCompletenessService`
   - Audits whether visual analysis, description detail, and geo-coordinates are present and selects `VISUAL_AND_CONTEXT` or `TEXT_AND_CONTEXT`.
3. **`MatchingAgent` (`matchingAgent.ts` + `hybridMatcher.ts`)**:
   - Tools: `DatabaseSearchService`, `LocationTimeRelevanceService`, `HybridSimilarityEngine`
   - Evaluates opposite-type active reports using configurable heuristic weights (`30/25/20/15/10`), Gemini pairwise semantic refinement for shortlisted candidates, and the deterministic **Contradiction Gate** (`contradictionGate.ts`).
   - Persists deduplicated `MatchCandidates` and triggers deduplicated `POTENTIAL_MATCH` notifications.
4. **`VerificationAgent` (`verificationAgent.ts` + `claimService.ts`)**:
   - Tools: `VerificationQuestionService`, `SecureEvidenceComparisonService`, `ClaimReviewService`
   - Generates item-specific challenge questions from protected `privateIdentifyingDetails` and visual traits (`expectedAnswerProtected` marked `select: false`).
   - Evaluates claimant responses, locks sessions after 3 failed attempts, and routes decisions through `STAFF_REVIEW` so irreversible approvals require authorised human oversight.
5. **`NotificationAgent` (`notificationAgent.ts`)**:
   - Tools: `PreferenceService`, `DeduplicationService`, `InAppNotificationDispatcher`
   - Consumes 10 real domain events, validates active recipients, checks `Users.notificationPreferences`, enforces `dedupKey` idempotency, retries up to 2 attempts, and adds clickable `actionUrl` links.

---

## 3. Security Architecture

- **Authentication:** `bcryptjs` (cost 12) password hashing; JWT signed cookie (`httpOnly`, `SameSite=Lax`, `Secure` in production); registration hardcodes `role: 'user'`.
- **CSRF Protection:** Double-submit `XSRF-TOKEN` cookie verified against `X-CSRF-Token` header via `crypto.timingSafeEqual` on all `POST`, `PATCH`, `PUT`, and `DELETE` requests, plus `Origin` validation in production.
- **Private Evidence Protection:** `privateIdentifyingDetails`, `expectedAnswerProtected`, `handoverCodeHash`, and `passwordHash` are `select: false` at the Mongoose layer, excluded from DTO serializers, and redacted by `sanitizeForLog()`.
- **AI Output Validation:** Every Gemini response is parsed as JSON and validated with strict Zod schemas before persistence or downstream scoring.
