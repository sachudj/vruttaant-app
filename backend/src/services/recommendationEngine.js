const mongoose = require('mongoose');
const NewsCard = require('../models/NewsCard');
const { readerVisibleFilter } = require('../constants/cardVisibility');
const Bookmark = require('../models/Bookmark');
const UserActivityEvent = require('../models/UserActivityEvent');

/**
 * Recommendation engine that blends trending scores with personalization.
 * Scoring factors:
 *   - trendScore: raw Hacker News-style gravity score
 *   - categoryBoost: 2x multiplier if category is in user's preferences
 *   - engagementBoost: 1.3x multiplier for user's most-engaged-with categories (by bookmarks)
 *   - diversityPenalty: reduces score if we've recently shown this category in the same session
 *   - bookmarkSignal: +0.5 boost if user has bookmarked similar articles in same category
 *   - readingAffinity: how long the reader stays on cards of a category/source
 *     (long reads raise it, quick swipes past lower it)
 *   - homeRegion: cards about the reader's district or state rank higher
 *   - followedSources: cards from sources the reader follows rank higher
 */

// Configuration for engagement-driven boosting
const ENGAGEMENT_BOOST_MULTIPLIER = 1.3; // Multiplier for top engaged categories
const TOP_ENGAGED_CATEGORIES_COUNT = 3; // Number of top categories to consider as "engaged"
const RECOMMENDATION_CANDIDATE_MULTIPLIER = 5;
const RECOMMENDATION_CANDIDATE_MIN = 100;
const RECOMMENDATION_CANDIDATE_MAX = 2000;

// Reading-time signals (view events carry the time spent on a card).
const READ_MS = 8000; // stayed at least this long: a real read
const SKIP_MS = 2000; // left sooner: swiped past
const AFFINITY_WINDOW_DAYS = 30;
const AFFINITY_SMOOTHING = 5;
const DISTRICT_BOOST = 1.6;
const STATE_BOOST = 1.3;
const FOLLOWED_SOURCE_BOOST = 1.4;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/** Multiplier from reads vs skips, smoothed so a few events move it little. */
function affinityMultiplier(reads, skips, strength) {
  const net = (reads - skips) / (reads + skips + AFFINITY_SMOOTHING);
  return clamp(1 + net * strength, 1 - strength * 0.6, 1 + strength * 0.8);
}

/**
 * Reading affinity per category and per source from the reader's recent views.
 * Returns { categories: { cat: multiplier }, sources: { source: multiplier } }.
 */
async function getReadingAffinity(userId) {
  if (!userId || !mongoose.isValidObjectId(userId)) return { categories: {}, sources: {} };
  try {
    const since = new Date(Date.now() - AFFINITY_WINDOW_DAYS * 24 * 3_600_000);
    const rows = await UserActivityEvent.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(String(userId)), eventType: 'view', eventAt: { $gte: since }, duration: { $gte: 0 } } },
      {
        $group: {
          _id: { category: '$cardMetadata.category', source: '$cardMetadata.source' },
          reads: { $sum: { $cond: [{ $gte: ['$duration', READ_MS] }, 1, 0] } },
          skips: { $sum: { $cond: [{ $lt: ['$duration', SKIP_MS] }, 1, 0] } }
        }
      }
    ]);
    return buildAffinity(rows);
  } catch {
    return { categories: {}, sources: {} };
  }
}

function buildAffinity(rows = []) {
  const byCategory = {};
  const bySource = {};
  for (const row of rows) {
    const { category, source } = row._id || {};
    if (category) {
      byCategory[category] = byCategory[category] || { reads: 0, skips: 0 };
      byCategory[category].reads += row.reads || 0;
      byCategory[category].skips += row.skips || 0;
    }
    if (source) {
      bySource[source] = bySource[source] || { reads: 0, skips: 0 };
      bySource[source].reads += row.reads || 0;
      bySource[source].skips += row.skips || 0;
    }
  }
  const categories = {};
  for (const [key, v] of Object.entries(byCategory)) categories[key] = affinityMultiplier(v.reads, v.skips, 0.5);
  const sources = {};
  for (const [key, v] of Object.entries(bySource)) sources[key] = affinityMultiplier(v.reads, v.skips, 0.25);
  return { categories, sources };
}

