const crawler = require('../crawlerService');

jest.mock('../crawlerService', () => ({
  ...jest.requireActual('../crawlerService'),
  isAllowedByRobots: jest.fn(async () => true),
  getSitemapsFromRobots: jest.fn(async () => []),
  politeFetch: jest.fn()
}));

const { fetchNewsCards } = require('../newsIngestionService');

const RECENT = new Date(Date.now() - 60 * 60 * 1000).toUTCString();
const OLD = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toUTCString();

function rss(items) {
  return `<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>T</title>${items}</channel></rss>`;
}

function item(title, link, { pubDate = RECENT, image = 'https://img.example.com/a.jpg', description = 'A short description of the story for readers.' } = {}) {
  return `<item><title>${title}</title><link>${link}</link><description>${description}</description><pubDate>${pubDate}</pubDate><media:content url="${image}" medium="image"/></item>`;
}

function ok(body) {
  return { ok: true, status: 200, text: async () => body };
}

// Route politeFetch by URL; article pages (enrichment) return 404.
function routeFetch(routes) {
  crawler.politeFetch.mockImplementation(async (url) => {
    if (url in routes) {
      const route = routes[url];
      if (route instanceof Error) throw route;
      return ok(route);
    }
    return { ok: false, status: 404, text: async () => '' };
  });
}

