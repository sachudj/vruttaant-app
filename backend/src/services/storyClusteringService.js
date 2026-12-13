const crypto = require('crypto');

/**
 * Groups cards that report the same event into one "story".
 *
 * Within a language, cards whose titles share enough distinctive words
 * (Jaccard similarity on normalised tokens) within a recent time window get
 * the same storyId. The first card of a story is its primary card; later
 * cards are kept (for "also reported by") but hidden from feeds.
 *
 * Tokenisation is Unicode-aware, so it works for Hindi, Kannada and the other
 * Indian scripts, which separate words with spaces.
 */

const SIMILARITY_THRESHOLD = Number(process.env.STORY_SIMILARITY_THRESHOLD || 0.5);
const WINDOW_HOURS = Number(process.env.STORY_WINDOW_HOURS || 48);
const MIN_SHARED_TOKENS = 3;

const STOPWORDS = new Set(
  (
    'a an the and or of to in on for at by with from as is are was were be been has have had it its this that these those ' +
    'after before over under into about amid says said say new news live update updates today latest video photos watch ' +
    'के का की में है और से को पर ने एक यह भी लिए तक हैं था थी गया गई ' +
    'ಮತ್ತು ಈ ಆ ಒಂದು ಎಂದು ಇದೆ ಅವರು ಹಾಗೂ'
  ).split(/\s+/)
);

function tokenize(title) {
  const words = String(title || '')
    .toLowerCase()
    .normalize('NFC')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w && (w.length > 1 || /\p{N}/u.test(w)) && !STOPWORDS.has(w));
  return new Set(words);
}

function similarity(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared++;
  if (shared < Math.min(MIN_SHARED_TOKENS, a.size, b.size)) return 0;
  return shared / (a.size + b.size - shared);
}

function newStoryId() {
  return crypto.randomBytes(12).toString('hex');
}

/**
 * Assign storyId / isPrimary to incoming cards.
 *
 * @param {Array} cards incoming cards (same language)
 * @param {Array} recent existing cards: { storyId, title, source, url }
 * @returns {Array} cards with storyId, isPrimary and, for matches, matchedStoryId
 */
function assignStories(cards, recent = []) {
  const known = recent
    .filter((c) => c.storyId && c.title)
    .map((c) => ({ storyId: c.storyId, tokens: tokenize(c.title) }));

  return cards.map((card) => {
    const tokens = tokenize(card.title);
    let best = null;
    let bestScore = 0;
    for (const candidate of known) {
      const score = similarity(tokens, candidate.tokens);
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }

    if (best && bestScore >= SIMILARITY_THRESHOLD) {
      return { ...card, storyId: best.storyId, isPrimary: false, storySimilarity: Number(bestScore.toFixed(3)) };
    }

    const storyId = newStoryId();
    known.push({ storyId, tokens });
    return { ...card, storyId, isPrimary: true };
  });
}

function recentWindowStart(now = Date.now()) {
  return new Date(now - WINDOW_HOURS * 60 * 60 * 1000);
}

module.exports = {
  tokenize,
  similarity,
  assignStories,
  recentWindowStart,
  SIMILARITY_THRESHOLD
};
