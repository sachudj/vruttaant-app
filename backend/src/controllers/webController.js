const NewsCard = require('../models/NewsCard');
const isValidObjectId = require('../utils/isValidObjectId');
const { isDatabaseConnected } = require('../config/database');

const PLAY_STORE_URL = process.env.PLAY_STORE_URL || 'https://play.google.com/store/apps/details?id=in.vruttaant.app';

const TEXT = {
  en: { readFull: 'Read the full story at', alsoCovered: 'Also covered by', getApp: 'Get Vruttaant on Google Play', moreNews: 'More news', summaryNote: 'Short summary by Vruttaant. The original article is the authoritative version.', notFound: 'This story is no longer available.' },
  hi: { readFull: 'पूरी ख़बर पढ़ें:', alsoCovered: 'इन्होंने भी बताया', getApp: 'Google Play पर Vruttaant पाएँ', moreNews: 'और ख़बरें', summaryNote: 'Vruttaant का छोटा सारांश। मूल लेख ही प्रामाणिक है।', notFound: 'यह ख़बर अब उपलब्ध नहीं है।' },
  kn: { readFull: 'ಪೂರ್ಣ ಸುದ್ದಿ ಓದಿ:', alsoCovered: 'ಇವರೂ ವರದಿ ಮಾಡಿದ್ದಾರೆ', getApp: 'Google Play ನಲ್ಲಿ Vruttaant ಪಡೆಯಿರಿ', moreNews: 'ಇನ್ನಷ್ಟು ಸುದ್ದಿ', summaryNote: 'Vruttaant ನ ಸಂಕ್ಷಿಪ್ತ ಸಾರಾಂಶ. ಮೂಲ ಲೇಖನವೇ ಅಧಿಕೃತ.', notFound: 'ಈ ಸುದ್ದಿ ಈಗ ಲಭ್ಯವಿಲ್ಲ.' }
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Only absolute http(s) URLs may become links or preview images. */
function safeHttpUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

function publicBaseUrl(req) {
  const configured = process.env.PUBLIC_BASE_URL;
  if (configured) return configured.replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

function truncate(text, max) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function page({ lang, title, description, canonical, image, body, status = 'ok' }) {
  const t = escapeHtml;
  return `<!DOCTYPE html>
<html lang="${t(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${t(title)} · Vruttaant</title>
  <meta name="description" content="${t(description)}">
  ${status === 'ok' ? `<link rel="canonical" href="${t(canonical)}">` : '<meta name="robots" content="noindex">'}
  <meta property="og:site_name" content="Vruttaant">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${t(title)}">
  <meta property="og:description" content="${t(description)}">
  <meta property="og:url" content="${t(canonical)}">
  ${image ? `<meta property="og:image" content="${t(image)}">` : ''}
  <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
  <link rel="stylesheet" href="/web/story.css">
</head>
<body>
<main>
  <header><a class="brand" href="/read?lang=${t(lang)}">Vruttaant</a></header>
  ${body}
</main>
</body>
</html>`;
}

async function renderStory(req, res, next) {
  try {
    const { id } = req.params;
    const base = publicBaseUrl(req);
    const notFound = (code) => {
      const strings = TEXT.en;
      res.status(code).set('Cache-Control', 'no-store').type('html').send(page({
        lang: 'en',
        title: 'Story not found',
        description: strings.notFound,
        canonical: `${base}/read`,
        status: 'missing',
        body: `<p class="missing">${escapeHtml(strings.notFound)}</p><p><a href="/read">${escapeHtml(strings.moreNews)}</a></p>`
      }));
    };

    if (!isValidObjectId(id)) return notFound(404);
    if (!isDatabaseConnected()) return notFound(503);

    const card = await NewsCard.findOne(
      { _id: { $eq: id }, 'review.status': { $ne: 'rejected' } },
      'title summary aiSummary url imageUrl source language category publishedAt relatedSources'
    ).lean();
    if (!card) return notFound(404);

    const lang = TEXT[card.language] ? card.language : 'en';
    const strings = TEXT[lang];
    const summary = card.aiSummary || card.summary || '';
    const original = safeHttpUrl(card.url);
    const image = safeHttpUrl(card.imageUrl);
    const canonical = `${base}/story/${card._id}`;
    const related = (card.relatedSources || [])
      .map((item) => ({ source: item.source, url: safeHttpUrl(item.url) }))
      .filter((item) => item.source && item.url)
      .slice(0, 5);
    const published = card.publishedAt ? new Date(card.publishedAt) : null;
    const dateText = published && !Number.isNaN(published.getTime())
      ? published.toLocaleDateString(`${lang}-IN`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
      : '';

    const body = `
  <article>
    <p class="meta">${escapeHtml(card.source || '')}${dateText ? ` · ${escapeHtml(dateText)}` : ''}</p>
    <h1>${escapeHtml(card.title)}</h1>
    ${image ? `<img class="hero" src="${escapeHtml(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
    <p class="summary">${escapeHtml(summary)}</p>
    ${original ? `<p class="original"><a href="${escapeHtml(original)}" rel="noopener">${escapeHtml(strings.readFull)} ${escapeHtml(card.source || '')} →</a></p>` : ''}
    ${related.length ? `<p class="related">${escapeHtml(strings.alsoCovered)}: ${related.map((r) => `<a href="${escapeHtml(r.url)}" rel="noopener">${escapeHtml(r.source)}</a>`).join(', ')}</p>` : ''}
    <p class="note">${escapeHtml(strings.summaryNote)}</p>
  </article>
  <nav class="cta">
    <a class="app" href="${escapeHtml(PLAY_STORE_URL)}">${escapeHtml(strings.getApp)}</a>
    <a href="/read?lang=${escapeHtml(lang)}">${escapeHtml(strings.moreNews)}</a>
  </nav>`;

    res.set('Cache-Control', 'public, max-age=300');
    return res.type('html').send(page({
      lang,
      title: card.title,
      description: truncate(summary, 200),
      canonical,
      image,
      body
    }));
  } catch (error) {
    return next(error);
  }
}

module.exports = { renderStory, escapeHtml, safeHttpUrl };
