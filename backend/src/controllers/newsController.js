const NewsCard = require('../models/NewsCard');
const { readerVisibleFilter } = require('../constants/cardVisibility');
const User = require('../models/User');
const { isDatabaseConnected } = require('../config/database');
const { fetchNewsCards, translateStoryContent } = require('../services/newsIngestionService');
const { persistCards } = require('../services/cardPersistenceService');
const { getRecommendedCards: computeRecommendedCards } = require('../services/recommendationEngine');
const { enrichCardsWithReadingTime, estimateReadingTime } = require('../services/readingTimeService');
const { rewriteImageUrls } = require('../services/imageCdnService');
const { AppError } = require('../middleware/errorHandler');
const {
  TTL,
  cacheGet,
  cacheSet,
  cacheInvalidatePattern,
  buildCardsKey,
  buildRecommendedKey
} = require('../services/cacheService');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function ingestNewsFromUrl(req, res, next) {
  try {
    const {
      url,
      language = 'en',
      maxItems = 20,
      persist = true
    } = req.validated?.body || req.body || {};

    const parsedCards = await fetchNewsCards(url, language, Number(maxItems) || 20);

    let persistedCount = 0;
    let dedupSkippedCount = 0;
    let dbStatus = 'skipped';

    if (persist && isDatabaseConnected() && parsedCards.cards.length) {
      // Exact duplicates are dropped, near-duplicates grouped into stories,
      // and AI summaries checked (see cardPersistenceService).
      const persisted = await persistCards(parsedCards.cards, parsedCards.language);
      persistedCount = persisted.persistedCount;
      dedupSkippedCount = persisted.dedupSkippedCount;
      dbStatus = 'saved';

      // Invalidate cached card listings so next reads reflect new content
      if (persistedCount > 0) {
        await Promise.all([
          cacheInvalidatePattern('news:cards:*'),
          cacheInvalidatePattern('news:recommended:*'),
          cacheInvalidatePattern('analytics:trending:*'),
          cacheInvalidatePattern('analytics:categories:*')
        ]);
      }
    } else if (persist && !isDatabaseConnected()) {
      dbStatus = 'not-connected';
    }

    return res.status(200).json({
      message: 'News ingestion completed.',
      sourceUrl: parsedCards.sourceUrl,
      language: parsedCards.language,
      scrapedCount: parsedCards.totalFound,
      persistedCount,
      dedupSkippedCount,
      dbStatus,
      cardsPreview: rewriteImageUrls(parsedCards.cards.slice(0, 5))
    });
  } catch (error) {
    return next(error);
  }
}

