import mongoose, { type Document, Schema } from 'mongoose';
import type {
  MatchConfidenceLevel,
  MatchScoreBreakdown,
  MatchWeights
} from '@traceback/shared';

export interface IMatchCandidate extends Document {
  lostItemId: mongoose.Types.ObjectId;
  foundItemId: mongoose.Types.ObjectId;
  overallScore: number;
  scoreBreakdown: MatchScoreBreakdown;
  weightsUsed: MatchWeights;
  supportingEvidence: string[];
  contradictoryEvidence: string[];
  hasCriticalContradiction: boolean;
  confidenceLevel: MatchConfidenceLevel;
  uncertaintyNote: string;
  explanation: string;
  recommendedAction: string;
  status: 'NEW' | 'DISMISSED' | 'CLAIM_IN_PROGRESS' | 'CONFIRMED';
  createdAt: Date;
  updatedAt: Date;
}

const ScoreSchema = new Schema(
  {
    visualSimilarity: { type: Number, required: true, min: 0, max: 100 },
    descriptionSimilarity: { type: Number, required: true, min: 0, max: 100 },
    categoryAndAttributes: { type: Number, required: true, min: 0, max: 100 },
    locationRelevance: { type: Number, required: true, min: 0, max: 100 },
    timeRelevance: { type: Number, required: true, min: 0, max: 100 }
  },
  { _id: false }
);

const MatchCandidateSchema = new Schema<IMatchCandidate>(
  {
    lostItemId: { type: Schema.Types.ObjectId, ref: 'LostItem', required: true, index: true },
    foundItemId: { type: Schema.Types.ObjectId, ref: 'FoundItem', required: true, index: true },
    overallScore: { type: Number, required: true, min: 0, max: 100, index: true },
    scoreBreakdown: { type: ScoreSchema, required: true },
    weightsUsed: { type: ScoreSchema, required: true },
    supportingEvidence: { type: [String], default: [] },
    contradictoryEvidence: { type: [String], default: [] },
    hasCriticalContradiction: { type: Boolean, default: false },
    confidenceLevel: { type: String, enum: ['HIGH', 'MEDIUM', 'LOW'], required: true },
    uncertaintyNote: { type: String, default: '' },
    explanation: { type: String, required: true },
    recommendedAction: { type: String, required: true },
    status: {
      type: String,
      enum: ['NEW', 'DISMISSED', 'CLAIM_IN_PROGRESS', 'CONFIRMED'],
      default: 'NEW'
    }
  },
  { timestamps: true }
);

MatchCandidateSchema.index({ lostItemId: 1, foundItemId: 1 }, { unique: true });

export const MatchCandidate = mongoose.model<IMatchCandidate>(
  'MatchCandidate',
  MatchCandidateSchema
);