describe('fetchNewsCards feed-first ingestion', () => {
  const originalKey = process.env.LLM_API_KEY;

  beforeEach(() => {
    delete process.env.LLM_API_KEY; // no LLM calls: summaries fall back to empty
    jest.clearAllMocks();
    crawler.getSitemapsFromRobots.mockResolvedValue([]);
  });

  afterAll(() => {
    if (originalKey === undefined) delete process.env.LLM_API_KEY;
    else process.env.LLM_API_KEY = originalKey;
  });

  it('uses the configured feed URL without fetching the homepage', async () => {
    routeFetch({
      'https://kn.example.com/rss': rss(
        item('Bengaluru civic body announces new budget', 'https://kn.example.com/s/1') +
          item('Karnataka cabinet clears irrigation project', 'https://kn.example.com/s/2')
      )
    });

    const result = await fetchNewsCards('https://kn.example.com/', 'kn', 10, {
      feedUrl: 'https://kn.example.com/rss',
      sourceName: 'Example Kannada'
    });

    expect(result.ingestMethod).toBe('feed');
    expect(result.feedUrl).toBe('https://kn.example.com/rss');
    expect(result.feedFormat).toBe('rss');
    expect(result.cards).toHaveLength(2);
    expect(result.cards[0]).toMatchObject({
      title: 'Bengaluru civic body announces new budget',
      url: 'https://kn.example.com/s/1',
      imageUrl: 'https://img.example.com/a.jpg',
      language: 'kn',
      rawMetadata: expect.objectContaining({ ingestMethod: 'feed', feedFormat: 'rss' })
    });
    const fetched = crawler.politeFetch.mock.calls.map((c) => c[0]);
    expect(fetched).not.toContain('https://kn.example.com/');
  });

  it('discovers the feed advertised on the homepage', async () => {
    routeFetch({
      'https://news.example.com/': '<html><head><link rel="alternate" type="application/rss+xml" href="/feed/"></head><body></body></html>',
      'https://news.example.com/feed/': rss(item('Monsoon session of parliament begins today', 'https://news.example.com/a'))
    });

    const result = await fetchNewsCards('https://news.example.com/', 'en', 10);

    expect(result.ingestMethod).toBe('feed');
    expect(result.feedUrl).toBe('https://news.example.com/feed/');
    expect(result.cards.map((c) => c.url)).toEqual(['https://news.example.com/a']);
  });

  it('accepts a source URL that is itself a feed', async () => {
    routeFetch({
      'https://direct.example.com/rss.xml': rss(item('Direct feed headline for the test', 'https://direct.example.com/x'))
    });

    const result = await fetchNewsCards('https://direct.example.com/rss.xml', 'en', 10);
    expect(result.ingestMethod).toBe('feed');
    expect(result.feedUrl).toBe('https://direct.example.com/rss.xml');
  });

  it('falls back to a news sitemap from robots.txt', async () => {
    crawler.getSitemapsFromRobots.mockResolvedValue([
      'https://hi.example.com/sitemap.xml',
      'https://hi.example.com/news-sitemap.xml'
    ]);
    routeFetch({
      'https://hi.example.com/': '<html><body><p>no feeds here</p></body></html>',
      'https://hi.example.com/news-sitemap.xml': `<urlset xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"><url><loc>https://hi.example.com/n/1</loc><news:news><news:publication_date>${new Date().toISOString()}</news:publication_date><news:title>हिंदी समाचार का एक शीर्षक</news:title></news:news></url></urlset>`
    });

    const result = await fetchNewsCards('https://hi.example.com/', 'hi', 10);

    expect(result.ingestMethod).toBe('feed');
    expect(result.feedFormat).toBe('news-sitemap');
    expect(result.cards[0].title).toBe('हिंदी समाचार का एक शीर्षक');
    // Only the sitemap with "news" in its URL is tried.
    expect(crawler.politeFetch.mock.calls.map((c) => c[0])).not.toContain('https://hi.example.com/sitemap.xml');
  });

  it('falls back to the HTML page when no feed exists', async () => {
    routeFetch({
      'https://html.example.com/': `<html><body>
        <article><h2><a href="/story/1">City council approves new waste management plan</a></h2>
        <p>The plan covers all wards.</p><img src="https://img.example.com/w.jpg"></article>
      </body></html>`
    });

    const result = await fetchNewsCards('https://html.example.com/', 'en', 10);

    expect(result.ingestMethod).toBe('html');
    expect(result.feedUrl).toBe('');
    expect(result.cards[0]).toMatchObject({
      title: 'City council approves new waste management plan',
      url: 'https://html.example.com/story/1',
      rawMetadata: expect.objectContaining({ ingestMethod: 'html' })
    });
  });

  it('fails when robots.txt disallows the source page and there is no feed', async () => {
    routeFetch({ 'https://blocked.example.com/': new crawler.RobotsDisallowedError('https://blocked.example.com/') });

    await expect(fetchNewsCards('https://blocked.example.com/', 'en', 10)).rejects.toThrow(/robots\.txt disallows/);
  });

  it('skips stale feed items and respects maxItems', async () => {
    routeFetch({
      'https://stale.example.com/rss': rss(
        item('Old story that should be skipped entirely', 'https://stale.example.com/old', { pubDate: OLD }) +
          item('Fresh story number one for the feed', 'https://stale.example.com/1') +
          item('Fresh story number two for the feed', 'https://stale.example.com/2') +
          item('Fresh story number three for the feed', 'https://stale.example.com/3')
      )
    });

    const result = await fetchNewsCards('https://stale.example.com/', 'en', 2, { feedUrl: 'https://stale.example.com/rss' });

    expect(result.cards.map((c) => c.url)).toEqual(['https://stale.example.com/1', 'https://stale.example.com/2']);
  });

  it('falls back to discovery when the configured feed is broken', async () => {
    routeFetch({
      'https://moved.example.com/old-rss': '<html>gone</html>',
      'https://moved.example.com/': '<html><head><link rel="alternate" type="application/atom+xml" href="/atom.xml"></head></html>',
      'https://moved.example.com/atom.xml': `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom headline after the feed moved</title><link href="https://moved.example.com/e/1"/><updated>${new Date().toISOString()}</updated></entry></feed>`
    });

    const result = await fetchNewsCards('https://moved.example.com/', 'en', 10, { feedUrl: 'https://moved.example.com/old-rss' });

    expect(result.feedUrl).toBe('https://moved.example.com/atom.xml');
    expect(result.feedFormat).toBe('atom');
  });
});
