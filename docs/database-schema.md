# Database Schema Documentation (MongoDB + Mongoose)

TRACEBACK AI uses 13 MongoDB collections introduced across three controlled waves:

## Wave 1 (Core Matching)
1. **`LostItems`**: `reporterId`, `reporterAlias`, `title`, `category` (idx), `description`, `imageAssetIds[]`, `aiAnalysisId`, `locationLabel`, `geoCoordinates`, `lostAt` (idx), `privateIdentifyingDetails` (`select: false`), `status` (idx), `isDemoData`. Compound index: `{ category: 1, status: 1, lostAt: -1 }`.
2. **`FoundItems`**: Symmetric structure plus `finderId`, `finderAlias`, `foundAt` (idx), and `custodyInfo`. Compound index: `{ category: 1, status: 1, foundAt: -1 }`.
3. **`ImageAssets`**: `storageProvider` (`cloudinary` | `local`), `publicId`, `url`, `localFilename`, `mimeType`, `sizeBytes`, `sha256Hash` (idx), `width`, `height`.
4. **`AIAnalyses`**: `imageAssetId` (idx), `imageHash` (idx), `modelUsed`, `promptVersion`, `status`, `extractedAttributes`, `confidenceScore`, `errorMessage`, `latencyMs`. Compound index: `{ imageHash: 1, promptVersion: 1, status: 1 }`.
5. **`MatchCandidates`**: `lostItemId`, `foundItemId`, `overallScore` (idx), `scoreBreakdown`, `weightsUsed`, `supportingEvidence[]`, `contradictoryEvidence[]`, `hasCriticalContradiction`, `confidenceLevel`, `uncertaintyNote`, `explanation`, `recommendedAction`, `status`. Unique compound index: `{ lostItemId: 1, foundItemId: 1 }`.

## Wave 2 (Auth, Verification & Recovery)
6. **`Users`**: `name`, `email` (unique idx), `passwordHash` (`select: false`), `role` (`user` | `reviewer` | `admin`), `isActive`.
7. **`OwnershipClaims`**: `matchCandidateId`, `lostItemId`, `foundItemId`, `claimantId`, `claimStatus` (idx), `claimNote`, `verificationScore`, `reviewerId`, `reviewDecisionNote`, `reviewedAt`. Unique compound index: `{ matchCandidateId: 1, claimantId: 1 }`.
8. **`VerificationSessions`**: `claimId` (unique idx), `questions[]` (`expectedAnswerProtected` marked `select: false`), `attempts[]`, `attemptsUsed`, `maxAttempts`, `isLocked`, `recommendation`, `questionSource`.
9. **`RecoveryCases`**: `claimId` (unique idx), `lostItemId`, `foundItemId`, `currentState` (13 states, idx), `handoverMethod`, `handoverLocation`, `handoverScheduledAt`, `handoverCodeHash` (`select: false`), `recoveredAt`, `disputeReason`.
10. **`AuditLogs`**: `actorId` (idx), `actorRole`, `action` (idx), `entityType` (idx), `entityId` (idx), `previousState`, `newState`, `metadata` (sanitized), `createdAt` (idx `-1`).

## Wave 3 (Multi-Agent Telemetry & Notifications)
11. **`Investigations`**: `triggerReportType`, `triggerReportId` (idx), `status` (idx), `currentStep`, `candidateCount`, `summary`, `startedAt`, `completedAt`.
12. **`AgentExecutions`**: `investigationId` (idx), `agentName`, `stepOrder`, `status`, `attemptCount`, `inputSummary`, `outputSummary`, `toolsCalled[]`, `latencyMs`, `errorMessage`.
13. **`Notifications`**: `userId` (idx), `type`, `title`, `message`, `relatedEntityType`, `relatedEntityId`, `isRead` (idx), `dedupKey`. Partial unique index: `{ userId: 1, dedupKey: 1 }` where `dedupKey` is a string.