/** 1 for a card scraped now, 0.5 after 12 hours, falling towards 0. */
function recencyScore(card, now = Date.now()) {
  const at = new Date(card.publishedAt || card.scrapedAt || now).getTime();
  const ageHours = Math.max((now - at) / 3_600_000, 0);
  return 1 / (1 + ageHours / 12);
}

/**
 * Fetch user's recent bookmarks grouped by category.
 * Returns map: { categoryA: count, categoryB: count, ... }
 */
async function getUserCategoryBookmarkCounts(userId, limit = 50) {
  if (!userId) return {};

  try {
    const bookmarks = await Bookmark.find({ userId })
      .select('category')
      .sort({ addedAt: -1 })
      .limit(limit)
      .lean();

    const counts = {};
    bookmarks.forEach((bm) => {
      if (bm.category) {
        const cat = bm.category;
        counts[cat] = (counts[cat] || 0) + 1;
      }
    });

    return counts;
  } catch {
    // Non-critical; continue without bookmark signal
    return {};
  }
}

/**
 * Identify user's most-engaged categories based on bookmark history.
 * Returns array of top N categories sorted by bookmark count (descending).
 * Engagement-driven refinement: boost articles from categories user actively bookmarks.
 *
 * @param {Object} userBookmarkCounts - map of { category: bookmarkCount }
 * @param {number} topN - number of top categories to return (default 3)
 * @returns {Array<string>} top engaged categories, empty if no bookmarks
 */
function getEngagedCategories(userBookmarkCounts = {}, topN = TOP_ENGAGED_CATEGORIES_COUNT) {
  const entries = Object.entries(userBookmarkCounts);
  if (entries.length === 0) return [];

  return entries
    .sort((a, b) => b[1] - a[1]) // Sort by count descending
    .slice(0, topN)
    .map(([category]) => category);
}

/**
 * Compute recommendation score for a single card.
 *
 * @param {Object} card - NewsCard document
 * @param {Array<string>} userCategories - user's preferred category list
 * @param {Object} recentlyShownCategories - map of { category: count } from this session
 * @param {Object} userBookmarkCounts - map of { category: bookmarkCount }
 * @param {Array<string>} engagedCategories - top categories by engagement (from bookmarks)
 * @returns {number} recommendation score (higher = more relevant)
 */
function computeRecommendationScore(
  card,
  userCategories = [],
  recentlyShownCategories = {},
  userBookmarkCounts = {},
  engagedCategories = [],
  signals = {}
) {
  let score = (card.trendScore || 0) + (signals.recencyWeight ? recencyScore(card) * signals.recencyWeight : 0);

  // Reading-time affinity for the card's category and source.
  const affinity = signals.readingAffinity || {};
  score *= (affinity.categories || {})[card.category] || 1;
  score *= (affinity.sources || {})[card.source] || 1;

  // Local news: the reader's district first, then the rest of their state.
  const home = signals.homeRegion || {};
  if (home.district && (card.districts || []).includes(home.district)) {
    score *= DISTRICT_BOOST;
  } else if (home.state && (card.regions || []).includes(home.state)) {
    score *= STATE_BOOST;
  }

  if ((signals.followedSources || []).includes(card.source)) {
    score *= FOLLOWED_SOURCE_BOOST;
  }

  // Category preference boost: 2x multiplier
  const categoryBoost = userCategories.includes(card.category) ? 2.0 : 1.0;
  score *= categoryBoost;

  // Engagement-driven boost: 1.3x for most-engaged categories
  // This is separate from preference boost; reinforces what user actively bookmarks
  const engagementBoost = engagedCategories.includes(card.category) ? ENGAGEMENT_BOOST_MULTIPLIER : 1.0;
  score *= engagementBoost;

  // Diversity penalty: if we've shown this category recently, reduce score
  // Penalty grows with how many we've already shown: 0.8 per previous card of same category
  const timesShown = recentlyShownCategories[card.category] || 0;
  const diversityPenalty = Math.pow(0.8, timesShown);
  score *= diversityPenalty;

  // Bookmark signal: if user has bookmarked articles in this category, add boost
  const categoryBookmarkCount = userBookmarkCounts[card.category] || 0;
  const bookmarkSignal = Math.min(categoryBookmarkCount * 0.1, 0.5); // cap at +0.5
  score += bookmarkSignal;

  return score;
}

