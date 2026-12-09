import mongoose, { type Document, Schema } from 'mongoose';

export interface IImageAsset extends Document {
  storageProvider: 'cloudinary' | 'local';
  publicId: string;
  url: string;
  localFilename?: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  sha256Hash: string;
  width?: number;
  height?: number;
  createdAt: Date;
}

const ImageAssetSchema = new Schema<IImageAsset>(
  {
    storageProvider: { type: String, enum: ['cloudinary', 'local'], required: true },
    publicId: { type: String, required: true },
    url: { type: String, required: true },
    localFilename: { type: String },
    mimeType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    sha256Hash: { type: String, required: true, index: true },
    width: { type: Number },
    height: { type: Number }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const ImageAsset = mongoose.model<IImageAsset>('ImageAsset', ImageAssetSchema);
