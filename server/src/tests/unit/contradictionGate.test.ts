import { describe, expect, it } from 'vitest';
import { evaluateContradictions } from '../../services/matching/contradictionGate.js';
import { evaluateHybridMatch } from '../../services/matching/hybridMatcher.js';

describe('Contradiction Gate', () => {
  it('flags temporal contradiction when foundAt is > 48 hours before lostAt', async () => {
    const result = await evaluateHybridMatch(
      {
        id: 'l1',
        title: 'Brown Leather Wallet',
        category: 'WALLET_AND_CARDS',
        description: 'Brown Fossil leather bifold wallet lost in cafeteria',
        locationLabel: 'Cafeteria',
        geoCoordinates: { lat: 17.444, lng: 78.348 },
        occurredAt: new Date('2026-12-05T10:00:00Z'),
        visionConfidence: 0.9,
        visualAttributes: null
      },
      {
        id: 'f1',
        title: 'Brown Leather Wallet',
        category: 'WALLET_AND_CARDS',
        description: 'Brown Fossil leather bifold wallet found in cafeteria',
        locationLabel: 'Cafeteria',
        geoCoordinates: { lat: 17.444, lng: 78.348 },
        occurredAt: new Date('2026-12-01T10:00:00Z'),
        visionConfidence: 0.9,
        visualAttributes: null
      },
      { useGeminiRefinement: false }
    );

    expect(result.hasCriticalContradiction).toBe(true);
    expect(result.overallScore).toBeLessThanOrEqual(35);
    expect(result.confidenceLevel).toBe('LOW');
    expect(result.contradictoryEvidence.some((c) => c.includes('BEFORE'))).toBe(true);
  });

  it('flags conflicting verified brands and incompatible categories', () => {
    const check = evaluateContradictions({
      lostCategory: 'KEYS_AND_ACCESS',
      foundCategory: 'EYEWEAR',
      lostVisual: {
        objectCategory: 'KEYS_AND_ACCESS',
        subCategory: 'keys',
        primaryColors: ['silver'],
        secondaryColors: [],
        brandOrLogo: 'Honda',
        visibleMarkings: [],
        material: 'metal',
        shape: null,
        condition: null,
        distinctiveFeatures: [],
        textOnObject: [],
        descriptionSummary: 'Honda key',
        uncertaintyNotes: []
      },
      foundVisual: {
        objectCategory: 'EYEWEAR',
        subCategory: 'glasses',
        primaryColors: ['black'],
        secondaryColors: [],
        brandOrLogo: 'Ray-Ban',
        visibleMarkings: [],
        material: 'acetate',
        shape: null,
        condition: null,
        distinctiveFeatures: [],
        textOnObject: [],
        descriptionSummary: 'Ray-Ban glasses',
        uncertaintyNotes: []
      },
      lostVisionConfidence: 0.9,
      foundVisionConfidence: 0.9
    });

    expect(check.hasCriticalContradiction).toBe(true);
    expect(check.scoreCap).toBe(35);
    expect(check.contradictoryEvidence.length).toBeGreaterThanOrEqual(3);
  });
});
