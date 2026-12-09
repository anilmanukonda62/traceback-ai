import type { IAIAnalysis } from '../../models/AIAnalysis.js';
import { AIAnalysis } from '../../models/AIAnalysis.js';
import { FoundItem, type IFoundItem } from '../../models/FoundItem.js';
import { LostItem, type ILostItem } from '../../models/LostItem.js';
import { MatchCandidate, type IMatchCandidate } from '../../models/MatchCandidate.js';
import { areCategoriesCompatible } from '../matching/contradictionGate.js';
import { evaluateHybridMatch, type MatchableItemInput } from '../matching/hybridMatcher.js';
import type { MatchingAgentResult, ReportType } from './types.js';

const CLOSED_REPORT_STATUSES = ['RECOVERED', 'CANCELLED', 'EXPIRED', 'REJECTED'];
const MAX_CANDIDATES_PER_RUN = 25;

function toMatchableInput(
  reportType: ReportType,
  item: ILostItem | IFoundItem,
  analysis: IAIAnalysis | null
): MatchableItemInput {
  const occurredAt =
    reportType === 'lost' ? (item as ILostItem).lostAt : (item as IFoundItem).foundAt;
  return {
    id: item._id.toString(),
    title: item.title,
    category: item.category,
    description: item.description,
    locationLabel: item.locationLabel,
    geoCoordinates: item.geoCoordinates,
    occurredAt,
    visualAttributes: analysis?.status === 'COMPLETED' ? analysis.extractedAttributes : null,
    visionConfidence: analysis?.status === 'COMPLETED' ? analysis.confidenceScore : 0
  };
}

/**
 * MatchingAgent: Pre-filters opposite-type reports, runs the Hybrid Matching Engine
 * + Contradiction Gate, and persists deduplicated ranked MatchCandidates.
 */
export async function runMatchingAgent(
  reportType: ReportType,
  sourceReport: ILostItem | IFoundItem,
  sourceAnalysis: IAIAnalysis | null
): Promise<MatchingAgentResult> {
  const sourceInput = toMatchableInput(reportType, sourceReport, sourceAnalysis);

  const candidates =
    reportType === 'lost'
      ? await FoundItem.find({ status: { $nin: CLOSED_REPORT_STATUSES } })
          .sort({ foundAt: -1 })
          .limit(MAX_CANDIDATES_PER_RUN)
      : await LostItem.find({ status: { $nin: CLOSED_REPORT_STATUSES } })
          .sort({ lostAt: -1 })
          .limit(MAX_CANDIDATES_PER_RUN);

  const analysisIds = candidates
    .map((c) => c.aiAnalysisId)
    .filter((id): id is NonNullable<typeof id> => Boolean(id));

  const analyses = analysisIds.length
    ? await AIAnalysis.find({ _id: { $in: analysisIds } })
    : [];
  const analysisMap = new Map(analyses.map((a) => [a._id.toString(), a]));

  const savedMatches: IMatchCandidate[] = [];
  let candidatesEvaluated = 0;

  // Sort compatible categories first and limit Gemini semantic pairwise calls to top promising pairs
  const orderedCandidates = [...candidates].sort((a, b) => {
    const aCompat = areCategoriesCompatible(sourceReport.category, a.category) ? 1 : 0;
    const bCompat = areCategoriesCompatible(sourceReport.category, b.category) ? 1 : 0;
    return bCompat - aCompat;
  });

  for (const candidate of orderedCandidates) {
    candidatesEvaluated++;
    const candidateAnalysis = candidate.aiAnalysisId
      ? analysisMap.get(candidate.aiAnalysisId.toString()) ?? null
      : null;
    const candidateType: ReportType = reportType === 'lost' ? 'found' : 'lost';
    const candidateInput = toMatchableInput(candidateType, candidate, candidateAnalysis);

    const lostInput = reportType === 'lost' ? sourceInput : candidateInput;
    const foundInput = reportType === 'found' ? sourceInput : candidateInput;

    const evaluation = await evaluateHybridMatch(lostInput, foundInput, {
      useGeminiRefinement: candidatesEvaluated <= 5
    });

    // Store meaningful candidates (>= 20) or contradicted pairs that matched by text so users see why they were flagged
    if (evaluation.overallScore < 20 && !evaluation.hasCriticalContradiction) {
      continue;
    }

    const lostItemId = reportType === 'lost' ? sourceReport._id : candidate._id;
    const foundItemId = reportType === 'found' ? sourceReport._id : candidate._id;

    const upserted = await MatchCandidate.findOneAndUpdate(
      { lostItemId, foundItemId },
      {
        $set: {
          overallScore: evaluation.overallScore,
          scoreBreakdown: evaluation.scoreBreakdown,
          weightsUsed: evaluation.weightsUsed,
          supportingEvidence: evaluation.supportingEvidence,
          contradictoryEvidence: evaluation.contradictoryEvidence,
          hasCriticalContradiction: evaluation.hasCriticalContradiction,
          confidenceLevel: evaluation.confidenceLevel,
          uncertaintyNote: evaluation.uncertaintyNote,
          explanation: evaluation.explanation,
          recommendedAction: evaluation.recommendedAction
        },
        $setOnInsert: {
          status: 'NEW'
        }
      },
      { upsert: true, new: true }
    );

    if (upserted) {
      savedMatches.push(upserted);
    }
  }

  savedMatches.sort((a, b) => b.overallScore - a.overallScore);
  const topScore = savedMatches.length > 0 ? savedMatches[0].overallScore : null;
  const hasViableMatch = savedMatches.some(
    (m) => m.overallScore >= 45 && !m.hasCriticalContradiction
  );

  if (hasViableMatch && sourceReport.status === 'SUBMITTED') {
    sourceReport.status = 'POTENTIAL_MATCH';
    await sourceReport.save();
  }

  return {
    candidatesEvaluated,
    matchesCreatedOrUpdated: savedMatches.length,
    topScore,
    matches: savedMatches
  };
}
