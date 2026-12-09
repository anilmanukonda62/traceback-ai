# FINAL_TEST_REPORT.md — TRACEBACK AI

**Verification Date:** 2026-12-09  
**Test Runner:** `vitest v3.2.7` (`fileParallelism: false`, `mongodb-memory-server`)  
**Result:** **12 / 12 test files passed · 27 / 27 tests passed · 0 failed · 0 skipped (`30.92s`)**

---

## 1. Build & TypeScript Verification

- `npm run build` (`shared`, `server`, `client`): **PASSED** (exit code `0`)
  - `client/dist`: `index.html` (`0.78 kB`), `index-CrGjHfXH.css` (`37.14 kB`), `query` (`43.17 kB`), `maps` (`149.43 kB`), `vendor` (`173.03 kB`), `index` (`181.37 kB`).
- `npm run typecheck` (`tsc --noEmit` across `shared`, `server`, `client`): **PASSED** (exit code `0`)

---

## 2. Automated Test Suite Results (`npm test`)

| File | Tests | Scope Verified |
| :--- | :---: | :--- |
| `src/tests/unit/matchingScore.test.ts` | 5 | Weight normalization, Haversine distance decay, missing GPS fallback, time decay, high-match scoring |
| `src/tests/unit/contradictionGate.test.ts` | 2 | Temporal impossibility (`> 48h` before loss), incompatible categories & conflicting brands |
| `src/tests/unit/aiValidation.test.ts` | 3 | Strict Zod validation of Gemini Vision & Semantic Match JSON outputs |
| `src/tests/unit/magicBytes.test.ts` | 2 | JPEG/PNG/WEBP magic-byte verification and spoofed file rejection |
| `src/tests/unit/recoveryStateMachine.test.ts` | 2 | Allowed vs. illegal transitions across all 13 recovery states |
| `src/tests/integration/health.test.ts` | 4 | `/health`, `/health/ready`, structured 404, `sanitizeForLog` secret redaction |
| `src/tests/integration/authAndCsrf.test.ts` | 2 | Missing/invalid CSRF rejection (`403`), forced `role: 'user'` on register, `httpOnly` cookie login/logout |
| `src/tests/integration/rbacAuthorization.test.ts` | 1 | Unauthenticated blocking (`401`), non-owner isolation (`403`), reviewer access |
| `src/tests/integration/coreMatchingPipeline.test.ts` | 2 | Invalid upload rejection (`400`), Upload → Lost → Found → Vision SHA-256 cache reuse → Ranked explainable match & private field non-leakage |
| `src/tests/integration/ownershipVerificationAndRecovery.test.ts` | 1 | Protected answer non-leakage, 3-attempt lock (`429`), reviewer-only approval (`403` vs `200`), handover code confirmation → `RECOVERED`, `AuditLog` persistence |
| `src/tests/integration/orchestratorAndNotifications.test.ts` | 1 | 4-agent `AgentExecution` trace (`VisionAgent`, `InvestigationAgent`, `MatchingAgent`, `NotificationAgent`), notification deduplication, preference opt-out suppression, reviewer alert routing, live `/stats/overview` |
| `src/tests/integration/negativeScenarios.test.ts` | 2 | Gemini timeout failure recorded explicitly as `FAILED` without fake attributes; duplicate claim rejection (`409`); invalid notification recipient handling |

---

## 3. Observed Limitations & Test Boundaries

- Automated integration suites use `mongodb-memory-server` rather than live MongoDB Atlas.
- `coreMatchingPipeline.test.ts` and `negativeScenarios.test.ts` inject a deterministic `AiProvider` test double at the Gemini client boundary so tests do not require live `GEMINI_API_KEY` quota.
- Live end-to-end verification against MongoDB Atlas, Google Gemini, Cloudinary, and Google Cloud Run remains pending until `.env` credentials and `gcloud` deployment are provided.
