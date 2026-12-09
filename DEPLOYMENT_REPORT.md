# DEPLOYMENT_REPORT.md — TRACEBACK AI

**Deployment Status:** **BLOCKED — Pending User Credentials, `gcloud` CLI Installation, and Billing Approval**

---

## 1. Container & Production Readiness Audit

| Item | File / Check | Observed State |
| :--- | :--- | :--- |
| **Dockerfile** | `Dockerfile` | Multi-stage `node:24-alpine` build (`npm ci`, builds `shared`/`server`/`client`, `npm ci --omit=dev`, non-root `USER node`, `EXPOSE 8080`, `HEALTHCHECK` on `/api/v1/health`). |
| **.dockerignore** | `.dockerignore` | Excludes `node_modules`, `dist`, `.git`, `.env`, local `server/uploads`, logs, and coverage. |
| **Static Asset Serving** | `server/src/app.ts` | Serves `client/dist` for all non-`/api/*` routes in production. |
| **Graceful Shutdown** | `server/src/index.ts` | Handles `SIGINT` & `SIGTERM`, closes HTTP server and MongoDB connection cleanly. |
| **Startup Env Validation** | `server/src/config/env.ts` | `validateProductionEnv()` verifies `MONGODB_URI`, `JWT_SECRET` (`>= 32`), and `CSRF_SECRET` (`>= 32`) when `NODE_ENV=production`. |
| **Local Docker & `gcloud` CLIs** | Host PATH check | Neither `docker` nor `gcloud` is currently installed on this Windows machine. |

---

## 2. Required Credentials (Local `.env` / Cloud Run Secrets)

Obtain these locally (never share secrets in chat or commit `.env`):
1. **`MONGODB_URI`**: MongoDB Atlas (`https://www.mongodb.com/cloud/atlas`) — ensure Cloud Run outbound IP access (`0.0.0.0/0` or Atlas peering) is allowed.
2. **`GEMINI_API_KEY` & `GEMINI_MODEL`**: Google AI Studio (`https://aistudio.google.com/apikey`), default `gemini-2.5-flash`.
3. **`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`**: Cloudinary free tier (`https://cloudinary.com/users/register/free`) — required in Cloud Run because container filesystems are ephemeral.
4. **`JWT_SECRET` & `CSRF_SECRET`**: Generate two separate random 64-char hex strings locally.

---

## 3. Potentially Billable Cloud Commands (Requires User Approval Before Running)

Once you install the Google Cloud CLI (`gcloud`), authenticate (`gcloud auth login`), and confirm your GCP project & billing account (Cloud Run, Cloud Build, and Artifact Registry have free tiers but require an active billing account and may incur charges beyond free quotas):

```bash
gcloud config set project <YOUR_PROJECT_ID>
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

gcloud builds submit --tag gcr.io/<YOUR_PROJECT_ID>/traceback-ai

gcloud run deploy traceback-ai \
  --image gcr.io/<YOUR_PROJECT_ID>/traceback-ai \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "NODE_ENV=production,GEMINI_MODEL=gemini-2.5-flash,APP_ORIGIN=<YOUR_CLOUD_RUN_URL>"
```

After deployment, verify `GET <YOUR_CLOUD_RUN_URL>/api/v1/health/ready` returns `200` and execute the full end-to-end test scenario in a fresh incognito browser session before recording the live URL.
