const express = require('express');
const { STATES, DISTRICTS } = require('../constants/regions');

/**
 * Public reference data for the app's pickers. Cacheable for a day.
 */
const router = express.Router();

const DEFAULT_LAUNCH_LANGUAGES = 'en,hi,kn';

function launchLanguages(env = process.env) {
  return String(env.LAUNCH_LANGUAGES || DEFAULT_LAUNCH_LANGUAGES)
    .split(',')
    .map((code) => code.trim().toLowerCase())
    .filter((code) => /^[a-z]{2,3}$/.test(code));
}

router.get('/languages', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.status(200).json({ success: true, languages: launchLanguages() });
});

router.get('/regions', (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400');
  res.status(200).json({
    success: true,
    states: STATES.map(({ code, en, hi, kn }) => ({ code, names: { en, hi, kn } })),
    districts: DISTRICTS.map(({ id, state, en, hi, kn }) => ({ id, state, names: { en, hi, kn } }))
  });
});

module.exports = router;
module.exports.launchLanguages = launchLanguages;
