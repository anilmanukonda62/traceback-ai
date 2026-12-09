import type {
  ExtractedVisualAttributesDTO,
  ItemCategory,
  MatchConfidenceLevel,
  MatchScoreBreakdown,
  MatchWeights
} from '@traceback/shared';
import { logger } from '../../config/logger.js';
import { getAiProvider } from '../ai/geminiClient.js';
import { areCategoriesCompatible, evaluateContradictions } from './contradictionGate.js';
import { evaluateLocationRelevance, evaluateTimeRelevance, type GeoPoint } from './geoTimeScore.js';
import { getConfiguredMatchWeights } from './weights.js';

export interface MatchableItemInput {
  id: string;
  title: string;
  category: ItemCategory;
  description: string;
  locationLabel: string;
  geoCoordinates?: GeoPoint;
  occurredAt: Date;
  visualAttributes: ExtractedVisualAttributesDTO | null;
  visionConfidence: number;
}

export interface HybridMatchEvaluation {
  overallScore: number;
  scoreBreakdown: MatchScoreBreakdown;
  weightsUsed: MatchWeights;
  supportingEvidence: string[];
  contradictoryEvidence: string[];
  hasCriticalContradiction: boolean;
  confidenceLevel: MatchConfidenceLevel;
  uncertaintyNote: string;
  explanation: string;
  recommendedAction: string;
}

const STOPWORDS = new Set([
  'the', 'and', 'with', 'for', 'from', 'that', 'this', 'was', 'were', 'near',
  'lost', 'found', 'item', 'very', 'some', 'have', 'into', 'inside', 'around'
]);

export function tokenizeText(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t))
  );
}

function computeTokenSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared++;
  }
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : Math.round((shared / union) * 100);
}

function normalizeList(items: string[] | undefined): Set<string> {
  return new Set(
    (items ?? [])
      .map((s) => s.toLowerCase().trim())
      .filter((s) => s.length > 0)
  );
}

function computeDeterministicVisualScore(
  lostVis: ExtractedVisualAttributesDTO | null,
  foundVis: ExtractedVisualAttributesDTO | null,
  supporting: string[]
): { score: number; hasBothImages: boolean } {
  if (!lostVis || !foundVis) {
    return { score: 35, hasBothImages: false };
  }

  let points = 0;
  let maxPoints = 0;

  // Primary colors (35 pts)
  maxPoints += 35;
  const lc = normalizeList(lostVis.primaryColors);
  const fc = normalizeList(foundVis.primaryColors);
  const sharedColors = [...lc].filter((c) => fc.has(c));
  if (sharedColors.length > 0) {
    points += 35;
    supporting.push(`Matching primary colour(s): ${sharedColors.join(', ')}`);
  }

  // Sub-category / object type (25 pts)
  maxPoints += 25;
  if (lostVis.objectCategory === foundVis.objectCategory) {
    points += 15;
    if (
      lostVis.subCategory.toLowerCase() === foundVis.subCategory.toLowerCase() ||
      lostVis.subCategory.toLowerCase().includes(foundVis.subCategory.toLowerCase()) ||
      foundVis.subCategory.toLowerCase().includes(lostVis.subCategory.toLowerCase())
    ) {
      points += 10;
      supporting.push(`Matching visual sub-type (${lostVis.subCategory})`);
    }
  }

  // Brand or material (20 pts)
  maxPoints += 20;
  if (
    lostVis.brandOrLogo &&
    foundVis.brandOrLogo &&
    lostVis.brandOrLogo.toLowerCase() === foundVis.brandOrLogo.toLowerCase()
  ) {
    points += 15;
    supporting.push(`Matching visible brand: ${lostVis.brandOrLogo}`);
  }
  if (
    lostVis.material &&
    foundVis.material &&
    lostVis.material.toLowerCase() === foundVis.material.toLowerCase()
  ) {
    points += 5;
    supporting.push(`Matching material: ${lostVis.material}`);
  }

  // Markings & distinctive features token overlap (20 pts)
  maxPoints += 20;
  const lostFeatTokens = tokenizeText(
    [...lostVis.visibleMarkings, ...lostVis.distinctiveFeatures, ...lostVis.textOnObject].join(' ')
  );
  const foundFeatTokens = tokenizeText(
    [...foundVis.visibleMarkings, ...foundVis.distinctiveFeatures, ...foundVis.textOnObject].join(' ')
  );
  const featSim = computeTokenSimilarity(lostFeatTokens, foundFeatTokens);
  points += Math.round((featSim / 100) * 20);
  if (featSim >= 30) {
    supporting.push('Overlapping distinctive visual features or markings');
  }

  return {
    score: Math.min(100, Math.round((points / maxPoints) * 100)),
    hasBothImages: true
  };
}

