/* global document, confirm, alert */
'use strict';

// Vruttaant editorial panel. All publisher-supplied text is set with
// textContent, never innerHTML.
(function () {
  const API = '/api/v1';
  const LANG_NAMES = { en: 'English', hi: 'Hindi', kn: 'Kannada' };
  const REASON_LABELS = {
    missing_ai_summary: 'No AI summary',
    length_out_of_range: 'Length out of range',
    wrong_language_script: 'Wrong language/script',
    unsupported_numbers: 'Numbers not in source',
    copied_from_source: 'Copied from publisher',
    non_neutral_tone: 'Non-neutral tone'
  };

  const $ = (id) => document.getElementById(id);
  const state = { reviewPage: 1 };

  function tokens() {
    return {
      access: sessionStorage.getItem('vr_access'),
      refresh: sessionStorage.getItem('vr_refresh')
    };
  }

  function saveTokens(t) {
    sessionStorage.setItem('vr_access', t.accessToken);
    sessionStorage.setItem('vr_refresh', t.refreshToken);
  }

  function signOut() {
    const { refresh } = tokens();
    if (refresh) {
      fetch(`${API}/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: refresh }) }).catch(() => {});
    }
    sessionStorage.clear();
    showLogin();
  }

  async function refreshTokens() {
    const { refresh } = tokens();
    if (!refresh) return false;
    const res = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh })
    });
    if (!res.ok) return false;
    const body = await res.json();
    saveTokens(body.data.tokens);
    return true;
  }

  async function api(path, options = {}, retried = false) {
    const res = await fetch(`${API}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens().access}`, ...(options.headers || {}) }
    });
    if (res.status === 401 && !retried && (await refreshTokens())) {
      return api(path, options, true);
    }
    if (res.status === 401 || res.status === 403) {
      signOut();
      throw new Error('Signed out: admin access required.');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.error?.message || `Request failed (${res.status})`);
    return body;
  }

  function showLogin() {
    $('login').hidden = false;
    $('tabs').hidden = true;
    $('review').hidden = true;
    $('sources').hidden = true;
  }

  function showTab(name) {
    $('login').hidden = true;
    $('tabs').hidden = false;
    for (const btn of document.querySelectorAll('#tabs [data-tab]')) btn.classList.toggle('active', btn.dataset.tab === name);
    $('review').hidden = name !== 'review';
    $('sources').hidden = name !== 'sources';
    if (name === 'review') loadReview(true);
    else loadSources();
  }

  function formatDate(value) {
    return value ? new Date(value).toLocaleString() : '—';
  }

  // ---- Review queue -------------------------------------------------------

  function renderCard(card) {
    const node = $('card-template').content.firstElementChild.cloneNode(true);
    node.querySelector('.lang').textContent = LANG_NAMES[card.language] || card.language;
    const source = node.querySelector('.source');
    source.textContent = card.source || 'Source';
    source.href = card.url;
    node.querySelector('.date').textContent = formatDate(card.publishedAt || card.scrapedAt);
    node.querySelector('.title').textContent = card.title;
    node.querySelector('.original').textContent = card.summary || '(no publisher text)';
    const textarea = node.querySelector('.ai-summary');
    textarea.value = card.aiSummary || '';
    textarea.lang = card.language;

    const reasons = node.querySelector('.reasons');
    for (const reason of card.review?.reasons || []) {
      const li = document.createElement('li');
      li.textContent = REASON_LABELS[reason] || reason;
      reasons.appendChild(li);
    }
    const related = card.relatedSources || [];
    node.querySelector('.related').textContent = related.length
      ? `Also reported by: ${related.map((r) => r.source).join(', ')}`
      : '';

    const status = node.querySelector('.status');
    const buttons = node.querySelectorAll('.actions button');
    async function act(action) {
      buttons.forEach((b) => (b.disabled = true));
      status.textContent = 'Saving…';
      try {
        const payload = { action };
        if (action === 'approve' && textarea.value.trim() !== (card.aiSummary || '').trim()) {
          payload.aiSummary = textarea.value.trim();
        }
        await api(`/admin/review/${card._id}`, { method: 'POST', body: JSON.stringify(payload) });
        status.textContent = action === 'approve' ? 'Approved' : 'Rejected';
        status.className = 'status ok';
        node.style.opacity = '.55';
      } catch (err) {
        status.textContent = err.message;
        status.className = 'status error';
        buttons.forEach((b) => (b.disabled = false));
      }
    }
    node.querySelector('.approve').addEventListener('click', () => act('approve'));
    node.querySelector('.reject').addEventListener('click', () => {
      if (confirm('Remove this card from every feed?')) act('reject');
    });
    return node;
  }

  async function loadReview(reset) {
    if (reset) {
      state.reviewPage = 1;
      $('review-list').replaceChildren();
    }
    const params = new URLSearchParams({ status: $('review-status').value, page: String(state.reviewPage), limit: '20' });
    if ($('review-language').value) params.set('language', $('review-language').value);
    try {
      const { data } = await api(`/admin/review?${params}`);
      data.cards.forEach((card) => $('review-list').appendChild(renderCard(card)));
      $('review-count').textContent = `${data.total} card${data.total === 1 ? '' : 's'}`;
      $('review-more').hidden = !data.hasMore;
      if (!data.total) {
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = 'Nothing here.';
        $('review-list').appendChild(p);
      }
    } catch (err) {
      $('review-count').textContent = err.message;
    }
  }

  // ---- Sources ------------------------------------------------------------

  function renderSourceRow(source) {
    const tr = document.createElement('tr');
    const cell = (text) => {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
      return td;
    };

    const nameCell = cell('');
    const link = document.createElement('a');
    link.href = source.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = source.name || source.url;
    nameCell.appendChild(link);

    cell(source.language);
    cell(source.lastIngestMethod || '—');

    const feedCell = cell('');
    const feedInput = document.createElement('input');
    feedInput.type = 'url';
    feedInput.placeholder = 'auto-discover';
    feedInput.value = source.feedUrl || '';
    const feedStatus = document.createElement('div');
    feedStatus.className = 'muted';
    feedInput.addEventListener('change', async () => {
      feedStatus.textContent = 'Saving…';
      try {
        await api(`/admin/sources/${source._id}`, { method: 'PATCH', body: JSON.stringify({ feedUrl: feedInput.value.trim() }) });
        feedStatus.textContent = 'Saved';
      } catch (err) {
        feedStatus.textContent = err.message;
      }
    });
    feedCell.append(feedInput, feedStatus);

    const syncCell = cell(formatDate(source.lastSyncedAt));
    if (source.lastError) {
      const err = document.createElement('div');
      err.className = 'error';
      err.textContent = source.lastError;
      syncCell.appendChild(err);
    }

    const enabledCell = cell('');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = source.enabled !== false;
    toggle.addEventListener('change', async () => {
      toggle.disabled = true;
      try {
        await api(`/admin/sources/${source._id}`, { method: 'PATCH', body: JSON.stringify({ enabled: toggle.checked }) });
      } catch (err) {
        toggle.checked = !toggle.checked;
        alert(err.message);
      } finally {
        toggle.disabled = false;
      }
    });
    enabledCell.appendChild(toggle);
    return tr;
  }

  async function loadSources() {
    const params = new URLSearchParams({ includeDisabled: 'true', includeSuspended: 'true' });
    if ($('sources-language').value) params.set('language', $('sources-language').value);
    try {
      const { data } = await api(`/admin/sources?${params}`);
      $('sources-body').replaceChildren(...data.sources.map(renderSourceRow));
      $('sources-count').textContent = `${data.count} sources`;
    } catch (err) {
      $('sources-count').textContent = err.message;
    }
  }

  // ---- Wiring -------------------------------------------------------------

  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    $('login-error').textContent = '';
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') })
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message || 'Sign-in failed.');
      if (body.data.user.role !== 'admin') throw new Error('This account is not an admin.');
      saveTokens(body.data.tokens);
      showTab('review');
    } catch (err) {
      $('login-error').textContent = err.message;
    }
  });

  for (const btn of document.querySelectorAll('#tabs [data-tab]')) {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  }
  $('signout').addEventListener('click', signOut);
  $('review-refresh').addEventListener('click', () => loadReview(true));
  $('review-status').addEventListener('change', () => loadReview(true));
  $('review-language').addEventListener('change', () => loadReview(true));
  $('review-more').addEventListener('click', () => {
    state.reviewPage += 1;
    loadReview(false);
  });
  $('sources-refresh').addEventListener('click', loadSources);
  $('sources-language').addEventListener('change', loadSources);

  if (tokens().access) showTab('review');
  else showLogin();
})();
