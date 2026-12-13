const { tokenize, similarity, assignStories } = require('../src/services/storyClusteringService');

describe('storyClusteringService', () => {
  it('tokenises Indian scripts and drops stopwords', () => {
    expect([...tokenize('बेंगलुरु में मेट्रो की नई लाइन शुरू')]).toEqual(['बेंगलुरु', 'मेट्रो', 'नई', 'लाइन', 'शुरू']);
    expect([...tokenize('ಬೆಂಗಳೂರು ಮೆಟ್ರೋ ಹೊಸ ಮಾರ್ಗ ಆರಂಭ')]).toContain('ಮೆಟ್ರೋ');
    expect([...tokenize('The new metro line: 2026 update!')]).toEqual(['metro', 'line', '2026']);
  });

  it('scores near-duplicate headlines high and unrelated ones zero', () => {
    const a = tokenize('Bengaluru metro Purple line extension opens to Whitefield');
    const b = tokenize('Purple line metro extension to Whitefield opens in Bengaluru');
    const c = tokenize('India wins the cricket series against Australia');
    expect(similarity(a, b)).toBeGreaterThan(0.6);
    expect(similarity(a, c)).toBe(0);
  });

  it('requires a few shared words, not just one', () => {
    expect(similarity(tokenize('Karnataka budget announced'), tokenize('Karnataka floods worsen'))).toBe(0);
  });

  it('joins an existing story and starts new ones otherwise', () => {
    const recent = [{ storyId: 'story-1', title: 'Bengaluru metro Purple line extension opens to Whitefield' }];
    const result = assignStories(
      [
        { title: 'Purple line metro extension to Whitefield opens in Bengaluru', url: 'https://b.example/1' },
        { title: 'RBI keeps repo rate unchanged at 6.5 percent', url: 'https://b.example/2' },
        { title: 'RBI holds repo rate unchanged at 6.5 percent again', url: 'https://c.example/3' }
      ],
      recent
    );

    expect(result[0]).toMatchObject({ storyId: 'story-1', isPrimary: false });
    expect(result[1].isPrimary).toBe(true);
    expect(result[1].storyId).toMatch(/^[0-9a-f]{24}$/);
    // Clusters within the same batch too.
    expect(result[2]).toMatchObject({ storyId: result[1].storyId, isPrimary: false });
  });
});
