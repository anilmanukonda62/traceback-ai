import mongoose, { type Document, Schema } from 'mongoose';
import type { AgentExecutionStatus, AgentName } from '@traceback/shared';

export interface IAgentExecution extends Document {
  investigationId: mongoose.Types.ObjectId;
  agentName: AgentName;
  stepOrder: number;
  status: AgentExecutionStatus;
  attemptCount: number;
  inputSummary: string;
  outputSummary: string;
  toolsCalled: string[];
  latencyMs: number;
  errorMessage?: string;
  createdAt: Date;
}

const AgentExecutionSchema = new Schema<IAgentExecution>(
  {
    investigationId: {
      type: Schema.Types.ObjectId,
      ref: 'Investigation',
      required: true,
      index: true
    },
    agentName: {
      type: String,
      enum: [
        'VisionAgent',
        'InvestigationAgent',
        'MatchingAgent',
        'VerificationAgent',
        'NotificationAgent',
        'Orchestrator'
      ],
      required: true
    },
    stepOrder: { type: Number, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'SKIPPED'],
      required: true
    },
    attemptCount: { type: Number, default: 1 },
    inputSummary: { type: String, required: true },
    outputSummary: { type: String, required: true },
    toolsCalled: { type: [String], default: [] },
    latencyMs: { type: Number, default: 0 },
    errorMessage: { type: String }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AgentExecutionSchema.index({ createdAt: -1 });

export const AgentExecution = mongoose.model<IAgentExecution>(
  'AgentExecution',
  AgentExecutionSchema
);
