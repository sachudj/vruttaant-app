const { STATE_CODES, DISTRICTS } = require('../constants/regions');
const { matchTaxonomy } = require('../constants/categories');

const MAX_SOURCE_LIST = 50;
const MAX_SOURCE_NAME = 80;

function badRequest(res, message, details) {
  return res.status(400).json({
    success: false,
    error: { statusCode: 400, message, details }
  });
}

function isStringList(value, maxItems, maxLength) {
  return (
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= maxLength)
  );
}

/** Checks region, followed/muted sources and muted categories. Returns an error message or null. */
function validateReaderPreferences(preferences) {
  if (preferences.region !== undefined && preferences.region !== null) {
    const region = preferences.region;
    if (typeof region !== 'object' || Array.isArray(region)) {
      return 'region must be an object with state and district';
    }
    const state = String(region.state || '').trim().toUpperCase();
    const district = String(region.district || '').trim().toLowerCase();
    if (state && !STATE_CODES.has(state)) {
      return 'region.state must be an Indian state or union territory code';
    }
    if (district) {
      const match = DISTRICTS.find((d) => d.id === district);
      if (!match || match.state !== state) {
        return 'region.district must be a district of region.state';
      }
    }
  }
  for (const field of ['followedSources', 'mutedSources']) {
    if (preferences[field] !== undefined && !isStringList(preferences[field], MAX_SOURCE_LIST, MAX_SOURCE_NAME)) {
      return `${field} must be a list of up to ${MAX_SOURCE_LIST} source names`;
    }
  }
  if (
    preferences.mutedCategories !== undefined &&
    (!isStringList(preferences.mutedCategories, 20, 40) || preferences.mutedCategories.some((c) => !matchTaxonomy(c)))
  ) {
    return 'mutedCategories must be a list of known categories';
  }
  return null;
}

function validateProfileUpdate(req, res, next) {
  const { preferences } = req.body;

  if (preferences !== undefined) {
    if (typeof preferences !== 'object' || preferences === null) {
      return res.status(400).json({
        success: false,
        error: {
          statusCode: 400,
          message: 'preferences must be an object',
          details: 'Invalid payload format'
        }
      });
    }

    if (preferences.language !== undefined) {
      if (typeof preferences.language !== 'string') {
        return res.status(400).json({
          success: false,
          error: {
            statusCode: 400,
            message: 'language must be a valid code',
            details: 'Invalid language preference'
          }
        });
      }
      const lang = preferences.language.trim().toLowerCase();
      if (lang.length < 2 || lang.length > 5) {
        return res.status(400).json({
          success: false,
          error: {
            statusCode: 400,
            message: 'language must be a valid code',
            details: 'Invalid language preference'
          }
        });
      }
    }

    if (preferences.categories !== undefined) {
      if (!Array.isArray(preferences.categories)) {
        return res.status(400).json({
          success: false,
          error: {
            statusCode: 400,
            message: 'categories must be an array',
            details: 'Invalid categories preference'
          }
        });
      }

      // Check if they are strings
      for (const cat of preferences.categories) {
        if (typeof cat !== 'string') {
          return res.status(400).json({
            success: false,
            error: {
              statusCode: 400,
              message: 'categories must contain only strings',
              details: 'Invalid category item'
            }
          });
        }
      }
    }
  }

  if (preferences !== undefined) {
    const readerError = validateReaderPreferences(preferences);
    if (readerError) {
      return badRequest(res, readerError, 'Invalid reader preference');
    }
  }

  req.validated = {
    body: {
      preferences
    }
  };

  return next();
}

module.exports = {
  validateProfileUpdate
};