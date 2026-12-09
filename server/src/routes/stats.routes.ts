import { Router } from 'express';
import type { ApiResponse, CommandCentreStatsDTO } from '@traceback/shared';
import { AgentExecution } from '../models/AgentExecution.js';
import { AIAnalysis } from '../models/AIAnalysis.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { MatchCandidate } from '../models/MatchCandidate.js';
import { OwnershipClaim } from '../models/OwnershipClaim.js';
import { RecoveryCase } from '../models/RecoveryCase.js';
import { toAgentExecutionDTO } from './investigations.routes.js';

export const statsRouter = Router();

statsRouter.get('/overview', async (_req, res, next) => {
  try {
    const [
      totalLostReports,
      totalFoundReports,
      potentialMatches,
      pendingClaims,
      verifiedRecoveries,
      totalAgentExecutions,
      completedVisionAnalyses,
      recentExecDocs
    ] = await Promise.all([
      LostItem.countDocuments(),
      FoundItem.countDocuments(),
      MatchCandidate.countDocuments({ hasCriticalContradiction: false, overallScore: { $gte: 45 } }),
      OwnershipClaim.countDocuments({
        claimStatus: { $in: ['INITIATED', 'VERIFICATION_PENDING', 'VERIFIED_HIGH', 'NEEDS_STAFF_REVIEW'] }
      }),
      RecoveryCase.countDocuments({ currentState: 'RECOVERED' }),
      AgentExecution.countDocuments(),
      AIAnalysis.countDocuments({ status: 'COMPLETED' }),
      AgentExecution.find().sort({ createdAt: -1 }).limit(12)
    ]);

    const payload: CommandCentreStatsDTO = {
      totalLostReports,
      totalFoundReports,
      potentialMatches,
      pendingClaims,
      verifiedRecoveries,
      totalAgentExecutions,
      completedVisionAnalyses,
      recentExecutions: recentExecDocs.map(toAgentExecutionDTO)
    };

    const response: ApiResponse<CommandCentreStatsDTO> = {
      success: true,
      data: payload
    };
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});
