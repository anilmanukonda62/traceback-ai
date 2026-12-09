import mongoose, { type Document, Schema } from 'mongoose';
import { RECOVERY_STATES, type RecoveryState } from '@traceback/shared';

export interface IRecoveryCase extends Document {
  claimId: mongoose.Types.ObjectId;
  lostItemId: mongoose.Types.ObjectId;
  foundItemId: mongoose.Types.ObjectId;
  currentState: RecoveryState;
  handoverMethod?: string;
  handoverLocation?: string;
  handoverScheduledAt?: Date;
  handoverCodeHash?: string;
  recoveredAt?: Date;
  disputeReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RecoveryCaseSchema = new Schema<IRecoveryCase>(
  {
    claimId: {
      type: Schema.Types.ObjectId,
      ref: 'OwnershipClaim',
      required: true,
      unique: true,
      index: true
    },
    lostItemId: { type: Schema.Types.ObjectId, ref: 'LostItem', required: true, index: true },
    foundItemId: { type: Schema.Types.ObjectId, ref: 'FoundItem', required: true, index: true },
    currentState: {
      type: String,
      enum: RECOVERY_STATES,
      default: 'VERIFICATION',
      required: true,
      index: true
    },
    handoverMethod: { type: String, maxlength: 100 },
    handoverLocation: { type: String, maxlength: 200 },
    handoverScheduledAt: { type: Date },
    handoverCodeHash: { type: String, select: false },
    recoveredAt: { type: Date },
    disputeReason: { type: String, maxlength: 500 }
  },
  { timestamps: true }
);

export const RecoveryCase = mongoose.model<IRecoveryCase>('RecoveryCase', RecoveryCaseSchema);
