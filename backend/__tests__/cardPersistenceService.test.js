jest.mock('../src/models/NewsCard', () => ({ find: jest.fn(), bulkWrite: jest.fn() }));

const NewsCard = require('../src/models/NewsCard');
const { persistCards } = require('../src/services/cardPersistenceService');

const longSummary = Array.from({ length: 60 }, (_, i) => `w${i}`).join(' ');

function mockFind({ fingerprints = [], recent = [] } = {}) {
  NewsCard.find.mockImplementation((query) => {
    if (query.titleFingerprint) {
      return { lean: jest.fn().mockResolvedValue(fingerprints.map((f) => ({ titleFingerprint: f }))) };
    }
    const chain = { sort: jest.fn(() => chain), limit: jest.fn(() => chain), lean: jest.fn().mockResolvedValue(recent) };
    return chain;
  });
}

describe('cardPersistenceService.persistCards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    NewsCard.bulkWrite.mockResolvedValue({ upsertedCount: 2, modifiedCount: 0 });
  });

  it('drops exact duplicates, clusters near-duplicates and flags weak summaries', async () => {
    mockFind({
      fingerprints: ['dup'],
      recent: [{ storyId: 'story-1', title: 'Bengaluru metro Purple line extension opens to Whitefield' }]
    });

    const result = await persistCards(
      [
        { title: 'Exact duplicate headline', titleFingerprint: 'dup', url: 'https://a.example/0' },
        { title: 'Purple line metro extension to Whitefield opens in Bengaluru', url: 'https://a.example/1', source: 'A', aiSummary: longSummary, rawMetadata: {} },
        { title: 'Karnataka cabinet approves new irrigation scheme', url: 'https://a.example/2', source: 'A', aiSummary: '', rawMetadata: {} }
      ],
      'en',
      { countIngest: true }
    );

    expect(result).toMatchObject({ persistedCount: 2, dedupSkippedCount: 1, storiesCreated: 1, storiesJoined: 1, flaggedForReview: 1 });

    const [ops] = NewsCard.bulkWrite.mock.calls[0];
    expect(ops).toHaveLength(2);
    expect(ops[0].updateOne.update.$setOnInsert).toMatchObject({ storyId: 'story-1', isPrimary: false, review: { status: 'auto_approved' } });
    expect(ops[0].updateOne.update.$inc).toEqual({ ingestCount: 1 });
    expect(ops[1].updateOne.update.$setOnInsert).toMatchObject({ isPrimary: true, review: { status: 'pending', reasons: ['missing_ai_summary'] } });

    // Second write credits the outlet on the story's primary card.
    const [relatedOps] = NewsCard.bulkWrite.mock.calls[1];
    expect(relatedOps[0].updateOne).toEqual({
      filter: { storyId: 'story-1', isPrimary: { $ne: false }, language: 'en' },
      update: { $addToSet: { relatedSources: { source: 'A', url: 'https://a.example/1' } } }
    });
  });

  it('writes nothing when every card is a duplicate', async () => {
    mockFind({ fingerprints: ['a'] });
    const result = await persistCards([{ title: 'x', titleFingerprint: 'a', url: 'u' }], 'en');
    expect(result).toMatchObject({ persistedCount: 0, dedupSkippedCount: 1 });
    expect(NewsCard.bulkWrite).not.toHaveBeenCalled();
  });

  it('still stores cards when story history cannot be loaded', async () => {
    NewsCard.find.mockImplementation((query) =>
      query.titleFingerprint ? { lean: jest.fn().mockResolvedValue([]) } : { sort: () => { throw new Error('db'); } }
    );
    const result = await persistCards([{ title: 'Some brand new story headline', url: 'u', aiSummary: longSummary }], 'en');
    expect(result.storiesCreated).toBe(1);
  });
});
