const { STATES, DISTRICTS } = require('../constants/regions');

/**
 * Tags a news card with the Indian states and Karnataka districts it mentions,
 * from its title and summary, in English, Hindi or Kannada.
 *
 * Matching rules:
 *   - English and Hindi: whole words (Hindi postpositions are separate words,
 *     so "बेंगलुरु में" still matches, while "असम" does not match "असमर्थ").
 *   - Kannada attaches case endings to the word ("ಬೆಂಗಳೂರಿನಲ್ಲಿ"), so the last
 *     word of a Kannada name matches as a prefix, without its final vowel sign.
 */

// English names that are also common personal names or places abroad.
const AMBIGUOUS_ENGLISH = new Set(['hassan', 'salem', 'puri', 'kota', 'daman', 'gaya']);

const KANNADA = /[ಀ-೿]/;

function tokenize(text) {
  return String(text || '')
    .replace(/[‌‍]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
}

function compileName(name) {
  const tokens = tokenize(name);
  if (!tokens.length) return null;
  if (tokens.length === 1 && AMBIGUOUS_ENGLISH.has(tokens[0])) {
    // Only count "Hassan district", not "Hassan" on its own.
    return { tokens: [tokens[0], 'district'], prefixLast: false };
  }
  const prefixLast = KANNADA.test(name);
  if (prefixLast) {
    const stem = tokens[tokens.length - 1].replace(/\p{M}+$/u, '');
    if ([...stem].length < 3) {
      return { tokens, prefixLast: false };
    }
    tokens[tokens.length - 1] = stem;
  }
  return { tokens, prefixLast };
}

function buildMatchers() {
  const stateMatchers = STATES.map((state) => ({
    code: state.code,
    names: [state.en, state.hi, state.kn, ...(state.places || [])].map(compileName).filter(Boolean)
  }));
  const districtMatchers = DISTRICTS.map((district) => ({
    id: district.id,
    state: district.state,
    names: [district.en, district.hi, district.kn, ...(district.names || [])].map(compileName).filter(Boolean)
  }));
  return { stateMatchers, districtMatchers };
}

const { stateMatchers, districtMatchers } = buildMatchers();

function matchesAt(textTokens, start, name) {
  const last = name.tokens.length - 1;
  for (let i = 0; i <= last; i += 1) {
    const token = textTokens[start + i];
    if (token === undefined) return false;
    const expected = name.tokens[i];
    if (i === last && name.prefixLast) {
      if (!token.startsWith(expected)) return false;
    } else if (token !== expected) {
      return false;
    }
  }
  return true;
}

function mentions(textTokens, names) {
  for (const name of names) {
    for (let start = 0; start <= textTokens.length - name.tokens.length; start += 1) {
      if (matchesAt(textTokens, start, name)) return true;
    }
  }
  return false;
}

/**
 * @param {{title?: string, summary?: string, aiSummary?: string}} card
 * @returns {{regions: string[], districts: string[]}} state codes and district ids
 */
function detectRegions(card = {}) {
  const tokens = tokenize([card.title, card.summary, card.aiSummary].filter(Boolean).join(' '));
  if (!tokens.length) return { regions: [], districts: [] };

  const districts = districtMatchers.filter((d) => mentions(tokens, d.names));
  const regions = new Set(districts.map((d) => d.state));
  for (const state of stateMatchers) {
    if (!regions.has(state.code) && mentions(tokens, state.names)) {
      regions.add(state.code);
    }
  }

  return {
    regions: [...regions].sort(),
    districts: districts.map((d) => d.id).sort()
  };
}

module.exports = {
  detectRegions,
  tokenize
};
