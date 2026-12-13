/**
 * MongoDB filter for cards readers may see: the primary card of each story,
 * not rejected by an editor (and, with REVIEW_HOLDS_FLAGGED=true, not still
 * pending review). Cards stored before these fields existed match.
 */
function readerVisibleFilter(env = process.env) {
  const hidden = ['rejected'];
  if (env.REVIEW_HOLDS_FLAGGED === 'true') hidden.push('pending');
  return { isPrimary: { $ne: false }, 'review.status': { $nin: hidden } };
}

module.exports = { readerVisibleFilter };
