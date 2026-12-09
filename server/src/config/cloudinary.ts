import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';
import { logger } from './logger.js';
import { AppError } from '../middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
  );
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET
  });
}

export interface StoredImageResult {
  storageProvider: 'cloudinary' | 'local';
  publicId: string;
  url: string;
  localFilename?: string;
  width?: number;
  height?: number;
}

function extensionForMime(mimeType: 'image/jpeg' | 'image/png' | 'image/webp'): string {
  switch (mimeType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
  }
}

export async function storeImageBuffer(
  buffer: Buffer,
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
  sha256Hash: string
): Promise<StoredImageResult> {
  if (isCloudinaryConfigured()) {
    const result = await new Promise<{
      public_id: string;
      secure_url: string;
      width?: number;
      height?: number;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'traceback-ai',
          resource_type: 'image',
          public_id: `${sha256Hash.slice(0, 16)}-${crypto.randomUUID().slice(0, 8)}`
        },
        (error, uploaded) => {
          if (error || !uploaded) {
            const rawMessage =
              error && typeof error === 'object' && 'message' in error
                ? String((error as { message: unknown }).message)
                : 'Cloudinary upload failed';
            const httpCode =
              error && typeof error === 'object' && 'http_code' in error
                ? Number((error as { http_code: unknown }).http_code)
                : undefined;
            reject(
              new AppError(
                502,
                'IMAGE_STORAGE_FAILED',
                httpCode
                  ? `Cloudinary image upload rejected (HTTP ${httpCode}): ${rawMessage}`
                  : `Cloudinary image upload failed: ${rawMessage}`
              )
            );
            return;
          }
          resolve(uploaded);
        }
      );
      stream.end(buffer);
    });

    return {
      storageProvider: 'cloudinary',
      publicId: result.public_id,
      url: result.secure_url,
      width: result.width,
      height: result.height
    };
  }

  await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true });
  const ext = extensionForMime(mimeType);
  const filename = `${sha256Hash.slice(0, 20)}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const targetPath = path.join(LOCAL_UPLOADS_DIR, filename);
  await fs.writeFile(targetPath, buffer);

  logger.info('Stored image locally (Cloudinary not configured)', {
    filename,
    sizeBytes: buffer.length
  });

  return {
    storageProvider: 'local',
    publicId: filename,
    localFilename: filename,
    url: `/api/v1/uploads/files/${filename}`
  };
}
