const {
  isAllowedByRobots,
  getSitemapsFromRobots,
  politeFetch,
  RobotsDisallowedError,
  clearRobotsCache,
  DEFAULT_USER_AGENT
} = require('../src/services/crawlerService');

function textResponse(status, body = '') {
  return { ok: status >= 200 && status < 300, status, text: async () => body };
}

describe('crawlerService', () => {
  const originalFetch = global.fetch;
  const originalEnforced = process.env.ROBOTS_TXT_ENFORCED;

  beforeEach(() => {
    clearRobotsCache();
    delete process.env.ROBOTS_TXT_ENFORCED;
  });

  afterAll(() => {
    global.fetch = originalFetch;
    if (originalEnforced === undefined) delete process.env.ROBOTS_TXT_ENFORCED;
    else process.env.ROBOTS_TXT_ENFORCED = originalEnforced;
  });

  it('honours Disallow rules for VruttaantBot and for all agents', async () => {
    global.fetch = jest.fn(async () =>
      textResponse(200, [
        'User-agent: VruttaantBot',
        'Disallow: /private/',
        '',
        'User-agent: *',
        'Disallow: /',
        'Sitemap: https://news.example.com/news-sitemap.xml'
      ].join('\n'))
    );

    expect(await isAllowedByRobots('https://news.example.com/story/1')).toBe(true);
    expect(await isAllowedByRobots('https://news.example.com/private/x')).toBe(false);
    expect(await getSitemapsFromRobots('https://news.example.com/')).toEqual([
      'https://news.example.com/news-sitemap.xml'
    ]);
    // One robots.txt request, then served from cache.
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toBe('https://news.example.com/robots.txt');
    expect(global.fetch.mock.calls[0][1].headers['User-Agent']).toBe(DEFAULT_USER_AGENT);
  });

  it('falls back to the * group when there is no VruttaantBot group', async () => {
    global.fetch = jest.fn(async () => textResponse(200, 'User-agent: *\nDisallow: /'));
    expect(await isAllowedByRobots('https://closed.example.com/news')).toBe(false);
  });

  it('treats a missing robots.txt (4xx) as allowed', async () => {
    global.fetch = jest.fn(async () => textResponse(404));
    expect(await isAllowedByRobots('https://open.example.com/news')).toBe(true);
  });

  it('treats a server error or network failure as disallowed', async () => {
    global.fetch = jest.fn(async () => textResponse(503));
    expect(await isAllowedByRobots('https://down.example.com/news')).toBe(false);

    global.fetch = jest.fn(async () => {
      throw new Error('ECONNRESET');
    });
    expect(await isAllowedByRobots('https://unreachable.example.com/news')).toBe(false);
  });

  it('can be switched off for local testing', async () => {
    process.env.ROBOTS_TXT_ENFORCED = 'false';
    global.fetch = jest.fn();
    expect(await isAllowedByRobots('https://any.example.com/x')).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  describe('politeFetch', () => {
    it('fetches allowed URLs with the crawler user agent', async () => {
      global.fetch = jest.fn(async (url) =>
        url.endsWith('/robots.txt') ? textResponse(404) : textResponse(200, '<rss/>')
      );

      const response = await politeFetch('https://feeds.example.com/rss', { accept: 'application/rss+xml' });

      expect(response.ok).toBe(true);
      const [url, init] = global.fetch.mock.calls[1];
      expect(url).toBe('https://feeds.example.com/rss');
      expect(init.headers['User-Agent']).toBe(DEFAULT_USER_AGENT);
      expect(init.headers.Accept).toBe('application/rss+xml');
    });

    it('says when robots.txt could not be read', async () => {
      global.fetch = jest.fn(async () => {
        throw new Error('ENOTFOUND');
      });

      await expect(politeFetch('https://gone.example.com/page')).rejects.toMatchObject({
        code: 'ROBOTS_UNREACHABLE',
        message: expect.stringContaining('could not be read')
      });
    });

    it('refuses disallowed URLs without requesting them', async () => {
      global.fetch = jest.fn(async () => textResponse(200, 'User-agent: *\nDisallow: /'));

      await expect(politeFetch('https://blocked.example.com/page')).rejects.toBeInstanceOf(RobotsDisallowedError);
      await expect(politeFetch('https://blocked.example.com/page')).rejects.toMatchObject({ code: 'ROBOTS_DISALLOWED' });
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });
  });
});