async function getNewsCards(req, res, next) {
  try {
    if (!isDatabaseConnected()) {
      throw new AppError(503, 'Database is not connected.');
    }

    const {
      language = 'en',
      category,
      q,
      sort = 'latest',
      page = 1,
      limit = 20,
      region: rawRegion,
      excludeSources: rawExcludeSources = []
    } = req.validated?.query || req.query || {};

    // Validators already normalise these; coerce again so no query operator can reach MongoDB.
    const region = typeof rawRegion === 'string' ? rawRegion.trim() : '';
    const excludeSources = (Array.isArray(rawExcludeSources) ? rawExcludeSources : [rawExcludeSources])
      .filter((value) => typeof value === 'string' && value.trim())
      .map((value) => value.trim());

    const parsedPage = page;
    const parsedLimit = limit;
    const skip = (parsedPage - 1) * parsedLimit;

    const filter = {
      language: String(language || 'en').trim().toLowerCase(),
      ...readerVisibleFilter()
    };

    // Reader preferences of a signed-in user (personalization is non-critical).
    let readerPrefs = {};
    if (req.user?.id) {
      try {
        const userDoc = await User.findById(
          req.user.id,
          'preferences.categories preferences.region preferences.followedSources preferences.mutedSources preferences.mutedCategories'
        ).lean();
        readerPrefs = userDoc?.preferences || {};
      } catch {
        readerPrefs = {};
      }
    }

    const hiddenSources = [...new Set([...excludeSources, ...(readerPrefs.mutedSources || [])])]
      .filter((value) => typeof value === 'string')
      .sort();
    if (hiddenSources.length) {
      filter.source = { $nin: hiddenSources };
    }
    const mutedCategories = category
      ? []
      : [...(readerPrefs.mutedCategories || [])].filter((value) => typeof value === 'string').sort();
    if (mutedCategories.length) {
      filter.category = { $nin: mutedCategories };
    }
    if (region) {
      filter.regions = { $eq: region };
    }

    if (category) {
      const normalizedCategory = String(category).trim();
      if (normalizedCategory) {
        filter.category = {
          $regex: `^${escapeRegex(normalizedCategory)}$`,
          $options: 'i'
        };
      }
    }

    const normalizedQuery = String(q || '').trim();
    if (normalizedQuery) {
      filter.$text = { $search: normalizedQuery };
    }

    const normalizedSort = String(sort || 'latest').trim().toLowerCase();
    const useRelevanceSort = normalizedSort === 'relevance' && Boolean(normalizedQuery);
    const useTrendingSort = normalizedSort === 'trending';
    const effectiveSortLabel = useRelevanceSort ? 'relevance' : useTrendingSort ? 'trending' : 'latest';

    const userCategories = readerPrefs.categories || [];
    const useForYouSort = normalizedSort === 'foryou' && !normalizedQuery;
    const applyPersonalization = useTrendingSort && userCategories.length > 0;
    const sortLabel = useForYouSort ? 'foryou' : effectiveSortLabel;
    const userScoped = Boolean(req.user?.id) && (applyPersonalization || useForYouSort || (readerPrefs.mutedSources || []).length > 0 || mutedCategories.length > 0);

    const resolvedCacheKey = buildCardsKey({
      language: filter.language,
      category: category ? String(category).trim() : '',
      q: normalizedQuery,
      sort: sortLabel,
      page: parsedPage,
      limit: parsedLimit,
      userId: userScoped ? req.user.id : undefined,
      region,
      exclude: excludeSources.slice().sort().join('|')
    });

    const cached = await cacheGet(resolvedCacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    let items;
    let total;

    if (useForYouSort) {
      const result = await computeRecommendedCards({
        userId: req.user?.id,
        userCategories,
        language: filter.language,
        page: parsedPage,
        limit: parsedLimit,
        baseFilter: filter,
        homeRegion: readerPrefs.region,
        followedSources: readerPrefs.followedSources || []
      });
      items = result.cards;
      total = result.total;
    } else if (applyPersonalization) {
      // Use aggregation to apply per-category boost for logged-in users
      const matchStage = { $match: filter };
      const addFieldsStage = {
        $addFields: {
          effectiveScore: {
            $multiply: [
              '$trendScore',
              { $cond: { if: { $in: ['$category', userCategories] }, then: 2.0, else: 1.0 } }
            ]
          }
        }
      };
      const sortStage = { $sort: { effectiveScore: -1, scrapedAt: -1 } };

      [items, total] = await Promise.all([
        NewsCard.aggregate([
          matchStage,
          addFieldsStage,
          sortStage,
          { $skip: skip },
          { $limit: parsedLimit }
        ]),
        NewsCard.countDocuments(filter)
      ]);
    } else {
      const projection = useRelevanceSort ? { score: { $meta: 'textScore' } } : undefined;
      const sortSpec = useRelevanceSort
        ? { score: { $meta: 'textScore' }, scrapedAt: -1 }
        : useTrendingSort
        ? { trendScore: -1, scrapedAt: -1 }
        : { scrapedAt: -1 };

      [items, total] = await Promise.all([
        NewsCard.find(filter, projection)
          .sort(sortSpec)
          .skip(skip)
          .limit(parsedLimit)
          .lean(),
        NewsCard.countDocuments(filter)
      ]);
    }
    const totalPages = Math.max(Math.ceil(total / parsedLimit), 1);

    // K.2: Add reading time estimates to each card
    enrichCardsWithReadingTime(items, true);
    const responseCards = rewriteImageUrls(items);

    const responsePayload = {
      message: 'News cards fetched successfully.',
      page: parsedPage,
      limit: parsedLimit,
      total,
      totalPages,
      hasMore: parsedPage < totalPages,
      filters: {
        language: filter.language,
        category: category ? String(category).trim() : null,
        q: normalizedQuery || null,
        sort: sortLabel,
        region: region || null
      },
      cards: responseCards
    };

    await cacheSet(resolvedCacheKey, responsePayload, TTL.NEWS_CARDS);

    return res.status(200).json(responsePayload);
  } catch (error) {
    return next(error);
  }
}

async function translateNewsStory(req, res, next) {
  try {
    const {
      title,
      summary,
      source = '',
      url,
      sourceLanguage = 'en',
      targetLanguage = 'en'
    } = req.validated?.body || req.body || {};

    const translation = await translateStoryContent(
      { title, summary, source, url: url || '' },
      sourceLanguage,
      targetLanguage
    );

    // K.2: Add reading time estimate to translated story
    const readingTime = estimateReadingTime(translation.title, translation.summary, '');

    return res.status(200).json({
      message: translation.translated
        ? 'Story translated successfully.'
        : 'Translation unavailable. Returning original content.',
      translated: translation.translated,
      state: translation.translated ? 'translated' : 'original',
      data: {
        title: translation.title,
        summary: translation.summary,
        source,
        language: translation.language,
        sourceLanguage: translation.sourceLanguage,
        targetLanguage: translation.targetLanguage,
        readingTime,
        fallbackReason: translation.fallbackReason || null
      }
    });
  } catch (error) {
    return next(error);
  }
}

async function getRecommendedCards(req, res, next) {
  try {
    if (!isDatabaseConnected()) {
      return next(new AppError(503, 'Internal server error.'));
    }

    const {
      language = 'en',
      page = 1,
      limit = 20
    } = req.validated?.query || req.query || {};

    const parsedPage = page;
    const parsedLimit = limit;

    // Resolve optional user preferences for personalization
    let userCategories = [];
    if (req.user?.id) {
      try {
        const userDoc = await User.findById(req.user.id, 'preferences.categories').lean();
        userCategories = userDoc?.preferences?.categories || [];
      } catch {
        // Personalization is non-critical; continue without it
      }
    }

    // Parse recentlyShownCategories from query (session diversity tracking)
    // Format: ?recentlyShown=tech:2,business:1
    const recentlyShownCategories = {};
    const recentlyShownParam = String(req.query.recentlyShown || '').trim();
    if (recentlyShownParam) {
      try {
        recentlyShownParam.split(',').forEach((pair) => {
          const [category, count] = pair.split(':');
          if (category && count) {
            recentlyShownCategories[category.trim()] = parseInt(count, 10) || 0;
          }
        });
      } catch {
        // Ignore malformed recentlyShown; use empty map
      }
    }

    // Cache lookup before hitting DB
    const recCacheKey = buildRecommendedKey({
      userId: req.user?.id,
      language: String(language || 'en').trim().toLowerCase(),
      page: parsedPage,
      limit: parsedLimit,
      diversityState: recentlyShownParam || 'none'
    });
    const cachedRec = await cacheGet(recCacheKey);
    if (cachedRec) {
      return res.status(200).json(cachedRec);
    }

    const result = await computeRecommendedCards({
      userId: req.user?.id,
      userCategories,
      language: String(language || 'en').trim().toLowerCase(),
      page: parsedPage,
      limit: parsedLimit,
      recentlyShownCategories
    });

    // K.2: Add reading time estimates to each recommended card
    enrichCardsWithReadingTime(result.cards, true);
    const responseCards = rewriteImageUrls(result.cards);

    const recPayload = {
      message: 'Recommended cards fetched successfully.',
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: result.totalPages,
      hasMore: result.hasMore,
      filters: {
        language: language,
        personalized: req.user?.id ? 'yes' : 'no'
      },
      cards: responseCards
    };

    await cacheSet(recCacheKey, recPayload, TTL.RECOMMENDED);

    return res.status(200).json(recPayload);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  ingestNewsFromUrl,
  getNewsCards,
  getRecommendedCards,
  translateNewsStory
};