function computeCategoryAndAttributeScore(
  lost: MatchableItemInput,
  found: MatchableItemInput,
  supporting: string[]
): number {
  let score = 0;
  if (lost.category === found.category) {
    score += 70;
    supporting.push(`Exact category match (${lost.category})`);
  } else if (areCategoriesCompatible(lost.category, found.category)) {
    score += 35;
  }

  const lostAttrs = tokenizeText(
    `${lost.title} ${lost.visualAttributes?.material ?? ''} ${lost.visualAttributes?.shape ?? ''}`
  );
  const foundAttrs = tokenizeText(
    `${found.title} ${found.visualAttributes?.material ?? ''} ${found.visualAttributes?.shape ?? ''}`
  );
  const attrSim = computeTokenSimilarity(lostAttrs, foundAttrs);
  score += Math.round((attrSim / 100) * 30);

  return Math.min(100, score);
}

export async function evaluateHybridMatch(
  lost: MatchableItemInput,
  found: MatchableItemInput,
  options?: {
    weights?: Partial<MatchWeights>;
    useGeminiRefinement?: boolean;
  }
): Promise<HybridMatchEvaluation> {
  const weightsUsed = getConfiguredMatchWeights(options?.weights);
  const supportingEvidence: string[] = [];
  const uncertaintyParts: string[] = [];

  const locationEval = evaluateLocationRelevance(
    lost.geoCoordinates,
    found.geoCoordinates,
    lost.locationLabel,
    found.locationLabel
  );
  if (locationEval.supportingNote) supportingEvidence.push(locationEval.supportingNote);
  if (locationEval.uncertaintyNote) uncertaintyParts.push(locationEval.uncertaintyNote);

  const timeEval = evaluateTimeRelevance(lost.occurredAt, found.occurredAt);
  if (timeEval.supportingNote) supportingEvidence.push(timeEval.supportingNote);
  if (timeEval.uncertaintyNote) uncertaintyParts.push(timeEval.uncertaintyNote);

  const visualDet = computeDeterministicVisualScore(
    lost.visualAttributes,
    found.visualAttributes,
    supportingEvidence
  );
  if (!visualDet.hasBothImages) {
    uncertaintyParts.push(
      'One or both items lack completed AI vision analysis; visual score uses conservative baseline'
    );
  }

  const lostDescTokens = tokenizeText(`${lost.title} ${lost.description}`);
  const foundDescTokens = tokenizeText(`${found.title} ${found.description}`);
  const tokenDescScore = computeTokenSimilarity(lostDescTokens, foundDescTokens);
  const combinedDescScore = Math.min(100, Math.round(tokenDescScore * 1.4));
  if (combinedDescScore >= 40) {
    supportingEvidence.push('Strong keyword overlap in item descriptions');
  }

  const categoryAttrScore = computeCategoryAndAttributeScore(lost, found, supportingEvidence);

  const contradictionCheck = evaluateContradictions({
    lostCategory: lost.category,
    foundCategory: found.category,
    lostVisual: lost.visualAttributes,
    foundVisual: found.visualAttributes,
    lostVisionConfidence: lost.visionConfidence,
    foundVisionConfidence: found.visionConfidence,
    locationContradiction: locationEval.contradictionNote,
    timeContradiction: timeEval.contradictionNote
  });

  let finalVisualScore = visualDet.score;
  let finalDescScore = combinedDescScore;
  let geminiExplanation: string | null = null;

  const preliminaryWeighted =
    (finalVisualScore * weightsUsed.visualSimilarity +
      finalDescScore * weightsUsed.descriptionSimilarity +
      categoryAttrScore * weightsUsed.categoryAndAttributes +
      locationEval.score * weightsUsed.locationRelevance +
      timeEval.score * weightsUsed.timeRelevance) /
    100;

  const aiProvider = getAiProvider();
  const shouldUseGemini =
    (options?.useGeminiRefinement ?? true) &&
    !contradictionCheck.hasCriticalContradiction &&
    preliminaryWeighted >= 30 &&
    aiProvider.isConfigured();

  if (shouldUseGemini) {
    try {
      const semantic = await aiProvider.compareItems({
        lostTitle: lost.title,
        lostCategory: lost.category,
        lostDescription: lost.description,
        lostVisualSummary: lost.visualAttributes?.descriptionSummary ?? null,
        foundTitle: found.title,
        foundCategory: found.category,
        foundDescription: found.description,
        foundVisualSummary: found.visualAttributes?.descriptionSummary ?? null
      });

      finalVisualScore = Math.round((visualDet.score + semantic.visualSimilarityScore) / 2);
      finalDescScore = Math.round((combinedDescScore + semantic.descriptionSimilarityScore) / 2);
      for (const obs of semantic.supportingObservations) {
        if (!supportingEvidence.includes(obs)) supportingEvidence.push(obs);
      }
      for (const con of semantic.contradictoryObservations) {
        if (!contradictionCheck.contradictoryEvidence.includes(con)) {
          contradictionCheck.contradictoryEvidence.push(con);
        }
      }
      uncertaintyParts.push(semantic.confidenceNote);
      geminiExplanation = semantic.explanationSummary;
    } catch (err) {
      logger.warn('Gemini semantic match comparison skipped due to error', {
        error: err instanceof Error ? err.message : String(err)
      });
      uncertaintyParts.push('Gemini semantic refinement unavailable; scored with deterministic rules');
    }
  }

  const scoreBreakdown: MatchScoreBreakdown = {
    visualSimilarity: finalVisualScore,
    descriptionSimilarity: finalDescScore,
    categoryAndAttributes: categoryAttrScore,
    locationRelevance: locationEval.score,
    timeRelevance: timeEval.score
  };

  const rawOverall =
    (scoreBreakdown.visualSimilarity * weightsUsed.visualSimilarity +
      scoreBreakdown.descriptionSimilarity * weightsUsed.descriptionSimilarity +
      scoreBreakdown.categoryAndAttributes * weightsUsed.categoryAndAttributes +
      scoreBreakdown.locationRelevance * weightsUsed.locationRelevance +
      scoreBreakdown.timeRelevance * weightsUsed.timeRelevance) /
    100;

  const overallScore = Math.min(
    contradictionCheck.scoreCap,
    Math.max(0, Math.round(rawOverall))
  );

  let confidenceLevel: MatchConfidenceLevel = 'LOW';
  if (!contradictionCheck.hasCriticalContradiction) {
    if (overallScore >= 72 && visualDet.hasBothImages) {
      confidenceLevel = 'HIGH';
    } else if (overallScore >= 48) {
      confidenceLevel = 'MEDIUM';
    }
  }

  const recommendedAction = contradictionCheck.hasCriticalContradiction
    ? 'LIKELY_FALSE_MATCH_REVIEW_CONTRADICTIONS'
    : overallScore >= 65
      ? 'INITIATE_OWNERSHIP_VERIFICATION'
      : overallScore >= 45
        ? 'INSPECT_EVIDENCE_AND_VERIFY'
        : 'LOW_RELEVANCE_KEEP_MONITORING';

  const explanation =
    geminiExplanation ??
    (contradictionCheck.hasCriticalContradiction
      ? `Score capped at ${overallScore}% due to critical contradiction(s): ${contradictionCheck.contradictoryEvidence.join('; ')}.`
      : supportingEvidence.length > 0
        ? `Hybrid score ${overallScore}% based on: ${supportingEvidence.slice(0, 3).join('; ')}.`
        : `Low heuristic overlap (${overallScore}%) across available attributes.`);

  return {
    overallScore,
    scoreBreakdown,
    weightsUsed,
    supportingEvidence,
    contradictoryEvidence: contradictionCheck.contradictoryEvidence,
    hasCriticalContradiction: contradictionCheck.hasCriticalContradiction,
    confidenceLevel,
    uncertaintyNote:
      uncertaintyParts.length > 0
        ? uncertaintyParts.join(' | ')
        : 'All core evidence dimensions available',
    explanation,
    recommendedAction
  };
}
