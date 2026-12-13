const mongoose = require('mongoose');

const TTL_DAYS = Number(process.env.TRANSLATION_CACHE_TTL_DAYS || 30);

/**
 * Stored translations, keyed by a hash of provider, model, languages and the
 * exact source text. Each story is translated once per language; entries
 * expire after TRANSLATION_CACHE_TTL_DAYS.
 */
const translationCacheSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    provider: { type: String, required: true },
    sourceLanguage: { type: String, required: true },
    targetLanguage: { type: String, required: true },
    title: { type: String, default: '' },
    summary: { type: String, default: '' },
    hits: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now, expires: TTL_DAYS * 24 * 60 * 60 }
  },
  { versionKey: false }
);

module.exports = mongoose.model('TranslationCache', translationCacheSchema);
