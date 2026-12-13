const crypto = require('crypto');
const TranslationCache = require('../models/TranslationCache');
const { isDatabaseConnected } = require('../config/database');

/**
 * Story translation (decision D2: the AI model already used for summaries).
 *
 * Providers are swappable via TRANSLATION_PROVIDER:
 *   - 'llm'  (default) OpenAI-compatible chat completions at LLM_API_URL
 *   - 'none' translation switched off; originals are returned
 * Successful translations are cached in MongoDB, so each story is translated
 * once per language.
 */

const DEFAULT_LLM_API_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_LLM_MODEL = 'gpt-4o-mini';
const PROVIDER_TIMEOUT_MS = Number(process.env.TRANSLATION_TIMEOUT_MS || 15000);

class TranslationError extends Error {
  constructor(reason, message) {
    super(message || reason);
    this.reason = reason;
  }
}

function extractJsonObject(raw) {
  const text = String(raw || '').trim();
  try {
    return JSON.parse(text);
  } catch {
    // Some models wrap JSON in a code fence or add a sentence around it.
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new TranslationError('invalid_provider_payload');
    try {
      return JSON.parse(match[0]);
    } catch {
      throw new TranslationError('invalid_provider_payload');
    }
  }
}

const llmProvider = {
  name: 'llm',
  model() {
    return process.env.LLM_MODEL || DEFAULT_LLM_MODEL;
  },
  isConfigured() {
    return Boolean(process.env.LLM_API_KEY);
  },
  async translate({ title, summary, source, sourceLabel, targetLabel }) {
    const prompt = [
      `Translate the following news content from ${sourceLabel} to ${targetLabel}.`,
      'Preserve factual meaning, names, numbers and a neutral tone.',
      `Write natural ${targetLabel} in its native script.`,
      'Return ONLY valid JSON with keys "title" and "summary".'
    ].join(' ');
    const payload = [`Title: ${title}`, `Summary: ${summary}`, source ? `Source: ${source}` : '']
      .filter(Boolean)
      .join('\n');

    let response;
    try {
      response = await fetch(process.env.LLM_API_URL || DEFAULT_LLM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.LLM_API_KEY}`
        },
        body: JSON.stringify({
          model: this.model(),
          temperature: 0.1,
          messages: [
            { role: 'system', content: 'You are a precise news translation assistant.' },
            { role: 'user', content: `${prompt}\n\n${payload}` }
          ]
        }),
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
      });
    } catch (err) {
      throw new TranslationError('provider_unavailable', err.message);
    }

    if (!response.ok) {
      throw new TranslationError('provider_unavailable', `status ${response.status}`);
    }

    const body = await response.json().catch(() => null);
    const parsed = extractJsonObject(body?.choices?.[0]?.message?.content);
    return {
      title: String(parsed?.title || '').trim(),
      summary: String(parsed?.summary || '').trim()
    };
  }
};

const noneProvider = {
  name: 'none',
  model() {
    return '';
  },
  isConfigured() {
    return false;
  },
  async translate() {
    throw new TranslationError('provider_disabled');
  }
};

const PROVIDERS = { llm: llmProvider, none: noneProvider };

function getTranslationProvider() {
  const name = String(process.env.TRANSLATION_PROVIDER || 'llm').trim().toLowerCase();
  return PROVIDERS[name] || llmProvider;
}

function buildCacheKey(provider, sourceLanguage, targetLanguage, title, summary) {
  return crypto
    .createHash('sha256')
    .update([provider.name, provider.model(), sourceLanguage, targetLanguage, title, summary].join('␞'))
    .digest('hex');
}

async function readCache(key) {
  if (!isDatabaseConnected()) return null;
  try {
    return await TranslationCache.findOneAndUpdate({ key }, { $inc: { hits: 1 } }, { returnDocument: 'after' }).lean();
  } catch {
    return null;
  }
}

async function writeCache(entry) {
  if (!isDatabaseConnected()) return;
  try {
    await TranslationCache.updateOne({ key: entry.key }, { $setOnInsert: entry }, { upsert: true });
  } catch {
    // Caching is best-effort.
  }
}

/**
 * Translate a story's title and summary.
 *
 * @param {object} story { title, summary, source }
 * @param {object} langs { sourceLanguage, targetLanguage, sourceLabel, targetLabel }
 * @returns {Promise<{translated, title, summary, fallbackReason, cached, provider}>}
 *   On any failure the original text is returned with translated=false and a
 *   fallbackReason; this function does not throw for provider problems.
 */
async function translateStory({ title, summary, source = '' }, { sourceLanguage, targetLanguage, sourceLabel, targetLabel }) {
  const original = { title, summary };
  const provider = getTranslationProvider();

  if (!provider.isConfigured()) {
    return {
      translated: false,
      ...original,
      fallbackReason: provider.name === 'none' ? 'provider_disabled' : 'provider_not_configured',
      cached: false,
      provider: provider.name
    };
  }

  const key = buildCacheKey(provider, sourceLanguage, targetLanguage, title, summary);
  const hit = await readCache(key);
  if (hit) {
    return { translated: true, title: hit.title, summary: hit.summary, fallbackReason: null, cached: true, provider: provider.name };
  }

  try {
    const result = await provider.translate({ title, summary, source, sourceLanguage, targetLanguage, sourceLabel, targetLabel });
    const translatedTitle = result.title;
    const translatedSummary = result.summary;
    // Require every non-empty input field to come back translated.
    if ((title && !translatedTitle) || (summary && !translatedSummary)) {
      throw new TranslationError('invalid_provider_payload');
    }

    await writeCache({
      key,
      provider: provider.name,
      sourceLanguage,
      targetLanguage,
      title: translatedTitle,
      summary: translatedSummary
    });
    return { translated: true, title: translatedTitle, summary: translatedSummary, fallbackReason: null, cached: false, provider: provider.name };
  } catch (err) {
    return {
      translated: false,
      ...original,
      fallbackReason: err instanceof TranslationError ? err.reason : 'translation_failed',
      cached: false,
      provider: provider.name
    };
  }
}

module.exports = {
  translateStory,
  getTranslationProvider,
  buildCacheKey,
  TranslationError
};
