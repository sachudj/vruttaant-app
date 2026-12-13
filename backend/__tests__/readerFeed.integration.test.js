const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockChain = {
  sort: jest.fn(),
  skip: jest.fn(),
  limit: jest.fn(),
  lean: jest.fn()
};

jest.mock('../src/models/NewsCard', () => ({
  find: jest.fn(() => mockChain),
  aggregate: jest.fn(),
  countDocuments: jest.fn()
}));

jest.mock('../src/models/User', () => ({
  findById: jest.fn()
}));

jest.mock('../src/config/database', () => ({
  connectDatabase: jest.fn().mockResolvedValue(true),
  isDatabaseConnected: jest.fn(),
  getConnection: jest.fn(() => ({ readyState: 1 }))
}));

jest.mock('../src/services/recommendationEngine', () => ({
  getRecommendedCards: jest.fn()
}));

const NewsCard = require('../src/models/NewsCard');
const User = require('../src/models/User');
const { isDatabaseConnected } = require('../src/config/database');
const { getRecommendedCards } = require('../src/services/recommendationEngine');
const { app } = require('../src/index');

const USER_ID = '64b7f0c2a1b2c3d4e5f60718';
const token = jwt.sign(
  { sub: USER_ID, role: 'user', email: 'reader@example.com' },
  process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-me'
);

function mockReader(preferences) {
  User.findById.mockReturnValue({ lean: jest.fn().mockResolvedValue(preferences ? { preferences } : null) });
}

describe('reader feed options on /api/v1/news/cards', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChain.sort.mockReturnValue(mockChain);
    mockChain.skip.mockReturnValue(mockChain);
    mockChain.limit.mockReturnValue(mockChain);
    mockChain.lean.mockResolvedValue([]);
    isDatabaseConnected.mockReturnValue(true);
    NewsCard.countDocuments.mockResolvedValue(0);
    NewsCard.aggregate.mockResolvedValue([]);
    mockReader(null);
  });

  it('filters by state with region=KA', async () => {
    const response = await request(app).get('/api/v1/news/cards').query({ language: 'kn', region: 'ka' });

    expect(response.statusCode).toBe(200);
    expect(response.body.filters.region).toBe('KA');
    expect(NewsCard.find.mock.calls[0][0]).toMatchObject({ language: 'kn', regions: { $eq: 'KA' } });
  });

  it('rejects an unknown region code', async () => {
    const response = await request(app).get('/api/v1/news/cards').query({ region: 'ZZ' });

    expect(response.statusCode).toBe(400);
  });

  it('hides sources passed in excludeSources', async () => {
    await request(app).get('/api/v1/news/cards').query({ excludeSources: 'Outlet B, Outlet A' });

    expect(NewsCard.find.mock.calls[0][0].source).toEqual({ $nin: ['Outlet A', 'Outlet B'] });
  });

  it("applies a signed-in reader's muted sources and topics", async () => {
    mockReader({ mutedSources: ['Loud Daily'], mutedCategories: ['Entertainment'] });

    await request(app).get('/api/v1/news/cards').set('Authorization', `Bearer ${token}`).query({ language: 'en' });

    const filter = NewsCard.find.mock.calls[0][0];
    expect(filter.source).toEqual({ $nin: ['Loud Daily'] });
    expect(filter.category).toEqual({ $nin: ['Entertainment'] });
  });

  it('does not hide muted topics when the reader asks for that category', async () => {
    mockReader({ mutedCategories: ['Sports'] });

    await request(app)
      .get('/api/v1/news/cards')
      .set('Authorization', `Bearer ${token}`)
      .query({ category: 'sports' });

    expect(NewsCard.find.mock.calls[0][0].category).toEqual({ $regex: '^sports$', $options: 'i' });
  });

  it('serves sort=foryou from the recommendation engine with the reader signals', async () => {
    mockReader({
      categories: ['tech'],
      region: { state: 'KA', district: 'mysuru' },
      followedSources: ['Star of Mysore'],
      mutedSources: ['Loud Daily']
    });
    getRecommendedCards.mockResolvedValue({ cards: [{ _id: 'c1', title: 'Local', summary: 's' }], total: 1 });

    const response = await request(app)
      .get('/api/v1/news/cards')
      .set('Authorization', `Bearer ${token}`)
      .query({ language: 'kn', sort: 'foryou' });

    expect(response.statusCode).toBe(200);
    expect(response.body.filters.sort).toBe('foryou');
    expect(response.body.cards).toHaveLength(1);
    const options = getRecommendedCards.mock.calls[0][0];
    expect(options).toMatchObject({
      userId: USER_ID,
      userCategories: ['tech'],
      homeRegion: { state: 'KA', district: 'mysuru' },
      followedSources: ['Star of Mysore']
    });
    expect(options.baseFilter).toMatchObject({ language: 'kn', source: { $nin: ['Loud Daily'] } });
    expect(NewsCard.find).not.toHaveBeenCalled();
  });

  it('works for anonymous readers with sort=foryou', async () => {
    getRecommendedCards.mockResolvedValue({ cards: [], total: 0 });

    const response = await request(app).get('/api/v1/news/cards').query({ sort: 'foryou' });

    expect(response.statusCode).toBe(200);
    expect(getRecommendedCards.mock.calls[0][0]).toMatchObject({ userId: undefined, followedSources: [] });
  });
});

describe('GET /api/v1/meta', () => {
  const original = process.env.LAUNCH_LANGUAGES;

  afterEach(() => {
    if (original === undefined) delete process.env.LAUNCH_LANGUAGES;
    else process.env.LAUNCH_LANGUAGES = original;
  });

  it('lists launch languages (en, hi, kn by default)', async () => {
    delete process.env.LAUNCH_LANGUAGES;
    const response = await request(app).get('/api/v1/meta/languages');

    expect(response.statusCode).toBe(200);
    expect(response.body.languages).toEqual(['en', 'hi', 'kn']);
  });

  it('reads LAUNCH_LANGUAGES', async () => {
    process.env.LAUNCH_LANGUAGES = 'en, KN ,bad-code';
    const response = await request(app).get('/api/v1/meta/languages');

    expect(response.body.languages).toEqual(['en', 'kn']);
  });

  it('lists states and Karnataka districts with names in three languages', async () => {
    const response = await request(app).get('/api/v1/meta/regions');

    expect(response.statusCode).toBe(200);
    expect(response.body.states).toHaveLength(36);
    expect(response.body.states.find((s) => s.code === 'KA').names).toEqual({
      en: 'Karnataka',
      hi: 'कर्नाटक',
      kn: 'ಕರ್ನಾಟಕ'
    });
    expect(response.body.districts).toHaveLength(31);
    expect(response.body.districts.every((d) => d.state === 'KA')).toBe(true);
  });
});

describe('reader feed query hardening', () => {
  test('rejects operator objects in region and excludeSources', async () => {
    const response = await request(app).get('/api/v1/news/cards?region[$ne]=KA&excludeSources[$gt]=');
    expect(response.status).toBe(400);
    expect(NewsCard.find).not.toHaveBeenCalled();
  });
});
