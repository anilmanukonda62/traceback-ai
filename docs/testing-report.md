# Testing & Evaluation Report — TRACEBACK AI

All metrics below were directly observed from running the workspace build, typecheck, automated Vitest suite (`mongodb-memory-server`), and deterministic matching benchmark script.

## 1. Build & Static Typecheck
- `npm run build` (`shared`, `server`, `client`): **Passed** (exit code `0`)
  - Client Vite production bundle split cleanly into `index`, `vendor`, `maps`, and `query` chunks (largest JS chunk: `177.20 kB` raw / `47.06 kB` gzip).
- `npm run typecheck` (`tsc --noEmit` across `shared`, `server`, `client`): **Passed** (exit code `0`, 0 errors)

## 2. Automated Unit & Integration Test Results (`npm test`)
- **Runner:** `vitest v3.2.7`
- **Test Files:** **11 passed (11)**
- **Total Tests:** **25 passed (25)** (0 failed, 0 skipped)
- **Duration:** `7.70s`

| Test File | Scope | Tests Passed |
| :--- | :--- | :---: |
| `src/tests/unit/aiValidation.test.ts` | Zod validation of Gemini Vision & Semantic Match JSON schemas | 3 |
| `src/tests/unit/magicBytes.test.ts` | Binary JPEG/PNG/WEBP magic-byte verification & spoof rejection | 2 |
| `src/tests/unit/contradictionGate.test.ts` | Temporal, brand, and category contradiction detection & score cap | 2 |
| `src/tests/unit/matchingScore.test.ts` | Weight normalization, Haversine/missing-GPS scoring, time decay | 5 |
| `src/tests/unit/recoveryStateMachine.test.ts` | Valid/invalid 13-state recovery workflow transitions | 2 |
| `src/tests/integration/health.test.ts` | Health/readiness endpoints, 404 envelope, log redaction | 4 |
| `src/tests/integration/authAndCsrf.test.ts` | CSRF token rejection (`403`), forced `user` role, cookie login/logout | 2 |
| `src/tests/integration/rbacAuthorization.test.ts` | Unauthenticated blocking (`401`), non-owner isolation (`403`), reviewer access | 1 |
| `src/tests/integration/coreMatchingPipeline.test.ts` | Upload → Lost → Found → Vision SHA-256 reuse → Ranked match & non-leakage | 2 |
| `src/tests/integration/ownershipVerificationAndRecovery.test.ts` | Private answer protection, 3-attempt lock, reviewer approval, handover code → `RECOVERED` | 1 |
| `src/tests/integration/orchestratorAndNotifications.test.ts` | Real `AgentExecution` traces, notification deduplication, live `/stats/overview` | 1 |

> **Boundary Note:** Integration tests execute against `mongodb-memory-server` and inject a test `AiProvider` in `coreMatchingPipeline.test.ts` so tests are deterministic without consuming live Gemini quota; live `@google/genai` integration requires a valid `GEMINI_API_KEY` in `.env`.

## 3. Hybrid Matching Benchmark (`npm run eval:matching --workspace=server`)
Evaluated on 8 labelled synthetic pairs (4 true matches including a missing-GPS case; 4 hard contradictions: brand mismatch, temporal impossibility, colour mismatch, and category+distance mismatch) using deterministic scoring (`useGeminiRefinement: false`, threshold `>= 55`, `!hasCriticalContradiction`):

| Metric | Observed Value |
| :--- | :--- |
| Total Cases | 8 (4 positive, 4 negative) |
| True Positives / False Positives | 4 / 0 |
| True Negatives / False Negatives | 4 / 0 |
| Precision | **1.000** |
| Recall | **1.000** |
| F1 Score | **1.000** |
| False-Positive Rate | **0.000** |
| Total Processing Time | `2 ms` (`0.25 ms` avg/pair) |
