const NewsCard = require('../models/NewsCard');
const { assignStories, recentWindowStart } = require('./storyClusteringService');
const { evaluateSummary } = require('./summaryQualityService');
const { detectRegions } = require('./regionTaggingService');

const RECENT_CARD_LIMIT = 500;

async function loadRecentStoryCards(language) {
  try {
    const query = NewsCard.find(
      { language, scrapedAt: { $gte: recentWindowStart() }, storyId: { $ne: '' } },
      { storyId: 1, title: 1, _id: 0 }
    );
    return await query.sort({ scrapedAt: -1 }).limit(RECENT_CARD_LIMIT).lean();
  } catch {
    // Without history every card starts its own story; nothing is lost.
    return [];
  }
}

/**
 * Store freshly ingested cards for one language.
 *
 * - Drops cards whose exact title fingerprint is already stored.
 * - Groups near-duplicates into stories (only the first card stays in feeds).
 * - Runs automatic quality checks on AI summaries; failures go to review.
 * - Upserts by (url, language) and appends secondary cards' sources to the
 *   story's primary card as "also reported by".
 *
 * @returns {Promise<{ persistedCount, dedupSkippedCount, storiesCreated, storiesJoined, flaggedForReview }>}
 */
async function persistCards(cards, language, { countIngest = false } = {}) {
  const incomingFingerprints = cards.map((c) => c.titleFingerprint).filter(Boolean);

  let existingFingerprints = new Set();
  if (incomingFingerprints.length) {
    const existing = await NewsCard.find(
      { titleFingerprint: { $in: incomingFingerprints }, language },
      { titleFingerprint: 1, _id: 0 }
    ).lean();
    existingFingerprints = new Set(existing.map((d) => d.titleFingerprint));
  }

  const fresh = cards.filter((c) => !c.titleFingerprint || !existingFingerprints.has(c.titleFingerprint));
  const result = {
    persistedCount: 0,
    dedupSkippedCount: cards.length - fresh.length,
    storiesCreated: 0,
    storiesJoined: 0,
    flaggedForReview: 0
  };
  if (!fresh.length) return result;

  const clustered = assignStories(fresh, await loadRecentStoryCards(language));

  const operations = clustered.map((card) => {
    const review = evaluateSummary({ ...card, language });
    if (review.status === 'pending') result.flaggedForReview++;
    if (card.isPrimary) result.storiesCreated++;
    else result.storiesJoined++;
    const { regions, districts } = detectRegions(card);

    const update = {
      $set: {
        title: card.title,
        summary: card.summary,
        aiSummary: card.aiSummary,
        category: card.category,
        imageUrl: card.imageUrl,
        source: card.source,
        publishedAt: card.publishedAt,
        titleFingerprint: card.titleFingerprint || '',
        regions,
        districts,
        rawMetadata: { ...card.rawMetadata, storySimilarity: card.storySimilarity },
        scrapedAt: new Date()
      },
      // Keep an existing card's story and editorial decision on re-ingest.
      $setOnInsert: {
        storyId: card.storyId,
        isPrimary: card.isPrimary,
        review: { status: review.status, reasons: review.reasons }
      }
    };
    if (countIngest) update.$inc = { ingestCount: 1 };
    return { updateOne: { filter: { url: card.url, language }, update, upsert: true } };
  });

  const writeResult = await NewsCard.bulkWrite(operations, { ordered: false });
  result.persistedCount = (writeResult.upsertedCount || 0) + (writeResult.modifiedCount || 0);

  // Credit other outlets on the story's primary card.
  const related = clustered
    .filter((c) => !c.isPrimary)
    .map((card) => ({
      updateOne: {
        filter: { storyId: card.storyId, isPrimary: { $ne: false }, language },
        update: { $addToSet: { relatedSources: { source: card.source, url: card.url } } }
      }
    }));
  if (related.length) {
    await Promise.resolve(NewsCard.bulkWrite(related, { ordered: false })).catch(() => {});
  }
  return result;
}

module.exports = { persistCards };
