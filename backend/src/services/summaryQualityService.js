/**
 * Automatic checks on AI summaries before they reach readers.
 *
 * A summary that fails a check is still stored but marked for editor review
 * (review.status = 'pending'). With REVIEW_HOLDS_FLAGGED=true, pending cards
 * are hidden from feeds until an editor approves them; by default they stay
 * visible so the feed never empties while there is no editor.
 */

const SUMMARY_MIN_WORDS = Number(process.env.LLM_SUMMARY_MIN_WORDS || 45);
const SUMMARY_MAX_WORDS = Number(process.env.LLM_SUMMARY_MAX_WORDS || 75);

// Main script expected for each language's summaries.
const SCRIPT_BY_LANGUAGE = {
  en: /\p{Script=Latin}/u,
  hi: /\p{Script=Devanagari}/u,
  mr: /\p{Script=Devanagari}/u,
  kn: /\p{Script=Kannada}/u,
  ta: /\p{Script=Tamil}/u,
  te: /\p{Script=Telugu}/u,
  ml: /\p{Script=Malayalam}/u,
  bn: /\p{Script=Bengali}/u,
  gu: /\p{Script=Gujarati}/u,
  or: /\p{Script=Oriya}/u,
  ur: /\p{Script=Arabic}/u
};

const SENSATIONAL = /\b(shocking|you won'?t believe|must watch|outrage|destroyed|slams|epic|unbelievable|jaw-dropping)\b/i;

function words(text) {
  return String(text || '').split(/\s+/).filter(Boolean);
}

/** Share of letters in the text that belong to the expected script. */
function scriptShare(text, language) {
  const expected = SCRIPT_BY_LANGUAGE[language];
  if (!expected) return 1;
  const letters = [...String(text || '')].filter((ch) => /\p{L}/u.test(ch));
  if (!letters.length) return 0;
  return letters.filter((ch) => expected.test(ch)).length / letters.length;
}

/** Numbers in the summary that appear nowhere in the source text. */
function unsupportedNumbers(summary, sourceText) {
  // Devanagari (U+0966-096F) and Kannada (U+0CE6-0CEF) digits to ASCII.
  const toAscii = (s) =>
    String(s || '').replace(/[\u0966-\u096F\u0CE6-\u0CEF]/g, (d) => {
      const code = d.charCodeAt(0);
      return String(code - (code >= 0x0ce6 ? 0x0ce6 : 0x0966));
    });
  const source = toAscii(sourceText).replace(/,/g, '');
  const numbers = toAscii(summary).replace(/,/g, '').match(/(?<![\p{L}\p{M}\d-])\d+(?:\.\d+)?(?![\p{L}\p{M}\d])/gu) || [];
  return [...new Set(numbers)].filter((n) => n.length > 1 && !source.includes(n));
}

/** Longest run of consecutive words copied verbatim from the source. */
function longestCopiedRun(summary, sourceText) {
  const s = words(summary.toLowerCase());
  const src = ` ${words(String(sourceText || '').toLowerCase()).join(' ')} `;
  let longest = 0;
  for (let i = 0; i < s.length; i++) {
    let j = i + longest + 1;
    while (j <= s.length && src.includes(` ${s.slice(i, j).join(' ')} `)) {
      longest = j - i;
      j++;
    }
  }
  return longest;
}

/**
 * @param {object} card { aiSummary, title, summary, language }
 * @returns {{ status: 'auto_approved'|'pending', reasons: string[] }}
 */
function evaluateSummary(card) {
  const reasons = [];
  const aiSummary = String(card.aiSummary || '').trim();
  const language = card.language || 'en';

  if (!aiSummary) {
    return { status: 'pending', reasons: ['missing_ai_summary'] };
  }

  const count = words(aiSummary).length;
  if (count < SUMMARY_MIN_WORDS * 0.6 || count > SUMMARY_MAX_WORDS * 1.4) reasons.push('length_out_of_range');
  if (scriptShare(aiSummary, language) < 0.6) reasons.push('wrong_language_script');

  const sourceText = `${card.title || ''} ${card.summary || ''}`;
  if (card.summary && unsupportedNumbers(aiSummary, sourceText).length) reasons.push('unsupported_numbers');
  if (card.summary && longestCopiedRun(aiSummary, card.summary) >= 12) reasons.push('copied_from_source');
  if ((aiSummary.match(/!/g) || []).length > 1 || SENSATIONAL.test(aiSummary)) reasons.push('non_neutral_tone');

  return { status: reasons.length ? 'pending' : 'auto_approved', reasons };
}

module.exports = { evaluateSummary, scriptShare, unsupportedNumbers, longestCopiedRun };
