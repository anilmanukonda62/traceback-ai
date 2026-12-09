import type { InvestigationSummaryDTO } from '@traceback/shared';
import { logger } from '../../config/logger.js';
import { AgentExecution } from '../../models/AgentExecution.js';
import { FoundItem } from '../../models/FoundItem.js';
import { Investigation } from '../../models/Investigation.js';
import { LostItem } from '../../models/LostItem.js';
import { runInvestigationAgent } from './investigationAgent.js';
import { runMatchingAgent } from './matchingAgent.js';
import { NotificationAgent } from './notificationAgent.js';
import type { ReportType } from './types.js';
import { runVisionAgent } from './visionAgent.js';

const activeLocks = new Set<string>();

/**
 * Lightweight deterministic backend orchestrator.
 * Executes VisionAgent -> InvestigationAgent -> MatchingAgent -> NotificationAgent,
 * persists real Investigation & AgentExecution traces, and dispatches deduplicated domain alerts.
 */
export async function orchestrateReportInvestigation(
  reportType: ReportType,
  reportId: string
): Promise<InvestigationSummaryDTO> {
  const lockKey = `${reportType}:${reportId}`;
  if (activeLocks.has(lockKey)) {
    throw new Error(`Investigation already in progress for ${lockKey}`);
  }

  activeLocks.add(lockKey);
  const startedAt = Date.now();

  const report =
    reportType === 'lost'
      ? await LostItem.findById(reportId)
      : await FoundItem.findById(reportId);

  if (!report) {
    activeLocks.delete(lockKey);
    throw new Error(`Report ${lockKey} not found`);
  }

  const investigation = await Investigation.create({
    triggerReportType: reportType,
    triggerReportId: report._id,
    status: 'RUNNING',
    currentStep: 'VISION_AGENT',
    startedAt: new Date()
  });

  try {
    if (report.status === 'SUBMITTED') {
      report.status = 'ANALYSING';
      await report.save();
    }

    // Step 1: VisionAgent
    const visionStart = Date.now();
    const visionResult = await runVisionAgent(reportType, report);
    await AgentExecution.create({
      investigationId: investigation._id,
      agentName: 'VisionAgent',
      stepOrder: 1,
      status: visionResult.status,
      attemptCount: 1,
      inputSummary: `report=${lockKey}, imageCount=${report.imageAssetIds.length}`,
      outputSummary:
        visionResult.status === 'COMPLETED'
          ? `Extracted ${visionResult.analysis?.extractedAttributes?.subCategory ?? 'object'} (cached=${visionResult.reusedFromCache})`
          : visionResult.status === 'SKIPPED'
            ? 'No images attached'
            : `Vision failed: ${visionResult.analysis?.errorMessage ?? 'unknown'}`,
      toolsCalled: ['ImageMetadataService', 'GeminiVisionService', 'AnalysisPersistenceService'],
      latencyMs: Date.now() - visionStart,
      errorMessage: visionResult.analysis?.errorMessage
    });

    // Step 2: InvestigationAgent
    investigation.currentStep = 'INVESTIGATION_AGENT';
    await investigation.save();
    const invStart = Date.now();
    const plan = runInvestigationAgent(reportType, report, visionResult.analysis);
    await AgentExecution.create({
      investigationId: investigation._id,
      agentName: 'InvestigationAgent',
      stepOrder: 2,
      status: 'COMPLETED',
      attemptCount: 1,
      inputSummary: `report=${lockKey}, visionStatus=${visionResult.status}`,
      outputSummary: plan.summary,
      toolsCalled: ['ReportRetrievalService', 'EvidenceCompletenessService'],
      latencyMs: Date.now() - invStart
    });

    // Step 3: MatchingAgent
    investigation.currentStep = 'MATCHING_AGENT';
    await investigation.save();
    const matchStart = Date.now();
    const matchingResult = await runMatchingAgent(reportType, report, visionResult.analysis);
    await AgentExecution.create({
      investigationId: investigation._id,
      agentName: 'MatchingAgent',
      stepOrder: 3,
      status: 'COMPLETED',
      attemptCount: 1,
      inputSummary: `strategy=${plan.strategy}, category=${report.category}`,
      outputSummary: `Evaluated ${matchingResult.candidatesEvaluated} candidate(s); stored ${matchingResult.matchesCreatedOrUpdated} match(es); topScore=${matchingResult.topScore ?? 'none'}`,
      toolsCalled: ['DatabaseSearchService', 'LocationTimeRelevanceService', 'HybridSimilarityEngine'],
      latencyMs: Date.now() - matchStart
    });

    // Step 4: NotificationAgent
    investigation.currentStep = 'NOTIFICATION_AGENT';
    await investigation.save();
    const notifStart = Date.now();
    const viableMatches = matchingResult.matches.filter(
      (m) => m.overallScore >= 45 && !m.hasCriticalContradiction
    );

    let sentTotal = 0;
    let dedupTotal = 0;
    let skippedTotal = 0;
    let failedTotal = 0;

    for (const m of viableMatches) {
      const [lostDoc, foundDoc] = await Promise.all([
        LostItem.findById(m.lostItemId),
        FoundItem.findById(m.foundItemId)
      ]);
      const res = await NotificationAgent.emitDomainEvent({
        eventName: 'MATCH_CANDIDATE_CREATED',
        lostItemId: m.lostItemId.toString(),
        lostTitle: lostDoc?.title ?? 'Lost item',
        lostOwnerId: lostDoc?.reporterId?.toString(),
        foundItemId: m.foundItemId.toString(),
        foundTitle: foundDoc?.title ?? 'Found item',
        foundOwnerId: foundDoc?.finderId?.toString(),
        score: m.overallScore
      });
      sentTotal += res.sentCount;
      dedupTotal += res.deduplicatedCount;
      skippedTotal += res.skippedByPreferenceCount;
      failedTotal += res.failedCount;
    }

    const invStatus = visionResult.status === 'FAILED' ? 'PARTIAL_FAILURE' : 'COMPLETED';
    const ownerId =
      reportType === 'lost'
        ? (report as { reporterId?: { toString(): string } }).reporterId?.toString()
        : (report as { finderId?: { toString(): string } }).finderId?.toString();

    if (viableMatches.length === 0 || invStatus === 'PARTIAL_FAILURE') {
      const updRes = await NotificationAgent.emitDomainEvent({
        eventName: 'INVESTIGATION_UPDATED',
        reportType,
        reportId,
        ownerId,
        status: invStatus,
        matchCount: viableMatches.length
      });
      sentTotal += updRes.sentCount;
      dedupTotal += updRes.deduplicatedCount;
      skippedTotal += updRes.skippedByPreferenceCount;
      failedTotal += updRes.failedCount;
    }

    await AgentExecution.create({
      investigationId: investigation._id,
      agentName: 'NotificationAgent',
      stepOrder: 4,
      status: failedTotal > 0 && sentTotal === 0 ? 'FAILED' : 'COMPLETED',
      attemptCount: 1,
      inputSummary: `viableMatches=${viableMatches.length}, report=${lockKey}`,
      outputSummary: `sent=${sentTotal}, deduplicated=${dedupTotal}, skippedByPref=${skippedTotal}, failed=${failedTotal}`,
      toolsCalled: ['PreferenceService', 'DeduplicationService', 'InAppNotificationDispatcher'],
      latencyMs: Date.now() - notifStart
    });

    if (report.status === 'ANALYSING') {
      report.status = viableMatches.length > 0 ? 'POTENTIAL_MATCH' : 'SUBMITTED';
      await report.save();
    }

    investigation.status = invStatus;
    investigation.currentStep = 'DONE';
    investigation.candidateCount = matchingResult.candidatesEvaluated;
    investigation.summary = `Evaluated ${matchingResult.candidatesEvaluated} candidate(s), ${matchingResult.matchesCreatedOrUpdated} match(es) persisted.`;
    investigation.completedAt = new Date();
    await investigation.save();

    const summary: InvestigationSummaryDTO = {
      reportType,
      reportId,
      visionReusedFromCache: visionResult.reusedFromCache,
      visionStatus: visionResult.status,
      candidatesEvaluated: matchingResult.candidatesEvaluated,
      matchesCreatedOrUpdated: matchingResult.matchesCreatedOrUpdated,
      topScore: matchingResult.topScore,
      processingMs: Date.now() - startedAt
    };

    logger.info('Completed report investigation pipeline', summary);
    return summary;
  } catch (err) {
    investigation.status = 'FAILED';
    investigation.summary = err instanceof Error ? err.message : 'Investigation failed';
    investigation.completedAt = new Date();
    await investigation.save();
    throw err;
  } finally {
    activeLocks.delete(lockKey);
  }
}
