import { Router } from 'express';
import type {
  AgentExecutionDTO,
  ApiResponse,
  InvestigationRecordDTO
} from '@traceback/shared';
import { AppError } from '../middleware/errorHandler.js';
import { assertValidObjectId, getParamString } from '../middleware/validate.js';
import { AgentExecution, type IAgentExecution } from '../models/AgentExecution.js';
import { Investigation } from '../models/Investigation.js';

export const investigationsRouter = Router();

export function toAgentExecutionDTO(doc: IAgentExecution): AgentExecutionDTO {
  return {
    id: doc._id.toString(),
    investigationId: doc.investigationId.toString(),
    agentName: doc.agentName,
    stepOrder: doc.stepOrder,
    status: doc.status,
    attemptCount: doc.attemptCount,
    inputSummary: doc.inputSummary,
    outputSummary: doc.outputSummary,
    toolsCalled: doc.toolsCalled,
    latencyMs: doc.latencyMs,
    errorMessage: doc.errorMessage,
    createdAt: doc.createdAt.toISOString()
  };
}

investigationsRouter.get('/report/:type/:id', async (req, res, next) => {
  try {
    const type = getParamString(req.params.type);
    const id = assertValidObjectId(req.params.id, 'report ID');
    if (type !== 'lost' && type !== 'found') {
      throw new AppError(400, 'INVALID_REPORT_TYPE', 'Report type must be "lost" or "found"');
    }

    const investigations = await Investigation.find({
      triggerReportType: type,
      triggerReportId: id
    })
      .sort({ startedAt: -1 })
      .limit(5);

    const invIds = investigations.map((i) => i._id);
    const executions = invIds.length
      ? await AgentExecution.find({ investigationId: { $in: invIds } }).sort({
          stepOrder: 1,
          createdAt: 1
        })
      : [];

    const execMap = new Map<string, AgentExecutionDTO[]>();
    for (const ex of executions) {
      const key = ex.investigationId.toString();
      const list = execMap.get(key) ?? [];
      list.push(toAgentExecutionDTO(ex));
      execMap.set(key, list);
    }

    const data: InvestigationRecordDTO[] = investigations.map((inv) => ({
      id: inv._id.toString(),
      triggerReportType: inv.triggerReportType,
      triggerReportId: inv.triggerReportId.toString(),
      status: inv.status,
      currentStep: inv.currentStep,
      candidateCount: inv.candidateCount,
      summary: inv.summary,
      startedAt: inv.startedAt.toISOString(),
      completedAt: inv.completedAt?.toISOString(),
      executions: execMap.get(inv._id.toString()) ?? []
    }));

    const response: ApiResponse<InvestigationRecordDTO[]> = { success: true, data };
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});
