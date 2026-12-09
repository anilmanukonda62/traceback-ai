import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import type { ApiResponse, ImageAssetDTO } from '@traceback/shared';
import { LOCAL_UPLOADS_DIR, storeImageBuffer } from '../config/cloudinary.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { uploadRateLimiter } from '../middleware/rateLimiter.js';
import { detectImageMimeType, imageUploadMiddleware } from '../middleware/upload.js';
import { getParamString } from '../middleware/validate.js';
import { ImageAsset } from '../models/ImageAsset.js';
import { toImageAssetDTO } from '../serializers/itemSerializer.js';

export const uploadsRouter = Router();

uploadsRouter.post(
  '/image',
  requireAuth,
  uploadRateLimiter,
  imageUploadMiddleware.single('image'),
  async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) {
      throw new AppError(400, 'MISSING_FILE', 'Image file is required under field "image"');
    }

    const detectedMime = detectImageMimeType(file.buffer);
    if (!detectedMime) {
      throw new AppError(
        400,
        'INVALID_IMAGE_SIGNATURE',
        'Uploaded file failed binary image signature validation (JPEG, PNG, or WEBP required)'
      );
    }

    const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const stored = await storeImageBuffer(file.buffer, detectedMime, sha256Hash);

    const asset = await ImageAsset.create({
      storageProvider: stored.storageProvider,
      publicId: stored.publicId,
      url: stored.url,
      localFilename: stored.localFilename,
      mimeType: detectedMime,
      sizeBytes: file.size,
      sha256Hash,
      width: stored.width,
      height: stored.height
    });

    const response: ApiResponse<ImageAssetDTO> = {
      success: true,
      data: toImageAssetDTO(asset)
    };
    res.status(201).json(response);
  } catch (err) {
    next(err);
  }
});

uploadsRouter.get('/files/:filename', async (req, res, next) => {
  try {
    const safeName = path.basename(getParamString(req.params.filename));
    if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      throw new AppError(400, 'INVALID_FILENAME', 'Invalid image filename');
    }

    const fullPath = path.join(LOCAL_UPLOADS_DIR, safeName);
    await fs.access(fullPath);
    res.sendFile(fullPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      next(new AppError(404, 'FILE_NOT_FOUND', 'Image file not found'));
      return;
    }
    next(err);
  }
});
