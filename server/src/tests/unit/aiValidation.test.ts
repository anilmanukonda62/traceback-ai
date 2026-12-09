import { describe, expect, it } from 'vitest';
import {
  GeminiSemanticMatchSchema,
  GeminiVisionOutputSchema
} from '../../services/ai/aiSchemas.js';

describe('AI Output Schema Validation', () => {
  it('accepts valid Gemini Vision JSON', () => {
    const parsed = GeminiVisionOutputSchema.safeParse({
      objectCategory: 'ELECTRONICS',
      subCategory: 'wireless earbuds case',
      primaryColors: ['black'],
      secondaryColors: [],
      brandOrLogo: 'Sony',
      visibleMarkings: ['small scratch'],
      material: 'plastic',
      shape: 'oval',
      condition: 'good',
      distinctiveFeatures: ['USB-C port'],
      textOnObject: ['SONY'],
      descriptionSummary: 'Matte black Sony wireless earbuds case',
      confidenceScore: 0.91,
      uncertaintyNotes: []
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects out-of-range confidence scores and unknown categories', () => {
    const parsed = GeminiVisionOutputSchema.safeParse({
      objectCategory: 'SPACESHIP',
      subCategory: 'orb',
      primaryColors: ['blue'],
      descriptionSummary: 'Blue orb',
      confidenceScore: 1.5,
      uncertaintyNotes: []
    });
    expect(parsed.success).toBe(false);
  });

  it('rejects malformed Gemini semantic match scores above 100', () => {
    const parsed = GeminiSemanticMatchSchema.safeParse({
      visualSimilarityScore: 150,
      descriptionSimilarityScore: 80,
      supportingObservations: ['Same color'],
      contradictoryObservations: [],
      confidenceNote: 'Good',
      explanationSummary: 'Both black Sony cases'
    });
    expect(parsed.success).toBe(false);
  });
});
