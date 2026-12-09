import mongoose, { type Document, Schema } from 'mongoose';

export type ClaimStatus =
  | 'INITIATED'
  | 'VERIFICATION_PENDING'
  | 'VERIFIED_HIGH'
  | 'NEEDS_STAFF_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISPUTED'
  | 'CANCELLED';

export interface IOwnershipClaim extends Document {
  matchCandidateId: mongoose.Types.ObjectId;
  lostItemId: mongoose.Types.ObjectId;
  foundItemId: mongoose.Types.ObjectId;
  claimantId: mongoose.Types.ObjectId;
  claimStatus: ClaimStatus;
  claimNote: string;
  verificationScore: number | null;
  reviewerId?: mongoose.Types.ObjectId;
  reviewDecisionNote?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const OwnershipClaimSchema = new Schema<IOwnershipClaim>(
  {
    matchCandidateId: {
      type: Schema.Types.ObjectId,
      ref: 'MatchCandidate',
      required: true,
      index: true
    },
    lostItemId: { type: Schema.Types.ObjectId, ref: 'LostItem', required: true, index: true },
    foundItemId: { type: Schema.Types.ObjectId, ref: 'FoundItem', required: true, index: true },
    claimantId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    claimStatus: {
      type: String,
      enum: [
        'INITIATED',
        'VERIFICATION_PENDING',
        'VERIFIED_HIGH',
        'NEEDS_STAFF_REVIEW',
        'APPROVED',
        'REJECTED',
        'DISPUTED',
        'CANCELLED'
      ],
      default: 'VERIFICATION_PENDING',
      index: true
    },
    claimNote: { type: String, required: true, trim: true, maxlength: 800 },
    verificationScore: { type: Number, min: 0, max: 100, default: null },
    reviewerId: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewDecisionNote: { type: String, maxlength: 1000 },
    reviewedAt: { type: Date }
  },
  { timestamps: true }
);

OwnershipClaimSchema.index({ matchCandidateId: 1, claimantId: 1 }, { unique: true });

export const OwnershipClaim = mongoose.model<IOwnershipClaim>(
  'OwnershipClaim',
  OwnershipClaimSchema
);
