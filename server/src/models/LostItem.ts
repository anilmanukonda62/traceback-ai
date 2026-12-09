import mongoose, { type Document, Schema } from 'mongoose';
import { ITEM_CATEGORIES, type ItemCategory } from '@traceback/shared';

export interface ILostItem extends Document {
  reporterId?: mongoose.Types.ObjectId;
  reporterAlias?: string;
  title: string;
  category: ItemCategory;
  description: string;
  imageAssetIds: mongoose.Types.ObjectId[];
  aiAnalysisId?: mongoose.Types.ObjectId;
  locationLabel: string;
  geoCoordinates?: {
    lat: number;
    lng: number;
  };
  lostAt: Date;
  privateIdentifyingDetails: string;
  status: string;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const LostItemSchema = new Schema<ILostItem>(
  {
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    reporterAlias: { type: String, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: ITEM_CATEGORIES, required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    imageAssetIds: [{ type: Schema.Types.ObjectId, ref: 'ImageAsset' }],
    aiAnalysisId: { type: Schema.Types.ObjectId, ref: 'AIAnalysis' },
    locationLabel: { type: String, required: true, trim: true, maxlength: 200 },
    geoCoordinates: {
      type: {
        lat: { type: Number, min: -90, max: 90, required: true },
        lng: { type: Number, min: -180, max: 180, required: true }
      },
      required: false,
      _id: false
    },
    lostAt: { type: Date, required: true, index: true },
    privateIdentifyingDetails: {
      type: String,
      default: '',
      select: false
    },
    status: {
      type: String,
      default: 'SUBMITTED',
      index: true
    },
    isDemoData: { type: Boolean, default: false, index: true }
  },
  { timestamps: true }
);

LostItemSchema.index({ category: 1, status: 1, lostAt: -1 });

export const LostItem = mongoose.model<ILostItem>('LostItem', LostItemSchema);
