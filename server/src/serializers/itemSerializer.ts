import type {
  AIAnalysisDTO,
  ImageAssetDTO,
  MatchCandidateDTO,
  PublicReportDTO
} from '@traceback/shared';
import type { IAIAnalysis } from '../models/AIAnalysis.js';
import type { IFoundItem } from '../models/FoundItem.js';
import type { IImageAsset } from '../models/ImageAsset.js';
import type { ILostItem } from '../models/LostItem.js';
import type { IMatchCandidate } from '../models/MatchCandidate.js';

export function toImageAssetDTO(asset: IImageAsset): ImageAssetDTO {
  return {
    id: asset._id.toString(),
    url: asset.url,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    sha256Hash: asset.sha256Hash
  };
}

export function toAIAnalysisDTO(
  analysis: IAIAnalysis,
  reusedFromCache = false
): AIAnalysisDTO {
  return {
    id: analysis._id.toString(),
    imageAssetId: analysis.imageAssetId.toString(),
    modelUsed: analysis.modelUsed,
    status: analysis.status,
    reusedFromCache,
    confidenceScore: analysis.confidenceScore,
    extractedAttributes: analysis.extractedAttributes ?? null,
    ...(analysis.errorMessage ? { errorMessage: analysis.errorMessage } : {}),
    latencyMs: analysis.latencyMs,
    createdAt: analysis.createdAt.toISOString()
  };
}

/**
 * Serializes LostItem or FoundItem for public/counterparty viewing.
 * Explicitly omits `privateIdentifyingDetails` and exact `geoCoordinates`.
 */
export function toPublicReportDTO(
  reportType: 'lost' | 'found',
  item: ILostItem | IFoundItem,
  images: IImageAsset[] = [],
  analysis: IAIAnalysis | null = null
): PublicReportDTO {
  const isLost = reportType === 'lost';
  const lostItem = item as ILostItem;
  const foundItem = item as IFoundItem;

  return {
    id: item._id.toString(),
    reportType,
    title: item.title,
    category: item.category,
    description: item.description,
    locationLabel: item.locationLabel,
    hasCoordinates: Boolean(item.geoCoordinates),
    occurredAt: (isLost ? lostItem.lostAt : foundItem.foundAt).toISOString(),
    ...(isLost ? {} : { custodyInfo: foundItem.custodyInfo }),
    status: item.status,
    reporterLabel: (isLost ? lostItem.reporterAlias : foundItem.finderAlias) || undefined,
    images: images.map(toImageAssetDTO),
    aiAnalysis: analysis ? toAIAnalysisDTO(analysis) : null,
    isDemoData: item.isDemoData,
    createdAt: item.createdAt.toISOString()
  };
}

export function toMatchCandidateDTO(
  match: IMatchCandidate,
  counterpartyReport: PublicReportDTO | null
): MatchCandidateDTO {
  return {
    id: match._id.toString(),
    lostItemId: match.lostItemId.toString(),
    foundItemId: match.foundItemId.toString(),
    overallScore: match.overallScore,
    scoreBreakdown: match.scoreBreakdown,
    weightsUsed: match.weightsUsed,
    supportingEvidence: match.supportingEvidence,
    contradictoryEvidence: match.contradictoryEvidence,
    hasCriticalContradiction: match.hasCriticalContradiction,
    confidenceLevel: match.confidenceLevel,
    uncertaintyNote: match.uncertaintyNote,
    explanation: match.explanation,
    recommendedAction: match.recommendedAction,
    status: match.status,
    counterpartyReport,
    createdAt: match.createdAt.toISOString()
  };
}