/**
 * Get recommended cards for a user (or anonymous visitor).
 * Blends trending + personalization + diversity + bookmark signals + engagement-driven refinement.
 *
 * @param {Object} options
 *   - userId: optional user ID for personalization
 *   - userCategories: array of favorite categories (from user.preferences.categories)
 *   - language: language code (default 'en')
 *   - page: page number (default 1)
 *   - limit: results per page (default 20)
 *   - recentlyShownCategories: map of { category: count } from current session (for diversity)
 * @returns {Promise<{ cards, total, page, limit, totalPages, hasMore }>}
 */
async function getRecommendedCards(options = {}) {
  const {
    userId,
    userCategories = [],
    language = 'en',
    page = 1,
    limit = 20,
    recentlyShownCategories = {},
    baseFilter,
    homeRegion,
    followedSources = []
  } = options;

  // Fetch cards scraped within last 7 days (like trending algorithm)
  const cutoff = new Date(Date.now() - 7 * 24 * 3_600_000);

  // baseFilter carries the feed's own filters (category, region, hidden sources).
  const filter = {
    ...(baseFilter || { language, ...readerVisibleFilter() }),
    scrapedAt: { $gte: cutoff }
  };

  const candidateLimit = Math.min(
    Math.max(page * limit * RECOMMENDATION_CANDIDATE_MULTIPLIER, RECOMMENDATION_CANDIDATE_MIN),
    RECOMMENDATION_CANDIDATE_MAX
  );

  // Get recent bookmarks if user is authenticated
  const userBookmarkCounts = userId
    ? await getUserCategoryBookmarkCounts(userId)
    : {};

  // Identify engaged categories for engagement-driven boosting (K.2 refinement)
  const engagedCategories = getEngagedCategories(userBookmarkCounts);
  const readingAffinity = await getReadingAffinity(userId);
  const signals = {
    readingAffinity,
    homeRegion: homeRegion || {},
    followedSources,
    // New cards have no trend score yet; let freshness count in the personal feed.
    recencyWeight: baseFilter ? 1 : 0
  };

  // Fetch candidate cards
  const [cards, total] = await Promise.all([
    NewsCard.find(filter)
      .sort({ trendScore: -1, scrapedAt: -1 })
      .limit(candidateLimit)
      .select('_id title summary aiSummary category trendScore url imageUrl source language publishedAt scrapedAt storyId relatedSources regions districts')
      .lean(),
    NewsCard.countDocuments(filter)
  ]);

  // Score and sort all candidates
  const scored = cards.map((card) => ({
    ...card,
    recommendationScore: computeRecommendationScore(
      card,
      userCategories,
      recentlyShownCategories,
      userBookmarkCounts,
      engagedCategories,
      signals
    )
  }));

  scored.sort((a, b) => b.recommendationScore - a.recommendationScore);

  // Paginate
  const skip = (page - 1) * limit;
  const paginatedCards = scored.slice(skip, skip + limit);

  // Strip scoring metadata from response
  const cleanedCards = paginatedCards.map((card) => {
    const cleanedCard = { ...card };
    delete cleanedCard.recommendationScore;
    return cleanedCard;
  });

  const totalPages = Math.max(Math.ceil(total / limit), 1);

  return {
    cards: cleanedCards,
    total,
    page,
    limit,
    totalPages,
    hasMore: page < totalPages
  };
}

module.exports = {
  computeRecommendationScore,
  getRecommendedCards,
  getUserCategoryBookmarkCounts,
  getEngagedCategories,
  getReadingAffinity,
  buildAffinity,
  affinityMultiplier,
  recencyScore
};
