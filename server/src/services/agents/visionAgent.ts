import { ImageAsset } from '../../models/ImageAsset.js';
import type { IFoundItem } from '../../models/FoundItem.js';
import type { ILostItem } from '../../models/LostItem.js';
import { analyzeImageAsset } from '../ai/visionService.js';
import type { ReportType, VisionAgentResult } from './types.js';

/**
 * VisionAgent: Extracts structured visual evidence for the primary uploaded image
 * using SHA-256 caching to avoid redundant Gemini Vision calls.
 */
export async function runVisionAgent(
  _reportType: ReportType,
  report: ILostItem | IFoundItem
): Promise<VisionAgentResult> {
  if (!report.imageAssetIds || report.imageAssetIds.length === 0) {
    return { analysis: null, reusedFromCache: false, status: 'SKIPPED' };
  }

  const primaryAssetId = report.imageAssetIds[0];
  const asset = await ImageAsset.findById(primaryAssetId);
  if (!asset) {
    return { analysis: null, reusedFromCache: false, status: 'SKIPPED' };
  }

  const { analysis, reusedFromCache } = await analyzeImageAsset(asset);
  report.aiAnalysisId = analysis._id;
  await report.save();

  return {
    analysis,
    reusedFromCache,
    status: analysis.status
  };
}
