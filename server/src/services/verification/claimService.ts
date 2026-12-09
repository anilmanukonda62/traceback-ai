import type {
  OwnershipClaimDTO,
  VerificationSessionPublicDTO
} from '@traceback/shared';
import type { AuthenticatedUser } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { isStaffRole } from '../../middleware/rbac.js';
import { AIAnalysis } from '../../models/AIAnalysis.js';
import { FoundItem } from '../../models/FoundItem.js';
import { LostItem } from '../../models/LostItem.js';
import { MatchCandidate } from '../../models/MatchCandidate.js';
import { OwnershipClaim, type IOwnershipClaim } from '../../models/OwnershipClaim.js';
import { RecoveryCase, type IRecoveryCase } from '../../models/RecoveryCase.js';
import {
  VerificationSession,
  type IVerificationSession
} from '../../models/VerificationSession.js';
import { VerificationAgent } from '../agents/verificationAgent.js';
import { NotificationAgent } from '../agents/notificationAgent.js';
import { recordAuditLog } from '../auditService.js';
import { toRecoveryCaseDTO } from '../recovery/recoveryStateMachine.js';

export function toVerificationSessionPublicDTO(
  session: IVerificationSession
): VerificationSessionPublicDTO {
  return {
    id: session._id.toString(),
    claimId: session.claimId.toString(),
    questions: session.questions.map((q) => ({
      questionId: q.questionId,
      prompt: q.prompt,
      category: q.category
    })),
    attempts: session.attempts.map((a) => ({
      attemptNumber: a.attemptNumber,
      evaluationScore: a.evaluationScore,
      perQuestionFeedback: a.perQuestionFeedback,
      evaluatedAt: a.evaluatedAt.toISOString()
    })),
    attemptsUsed: session.attemptsUsed,
    maxAttempts: session.maxAttempts,
    isLocked: session.isLocked,
    recommendation: session.recommendation,
    questionSource: session.questionSource
  };
}

export function serializeClaimDTO(
  claim: IOwnershipClaim,
  session: IVerificationSession | null,
  recovery: IRecoveryCase | null
): OwnershipClaimDTO {
  return {
    id: claim._id.toString(),
    matchCandidateId: claim.matchCandidateId.toString(),
    lostItemId: claim.lostItemId.toString(),
    foundItemId: claim.foundItemId.toString(),
    claimantId: claim.claimantId.toString(),
    claimStatus: claim.claimStatus,
    claimNote: claim.claimNote,
    verificationScore: claim.verificationScore,
    reviewDecisionNote: claim.reviewDecisionNote,
    reviewedAt: claim.reviewedAt?.toISOString(),
    verificationSession: session ? toVerificationSessionPublicDTO(session) : null,
    recoveryCase: recovery ? toRecoveryCaseDTO(recovery) : null,
    createdAt: claim.createdAt.toISOString(),
    updatedAt: claim.updatedAt.toISOString()
  };
}

