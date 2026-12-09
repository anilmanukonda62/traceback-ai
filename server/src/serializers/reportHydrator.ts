import type { PublicReportDTO } from '@traceback/shared';
import { AIAnalysis } from '../models/AIAnalysis.js';
import type { IFoundItem } from '../models/FoundItem.js';
import { ImageAsset } from '../models/ImageAsset.js';
import type { ILostItem } from '../models/LostItem.js';
import { toPublicReportDTO } from './itemSerializer.js';

export async function hydrateReportsToPublicDTOs(
  reportType: 'lost' | 'found',
  items: Array<ILostItem | IFoundItem>
): Promise<PublicReportDTO[]> {
  if (items.length === 0) return [];

  const allImageIds = items.flatMap((i) => i.imageAssetIds);
  const allAnalysisIds = items
    .map((i) => i.aiAnalysisId)
    .filter((id): id is NonNullable<typeof id> => Boolean(id));

  const [images, analyses] = await Promise.all([
    allImageIds.length ? ImageAsset.find({ _id: { $in: allImageIds } }) : Promise.resolve([]),
    allAnalysisIds.length ? AIAnalysis.find({ _id: { $in: allAnalysisIds } }) : Promise.resolve([])
  ]);

  const imageMap = new Map(images.map((img) => [img._id.toString(), img]));
  const analysisMap = new Map(analyses.map((a) => [a._id.toString(), a]));

  return items.map((item) => {
    const itemImages = item.imageAssetIds
      .map((id) => imageMap.get(id.toString()))
      .filter((img): img is NonNullable<typeof img> => Boolean(img));
    const itemAnalysis = item.aiAnalysisId
      ? analysisMap.get(item.aiAnalysisId.toString()) ?? null
      : null;
    return toPublicReportDTO(reportType, item, itemImages, itemAnalysis);
  });
}
