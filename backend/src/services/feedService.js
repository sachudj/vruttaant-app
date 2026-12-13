const cheerio = require('cheerio');
const { XMLParser } = require('fast-xml-parser');

/**
 * Parsing and discovery of publisher feeds: RSS 2.0, RSS 1.0 (RDF), Atom,
 * and Google News sitemaps. Feeds are the preferred way to ingest news
 * (decision D1): they are published for reuse and change far less than HTML.
 */

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true,
  parseTagValue: false,
  processEntities: true,
  htmlEntities: true,
  isArray: (name) => ['item', 'entry', 'url', 'link', 'media:content', 'media:thumbnail', 'enclosure', 'category'].includes(name)
});

const FEED_LINK_TYPES = ['application/rss+xml', 'application/atom+xml', 'application/rdf+xml', 'application/xml', 'text/xml'];

function textOf(value) {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value)) return textOf(value[0]);
  if (typeof value === 'object') return String(value['#text'] ?? '').trim();
  return String(value).trim();
}

/** Strip markup from feed descriptions, which are often HTML. */
function htmlToText(value) {
  const raw = textOf(value);
  if (!raw) return '';
  if (!/[<&]/.test(raw)) return raw.replace(/\s+/g, ' ').trim();
  return cheerio.load(`<div>${raw}</div>`)('div').text().replace(/\s+/g, ' ').trim();
}

function resolveHttpUrl(baseUrl, raw) {
  const value = textOf(raw);
  if (!value) return '';
  try {
    const resolved = new URL(value, baseUrl);
    return resolved.protocol === 'http:' || resolved.protocol === 'https:' ? resolved.toString() : '';
  } catch {
    return '';
  }
}

function parseFeedDate(value) {
  const raw = textOf(value);
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function firstImageFromHtml(html, baseUrl) {
  const raw = textOf(html);
  if (!raw || !raw.includes('<img')) return '';
  const src = cheerio.load(raw)('img').first().attr('src');
  return src ? resolveHttpUrl(baseUrl, src) : '';
}

function pickImage(item, baseUrl) {
  const candidates = [];
  for (const media of item['media:content'] || []) {
    const medium = media['@_medium'] || '';
    const type = media['@_type'] || '';
    if (!medium || medium === 'image' || type.startsWith('image/')) candidates.push(media['@_url']);
  }
  for (const thumb of item['media:thumbnail'] || []) candidates.push(thumb['@_url']);
  for (const enclosure of item.enclosure || []) {
    if (String(enclosure['@_type'] || '').startsWith('image/')) candidates.push(enclosure['@_url']);
  }
  const imageField = item.image;
  if (imageField) candidates.push(typeof imageField === 'object' ? imageField.url || imageField['@_href'] : imageField);

  for (const candidate of candidates) {
    const resolved = resolveHttpUrl(baseUrl, candidate);
    if (resolved) return resolved;
  }
  return firstImageFromHtml(item['content:encoded'] || item.description || item.content, baseUrl);
}

function atomLink(entry, baseUrl) {
  const links = entry.link || [];
  const alternate = links.find((l) => !l['@_rel'] || l['@_rel'] === 'alternate') || links[0];
  if (!alternate) return '';
  return resolveHttpUrl(baseUrl, typeof alternate === 'object' ? alternate['@_href'] : alternate);
}

function rssItemToEntry(item, baseUrl) {
  const link = resolveHttpUrl(baseUrl, (item.link || [])[0]) || resolveHttpUrl(baseUrl, item.guid);
  return {
    title: htmlToText(item.title),
    url: link,
    description: htmlToText(item.description || item['content:encoded']),
    publishedAt: parseFeedDate(item.pubDate || item['dc:date']),
    imageUrl: pickImage(item, baseUrl),
    categories: (item.category || []).map(textOf).filter(Boolean)
  };
}

function atomEntryToEntry(entry, baseUrl) {
  return {
    title: htmlToText(entry.title),
    url: atomLink(entry, baseUrl),
    description: htmlToText(entry.summary || entry.content),
    publishedAt: parseFeedDate(entry.published || entry.updated),
    imageUrl: pickImage(entry, baseUrl),
    categories: (entry.category || []).map((c) => (typeof c === 'object' ? c['@_term'] || c['@_label'] : c)).filter(Boolean)
  };
}

function newsSitemapUrlToEntry(urlNode, baseUrl) {
  const news = urlNode['news:news'] || {};
  const image = urlNode['image:image'];
  const imageLoc = Array.isArray(image) ? image[0]?.['image:loc'] : image?.['image:loc'];
  return {
    title: htmlToText(news['news:title']),
    url: resolveHttpUrl(baseUrl, urlNode.loc),
    description: '',
    publishedAt: parseFeedDate(news['news:publication_date'] || urlNode.lastmod),
    imageUrl: resolveHttpUrl(baseUrl, imageLoc),
    categories: textOf(news['news:keywords']).split(',').map((k) => k.trim()).filter(Boolean)
  };
}

/**
 * Parse feed XML into entries. Returns { format, entries } where format is
 * 'rss', 'rdf', 'atom', 'news-sitemap' or null if the document is not a feed.
 */
function parseFeed(xml, feedUrl) {
  let doc;
  try {
    doc = parser.parse(String(xml || ''));
  } catch {
    return { format: null, entries: [] };
  }

  let format = null;
  let entries = [];

  if (doc.rss?.channel) {
    format = 'rss';
    const channel = Array.isArray(doc.rss.channel) ? doc.rss.channel[0] : doc.rss.channel;
    entries = (channel.item || []).map((item) => rssItemToEntry(item, feedUrl));
  } else if (doc['rdf:RDF']) {
    format = 'rdf';
    entries = (doc['rdf:RDF'].item || []).map((item) => rssItemToEntry(item, feedUrl));
  } else if (doc.feed) {
    format = 'atom';
    entries = (doc.feed.entry || []).map((entry) => atomEntryToEntry(entry, feedUrl));
  } else if (doc.urlset?.url?.some((u) => u['news:news'])) {
    format = 'news-sitemap';
    entries = doc.urlset.url.filter((u) => u['news:news']).map((u) => newsSitemapUrlToEntry(u, feedUrl));
  }

  return { format, entries: entries.filter((e) => e.title && e.url) };
}

/** Feed URLs advertised in a page's <link rel="alternate"> tags, best first. */
function discoverFeedLinks(html, pageUrl) {
  const $ = cheerio.load(String(html || ''));
  const found = [];
  $('link[rel~="alternate"]').each((_, el) => {
    const type = String($(el).attr('type') || '').toLowerCase().split(';')[0].trim();
    if (!FEED_LINK_TYPES.includes(type)) return;
    const href = resolveHttpUrl(pageUrl, $(el).attr('href'));
    if (href && !found.includes(href)) found.push(href);
  });
  // Keep the page's order (sites list their main feed first); skip comment feeds.
  return found.filter((url) => !/comments?\/feed|\/comments?\b/i.test(url));
}

module.exports = {
  parseFeed,
  discoverFeedLinks,
  htmlToText
};
