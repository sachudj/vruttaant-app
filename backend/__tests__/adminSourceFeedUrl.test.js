jest.mock('../src/models/NewsSource', () => ({ findByIdAndUpdate: jest.fn() }));
jest.mock('../src/services/pushNotificationService');
jest.mock('../src/config/redis', () => ({ isRedisConnected: jest.fn(() => false) }));

const NewsSource = require('../src/models/NewsSource');
const { updateNewsSource } = require('../src/controllers/adminController');

function run(body) {
  const req = { params: { sourceId: 'abc' }, body };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  const next = jest.fn();
  return updateNewsSource(req, res, next).then(() => ({ res, next }));
}

describe('updateNewsSource feedUrl', () => {
  beforeEach(() => {
    NewsSource.findByIdAndUpdate.mockReturnValue({ lean: jest.fn().mockResolvedValue({ _id: 'abc' }) });
  });

  it('stores a valid public feed URL', async () => {
    const { res } = await run({ feedUrl: ' https://www.prajavani.net/rss ' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(NewsSource.findByIdAndUpdate).toHaveBeenCalledWith(
      'abc',
      { $set: { feedUrl: 'https://www.prajavani.net/rss' } },
      { returnDocument: 'after' }
    );
  });

  it('clears the feed URL to re-enable discovery', async () => {
    await run({ feedUrl: '' });
    expect(NewsSource.findByIdAndUpdate.mock.calls.at(-1)[1]).toEqual({ $set: { feedUrl: '' } });
  });

  it.each(['ftp://example.com/feed', 'http://127.0.0.1/feed', 'http://169.254.169.254/latest', 'not a url'])(
    'rejects %s',
    async (feedUrl) => {
      NewsSource.findByIdAndUpdate.mockClear();
      const { next } = await run({ feedUrl });
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 400 }));
      expect(NewsSource.findByIdAndUpdate).not.toHaveBeenCalled();
    }
  );
});