export async function initiateOwnershipClaim(
  matchCandidateId: string,
  claimant: AuthenticatedUser,
  claimNote: string
): Promise<OwnershipClaimDTO> {
  const match = await MatchCandidate.findById(matchCandidateId);
  if (!match) {
    throw new AppError(404, 'MATCH_NOT_FOUND', 'Match candidate not found');
  }

  const existing = await OwnershipClaim.findOne({
    matchCandidateId: match._id,
    claimantId: claimant.id
  });
  if (existing) {
    throw new AppError(409, 'CLAIM_EXISTS', 'You have already initiated a claim for this match');
  }

  const [lostItem, foundItem] = await Promise.all([
    LostItem.findById(match.lostItemId).select('+privateIdentifyingDetails'),
    FoundItem.findById(match.foundItemId).select('+privateIdentifyingDetails')
  ]);

  if (!lostItem || !foundItem) {
    throw new AppError(404, 'REPORT_NOT_FOUND', 'Associated lost or found item not found');
  }

  // Only the lost-item owner (or staff) should claim ownership of a matched found item
  if (
    !isStaffRole(claimant) &&
    lostItem.reporterId &&
    lostItem.reporterId.toString() !== claimant.id
  ) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Only the lost item reporter can initiate an ownership claim on this match'
    );
  }

  const foundAnalysis = foundItem.aiAnalysisId
    ? await AIAnalysis.findById(foundItem.aiAnalysisId)
    : null;

  const claim = await OwnershipClaim.create({
    matchCandidateId: match._id,
    lostItemId: lostItem._id,
    foundItemId: foundItem._id,
    claimantId: claimant.id,
    claimStatus: 'VERIFICATION_PENDING',
    claimNote
  });

  const plan = await VerificationAgent.generateQuestions(lostItem, foundItem, foundAnalysis);

  const session = await VerificationSession.create({
    claimId: claim._id,
    questions: plan.questions,
    questionSource: plan.questionSource
  });

  const recovery = await RecoveryCase.create({
    claimId: claim._id,
    lostItemId: lostItem._id,
    foundItemId: foundItem._id,
    currentState: 'VERIFICATION'
  });

  match.status = 'CLAIM_IN_PROGRESS';
  lostItem.status = 'VERIFICATION';
  foundItem.status = 'VERIFICATION';
  await Promise.all([match.save(), lostItem.save(), foundItem.save()]);

  await recordAuditLog({
    actorId: claimant.id,
    actorRole: claimant.role,
    action: 'OWNERSHIP_CLAIM_INITIATED',
    entityType: 'OwnershipClaim',
    entityId: claim._id.toString(),
    newState: 'VERIFICATION',
    metadata: { matchCandidateId, questionCount: plan.questions.length }
  });

  await Promise.all([
    NotificationAgent.emitDomainEvent({
      eventName: 'OWNERSHIP_CLAIM_CREATED',
      claimId: claim._id.toString(),
      foundItemId: foundItem._id.toString(),
      foundTitle: foundItem.title,
      finderId: foundItem.finderId?.toString()
    }),
    NotificationAgent.emitDomainEvent({
      eventName: 'VERIFICATION_REQUIRED',
      claimId: claim._id.toString(),
      claimantId: claimant.id,
      itemTitle: foundItem.title
    })
  ]);

  return serializeClaimDTO(claim, session, recovery);
}

export async function submitVerificationAttempt(
  claimId: string,
  claimant: AuthenticatedUser,
  answers: Array<{ questionId: string; answer: string }>
): Promise<OwnershipClaimDTO> {
  const claim = await OwnershipClaim.findById(claimId);
  if (!claim) {
    throw new AppError(404, 'CLAIM_NOT_FOUND', 'Ownership claim not found');
  }
  if (claim.claimantId.toString() !== claimant.id && !isStaffRole(claimant)) {
    throw new AppError(403, 'FORBIDDEN', 'Only the claimant can submit verification answers');
  }

  const session = await VerificationSession.findOne({ claimId: claim._id }).select(
    '+questions.expectedAnswerProtected'
  );
  if (!session) {
    throw new AppError(404, 'VERIFICATION_NOT_FOUND', 'Verification session not found');
  }

  if (session.isLocked || session.attemptsUsed >= session.maxAttempts) {
    throw new AppError(
      429,
      'VERIFICATION_LOCKED',
      'Maximum verification attempts reached; claim has been escalated to staff review'
    );
  }

  const evaluation = await VerificationAgent.evaluateAnswers(session.questions, answers);

  session.attemptsUsed += 1;
  session.attempts.push({
    attemptNumber: session.attemptsUsed,
    submittedAnswers: answers,
    evaluationScore: evaluation.evaluationScore,
    perQuestionFeedback: evaluation.perQuestionFeedback,
    evaluatedAt: new Date()
  });
  session.recommendation = evaluation.recommendation;

  if (session.attemptsUsed >= session.maxAttempts && evaluation.recommendation !== 'PASS_SUGGESTED') {
    session.isLocked = true;
  }
  await session.save();

  // Safety rule: Even high verification scores go to STAFF_REVIEW (never unilateral AI approval)
  claim.verificationScore = evaluation.evaluationScore;
  claim.claimStatus =
    evaluation.recommendation === 'PASS_SUGGESTED' ? 'VERIFIED_HIGH' : 'NEEDS_STAFF_REVIEW';
  await claim.save();

  const recovery = await RecoveryCase.findOneAndUpdate(
    { claimId: claim._id },
    { $set: { currentState: 'STAFF_REVIEW' } },
    { new: true }
  );

  await Promise.all([
    LostItem.findByIdAndUpdate(claim.lostItemId, { $set: { status: 'STAFF_REVIEW' } }),
    FoundItem.findByIdAndUpdate(claim.foundItemId, { $set: { status: 'STAFF_REVIEW' } })
  ]);

  await recordAuditLog({
    actorId: claimant.id,
    actorRole: claimant.role,
    action: 'VERIFICATION_ATTEMPT_EVALUATED',
    entityType: 'OwnershipClaim',
    entityId: claim._id.toString(),
    newState: claim.claimStatus,
    metadata: {
      attemptNumber: session.attemptsUsed,
      evaluationScore: evaluation.evaluationScore,
      recommendation: evaluation.recommendation,
      isLocked: session.isLocked
    }
  });

  const foundItemForNotify = await FoundItem.findById(claim.foundItemId);

  await Promise.all([
    NotificationAgent.emitDomainEvent({
      eventName: 'VERIFICATION_COMPLETED',
      claimId: claim._id.toString(),
      claimantId: claim.claimantId.toString(),
      score: evaluation.evaluationScore
    }),
    NotificationAgent.emitDomainEvent({
      eventName: 'REVIEW_REQUIRED',
      claimId: claim._id.toString(),
      itemTitle: foundItemForNotify?.title ?? 'Matched item',
      reason: session.isLocked
        ? 'Verification locked after max attempts'
        : `Verification score ${evaluation.evaluationScore}% (${evaluation.recommendation})`
    })
  ]);

  return serializeClaimDTO(claim, session, recovery);
}

