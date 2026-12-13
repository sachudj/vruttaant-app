const path = require('path');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { renderStory } = require('../controllers/webController');

const router = express.Router();

// Story pages and the web reader show publishers' images by link (never copied),
// so they may load images from any https host. Everything else keeps Helmet's defaults.
const readerCsp = helmet.contentSecurityPolicy({
  directives: {
    ...helmet.contentSecurityPolicy.getDefaultDirectives(),
    'img-src': ["'self'", 'data:', 'https:']
  }
});

// Public pages are opened by readers and link-preview bots, so the limit is wider than the API's.
const webLimiter = rateLimit({
  windowMs: Number(process.env.WEB_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: Number(process.env.WEB_RATE_LIMIT_MAX) || 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests. Please try again later.'
});

router.get('/story/:id', webLimiter, readerCsp, renderStory);

router.use('/web', express.static(path.join(__dirname, '..', '..', 'public', 'web'), {
  index: false,
  setHeaders(res) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
  }
}));

router.get('/read', webLimiter, readerCsp, (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.sendFile(path.join(__dirname, '..', '..', 'public', 'web', 'index.html'));
});

module.exports = router;
