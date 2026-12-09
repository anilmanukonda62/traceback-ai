import { describe, expect, it } from 'vitest';
import { evaluateLocationRelevance, evaluateTimeRelevance } from '../../services/matching/geoTimeScore.js';
import { evaluateHybridMatch } from '../../services/matching/hybridMatcher.js';
import { getConfiguredMatchWeights } from '../../services/matching/weights.js';

describe('Hybrid Matching Score & Weights', () => {
  it('normalizes custom weights to sum to 100', () => {
    const weights = getConfiguredMatchWeights({
      visualSimilarity: 60,
      descriptionSimilarity: 50,
      categoryAndAttributes: 40,
      locationRelevance: 30,
      timeRelevance: 20
    });
    const total =
      weights.visualSimilarity +
      weights.descriptionSimilarity +
      weights.categoryAndAttributes +
      weights.locationRelevance +
      weights.timeRelevance;
    expect(Math.round(total)).toBe(100);
    expect(weights.visualSimilarity).toBe(30);
  });

  it('scores nearby Haversine coordinates higher than distant ones', () => {
    const close = evaluateLocationRelevance(
      { lat: 17.445, lng: 78.349 },
      { lat: 17.4455, lng: 78.3492 },
      'Library',
      'Library'
    );
    const far = evaluateLocationRelevance(
      { lat: 17.445, lng: 78.349 },
      { lat: 17.7, lng: 78.5 },
      'Library',
      'Outskirts'
    );
    expect(close.score).toBeGreaterThan(far.score);
    expect(close.score).toBe(100);
  });

  it('handles missing coordinates gracefully using label overlap and flags uncertainty', () => {
    const res = evaluateLocationRelevance(
      undefined,
      undefined,
      'Central Campus Library Floor 2',
      'Campus Library 2nd Floor'
    );
    expect(res.distanceKm).toBeNull();
    expect(res.score).toBeGreaterThanOrEqual(55);
    expect(res.uncertaintyNote).toBeTruthy();
  });

  it('scores time decay plausibly for items found shortly after loss', () => {
    const lostAt = new Date('2026-12-01T10:00:00Z');
    const foundSameDay = evaluateTimeRelevance(lostAt, new Date('2026-12-01T14:00:00Z'));
    const foundWeeksLater = evaluateTimeRelevance(lostAt, new Date('2026-12-20T10:00:00Z'));
    expect(foundSameDay.score).toBe(100);
    expect(foundWeeksLater.score).toBe(55);
  });

  it('computes high explainable score for strongly matching lost and found reports', async () => {
    const result = await evaluateHybridMatch(
      {
        id: 'l1',
        title: 'Black Sony Wireless Earbuds Case',
        category: 'ELECTRONICS',
        description: 'Matte black Sony earbuds charging case with small scuff on bottom',
        locationLabel: 'Main Library Reading Room',
        geoCoordinates: { lat: 17.445, lng: 78.349 },
        occurredAt: new Date('2026-12-01T10:00:00Z'),
        visionConfidence: 0.9,
        visualAttributes: {
          objectCategory: 'ELECTRONICS',
          subCategory: 'earbuds case',
          primaryColors: ['black'],
          secondaryColors: [],
          brandOrLogo: 'Sony',
          visibleMarkings: ['scuff on bottom'],
          material: 'plastic',
          shape: 'oval',
          condition: 'good',
          distinctiveFeatures: ['small scuff'],
          textOnObject: ['SONY'],
          descriptionSummary: 'Black Sony earbuds case',
          uncertaintyNotes: []
        }
      },
      {
        id: 'f1',
        title: 'Sony black earbuds charging case',
        category: 'ELECTRONICS',
        description: 'Found matte black Sony wireless earbuds case in library reading room',
        locationLabel: 'Library Reading Room 2F',
        geoCoordinates: { lat: 17.4451, lng: 78.3491 },
        occurredAt: new Date('2026-12-01T13:00:00Z'),
        visionConfidence: 0.88,
        visualAttributes: {
          objectCategory: 'ELECTRONICS',
          subCategory: 'earbuds case',
          primaryColors: ['black'],
          secondaryColors: [],
          brandOrLogo: 'Sony',
          visibleMarkings: ['scuff on bottom'],
          material: 'plastic',
          shape: 'oval',
          condition: 'good',
          distinctiveFeatures: ['bottom scuff'],
          textOnObject: ['SONY'],
          descriptionSummary: 'Black Sony earbuds charging case',
          uncertaintyNotes: []
        }
      },
      { useGeminiRefinement: false }
    );

    expect(result.hasCriticalContradiction).toBe(false);
    expect(result.overallScore).toBeGreaterThanOrEqual(75);
    expect(result.confidenceLevel).toBe('HIGH');
    expect(result.supportingEvidence.length).toBeGreaterThan(0);
  });
});
