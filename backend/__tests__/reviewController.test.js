jest.mock('../src/models/NewsCard', () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  updateOne: jest.fn(),
  findOneAndUpdate: jest.fn()
}));
jest.mock('../src/config/database', () => ({ isDatabaseConnected: jest.fn(() => true) }));
jest.mock('../src/services/cacheService', () => ({ cacheInvalidatePattern: jest.fn() }));

const NewsCard = require('../src/models/NewsCard');
const { cacheInvalidatePattern } = require('../src/services/cacheService');
const { listReviewQueue, reviewCard } = require('../src/controllers/reviewController');

const CARD_ID = '507f1f77bcf86cd799439011';

function mockRes() {
  return { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
}

describe('reviewController', () => {
  beforeEach(() => jest.clearAllMocks());

  it('lists pending cards with paging', async () => {
    const chain = { select: jest.fn(() => chain), sort: jest.fn(() => chain), skip: jest.fn(() => chain), limit: jest.fn(() => chain), lean: jest.fn().mockResolvedValue([{ _id: 1 }]) };
    NewsCard.find.mockReturnValue(chain);
    NewsCard.countDocuments.mockResolvedValue(21);
    const res = mockRes();

    await listReviewQueue({ query: { language: 'KN', page: '2' } }, res, jest.fn());

    expect(NewsCard.find).toHaveBeenCalledWith({ 'review.status': 'pending', language: 'kn' });
    expect(chain.skip).toHaveBeenCalledWith(20);
    expect(res.json).toHaveBeenCalledWith({ success: true, data: { cards: [{ _id: 1 }], total: 21, page: 2, limit: 20, hasMore: false } });
  });

  it('rejects an unknown status filter', async () => {
    const next = jest.fn();
    await listReviewQueue({ query: { status: 'everything' } }, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });

  it('approves with an edited summary', async () => {
    NewsCard.findByIdAndUpdate.mockReturnValue({ lean: jest.fn().mockResolvedValue({ _id: CARD_ID }) });
    const res = mockRes();

    await reviewCard({ params: { cardId: CARD_ID }, body: { action: 'approve', aiSummary: ' Edited ' }, user: { id: 'admin1' } }, res, jest.fn());

    const [, update] = NewsCard.findByIdAndUpdate.mock.calls[0];
    expect(update.$set).toMatchObject({ 'review.status': 'approved', 'review.reviewedBy': 'admin1', aiSummary: 'Edited' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(cacheInvalidatePattern).toHaveBeenCalledWith('news:cards:*');
  });

  it('rejecting a primary card promotes another card of the story', async () => {
    NewsCard.findByIdAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: CARD_ID, storyId: 's1', isPrimary: true, url: 'https://a/1', relatedSources: [{ source: 'B', url: 'https://b/1' }] })
    });
    NewsCard.findOneAndUpdate.mockReturnValue({ lean: jest.fn().mockResolvedValue({ _id: 'other' }) });
    const res = mockRes();

    await reviewCard({ params: { cardId: CARD_ID }, body: { action: 'reject', note: 'publisher takedown' }, user: { id: 'a' } }, res, jest.fn());

    expect(NewsCard.updateOne).toHaveBeenCalledWith({ _id: CARD_ID }, { $set: { isPrimary: false } });
    expect(NewsCard.findOneAndUpdate.mock.calls[0][0]).toMatchObject({ storyId: 's1', 'review.status': { $ne: 'rejected' } });
    expect(res.json.mock.calls[0][0].data.promotedCardId).toBe('other');
  });

  it.each([
    [{ action: 'delete' }, CARD_ID],
    [{ action: 'reject', aiSummary: 'x' }, CARD_ID],
    [{ action: 'approve', aiSummary: '   ' }, CARD_ID],
    [{ action: 'approve' }, 'not-an-id']
  ])('validates input %j', async (body, cardId) => {
    const next = jest.fn();
    await reviewCard({ params: { cardId }, body, user: { id: 'a' } }, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
  });
});
