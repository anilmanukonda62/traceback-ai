import type { InvestigationSummaryDTO } from '@traceback/shared';
import type { IAIAnalysis } from '../../models/AIAnalysis.js';
import type { IFoundItem } from '../../models/FoundItem.js';
import type { ILostItem } from '../../models/LostItem.js';
import type { IMatchCandidate } from '../../models/MatchCandidate.js';

export type ReportType = 'lost' | 'found';

export interface VisionAgentResult {
  analysis: IAIAnalysis | null;
  reusedFromCache: boolean;
  status: 'COMPLETED' | 'FAILED' | 'SKIPPED';
}

export interface MatchingAgentResult {
  candidatesEvaluated: number;
  matchesCreatedOrUpdated: number;
  topScore: number | null;
  matches: IMatchCandidate[];
}

export interface OrchestratorContext {
  reportType: ReportType;
  report: ILostItem | IFoundItem;
}

export type OrchestratorResult = InvestigationSummaryDTO;
