const path = require('path');
const express = require('express');
const helmet = require('helmet');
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

router.get('/story/:id', readerCsp, renderStory);

router.use('/web', express.static(path.join(__dirname, '..', '..', 'public', 'web'), {
  index: false,
  setHeaders(res) {
    res.setHeader('Cache-Control', 'public, max-age=3600');
  }
}));

router.get('/read', readerCsp, (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.sendFile(path.join(__dirname, '..', '..', 'public', 'web', 'index.html'));
});

module.exports = router;
