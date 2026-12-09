# TRACEBACK AI

> **Every lost item leaves a trace. Let AI find it.**  
> AI-Powered Lost and Found Intelligence Platform built for **PromptWars — NIAT × Aurora University**.

---

## Overview & Problem Statement

Traditional lost-and-found boards rely on manual keyword browsing and offer little protection against false claims. **TRACEBACK AI** solves *"The Lost and Found Detective"* problem by combining multimodal **Google Gemini Vision** analysis, a **5-factor Hybrid Matching Engine** with a deterministic **Contradiction Gate**, **backend multi-agent orchestration**, and **privacy-preserving ownership verification** backed by human staff oversight and a **13-state recovery workflow**.

---

## Key Capabilities

- **Lost & Found Reporting with Magic-Byte Verified Uploads:** JPEG, PNG, and WEBP images validated by binary file signature, hashed with SHA-256, and stored via Cloudinary (with local disk fallback in development).
- **Gemini Vision Extraction (`VisionAgent`):** Uses `@google/genai` (`gemini-2.5-flash`) with strict JSON `responseSchema` + Zod validation to extract visible object category, colours, brand/logo, markings, material, distinctive features, and explicit uncertainty notes. Identical image hashes reuse cached `AIAnalyses`.
- **Hybrid Matching Engine + Contradiction Gate (`MatchingAgent`):** Combines configurable heuristic weights (`30%` visual, `25%` description, `20%` category & attributes, `15%` Haversine/area location, `10%` temporal plausibility) with Gemini pairwise semantic refinement on shortlisted pairs. Hard conflicts (e.g., found >48h before lost, incompatible categories, conflicting verified brands, or high-confidence colour mismatch) cap relevance at `<= 35%` and flag `hasCriticalContradiction`.
- **Explainable Match Results:** Every candidate surfaces supporting evidence, contradictory evidence, per-factor scores, confidence level (`HIGH` / `MEDIUM` / `LOW`), and uncertainty notes.
- **Ownership Verification & Human Oversight (`VerificationAgent`):** Generates private item-specific challenge questions without ever exposing `expectedAnswerProtected`. Enforces a 3-attempt limit, rate limiting, and mandatory `STAFF_REVIEW` confirmation for irreversible approvals.
- **13-State Recovery Workflow & Audit Logs:** Backend-validated state transitions (`SUBMITTED` → `ANALYSING` → `POTENTIAL_MATCH` → `CLAIM_INITIATED` → `VERIFICATION` → `STAFF_REVIEW` → `APPROVED` → `HANDOVER_SCHEDULED` → `RECOVERED`, plus `REJECTED`, `DISPUTED`, `EXPIRED`, `CANCELLED`) with SHA-256 handover codes and immutable `AuditLogs`.
- **Multi-Agent Telemetry, Maps & Notifications:** Real `Investigations` and `AgentExecutions` traces, deduplicated in-app `Notifications`, Leaflet + OpenStreetMap coordinate picker, and a live database-backed Investigation Command Centre.

---

## Architecture & Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, React Hook Form, Zod, Lucide Icons, Leaflet + OpenStreetMap
- **Backend:** Node.js 24, Express, TypeScript, Mongoose (MongoDB Atlas), `@google/genai`, Multer 2.x, Cloudinary, Helmet, `bcryptjs`, `jsonwebtoken`, `express-rate-limit`
- **Shared Package (`@traceback/shared`):** Canonical categories, 13-state recovery transition map, Zod request schemas, and DTO contracts
- **Deployment Target:** Single production Docker container serving both `/api/v1/*` and the compiled Vite SPA on **Google Cloud Run**

See:
- [docs/architecture.md](docs/architecture.md)
- [docs/api-reference.md](docs/api-reference.md)
- [docs/database-schema.md](docs/database-schema.md)
- [docs/testing-report.md](docs/testing-report.md)

---

## Local Setup

### 1. Prerequisites
- Node.js `>= 20` (developed on `v24.15.0`) and npm `>= 10`
- MongoDB Atlas connection string (`MONGODB_URI`)
- Google Gemini API key (`GEMINI_API_KEY`)
- Cloudinary credentials (`CLOUDINARY_*`, optional in local dev — falls back to `server/uploads/`)

### 2. Install & Configure
```bash
npm install
cp .env.example .env
```
Populate `.env` with your `MONGODB_URI`, `GEMINI_API_KEY`, `JWT_SECRET`, `CSRF_SECRET`, and optional Cloudinary keys.

### 3. Run Locally
```bash
npm run dev
```
- Frontend dev server: `http://localhost:5173` (proxies `/api` to `8080`)
- Backend REST API: `http://localhost:8080/api/v1`

### 4. Seed Labelled Demo Scenario (Optional)
```bash
npm run seed:demo --workspace=server
```
Demo records are tagged `isDemoData: true` and prefixed `[DEMO]` so they are never confused with real user submissions.

---

## Testing & Verification

```bash
npm run build
npm run typecheck
npm test
npm run eval:matching --workspace=server
```
All automated unit & integration tests run in-memory via `vitest`, `supertest`, and `mongodb-memory-server`. See [docs/testing-report.md](docs/testing-report.md) for exact observed test and benchmark results.

---

## Deployment (Google Cloud Run)

A multi-stage production `Dockerfile` is included at the repository root. After installing and authenticating the Google Cloud CLI (`gcloud`):

```bash
gcloud builds submit --tag gcr.io/<PROJECT_ID>/traceback-ai
gcloud run deploy traceback-ai \
  --image gcr.io/<PROJECT_ID>/traceback-ai \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "NODE_ENV=production,APP_ORIGIN=https://<SERVICE_URL>,GEMINI_MODEL=gemini-2.5-flash"
```
Configure secrets (`MONGODB_URI`, `GEMINI_API_KEY`, `JWT_SECRET`, `CSRF_SECRET`, `CLOUDINARY_*`) via Cloud Run environment variables or Secret Manager.

---

## Known Limitations

- **Gemini API & Network Dependency:** Without a valid `GEMINI_API_KEY`, `VisionAgent` explicitly records `status: 'FAILED'` and matching/verification operate on deterministic rules and evidence comparison rather than LLM semantic reasoning (deterministic fallbacks are never presented as Gemini outputs).
- **In-Process Orchestrator:** The investigation pipeline runs in-process with per-report locking; very high concurrent traffic would benefit from moving orchestration to Cloud Tasks / a dedicated worker queue.
- **No Email Delivery:** Notifications are delivered in-app with deduplication keys; email notifications were omitted to avoid unreliable or paid SMTP dependencies.
