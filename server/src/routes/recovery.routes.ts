import { Router } from 'express';
import { TransitionRecoverySchema, type ApiResponse, type RecoveryCaseDTO } from '@traceback/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { isStaffRole } from '../middleware/rbac.js';
import { assertValidObjectId, validateRequest } from '../middleware/validate.js';
import { FoundItem } from '../models/FoundItem.js';
import { OwnershipClaim } from '../models/OwnershipClaim.js';
import { RecoveryCase } from '../models/RecoveryCase.js';
import {
  toRecoveryCaseDTO,
  transitionRecoveryCase
} from '../services/recovery/recoveryStateMachine.js';

export const recoveryRouter = Router();

recoveryRouter.get('/:claimId', requireAuth, async (req, res, next) => {
  try {
    const claimId = assertValidObjectId(req.params.claimId, 'claim ID');
    const recovery = await RecoveryCase.findOne({ claimId }).select('+handoverCodeHash');
    if (!recovery) {
      throw new AppError(404, 'RECOVERY_NOT_FOUND', 'Recovery case not found');
    }

    const [claim, found] = await Promise.all([
      OwnershipClaim.findById(claimId),
      FoundItem.findById(recovery.foundItemId)
    ]);

    const allowed =
      isStaffRole(req.user!) ||
      claim?.claimantId.toString() === req.user!.id ||
      found?.finderId?.toString() === req.user!.id;

    if (!allowed) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorised to view this recovery case');
    }

    const response: ApiResponse<RecoveryCaseDTO> = {
      success: true,
      data: toRecoveryCaseDTO(recovery)
    };
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});

recoveryRouter.patch(
  '/:claimId/transition',
  requireAuth,
  validateRequest({ body: TransitionRecoverySchema }),
  async (req, res, next) => {
    try {
      const claimId = assertValidObjectId(req.params.claimId, 'claim ID');
      const updated = await transitionRecoveryCase(claimId, req.user!, req.body);
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);
