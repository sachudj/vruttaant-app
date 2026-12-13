const {
  computeRecommendationScore,
  buildAffinity,
  affinityMultiplier,
  recencyScore
} = require('../src/services/recommendationEngine');

describe('recommendation signals', () => {
  const card = { trendScore: 10, category: 'Sports', source: 'Prajavani', regions: ['KA'], districts: ['mysuru'] };

  it('keeps the old score when no signals are given', () => {
    expect(computeRecommendationScore(card, [], {}, {}, [])).toBe(10);
  });

  it('boosts the home district more than the home state', () => {
    const district = computeRecommendationScore(card, [], {}, {}, [], { homeRegion: { state: 'KA', district: 'mysuru' } });
    const state = computeRecommendationScore(card, [], {}, {}, [], { homeRegion: { state: 'KA', district: 'udupi' } });
    const elsewhere = computeRecommendationScore(card, [], {}, {}, [], { homeRegion: { state: 'MH' } });

    expect(district).toBeCloseTo(16);
    expect(state).toBeCloseTo(13);
    expect(elsewhere).toBe(10);
  });

  it('boosts followed sources', () => {
    expect(computeRecommendationScore(card, [], {}, {}, [], { followedSources: ['Prajavani'] })).toBeCloseTo(14);
  });

  it('applies reading affinity for category and source', () => {
    const signals = { readingAffinity: { categories: { Sports: 1.2 }, sources: { Prajavani: 0.9 } } };
    expect(computeRecommendationScore(card, [], {}, {}, [], signals)).toBeCloseTo(10.8);
  });

  it('adds freshness when recencyWeight is set', () => {
    const fresh = { ...card, trendScore: 0, publishedAt: new Date() };
    expect(computeRecommendationScore(fresh, [], {}, {}, [], { recencyWeight: 1 })).toBeCloseTo(1, 2);
  });

  describe('affinityMultiplier', () => {
    it('is neutral without data and moves with reads vs skips', () => {
      expect(affinityMultiplier(0, 0, 0.5)).toBe(1);
      expect(affinityMultiplier(20, 0, 0.5)).toBeGreaterThan(1.3);
      expect(affinityMultiplier(0, 20, 0.5)).toBeLessThan(0.75);
    });

    it('stays within bounds', () => {
      expect(affinityMultiplier(10000, 0, 0.5)).toBeLessThanOrEqual(1.4);
      expect(affinityMultiplier(0, 10000, 0.5)).toBeGreaterThanOrEqual(0.7);
    });

    it('barely moves on a couple of events', () => {
      expect(Math.abs(affinityMultiplier(1, 0, 0.5) - 1)).toBeLessThan(0.1);
    });
  });

  it('builds per-category and per-source affinity from grouped view events', () => {
    const affinity = buildAffinity([
      { _id: { category: 'Sports', source: 'A' }, reads: 10, skips: 0 },
      { _id: { category: 'Sports', source: 'B' }, reads: 5, skips: 0 },
      { _id: { category: 'Politics', source: 'A' }, reads: 0, skips: 12 }
    ]);

    expect(affinity.categories.Sports).toBeGreaterThan(1);
    expect(affinity.categories.Politics).toBeLessThan(1);
    expect(affinity.sources.A).toBeLessThan(affinity.sources.B);
  });

  it('halves recency after 12 hours', () => {
    const now = Date.now();
    expect(recencyScore({ publishedAt: new Date(now - 12 * 3_600_000) }, now)).toBeCloseTo(0.5);
  });
});
