import mongoose, { type Document, Schema } from 'mongoose';
import { ITEM_CATEGORIES, type ExtractedVisualAttributesDTO } from '@traceback/shared';

export interface IAIAnalysis extends Document {
  imageAssetId: mongoose.Types.ObjectId;
  imageHash: string;
  modelUsed: string;
  promptVersion: string;
  status: 'COMPLETED' | 'FAILED';
  extractedAttributes: ExtractedVisualAttributesDTO | null;
  confidenceScore: number;
  errorMessage?: string;
  latencyMs: number;
  createdAt: Date;
}

const ExtractedAttributesSchema = new Schema(
  {
    objectCategory: { type: String, enum: ITEM_CATEGORIES, required: true },
    subCategory: { type: String, required: true },
    primaryColors: { type: [String], default: [] },
    secondaryColors: { type: [String], default: [] },
    brandOrLogo: { type: String, default: null },
    visibleMarkings: { type: [String], default: [] },
    material: { type: String, default: null },
    shape: { type: String, default: null },
    condition: { type: String, default: null },
    distinctiveFeatures: { type: [String], default: [] },
    textOnObject: { type: [String], default: [] },
    descriptionSummary: { type: String, required: true },
    uncertaintyNotes: { type: [String], default: [] }
  },
  { _id: false }
);

const AIAnalysisSchema = new Schema<IAIAnalysis>(
  {
    imageAssetId: { type: Schema.Types.ObjectId, ref: 'ImageAsset', required: true, index: true },
    imageHash: { type: String, required: true, index: true },
    modelUsed: { type: String, required: true },
    promptVersion: { type: String, required: true },
    status: { type: String, enum: ['COMPLETED', 'FAILED'], required: true },
    extractedAttributes: { type: ExtractedAttributesSchema, default: null },
    confidenceScore: { type: Number, min: 0, max: 1, default: 0 },
    errorMessage: { type: String },
    latencyMs: { type: Number, min: 0, default: 0 }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AIAnalysisSchema.index({ imageHash: 1, promptVersion: 1, status: 1 });

export const AIAnalysis = mongoose.model<IAIAnalysis>('AIAnalysis', AIAnalysisSchema);
