import fs from 'node:fs/promises';
import path from 'node:path';
import { LOCAL_UPLOADS_DIR } from '../../config/cloudinary.js';
import { logger } from '../../config/logger.js';
import { AIAnalysis, type IAIAnalysis } from '../../models/AIAnalysis.js';
import type { IImageAsset } from '../../models/ImageAsset.js';
import {
  AiServiceError,
  getAiProvider,
  VISION_PROMPT_VERSION
} from './geminiClient.js';

export interface VisionAnalysisOutcome {
  analysis: IAIAnalysis;
  reusedFromCache: boolean;
}

async function loadImageBuffer(asset: IImageAsset): Promise<Buffer> {
  if (asset.storageProvider === 'local' && asset.localFilename) {
    const filePath = path.join(LOCAL_UPLOADS_DIR, path.basename(asset.localFilename));
    return fs.readFile(filePath);
  }

  const res = await fetch(asset.url);
  if (!res.ok) {
    throw new Error(`Failed to fetch image from storage (${res.status})`);
  }
  const arrayBuf = await res.arrayBuffer();
  return Buffer.from(arrayBuf);
}

/**
 * Analyses an ImageAsset with Gemini Vision or reuses an existing valid analysis for the same SHA-256 hash.
 */
export async function analyzeImageAsset(
  asset: IImageAsset,
  providedBuffer?: Buffer
): Promise<VisionAnalysisOutcome> {
  const cached = await AIAnalysis.findOne({
    imageHash: asset.sha256Hash,
    promptVersion: VISION_PROMPT_VERSION,
    status: 'COMPLETED'
  }).sort({ createdAt: -1 });

  if (cached) {
    logger.info('Reusing cached AI vision analysis', {
      imageAssetId: asset._id.toString(),
      cachedAnalysisId: cached._id.toString()
    });
    return { analysis: cached, reusedFromCache: true };
  }

  const provider = getAiProvider();
  const startedAt = Date.now();

  if (!provider.isConfigured()) {
    const failed = await AIAnalysis.create({
      imageAssetId: asset._id,
      imageHash: asset.sha256Hash,
      modelUsed: provider.modelName,
      promptVersion: VISION_PROMPT_VERSION,
      status: 'FAILED',
      extractedAttributes: null,
      confidenceScore: 0,
      errorMessage: 'GEMINI_API_KEY is not configured; image vision analysis unavailable',
      latencyMs: Date.now() - startedAt
    });
    return { analysis: failed, reusedFromCache: false };
  }

  try {
    const buffer = providedBuffer ?? (await loadImageBuffer(asset));
    const extracted = await provider.analyzeItemImage(buffer, asset.mimeType);
    const analysis = await AIAnalysis.create({
      imageAssetId: asset._id,
      imageHash: asset.sha256Hash,
      modelUsed: provider.modelName,
      promptVersion: VISION_PROMPT_VERSION,
      status: 'COMPLETED',
      extractedAttributes: extracted,
      confidenceScore: extracted.confidenceScore,
      latencyMs: Date.now() - startedAt
    });
    return { analysis, reusedFromCache: false };
  } catch (err) {
    const message =
      err instanceof AiServiceError || err instanceof Error
        ? err.message
        : 'Unknown AI vision error';
    logger.warn('Image vision analysis failed', {
      imageAssetId: asset._id.toString(),
      error: message
    });
    const failed = await AIAnalysis.create({
      imageAssetId: asset._id,
      imageHash: asset.sha256Hash,
      modelUsed: provider.modelName,
      promptVersion: VISION_PROMPT_VERSION,
      status: 'FAILED',
      extractedAttributes: null,
      confidenceScore: 0,
      errorMessage: message,
      latencyMs: Date.now() - startedAt
    });
    return { analysis: failed, reusedFromCache: false };
  }
}
