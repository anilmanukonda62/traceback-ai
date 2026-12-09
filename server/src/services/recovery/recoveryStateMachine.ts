import crypto from 'node:crypto';
import {
  isValidRecoveryTransition,
  type RecoveryCaseDTO,
  type RecoveryState
} from '@traceback/shared';
import type { AuthenticatedUser } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { isStaffRole } from '../../middleware/rbac.js';
import { FoundItem } from '../../models/FoundItem.js';
import { LostItem } from '../../models/LostItem.js';
import { OwnershipClaim } from '../../models/OwnershipClaim.js';
import { RecoveryCase, type IRecoveryCase } from '../../models/RecoveryCase.js';
import { NotificationAgent } from '../agents/notificationAgent.js';
import { recordAuditLog } from '../auditService.js';

export interface TransitionRecoveryInput {
  nextState: RecoveryState;
  handoverMethod?: string;
  handoverLocation?: string;
  handoverScheduledAt?: string;
  handoverCode?: string;
  reason?: string;
}

const STAFF_ONLY_TARGET_STATES = new Set<RecoveryState>([
  'APPROVED',
  'REJECTED',
  'STAFF_REVIEW'
]);

function hashHandoverCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim()).digest('hex');
}

export function toRecoveryCaseDTO(doc: IRecoveryCase): RecoveryCaseDTO {
  return {
    id: doc._id.toString(),
    claimId: doc.claimId.toString(),
    lostItemId: doc.lostItemId.toString(),
    foundItemId: doc.foundItemId.toString(),
    currentState: doc.currentState,
    handoverMethod: doc.handoverMethod,
    handoverLocation: doc.handoverLocation,
    handoverScheduledAt: doc.handoverScheduledAt?.toISOString(),
    hasHandoverCode: Boolean(doc.handoverCodeHash),
    recoveredAt: doc.recoveredAt?.toISOString(),
    disputeReason: doc.disputeReason,
    updatedAt: doc.updatedAt.toISOString()
  };
}

export async function transitionRecoveryCase(
  claimId: string,
  actor: AuthenticatedUser,
  input: TransitionRecoveryInput
): Promise<RecoveryCaseDTO> {
  const recovery = await RecoveryCase.findOne({ claimId }).select('+handoverCodeHash');
  if (!recovery) {
    throw new AppError(404, 'RECOVERY_NOT_FOUND', 'Recovery case not found');
  }

  const claim = await OwnershipClaim.findById(claimId);
  const foundItem = await FoundItem.findById(recovery.foundItemId);
  const isStaff = isStaffRole(actor);
  const isClaimant = claim?.claimantId.toString() === actor.id;
  const isFinder = foundItem?.finderId?.toString() === actor.id;

  if (!isStaff && !isClaimant && !isFinder) {
    throw new AppError(403, 'FORBIDDEN', 'Not authorised to access this recovery case');
  }

  if (!isValidRecoveryTransition(recovery.currentState, input.nextState)) {
    throw new AppError(
      400,
      'INVALID_STATE_TRANSITION',
      `Cannot transition recovery case from ${recovery.currentState} to ${input.nextState}`
    );
  }

  if (STAFF_ONLY_TARGET_STATES.has(input.nextState) && !isStaff) {
    throw new AppError(
      403,
      'FORBIDDEN',
      `Transition to ${input.nextState} requires reviewer or admin authorisation`
    );
  }

  if (input.nextState === 'HANDOVER_SCHEDULED' && !isStaff && !isFinder) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Only authorised staff or the item finder can schedule handover'
    );
  }

  if (input.nextState === 'RECOVERED') {
    if (!isStaff && !isFinder) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Only authorised staff or the item custodian/finder can confirm recovery'
      );
    }
    if (recovery.handoverCodeHash) {
      if (!input.handoverCode || hashHandoverCode(input.handoverCode) !== recovery.handoverCodeHash) {
        throw new AppError(400, 'INVALID_HANDOVER_CODE', 'Handover confirmation code does not match');
      }
    }
  }

  const previousState = recovery.currentState;
  recovery.currentState = input.nextState;

  if (input.handoverMethod) recovery.handoverMethod = input.handoverMethod;
  if (input.handoverLocation) recovery.handoverLocation = input.handoverLocation;
  if (input.handoverScheduledAt) {
    recovery.handoverScheduledAt = new Date(input.handoverScheduledAt);
  }
  if (input.nextState === 'HANDOVER_SCHEDULED' && input.handoverCode) {
    recovery.handoverCodeHash = hashHandoverCode(input.handoverCode);
  }
  if (input.nextState === 'DISPUTED' && input.reason) {
    recovery.disputeReason = input.reason;
  }
  if (input.nextState === 'RECOVERED') {
    recovery.recoveredAt = new Date();
  }

  await recovery.save();

  // Synchronize LostItem, FoundItem, and Claim status
  await Promise.all([
    LostItem.findByIdAndUpdate(recovery.lostItemId, { $set: { status: input.nextState } }),
    FoundItem.findByIdAndUpdate(recovery.foundItemId, { $set: { status: input.nextState } }),
    ...(claim && input.nextState === 'DISPUTED'
      ? [
          OwnershipClaim.findByIdAndUpdate(claim._id, {
            $set: { claimStatus: 'DISPUTED' }
          })
        ]
      : [])
  ]);

  await recordAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'RECOVERY_STATE_TRANSITIONED',
    entityType: 'RecoveryCase',
    entityId: recovery._id.toString(),
    previousState,
    newState: input.nextState,
    metadata: {
      claimId,
      reason: input.reason
    }
  });

  if (claim) {
    if (input.nextState === 'HANDOVER_SCHEDULED') {
      await NotificationAgent.emitDomainEvent({
        eventName: 'HANDOVER_SCHEDULED',
        claimId,
        claimantId: claim.claimantId.toString(),
        finderId: foundItem?.finderId?.toString(),
        handoverLocation: recovery.handoverLocation
      });
    } else if (input.nextState === 'RECOVERED') {
      await NotificationAgent.emitDomainEvent({
        eventName: 'ITEM_RECOVERED',
        claimId,
        claimantId: claim.claimantId.toString(),
        finderId: foundItem?.finderId?.toString(),
        itemTitle: foundItem?.title ?? 'Item'
      });
    } else if (input.nextState === 'DISPUTED') {
      await NotificationAgent.emitDomainEvent({
        eventName: 'REVIEW_REQUIRED',
        claimId,
        itemTitle: foundItem?.title ?? 'Item',
        reason: input.reason ?? 'Recovery case disputed'
      });
    }
  }

  return toRecoveryCaseDTO(recovery);
}
