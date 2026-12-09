import mongoose, { type Document, Schema } from 'mongoose';

export interface IInvestigation extends Document {
  triggerReportType: 'lost' | 'found';
  triggerReportId: mongoose.Types.ObjectId;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_FAILURE' | 'FAILED';
  currentStep: string;
  candidateCount: number;
  summary: string;
  startedAt: Date;
  completedAt?: Date;
}

const InvestigationSchema = new Schema<IInvestigation>({
  triggerReportType: { type: String, enum: ['lost', 'found'], required: true },
  triggerReportId: { type: Schema.Types.ObjectId, required: true, index: true },
  status: {
    type: String,
    enum: ['QUEUED', 'RUNNING', 'COMPLETED', 'PARTIAL_FAILURE', 'FAILED'],
    default: 'QUEUED',
    index: true
  },
  currentStep: { type: String, default: 'INIT' },
  candidateCount: { type: Number, default: 0 },
  summary: { type: String, default: '' },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date }
});

InvestigationSchema.index({ triggerReportType: 1, triggerReportId: 1, startedAt: -1 });

export const Investigation = mongoose.model<IInvestigation>('Investigation', InvestigationSchema);
