import { z } from 'zod';
import { RECOVERY_STATES, type RecoveryState } from '../recoveryStates.js';

export const CreateClaimSchema = z.object({
  matchCandidateId: z.string().min(1, 'Match candidate ID is required'),
  claimNote: z.string().trim().min(5, 'Briefly explain why this item is yours').max(800)
});

export const SubmitVerificationAnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        answer: z.string().trim().min(1, 'Answer cannot be empty').max(500)
      })
    )
    .min(1, 'At least one answer is required')
});

export const ReviewClaimSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED', 'DISPUTED']),
  reviewNote: z.string().trim().min(3, 'Review decision note is required').max(1000)
});

export const TransitionRecoverySchema = z.object({
  nextState: z.enum(RECOVERY_STATES),
  handoverMethod: z.string().trim().max(100).optional(),
  handoverLocation: z.string().trim().max(200).optional(),
  handoverScheduledAt: z.string().datetime().optional(),
  handoverCode: z.string().trim().min(4).max(20).optional(),
  reason: z.string().trim().max(500).optional()
});

export interface VerificationQuestionPublicDTO {
  questionId: string;
  prompt: string;
  category: string;
}

export interface VerificationAttemptDTO {
  attemptNumber: number;
  evaluationScore: number;
  perQuestionFeedback: Array<{
    questionId: string;
    matched: boolean;
    feedback: string;
  }>;
  evaluatedAt: string;
}

export interface VerificationSessionPublicDTO {
  id: string;
  claimId: string;
  questions: VerificationQuestionPublicDTO[];
  attempts: VerificationAttemptDTO[];
  attemptsUsed: number;
  maxAttempts: number;
  isLocked: boolean;
  recommendation: 'PASS_SUGGESTED' | 'STAFF_REVIEW_REQUIRED' | 'FAIL_SUGGESTED' | 'PENDING';
  questionSource: 'gemini' | 'deterministic_evidence';
}

export interface RecoveryCaseDTO {
  id: string;
  claimId: string;
  lostItemId: string;
  foundItemId: string;
  currentState: RecoveryState;
  handoverMethod?: string;
  handoverLocation?: string;
  handoverScheduledAt?: string;
  hasHandoverCode: boolean;
  recoveredAt?: string;
  disputeReason?: string;
  updatedAt: string;
}

export interface OwnershipClaimDTO {
  id: string;
  matchCandidateId: string;
  lostItemId: string;
  foundItemId: string;
  claimantId: string;
  claimStatus: string;
  claimNote: string;
  verificationScore: number | null;
  reviewDecisionNote?: string;
  reviewedAt?: string;
  verificationSession: VerificationSessionPublicDTO | null;
  recoveryCase: RecoveryCaseDTO | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogDTO {
  id: string;
  actorId?: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  previousState?: string;
  newState?: string;
  createdAt: string;
}
