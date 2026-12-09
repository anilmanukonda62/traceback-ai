import { Router } from 'express';
import {
  CreateClaimSchema,
  ReviewClaimSchema,
  SubmitVerificationAnswersSchema,
  type ApiResponse,
  type OwnershipClaimDTO
} from '@traceback/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { verificationRateLimiter } from '../middleware/rateLimiter.js';
import { isStaffRole, requireRole } from '../middleware/rbac.js';
import { assertValidObjectId, validateRequest } from '../middleware/validate.js';
import { OwnershipClaim } from '../models/OwnershipClaim.js';
import { RecoveryCase } from '../models/RecoveryCase.js';
import { VerificationSession } from '../models/VerificationSession.js';
import {
  initiateOwnershipClaim,
  reviewClaimDecision,
  serializeClaimDTO,
  submitVerificationAttempt
} from '../services/verification/claimService.js';

export const claimsRouter = Router();

claimsRouter.post(
  '/',
  requireAuth,
  validateRequest({ body: CreateClaimSchema }),
  async (req, res, next) => {
    try {
      const claim = await initiateOwnershipClaim(
        req.body.matchCandidateId,
        req.user!,
        req.body.claimNote
      );
      const response: ApiResponse<OwnershipClaimDTO> = { success: true, data: claim };
      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }
);

claimsRouter.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const claims = await OwnershipClaim.find({ claimantId: req.user!.id }).sort({
      createdAt: -1
    });
    const claimIds = claims.map((c) => c._id);
    const [sessions, recoveries] = await Promise.all([
      VerificationSession.find({ claimId: { $in: claimIds } }),
      RecoveryCase.find({ claimId: { $in: claimIds } })
    ]);

    const sessionMap = new Map(sessions.map((s) => [s.claimId.toString(), s]));
    const recoveryMap = new Map(recoveries.map((r) => [r.claimId.toString(), r]));

    const data = claims.map((c) =>
      serializeClaimDTO(
        c,
        sessionMap.get(c._id.toString()) ?? null,
        recoveryMap.get(c._id.toString()) ?? null
      )
    );
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

claimsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const id = assertValidObjectId(req.params.id, 'claim ID');
    const claim = await OwnershipClaim.findById(id);
    if (!claim) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Ownership claim not found');
    }

    if (claim.claimantId.toString() !== req.user!.id && !isStaffRole(req.user!)) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorised to view this claim');
    }

    const [session, recovery] = await Promise.all([
      VerificationSession.findOne({ claimId: claim._id }),
      RecoveryCase.findOne({ claimId: claim._id })
    ]);

    res.status(200).json({
      success: true,
      data: serializeClaimDTO(claim, session, recovery)
    });
  } catch (err) {
    next(err);
  }
});

claimsRouter.post(
  '/:id/verify',
  requireAuth,
  verificationRateLimiter,
  validateRequest({ body: SubmitVerificationAnswersSchema }),
  async (req, res, next) => {
    try {
      const id = assertValidObjectId(req.params.id, 'claim ID');
      const updated = await submitVerificationAttempt(id, req.user!, req.body.answers);
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

claimsRouter.post(
  '/:id/review',
  requireAuth,
  requireRole('reviewer', 'admin'),
  validateRequest({ body: ReviewClaimSchema }),
  async (req, res, next) => {
    try {
      const id = assertValidObjectId(req.params.id, 'claim ID');
      const reviewed = await reviewClaimDecision(
        id,
        req.user!,
        req.body.decision,
        req.body.reviewNote
      );
      res.status(200).json({ success: true, data: reviewed });
    } catch (err) {
      next(err);
    }
  }
);
