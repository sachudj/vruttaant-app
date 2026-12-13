const express = require('express');
const { ingestNewsFromUrl, getNewsCards, getRecommendedCards, translateNewsStory } = require('../controllers/newsController');
const { validateRequest } = require('../middleware/requestValidation');
const { optionalAuth, verifyAccessToken, verifyUserExists } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleGuard');
const {
  validateIngestPayload,
  validateCardsQuery,
  validateRecommendedQuery,
  validateTranslatePayload
} = require('../validation/newsValidators');

const router = express.Router();

router.get('/ingest/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    route: '/api/ingest'
  });
});

// Ingest makes the server fetch a URL and publish its stories: admins only.
router.post(
  '/ingest',
  verifyAccessToken,
  verifyUserExists,
  requireAdmin,
  validateRequest('body', validateIngestPayload),
  ingestNewsFromUrl
);
router.get('/cards', optionalAuth, validateRequest('query', validateCardsQuery), getNewsCards);
router.get('/recommended', optionalAuth, validateRequest('query', validateRecommendedQuery), getRecommendedCards);
router.post('/translate', validateRequest('body', validateTranslatePayload), translateNewsStory);

module.exports = router;
