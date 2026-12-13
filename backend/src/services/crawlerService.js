const robotsParser = require('robots-parser');
const { fetchPublic, BlockedAddressError } = require('./publicFetch');

/**
 * Polite crawling for news sources: an honest user agent and robots.txt
 * compliance for every request made to a publisher.
 */

const DEFAULT_USER_AGENT = 'VruttaantBot/1.0 (+https://vruttaant.app/bot)';
const ROBOTS_TOKEN = 'VruttaantBot';
const ROBOTS_CACHE_TTL_MS = Number(process.env.ROBOTS_CACHE_TTL_MS || 6 * 60 * 60 * 1000);
const ROBOTS_FETCH_TIMEOUT_MS = 5000;
const ROBOTS_CACHE_MAX_ENTRIES = 500;

const DISALLOW_ALL = 'User-agent: *\nDisallow: /';

// origin -> { robots, unreachable, expiresAt }
const robotsCache = new Map();

function getUserAgent() {
  return process.env.CRAWLER_USER_AGENT || DEFAULT_USER_AGENT;
}

/**
 * Fetch and parse robots.txt for an origin.
 *
 * Follows the Robots Exclusion Protocol (RFC 9309): a 4xx response means no
 * restrictions; a 5xx or network failure means the site is treated as fully
 * disallowed until the cache entry expires.
 */
async function loadRobots(origin) {
  const robotsUrl = `${origin}/robots.txt`;
  try {
    const response = await fetchPublic(robotsUrl, {
      headers: { 'User-Agent': getUserAgent(), Accept: 'text/plain,*/*;q=0.5' },
      signal: AbortSignal.timeout(ROBOTS_FETCH_TIMEOUT_MS)
    });

    if (response.ok) {
      return { robots: robotsParser(robotsUrl, await response.text()), unreachable: false };
    }
    if (response.status >= 400 && response.status < 500) {
      return { robots: robotsParser(robotsUrl, ''), unreachable: false };
    }
    return { robots: robotsParser(robotsUrl, DISALLOW_ALL), unreachable: true };
  } catch {
    return { robots: robotsParser(robotsUrl, DISALLOW_ALL), unreachable: true };
  }
}

async function getRobotsEntry(url) {
  const origin = new URL(url).origin;
  const cached = robotsCache.get(origin);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const loaded = await loadRobots(origin);
  // Retry an unreachable robots.txt sooner than a successfully read one.
  const ttl = loaded.unreachable ? Math.min(ROBOTS_CACHE_TTL_MS, 30 * 60 * 1000) : ROBOTS_CACHE_TTL_MS;
  const entry = { ...loaded, expiresAt: Date.now() + ttl };
  if (robotsCache.size >= ROBOTS_CACHE_MAX_ENTRIES) {
    robotsCache.delete(robotsCache.keys().next().value);
  }
  robotsCache.set(origin, entry);
  return entry;
}

async function getRobots(url) {
  return (await getRobotsEntry(url)).robots;
}

/**
 * Whether robots.txt lets VruttaantBot fetch this URL.
 * Can be switched off with ROBOTS_TXT_ENFORCED=false for local testing only.
 */
async function isAllowedByRobots(url) {
  if (process.env.ROBOTS_TXT_ENFORCED === 'false') {
    return true;
  }
  const robots = await getRobots(url);
  return robots.isAllowed(url, ROBOTS_TOKEN) !== false;
}

/** Sitemaps listed in robots.txt for the URL's origin. */
async function getSitemapsFromRobots(url) {
  const robots = await getRobots(url);
  return robots.getSitemaps();
}

class RobotsDisallowedError extends Error {
  constructor(url, { unreachable = false } = {}) {
    super(
      unreachable
        ? `robots.txt for ${new URL(url).origin} could not be read; not crawling ${url}`
        : `robots.txt disallows fetching ${url}`
    );
    this.name = 'RobotsDisallowedError';
    this.code = unreachable ? 'ROBOTS_UNREACHABLE' : 'ROBOTS_DISALLOWED';
  }
}

async function assertAllowedByRobots(url) {
  if (!(await isAllowedByRobots(url))) {
    const { unreachable } = await getRobotsEntry(url);
    throw new RobotsDisallowedError(url, { unreachable });
  }
}

/**
 * Fetch a publisher URL with the crawler's user agent.
 * Only public http(s) addresses are reached, and robots.txt is checked for the
 * URL and for every redirect target. Throws RobotsDisallowedError when a URL
 * may not be fetched and BlockedAddressError for non-public addresses.
 */
async function politeFetch(url, { accept, timeoutMs = 8000 } = {}) {
  return fetchPublic(
    url,
    {
      headers: {
        'User-Agent': getUserAgent(),
        Accept: accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.9,hi-IN;q=0.8,kn-IN;q=0.8'
      },
      signal: AbortSignal.timeout(timeoutMs)
    },
    { beforeRequest: assertAllowedByRobots }
  );
}

function clearRobotsCache() {
  robotsCache.clear();
}

module.exports = {
  DEFAULT_USER_AGENT,
  ROBOTS_TOKEN,
  getUserAgent,
  isAllowedByRobots,
  getSitemapsFromRobots,
  politeFetch,
  RobotsDisallowedError,
  BlockedAddressError,
  clearRobotsCache
};
