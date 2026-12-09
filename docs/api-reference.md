# API Reference (`/api/v1`)

All endpoints return `{ success: boolean, data?: T, meta?: { page, limit, total }, error?: { code, message, details? } }`.
All mutating requests (`POST`, `PATCH`, `PUT`, `DELETE`) require the `X-CSRF-Token` header matching the `XSRF-TOKEN` cookie.

## Health
- `GET /api/v1/health` — Liveness & dependency configuration summary.
- `GET /api/v1/health/ready` — Readiness probe (`200` when MongoDB is connected, `503` otherwise).

## Authentication & Profile
- `GET /api/v1/auth/csrf-token` — Issues `XSRF-TOKEN` cookie and returns `{ csrfToken }`.
- `POST /api/v1/auth/register` — Registers a user (role forced to `'user'`). Rate-limited.
- `POST /api/v1/auth/login` — Authenticates credentials and sets `httpOnly` JWT cookie. Rate-limited.
- `POST /api/v1/auth/logout` — Clears session cookie.
- `GET /api/v1/auth/me` *(Auth)* — Returns authenticated user profile.
- `PATCH /api/v1/auth/me` *(Auth)* — Updates profile display name.

## Image Uploads
- `POST /api/v1/uploads/image` *(Auth, Rate-limited)* — Multipart `image` (max 5 MB; JPEG/PNG/WEBP magic-byte verified). Computes SHA-256 hash and stores to Cloudinary or local dev storage.
- `GET /api/v1/uploads/files/:filename` — Serves locally stored development images safely.

## Lost & Found Reports
- `POST /api/v1/lost-items` *(Auth)* — Creates lost report and triggers investigation pipeline.
- `GET /api/v1/lost-items` — Paginated public list (`page`, `limit`, `category`, `q`). Strips `privateIdentifyingDetails` and exact coordinates.
- `GET /api/v1/lost-items/:id` — Public report detail + attached `AIAnalysis`.
- `PATCH /api/v1/lost-items/:id` *(Owner or Staff)* — Updates report fields.
- `DELETE /api/v1/lost-items/:id` *(Owner or Staff)* — Cancels report (`CANCELLED`).
- `POST /api/v1/lost-items/:id/investigate` *(Owner or Staff, Rate-limited)* — Re-runs `VisionAgent` → `InvestigationAgent` → `MatchingAgent`.
- `POST /api/v1/found-items`, `GET /api/v1/found-items`, `GET /api/v1/found-items/:id`, `PATCH /api/v1/found-items/:id`, `DELETE /api/v1/found-items/:id`, `POST /api/v1/found-items/:id/investigate` — Symmetric found-item endpoints.

## Matching & Investigations
- `GET /api/v1/matches/report/:type/:id` *(Involved Owner or Staff)* — Ranked `MatchCandidateDTO[]` with score breakdown, supporting/contradictory evidence, and uncertainty notes.
- `GET /api/v1/matches/:id` *(Involved Owner or Staff)* — Single match detail.
- `POST /api/v1/matches/:id/dismiss` *(Involved Owner or Staff)* — Dismisses match candidate.
- `GET /api/v1/investigations/report/:type/:id` — Returns `Investigation` runs and real `AgentExecution` step traces.

## Ownership Claims, Verification & Recovery
- `POST /api/v1/claims` *(Auth, Lost Owner or Staff)* — Initiates ownership claim, generates private verification questions, creates `RecoveryCase`.
- `GET /api/v1/claims/mine` *(Auth)* — Lists claims submitted by current user.
- `GET /api/v1/claims/:id` *(Claimant or Staff)* — Returns claim, public verification questions/attempts (never `expectedAnswerProtected`), and recovery state.
- `POST /api/v1/claims/:id/verify` *(Claimant, Rate-limited)* — Submits verification answers (max 3 attempts before lock).
- `POST /api/v1/claims/:id/review` *(Reviewer or Admin)* — Records `APPROVED`, `REJECTED`, or `DISPUTED` decision.
- `GET /api/v1/recovery/:claimId` *(Claimant, Finder, or Staff)* — Returns `RecoveryCase` status.
- `PATCH /api/v1/recovery/:claimId/transition` *(Role-validated)* — Executes validated state transitions (`HANDOVER_SCHEDULED`, `RECOVERED`, `DISPUTED`, etc.) and writes `AuditLog`.

## Notifications, Telemetry & Admin
- `GET /api/v1/notifications` *(Auth)* — Returns user's notifications.
- `PATCH /api/v1/notifications/:id/read` & `PATCH /api/v1/notifications/read-all` *(Auth)* — Marks notifications read.
- `GET /api/v1/stats/overview` — Live database counts and recent `AgentExecution` telemetry.
- `GET /api/v1/admin/review-queue` *(Reviewer or Admin)* — Pending claims with side-by-side reports.
- `GET /api/v1/admin/audit-logs` *(Reviewer or Admin)* — Recent immutable audit logs.
- `PATCH /api/v1/admin/users/:id/role` *(Admin)* — Updates user role.
