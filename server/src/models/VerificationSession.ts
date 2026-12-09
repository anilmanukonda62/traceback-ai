import mongoose, { type Document, Schema } from 'mongoose';

export interface IVerificationQuestion {
  questionId: string;
  prompt: string;
  category: string;
  expectedAnswerProtected: string;
  weight: number;
}

export interface IVerificationAttempt {
  attemptNumber: number;
  submittedAnswers: Array<{ questionId: string; answer: string }>;
  evaluationScore: number;
  perQuestionFeedback: Array<{
    questionId: string;
    matched: boolean;
    feedback: string;
  }>;
  evaluatedAt: Date;
}

export interface IVerificationSession extends Document {
  claimId: mongoose.Types.ObjectId;
  questions: IVerificationQuestion[];
  attempts: IVerificationAttempt[];
  attemptsUsed: number;
  maxAttempts: number;
  isLocked: boolean;
  recommendation: 'PASS_SUGGESTED' | 'STAFF_REVIEW_REQUIRED' | 'FAIL_SUGGESTED' | 'PENDING';
  questionSource: 'gemini' | 'deterministic_evidence';
  createdAt: Date;
  updatedAt: Date;
}

const QuestionSchema = new Schema<IVerificationQuestion>(
  {
    questionId: { type: String, required: true },
    prompt: { type: String, required: true },
    category: { type: String, required: true },
    expectedAnswerProtected: { type: String, required: true, select: false },
    weight: { type: Number, default: 1 }
  },
  { _id: false }
);

const AttemptSchema = new Schema<IVerificationAttempt>(
  {
    attemptNumber: { type: Number, required: true },
    submittedAnswers: [
      {
        questionId: { type: String, required: true },
        answer: { type: String, required: true },
        _id: false
      }
    ],
    evaluationScore: { type: Number, required: true, min: 0, max: 100 },
    perQuestionFeedback: [
      {
        questionId: { type: String, required: true },
        matched: { type: Boolean, required: true },
        feedback: { type: String, required: true },
        _id: false
      }
    ],
    evaluatedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const VerificationSessionSchema = new Schema<IVerificationSession>(
  {
    claimId: {
      type: Schema.Types.ObjectId,
      ref: 'OwnershipClaim',
      required: true,
      unique: true,
      index: true
    },
    questions: { type: [QuestionSchema], required: true },
    attempts: { type: [AttemptSchema], default: [] },
    attemptsUsed: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, default: 3, min: 1 },
    isLocked: { type: Boolean, default: false },
    recommendation: {
      type: String,
      enum: ['PASS_SUGGESTED', 'STAFF_REVIEW_REQUIRED', 'FAIL_SUGGESTED', 'PENDING'],
      default: 'PENDING'
    },
    questionSource: {
      type: String,
      enum: ['gemini', 'deterministic_evidence'],
      required: true
    }
  },
  { timestamps: true }
);

export const VerificationSession = mongoose.model<IVerificationSession>(
  'VerificationSession',
  VerificationSessionSchema
);
