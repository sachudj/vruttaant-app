/* global document, window */
'use strict';

const STRINGS = {
  en: { latest: 'Latest', trending: 'Trending', allIndia: 'All India', loading: 'Loading…', empty: 'No stories yet. Try another region or come back later.', error: 'Could not load stories. Check your connection and try again.', more: 'More stories', readAt: 'Read at' },
  hi: { latest: 'ताज़ा', trending: 'ट्रेंडिंग', allIndia: 'पूरा भारत', loading: 'लोड हो रहा है…', empty: 'अभी कोई ख़बर नहीं। कोई और क्षेत्र चुनें या बाद में आएँ।', error: 'ख़बरें लोड नहीं हो सकीं। कनेक्शन जाँचें और फिर से कोशिश करें।', more: 'और ख़बरें', readAt: 'पढ़ें:' },
  kn: { latest: 'ಇತ್ತೀಚಿನ', trending: 'ಟ್ರೆಂಡಿಂಗ್', allIndia: 'ಇಡೀ ಭಾರತ', loading: 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…', empty: 'ಇನ್ನೂ ಸುದ್ದಿಗಳಿಲ್ಲ. ಬೇರೆ ಪ್ರದೇಶ ಆಯ್ಕೆಮಾಡಿ ಅಥವಾ ನಂತರ ಬನ್ನಿ.', error: 'ಸುದ್ದಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.', more: 'ಇನ್ನಷ್ಟು ಸುದ್ದಿ', readAt: 'ಓದಿ:' }
};
const LANGS = Object.keys(STRINGS);

const params = new URLSearchParams(window.location.search);
const state = {
  lang: LANGS.includes(params.get('lang')) ? params.get('lang') : 'en',
  sort: params.get('sort') === 'trending' ? 'trending' : 'latest',
  region: /^[A-Z]{2}$/.test(params.get('region') || '') ? params.get('region') : '',
  page: 1,
  states: []
};

const $ = (id) => document.getElementById(id);
const t = (key) => STRINGS[state.lang][key];

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') node.setAttribute(k, v);
  });
  children.flat().forEach((c) => node.append(c instanceof window.Node ? c : document.createTextNode(String(c ?? ''))));
  return node;
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

function timeAgo(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((date.getTime() - Date.now()) / 60000);
  const fmt = new Intl.RelativeTimeFormat(`${state.lang}-IN`, { numeric: 'auto' });
  if (Math.abs(minutes) < 60) return fmt.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 48) return fmt.format(hours, 'hour');
  return fmt.format(Math.round(hours / 24), 'day');
}

function renderCard(card) {
  const original = safeUrl(card.url);
  const storyHref = `/story/${encodeURIComponent(card._id || card.id || '')}`;
  const when = timeAgo(card.publishedAt || card.scrapedAt);
  return el('li', { class: 'card', lang: card.language || state.lang },
    el('p', { class: 'meta' }, card.source || '', when ? ` · ${when}` : ''),
    el('h2', {}, el('a', { href: storyHref }, card.title || '')),
    el('p', {}, card.aiSummary || card.summary || ''),
    original ? el('p', { class: 'meta' }, el('a', { href: original, rel: 'noopener' }, `${t('readAt')} ${card.source || ''} →`)) : ''
  );
}

function syncUrl() {
  const next = new URLSearchParams();
  next.set('lang', state.lang);
  if (state.sort !== 'latest') next.set('sort', state.sort);
  if (state.region) next.set('region', state.region);
  window.history.replaceState(null, '', `/read?${next}`);
}

function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  const sort = $('sort');
  sort.options[0].textContent = t('latest');
  sort.options[1].textContent = t('trending');
  sort.value = state.sort;
  const region = $('region');
  region.replaceChildren(el('option', { value: '' }, t('allIndia')));
  state.states
    .slice()
    .sort((a, b) => (a.names[state.lang] || a.names.en).localeCompare(b.names[state.lang] || b.names.en, state.lang))
    .forEach((s) => region.append(el('option', { value: s.code }, s.names[state.lang] || s.names.en)));
  region.value = state.region;
  $('more').textContent = t('more');
}

async function load(reset) {
  if (reset) {
    state.page = 1;
    $('cards').replaceChildren();
  }
  $('status').textContent = t('loading');
  $('status').hidden = false;
  $('more').hidden = true;
  const query = new URLSearchParams({ language: state.lang, sort: state.sort, page: String(state.page), limit: '20' });
  if (state.region) query.set('region', state.region);
  try {
    const res = await fetch(`/api/v1/news/cards?${query}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const cards = Array.isArray(data.cards) ? data.cards : [];
    $('cards').append(...cards.map(renderCard));
    const none = state.page === 1 && cards.length === 0;
    $('status').textContent = none ? t('empty') : '';
    $('status').hidden = !none;
    $('more').hidden = !data.hasMore;
  } catch {
    $('status').textContent = t('error');
    $('status').hidden = false;
  }
}

async function loadRegions() {
  try {
    const res = await fetch('/api/v1/meta/regions');
    if (res.ok) state.states = (await res.json()).states || [];
  } catch {
    state.states = [];
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  document.querySelectorAll('.tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.lang === state.lang) return;
      state.lang = button.dataset.lang;
      applyLanguage();
      syncUrl();
      load(true);
    });
  });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; syncUrl(); load(true); });
  $('region').addEventListener('change', (e) => { state.region = e.target.value; syncUrl(); load(true); });
  $('more').addEventListener('click', () => { state.page += 1; load(false); });

  applyLanguage();
  await Promise.all([loadRegions(), load(true)]);
  applyLanguage();
});