export async function reviewClaimDecision(
  claimId: string,
  reviewer: AuthenticatedUser,
  decision: 'APPROVED' | 'REJECTED' | 'DISPUTED',
  reviewNote: string
): Promise<OwnershipClaimDTO> {
  if (!isStaffRole(reviewer)) {
    throw new AppError(403, 'FORBIDDEN', 'Reviewer or admin role required');
  }

  const claim = await OwnershipClaim.findById(claimId);
  if (!claim) {
    throw new AppError(404, 'CLAIM_NOT_FOUND', 'Ownership claim not found');
  }

  const previousStatus = claim.claimStatus;
  claim.claimStatus = decision;
  claim.reviewerId = reviewer.id as unknown as typeof claim.reviewerId;
  claim.reviewDecisionNote = reviewNote;
  claim.reviewedAt = new Date();
  await claim.save();

  const recovery = await RecoveryCase.findOneAndUpdate(
    { claimId: claim._id },
    {
      $set: {
        currentState: decision,
        ...(decision === 'DISPUTED' ? { disputeReason: reviewNote } : {})
      }
    },
    { new: true }
  );

  await Promise.all([
    LostItem.findByIdAndUpdate(claim.lostItemId, { $set: { status: decision } }),
    FoundItem.findByIdAndUpdate(claim.foundItemId, { $set: { status: decision } }),
    ...(decision === 'APPROVED'
      ? [
          MatchCandidate.findByIdAndUpdate(claim.matchCandidateId, {
            $set: { status: 'CONFIRMED' }
          })
        ]
      : [])
  ]);

  await recordAuditLog({
    actorId: reviewer.id,
    actorRole: reviewer.role,
    action: 'CLAIM_REVIEWED',
    entityType: 'OwnershipClaim',
    entityId: claim._id.toString(),
    previousState: previousStatus,
    newState: decision,
    metadata: { reviewNote }
  });

  const foundForDecision = await FoundItem.findById(claim.foundItemId);
  if (decision === 'APPROVED' || decision === 'REJECTED') {
    await NotificationAgent.emitDomainEvent({
      eventName: decision === 'APPROVED' ? 'CLAIM_APPROVED' : 'CLAIM_REJECTED',
      claimId: claim._id.toString(),
      claimantId: claim.claimantId.toString(),
      finderId: foundForDecision?.finderId?.toString(),
      itemTitle: foundForDecision?.title ?? 'Item'
    });
  } else {
    await NotificationAgent.emitDomainEvent({
      eventName: 'REVIEW_REQUIRED',
      claimId: claim._id.toString(),
      itemTitle: foundForDecision?.title ?? 'Item',
      reason: 'Claim flagged as DISPUTED'
    });
  }

  const session = await VerificationSession.findOne({ claimId: claim._id });
  return serializeClaimDTO(claim, session, recovery);
}
