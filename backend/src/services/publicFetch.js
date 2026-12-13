const dns = require('node:dns');
const net = require('node:net');
const { Agent } = require('undici');

/**
 * Outbound requests to publisher URLs that come from admins or feeds.
 *
 * Guards against server-side request forgery: only http(s), and every
 * address the host name resolves to must be public. The address check runs
 * inside the connection's DNS lookup, so it also covers DNS rebinding, and
 * redirects are followed by hand so each hop is checked again.
 */

const MAX_REDIRECTS = 5;

const blocked = new net.BlockList();
[
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4]
].forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv4'));
[
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8]
].forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv6'));

class BlockedAddressError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BlockedAddressError';
    this.code = 'BLOCKED_ADDRESS';
  }
}

function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    return !blocked.check(address, 'ipv4');
  }
  if (family === 6) {
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
    if (mapped) {
      return isPublicAddress(mapped[1]);
    }
    return !blocked.check(address, 'ipv6');
  }
  return false;
}

/** dns.lookup replacement that refuses hosts resolving to non-public addresses. */
function publicLookup(hostname, options, callback) {
  const opts = typeof options === 'function' ? {} : options || {};
  const cb = typeof options === 'function' ? options : callback;
  dns.lookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) {
      cb(err);
      return;
    }
    const list = Array.isArray(addresses) ? addresses : [];
    if (list.length === 0 || list.some((entry) => !isPublicAddress(entry.address))) {
      cb(new BlockedAddressError(`${hostname} resolves to a non-public address`));
      return;
    }
    if (opts.all) {
      cb(null, list);
    } else {
      cb(null, list[0].address, list[0].family);
    }
  });
}

const publicAgent = new Agent({ connect: { lookup: publicLookup } });

/**
 * Parse and check a URL before any request is made.
 * Returns the URL object; throws BlockedAddressError otherwise.
 */
function assertPublicHttpUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new BlockedAddressError('Invalid URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BlockedAddressError('Only HTTP and HTTPS URLs can be fetched');
  }
  if (parsed.username || parsed.password) {
    throw new BlockedAddressError('URLs with credentials cannot be fetched');
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  // IP literals skip DNS lookup at connect time, so check them here.
  if (net.isIP(host) && !isPublicAddress(host)) {
    throw new BlockedAddressError(`${host} is not a public address`);
  }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new BlockedAddressError(`${host} is not a public host`);
  }
  return parsed;
}

/**
 * fetch() for untrusted publisher URLs.
 *
 * @param {string} url
 * @param {object} init fetch options (headers, signal, ...); redirect is managed here
 * @param {object} [options]
 * @param {(url: string) => Promise<void>} [options.beforeRequest] called for the first URL and
 *   every redirect target, e.g. to check robots.txt; throw to stop
 * @param {number} [options.maxRedirects]
 */
async function fetchPublic(url, init = {}, { beforeRequest, maxRedirects = MAX_REDIRECTS } = {}) {
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const target = assertPublicHttpUrl(current);
    if (beforeRequest) {
      await beforeRequest(target.href);
    }
    const response = await fetch(target.href, { ...init, redirect: 'manual', dispatcher: publicAgent });
    const location = response.headers && response.headers.get ? response.headers.get('location') : null;
    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, target.href).href;
      continue;
    }
    return response;
  }
  throw new BlockedAddressError(`Too many redirects from ${url}`);
}

module.exports = {
  BlockedAddressError,
  isPublicAddress,
  publicLookup,
  assertPublicHttpUrl,
  fetchPublic
};
