const { parseFeed, discoverFeedLinks, htmlToText } = require('../src/services/feedService');

describe('feedService.parseFeed', () => {
  it('parses RSS 2.0 with media images and HTML descriptions', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
        <channel>
          <title>Example</title>
          <item>
            <title><![CDATA[Bengaluru metro line opens to the public]]></title>
            <link>https://news.example.com/metro</link>
            <description><![CDATA[<p>The new line connects <b>Whitefield</b> &amp; KR Puram.</p>]]></description>
            <pubDate>Sun, 13 Dec 2026 08:00:00 +0530</pubDate>
            <media:content url="https://img.example.com/metro.jpg" medium="image" />
            <category>City</category>
          </item>
          <item>
            <title>Second story</title>
            <guid>https://news.example.com/second</guid>
            <enclosure url="https://img.example.com/second.jpg" type="image/jpeg" />
          </item>
        </channel>
      </rss>`;

    const { format, entries } = parseFeed(xml, 'https://news.example.com/rss');

    expect(format).toBe('rss');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      title: 'Bengaluru metro line opens to the public',
      url: 'https://news.example.com/metro',
      description: 'The new line connects Whitefield & KR Puram.',
      imageUrl: 'https://img.example.com/metro.jpg',
      categories: ['City']
    });
    expect(entries[0].publishedAt.toISOString()).toBe('2026-12-13T02:30:00.000Z');
    expect(entries[1].url).toBe('https://news.example.com/second');
    expect(entries[1].imageUrl).toBe('https://img.example.com/second.jpg');
  });

  it('parses Atom feeds and resolves relative links', () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <title type="html">ಬೆಂಗಳೂರು ಸುದ್ದಿ</title>
          <link rel="alternate" href="/kn/story-1" />
          <link rel="enclosure" href="/audio.mp3" />
          <summary>Short summary</summary>
          <updated>2026-12-13T05:00:00Z</updated>
          <category term="Politics" />
        </entry>
      </feed>`;

    const { format, entries } = parseFeed(xml, 'https://kn.example.com/feed');

    expect(format).toBe('atom');
    expect(entries[0]).toMatchObject({
      title: 'ಬೆಂಗಳೂರು ಸುದ್ದಿ',
      url: 'https://kn.example.com/kn/story-1',
      description: 'Short summary',
      categories: ['Politics']
    });
  });

  it('parses RSS 1.0 (RDF) feeds', () => {
    const xml = `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
        <item><title>RDF headline here</title><link>https://rdf.example.com/a</link><dc:date>2026-12-13T01:00:00Z</dc:date></item>
      </rdf:RDF>`;

    const { format, entries } = parseFeed(xml, 'https://rdf.example.com/');
    expect(format).toBe('rdf');
    expect(entries[0].url).toBe('https://rdf.example.com/a');
    expect(entries[0].publishedAt.toISOString()).toBe('2026-12-13T01:00:00.000Z');
  });

  it('parses Google News sitemaps and ignores plain sitemap URLs', () => {
    const xml = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
        <url>
          <loc>https://hi.example.com/news/1</loc>
          <news:news>
            <news:publication><news:name>Example</news:name><news:language>hi</news:language></news:publication>
            <news:publication_date>2026-12-13T06:00:00+05:30</news:publication_date>
            <news:title>हिंदी समाचार शीर्षक</news:title>
            <news:keywords>राजनीति, चुनाव</news:keywords>
          </news:news>
          <image:image><image:loc>https://hi.example.com/img/1.jpg</image:loc></image:image>
        </url>
        <url><loc>https://hi.example.com/about</loc></url>
      </urlset>`;

    const { format, entries } = parseFeed(xml, 'https://hi.example.com/news-sitemap.xml');
    expect(format).toBe('news-sitemap');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      title: 'हिंदी समाचार शीर्षक',
      url: 'https://hi.example.com/news/1',
      imageUrl: 'https://hi.example.com/img/1.jpg',
      categories: ['राजनीति', 'चुनाव']
    });
  });

  it('returns no format for HTML or broken input', () => {
    expect(parseFeed('<html><body><p>hi</p></body></html>', 'https://x.example.com').format).toBeNull();
    expect(parseFeed('', 'https://x.example.com').entries).toEqual([]);
  });

  it('drops entries without a title or an http(s) link', () => {
    const xml = `<rss><channel>
        <item><title>No link</title></item>
        <item><title>Bad scheme</title><link>javascript:alert(1)</link></item>
        <item><link>https://ok.example.com/no-title</link></item>
      </channel></rss>`;
    expect(parseFeed(xml, 'https://ok.example.com/').entries).toEqual([]);
  });
});

describe('feedService.discoverFeedLinks', () => {
  it('finds advertised feeds in page order and skips comment feeds', () => {
    const html = `<html><head>
        <link rel="alternate" type="application/rss+xml" href="/feed/" />
        <link rel="alternate" type="application/rss+xml" href="/comments/feed/" />
        <link rel="alternate" type="application/atom+xml" href="https://cdn.example.com/atom.xml" />
        <link rel="alternate" hreflang="hi" href="/hi/" />
        <link rel="stylesheet" href="/style.css" />
      </head></html>`;

    expect(discoverFeedLinks(html, 'https://site.example.com/')).toEqual([
      'https://site.example.com/feed/',
      'https://cdn.example.com/atom.xml'
    ]);
  });
});

describe('feedService.htmlToText', () => {
  it('strips tags and collapses whitespace', () => {
    expect(htmlToText('<p>Hello <i>world</i></p>\n<p>again</p>')).toBe('Hello world again');
    expect(htmlToText('plain   text')).toBe('plain text');
  });
});
