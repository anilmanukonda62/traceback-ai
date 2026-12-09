import type { MatchWeights } from '@traceback/shared';
import { env } from '../../config/env.js';

export function getConfiguredMatchWeights(overrides?: Partial<MatchWeights>): MatchWeights {
  const raw: MatchWeights = {
    visualSimilarity: overrides?.visualSimilarity ?? env.MATCH_WEIGHT_VISUAL,
    descriptionSimilarity: overrides?.descriptionSimilarity ?? env.MATCH_WEIGHT_DESCRIPTION,
    categoryAndAttributes: overrides?.categoryAndAttributes ?? env.MATCH_WEIGHT_CATEGORY_ATTR,
    locationRelevance: overrides?.locationRelevance ?? env.MATCH_WEIGHT_LOCATION,
    timeRelevance: overrides?.timeRelevance ?? env.MATCH_WEIGHT_TIME
  };

  const sum =
    raw.visualSimilarity +
    raw.descriptionSimilarity +
    raw.categoryAndAttributes +
    raw.locationRelevance +
    raw.timeRelevance;

  if (sum <= 0) {
    return {
      visualSimilarity: 30,
      descriptionSimilarity: 25,
      categoryAndAttributes: 20,
      locationRelevance: 15,
      timeRelevance: 10
    };
  }

  if (Math.abs(sum - 100) < 0.001) {
    return raw;
  }

  const scale = 100 / sum;
  return {
    visualSimilarity: Number((raw.visualSimilarity * scale).toFixed(2)),
    descriptionSimilarity: Number((raw.descriptionSimilarity * scale).toFixed(2)),
    categoryAndAttributes: Number((raw.categoryAndAttributes * scale).toFixed(2)),
    locationRelevance: Number((raw.locationRelevance * scale).toFixed(2)),
    timeRelevance: Number((raw.timeRelevance * scale).toFixed(2))
  };
}
