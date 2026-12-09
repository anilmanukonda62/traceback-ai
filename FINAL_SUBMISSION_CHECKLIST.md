# FINAL_SUBMISSION_CHECKLIST.md — TRACEBACK AI

> **Reminder:** Only 2 official hackathon evaluation attempts are allowed, and the **latest** score counts. Do not submit until every item below is checked off.

## A. Local Engineering & Verification (Complete)
- [x] `npm run build` passes (`shared`, `server`, `client`)
- [x] `npm run typecheck` passes (`0` errors)
- [x] `npm test` passes (`12` test files, `27` tests, `0` failures)
- [x] `npm run eval:matching --workspace=server` passes (`9` synthetic cases, F1 `1.000`)
- [x] 5 specialised agents (`VisionAgent`, `InvestigationAgent`, `MatchingAgent`, `VerificationAgent`, `NotificationAgent`) + 1 coordinator (`InvestigationOrchestrator`) implemented without fake outputs
- [x] `.gitignore`, `.env.example`, `Dockerfile`, `.dockerignore`, `README.md`, `docs/*`, and all 6 audit/report files present
- [x] Single branch `main` initialized; non-ignored project size ~`0.62 MB` (`< 10 MB` limit); `.env` not committed

## B. Pending User Actions (Required Before Submission)
- [ ] Create local `.env` from `.env.example` with real `MONGODB_URI`, `GEMINI_API_KEY`, `JWT_SECRET`, `CSRF_SECRET`, and `CLOUDINARY_*`
- [ ] Run `npm run dev` locally and execute the full end-to-end scenario (2 test users, real photos, Gemini Vision, match explanation, Notification Agent alerts, claim verification, staff review, handover, recovery)
- [ ] Install & authenticate `gcloud` CLI, approve GCP billing/API enablement, and deploy to Google Cloud Run
- [ ] Verify public Cloud Run HTTPS URL (`/api/v1/health/ready` + fresh incognito browser E2E test) and update `DEPLOYMENT_REPORT.md`
- [ ] Commit clean files on `main` (`git status` verified secret-free) and push to a **public** GitHub repository (`URL ending in .git`, 1 branch, `< 10 MB`)
- [ ] Publish public LinkedIn post describing the problem, TRACEBACK AI, Gemini Vision, hybrid matching, 5 specialised agents, secure verification & recovery, plus the verified Cloud Run URL and `.git` GitHub URL
