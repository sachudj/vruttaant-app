const request = require('supertest');

const mockLean = jest.fn();
jest.mock('../src/models/NewsCard', () => ({
  findOne: jest.fn(() => ({ lean: mockLean })),
  find: jest.fn(),
  countDocuments: jest.fn()
}));

jest.mock('../src/config/database', () => ({
  connectDatabase: jest.fn().mockResolvedValue(true),
  isDatabaseConnected: jest.fn(() => true),
  getConnection: jest.fn(() => ({ readyState: 1 }))
}));

const NewsCard = require('../src/models/NewsCard');
const { isDatabaseConnected } = require('../src/config/database');
const { app } = require('../src/index');
const { escapeHtml, safeHttpUrl } = require('../src/controllers/webController');

const ID = '64b7f0c2a1b2c3d4e5f60718';

const card = (overrides = {}) => ({
  _id: ID,
  title: 'ಬೆಂಗಳೂರಿನಲ್ಲಿ ಮಳೆ',
  summary: 'Original summary',
  aiSummary: 'ಭಾರೀ ಮಳೆಯಿಂದ ಸಂಚಾರ ದಟ್ಟಣೆ.',
  url: 'https://publisher.example/rain',
  imageUrl: 'https://cdn.publisher.example/rain.jpg',
  source: 'Example Kannada',
  language: 'kn',
  publishedAt: '2026-12-12T06:00:00Z',
  relatedSources: [{ source: 'Other Daily', url: 'https://other.example/rain' }],
  ...overrides
});

beforeEach(() => {
  jest.clearAllMocks();
  isDatabaseConnected.mockReturnValue(true);
});

describe('GET /story/:id', () => {
  test('renders the story with preview tags, attribution and the reader language', async () => {
    mockLean.mockResolvedValue(card());
    const res = await request(app).get(`/story/${ID}`);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('<html lang="kn">');
    expect(res.text).toContain('<meta property="og:title" content="ಬೆಂಗಳೂರಿನಲ್ಲಿ ಮಳೆ">');
    expect(res.text).toContain('<meta property="og:image" content="https://cdn.publisher.example/rain.jpg">');
    expect(res.text).toContain('href="https://publisher.example/rain"');
    expect(res.text).toContain('Other Daily');
    expect(res.text).toContain('ಪೂರ್ಣ ಸುದ್ದಿ ಓದಿ');
    expect(res.headers['content-security-policy']).toMatch(/img-src 'self' data: https:/);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
  });

  test('queries with $eq and hides rejected cards', async () => {
    mockLean.mockResolvedValue(card());
    await request(app).get(`/story/${ID}`);
    expect(NewsCard.findOne.mock.calls[0][0]).toEqual({ _id: { $eq: ID }, 'review.status': { $ne: 'rejected' } });
  });

  test('escapes HTML in titles and drops non-http links', async () => {
    mockLean.mockResolvedValue(card({
      title: '<script>alert(1)</script>"x',
      url: 'javascript:alert(1)',
      imageUrl: 'data:image/png;base64,AAAA',
      relatedSources: [{ source: '<b>evil</b>', url: 'javascript:alert(2)' }]
    }));
    const res = await request(app).get(`/story/${ID}`);

    expect(res.status).toBe(200);
    expect(res.text).not.toContain('<script>alert(1)</script>');
    expect(res.text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot;x');
    expect(res.text).not.toMatch(/javascript:/);
    expect(res.text).not.toContain('og:image');
    expect(res.text).not.toContain('evil');
  });

  test('returns 404 for unknown or malformed ids without querying for bad ids', async () => {
    mockLean.mockResolvedValue(null);
    const missing = await request(app).get(`/story/${ID}`);
    expect(missing.status).toBe(404);
    expect(missing.text).toContain('noindex');

    NewsCard.findOne.mockClear();
    const bad = await request(app).get('/story/not-an-id');
    expect(bad.status).toBe(404);
    expect(NewsCard.findOne).not.toHaveBeenCalled();
  });

  test('returns 503 when the database is down', async () => {
    isDatabaseConnected.mockReturnValue(false);
    const res = await request(app).get(`/story/${ID}`);
    expect(res.status).toBe(503);
  });
});

describe('web reader', () => {
  test('GET /read serves the reader page', async () => {
    const res = await request(app).get('/read');
    expect(res.status).toBe(200);
    expect(res.text).toContain('/web/reader.js');
    expect(res.headers['content-security-policy']).toMatch(/img-src 'self' data: https:/);
  });

  test('reader assets are served', async () => {
    const js = await request(app).get('/web/reader.js');
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toMatch(/javascript/);
    const css = await request(app).get('/web/story.css');
    expect(css.status).toBe(200);
  });

  test('other pages keep the strict image policy', async () => {
    const res = await request(app).get('/privacy');
    expect(res.headers['content-security-policy']).not.toMatch(/img-src[^;]*https:/);
  });
});

describe('helpers', () => {
  test('escapeHtml escapes all five characters', () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  });

  test('safeHttpUrl keeps only http(s)', () => {
    expect(safeHttpUrl('https://a.example/x')).toBe('https://a.example/x');
    expect(safeHttpUrl('javascript:alert(1)')).toBe('');
    expect(safeHttpUrl('not a url')).toBe('');
  });
});

describe('web page rate limit', () => {
  test('story pages answer 429 after the limit', async () => {
    jest.resetModules();
    process.env.WEB_RATE_LIMIT_MAX = '2';
    let limitedApp;
    jest.isolateModules(() => {
      limitedApp = require('../src/index').app;
    });
    const NewsCardMock = require('../src/models/NewsCard');
    NewsCardMock.findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
    try {
      const statuses = [];
      for (let i = 0; i < 3; i += 1) {
        statuses.push((await request(limitedApp).get(`/story/${ID}`)).status);
      }
      expect(statuses).toEqual([404, 404, 429]);
    } finally {
      delete process.env.WEB_RATE_LIMIT_MAX;
    }
  });
});
