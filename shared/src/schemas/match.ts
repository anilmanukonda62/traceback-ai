import type { PublicReportDTO } from './report.js';

export interface MatchWeights {
  visualSimilarity: number;
  descriptionSimilarity: number;
  categoryAndAttributes: number;
  locationRelevance: number;
  timeRelevance: number;
}

export interface MatchScoreBreakdown {
  visualSimilarity: number;
  descriptionSimilarity: number;
  categoryAndAttributes: number;
  locationRelevance: number;
  timeRelevance: number;
}

export type MatchConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface MatchCandidateDTO {
  id: string;
  lostItemId: string;
  foundItemId: string;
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
  status: 'NEW' | 'DISMISSED' | 'CLAIM_IN_PROGRESS' | 'CONFIRMED';
  counterpartyReport: PublicReportDTO | null;
  createdAt: string;
}

export interface InvestigationSummaryDTO {
  reportType: 'lost' | 'found';
  reportId: string;
  visionReusedFromCache: boolean;
  visionStatus: 'COMPLETED' | 'FAILED' | 'SKIPPED';
  candidatesEvaluated: number;
  matchesCreatedOrUpdated: number;
  topScore: number | null;
  processingMs: number;
}
