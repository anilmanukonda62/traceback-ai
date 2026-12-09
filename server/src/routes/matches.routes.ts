import { Router } from 'express';
import mongoose from 'mongoose';
import type { ApiResponse, MatchCandidateDTO } from '@traceback/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { assertOwnerOrStaff, isStaffRole } from '../middleware/rbac.js';
import { assertValidObjectId, getParamString } from '../middleware/validate.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { MatchCandidate } from '../models/MatchCandidate.js';
import { toMatchCandidateDTO } from '../serializers/itemSerializer.js';
import { hydrateReportsToPublicDTOs } from '../serializers/reportHydrator.js';

export const matchesRouter = Router();

matchesRouter.get('/report/:type/:id', requireAuth, async (req, res, next) => {
  try {
    const type = getParamString(req.params.type);
    const id = assertValidObjectId(req.params.id, 'report ID');
    if (type !== 'lost' && type !== 'found') {
      throw new AppError(400, 'INVALID_REPORT_TYPE', 'Report type must be "lost" or "found"');
    }

    const source =
      type === 'lost' ? await LostItem.findById(id) : await FoundItem.findById(id);
    if (!source) {
      throw new AppError(404, 'REPORT_NOT_FOUND', 'Report not found');
    }
    const ownerId =
      type === 'lost'
        ? (source as { reporterId?: mongoose.Types.ObjectId }).reporterId
        : (source as { finderId?: mongoose.Types.ObjectId }).finderId;
    assertOwnerOrStaff(ownerId, req.user!);

    const query = type === 'lost' ? { lostItemId: id } : { foundItemId: id };
    const matches = await MatchCandidate.find(query).sort({ overallScore: -1 });

    const counterpartyIds = matches.map((m) =>
      type === 'lost' ? m.foundItemId : m.lostItemId
    );
    const counterpartyType = type === 'lost' ? 'found' : 'lost';

    const counterparties =
      counterpartyIds.length === 0
        ? []
        : counterpartyType === 'found'
          ? await FoundItem.find({ _id: { $in: counterpartyIds } })
          : await LostItem.find({ _id: { $in: counterpartyIds } });

    const counterpartyDTOs = await hydrateReportsToPublicDTOs(counterpartyType, counterparties);
    const dtoMap = new Map(counterpartyDTOs.map((dto) => [dto.id, dto]));

    const result: MatchCandidateDTO[] = matches.map((m) => {
      const targetId = (type === 'lost' ? m.foundItemId : m.lostItemId).toString();
      return toMatchCandidateDTO(m, dtoMap.get(targetId) ?? null);
    });

    const response: ApiResponse<MatchCandidateDTO[]> = {
      success: true,
      data: result
    };
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = assertValidObjectId(req.params.id, 'match ID');
    const match = await MatchCandidate.findById(id);
    if (!match) {
      throw new AppError(404, 'MATCH_NOT_FOUND', 'Match candidate not found');
    }

    const [lost, found] = await Promise.all([
      LostItem.findById(match.lostItemId),
      FoundItem.findById(match.foundItemId)
    ]);

    const isInvolved =
      isStaffRole(req.user!) ||
      lost?.reporterId?.toString() === req.user!.id ||
      found?.finderId?.toString() === req.user!.id;

    if (!isInvolved) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorised to inspect this match candidate');
    }

    const [foundDTO] = found ? await hydrateReportsToPublicDTOs('found', [found]) : [null];
    res.status(200).json({
      success: true,
      data: toMatchCandidateDTO(match, foundDTO ?? null)
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.post('/:id/dismiss', requireAuth, async (req, res, next) => {
  try {
    const id = assertValidObjectId(req.params.id, 'match ID');
    const match = await MatchCandidate.findById(id);
    if (!match) {
      throw new AppError(404, 'MATCH_NOT_FOUND', 'Match candidate not found');
    }

    const [lost, found] = await Promise.all([
      LostItem.findById(match.lostItemId),
      FoundItem.findById(match.foundItemId)
    ]);

    const isInvolved =
      isStaffRole(req.user!) ||
      lost?.reporterId?.toString() === req.user!.id ||
      found?.finderId?.toString() === req.user!.id;

    if (!isInvolved) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorised to dismiss this match candidate');
    }

    match.status = 'DISMISSED';
    await match.save();

    res.status(200).json({
      success: true,
      data: toMatchCandidateDTO(match, null)
    });
  } catch (err) {
    next(err);
  }
});
