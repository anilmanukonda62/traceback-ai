import { Router } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@traceback/shared';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { requireRole } from '../middleware/rbac.js';
import { assertValidObjectId, validateRequest } from '../middleware/validate.js';
import { AuditLog } from '../models/AuditLog.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { OwnershipClaim } from '../models/OwnershipClaim.js';
import { RecoveryCase } from '../models/RecoveryCase.js';
import { User } from '../models/User.js';
import { VerificationSession } from '../models/VerificationSession.js';
import { hydrateReportsToPublicDTOs } from '../serializers/reportHydrator.js';
import { recordAuditLog } from '../services/auditService.js';
import { serializeClaimDTO } from '../services/verification/claimService.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('reviewer', 'admin'));

adminRouter.get('/review-queue', async (_req, res, next) => {
  try {
    const claims = await OwnershipClaim.find({
      claimStatus: {
        $in: ['VERIFICATION_PENDING', 'VERIFIED_HIGH', 'NEEDS_STAFF_REVIEW', 'APPROVED', 'DISPUTED']
      }
    }).sort({ updatedAt: -1 });

    const claimIds = claims.map((c) => c._id);
    const lostIds = claims.map((c) => c.lostItemId);
    const foundIds = claims.map((c) => c.foundItemId);

    const [sessions, recoveries, lostItems, foundItems] = await Promise.all([
      VerificationSession.find({ claimId: { $in: claimIds } }),
      RecoveryCase.find({ claimId: { $in: claimIds } }),
      LostItem.find({ _id: { $in: lostIds } }),
      FoundItem.find({ _id: { $in: foundIds } })
    ]);

    const [lostDTOs, foundDTOs] = await Promise.all([
      hydrateReportsToPublicDTOs('lost', lostItems),
      hydrateReportsToPublicDTOs('found', foundItems)
    ]);

    const sessionMap = new Map(sessions.map((s) => [s.claimId.toString(), s]));
    const recoveryMap = new Map(recoveries.map((r) => [r.claimId.toString(), r]));
    const lostMap = new Map(lostDTOs.map((l) => [l.id, l]));
    const foundMap = new Map(foundDTOs.map((f) => [f.id, f]));

    const queue = claims.map((c) => ({
      claim: serializeClaimDTO(
        c,
        sessionMap.get(c._id.toString()) ?? null,
        recoveryMap.get(c._id.toString()) ?? null
      ),
      lostReport: lostMap.get(c.lostItemId.toString()) ?? null,
      foundReport: foundMap.get(c.foundItemId.toString()) ?? null
    }));

    res.status(200).json({ success: true, data: queue });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100);
    const data = logs.map((l) => ({
      id: l._id.toString(),
      actorId: l.actorId?.toString(),
      actorRole: l.actorRole,
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      previousState: l.previousState,
      newState: l.newState,
      createdAt: l.createdAt.toISOString()
    }));
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  '/users/:id/role',
  requireRole('admin'),
  validateRequest({ body: z.object({ role: z.enum(USER_ROLES) }) }),
  async (req, res, next) => {
    try {
      const id = assertValidObjectId(req.params.id, 'user ID');
      const user = await User.findById(id);
      if (!user) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
      }
      const previousRole = user.role;
      user.role = req.body.role;
      await user.save();

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'USER_ROLE_CHANGED',
        entityType: 'User',
        entityId: id,
        previousState: previousRole,
        newState: req.body.role
      });

      res.status(200).json({
        success: true,
        data: { id: user._id.toString(), role: user.role }
      });
    } catch (err) {
      next(err);
    }
  }
);
