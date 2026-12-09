import type { IAIAnalysis } from '../../models/AIAnalysis.js';
import type { IFoundItem } from '../../models/FoundItem.js';
import type { ILostItem } from '../../models/LostItem.js';
import type { ReportType } from './types.js';

export interface InvestigationPlan {
  evidenceScore: number; // 0..100 completeness
  missingSignals: string[];
  strategy: 'VISUAL_AND_CONTEXT' | 'TEXT_AND_CONTEXT';
  summary: string;
}

/**
 * InvestigationAgent: Audits available report evidence (image analysis, description,
 * coordinates, timestamps) and determines the appropriate matching strategy.
 */
export function runInvestigationAgent(
  reportType: ReportType,
  report: ILostItem | IFoundItem,
  analysis: IAIAnalysis | null
): InvestigationPlan {
  let score = 30; // base category + title
  const missingSignals: string[] = [];

  if (analysis?.status === 'COMPLETED') {
    score += 35;
  } else {
    missingSignals.push('completed_vision_analysis');
  }

  if (report.description.trim().length >= 25) {
    score += 15;
  } else {
    missingSignals.push('detailed_description');
  }

  if (report.geoCoordinates) {
    score += 20;
  } else {
    missingSignals.push('precise_geo_coordinates');
  }

  const strategy =
    analysis?.status === 'COMPLETED' ? 'VISUAL_AND_CONTEXT' : 'TEXT_AND_CONTEXT';

  return {
    evidenceScore: Math.min(100, score),
    missingSignals,
    strategy,
    summary: `Audited ${reportType} report evidence (${score}% completeness); strategy=${strategy}`
  };
}
