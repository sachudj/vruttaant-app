const User = require('../models/User');
const { AppError } = require('../middleware/errorHandler');
const { normalizeToTaxonomy, matchTaxonomy } = require('../constants/categories');
const userActivityService = require('../services/userActivityService');
const { cacheInvalidatePattern } = require('../services/cacheService');

async function getProfile(req, res, next) {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId, { passwordHash: 0 }).lean();

    if (!user) {
      throw new AppError(404, 'User not found.');
    }

    return res.status(200).json({
      success: true,
      message: 'Profile retrieved successfully.',
      profile: {
        id: user._id,
        email: user.email,
        role: user.role,
        preferences: user.preferences || { language: 'en', categories: [] }
      }
    });
  } catch (error) {
    return next(error);
  }
}

function uniqueTrimmed(list) {
  const seen = new Map();
  for (const item of list) {
    const value = String(item).trim();
    if (value && !seen.has(value.toLowerCase())) seen.set(value.toLowerCase(), value);
  }
  return [...seen.values()];
}

async function updateProfile(req, res, next) {
  try {
    const userId = req.user.id;
    const { preferences } = req.validated?.body || req.body;

    const user = await User.findById(userId);
    if (!user) {
      throw new AppError(404, 'User not found.');
    }

    if (preferences) {
      if (preferences.language !== undefined) {
        user.preferences.language = String(preferences.language).trim().toLowerCase();
      }
      
      if (preferences.categories !== undefined) {
        const uniqueCategories = new Set();
        for (const cat of preferences.categories) {
          const normalized = normalizeToTaxonomy(cat);
          if (normalized) {
            uniqueCategories.add(normalized);
          }
        }
        user.preferences.categories = Array.from(uniqueCategories);
      }

      if (preferences.region !== undefined) {
        const region = preferences.region || {};
        user.preferences.region = {
          state: String(region.state || '').trim().toUpperCase(),
          district: String(region.district || '').trim().toLowerCase()
        };
      }

      for (const field of ['followedSources', 'mutedSources']) {
        if (preferences[field] !== undefined) {
          user.preferences[field] = uniqueTrimmed(preferences[field]);
        }
      }

      if (preferences.mutedCategories !== undefined) {
        user.preferences.mutedCategories = uniqueTrimmed(
          preferences.mutedCategories.map((cat) => matchTaxonomy(cat)).filter(Boolean)
        );
      }
    }

    await user.save();

    // Feed pages cached for this reader depend on their mutes and preferences.
    await Promise.all([
      cacheInvalidatePattern(`news:cards:${userId}:*`),
      cacheInvalidatePattern(`news:recommended:${userId}:*`)
    ]).catch(() => {});

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      profile: {
        id: user._id,
        email: user.email,
        role: user.role,
        preferences: user.preferences
      }
    });
  } catch (error) {
    return next(error);
  }
}

async function getActivityHistory(req, res, next) {
  try {
    const userId = req.user.id;
    const { page, limit, eventType, language, category, startDate, endDate } = req.query;

    const filters = {};
    if (eventType) {
      filters.eventType = eventType;
    }
    if (language) {
      filters.language = language;
    }
    if (category) {
      filters.category = category;
    }
    if (startDate) {
      filters.startDate = startDate;
    }
    if (endDate) {
      filters.endDate = endDate;
    }

    const result = await userActivityService.getUserActivityHistory(
      userId,
      page,
      limit,
      filters
    );

    return res.status(200).json({
      success: true,
      message: 'Activity history retrieved successfully.',
      data: {
        activities: result.activities,
        pagination: {
          page: result.page,
          limit: result.limit,
          totalCount: result.totalCount,
          totalPages: result.totalPages,
          hasMore: result.hasMore
        }
      },
      statusCode: 200,
      requestId: req.id
    });
  } catch (error) {
    return next(error);
  }
}

async function getReadingFeed(req, res, next) {
  try {
    const userId = req.user.id;
    const { limit } = req.query;

    const readingEvents = await userActivityService.getReadingFeed(userId, limit);

    return res.status(200).json({
      success: true,
      message: 'Reading feed retrieved successfully.',
      data: {
        readingEvents
      },
      statusCode: 200,
      requestId: req.id
    });
  } catch (error) {
    return next(error);
  }
}

async function getActivityStats(req, res, next) {
  try {
    const userId = req.user.id;

    const stats = await userActivityService.getUserActivityStats(userId);

    return res.status(200).json({
      success: true,
      message: 'Activity statistics retrieved successfully.',
      data: stats,
      statusCode: 200,
      requestId: req.id
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getProfile,
  updateProfile,
  getActivityHistory,
  getReadingFeed,
  getActivityStats
};