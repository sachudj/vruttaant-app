const { STATE_CODES } = require('../constants/regions');
const { matchTaxonomy } = require('../constants/categories');

const LANGUAGE_CODE = /^[a-z]{2,3}$/;

/**
 * Build the user query for an admin notification.
 *
 * @param {object} body { audience?: 'all' | 'breakingNews', languages?: string[],
 *   states?: string[], categories?: string[] }
 * @returns {{ filter?: object, error?: string, targeting?: object }}
 *
 * Readers who switched notifications off are never included. Each list is
 * optional; when several are given a reader must match all of them (and any
 * value within one list).
 */
function buildNotificationAudience(body = {}) {
  const filter = { 'preferences.notifications.enabled': { $ne: false } };
  if (body.audience === 'breakingNews') {
    filter['preferences.notifications.breakingNews'] = { $ne: false };
  } else if (body.audience !== undefined && body.audience !== 'all') {
    return { error: "audience must be 'all' or 'breakingNews'" };
  }

  const list = (value) => (Array.isArray(value) ? value.map((v) => String(v).trim()).filter(Boolean) : null);
  const targeting = {};

  if (body.languages !== undefined) {
    const languages = list(body.languages);
    if (!languages || languages.length > 20 || languages.some((l) => !LANGUAGE_CODE.test(l.toLowerCase()))) {
      return { error: 'languages must be a list of language codes, e.g. ["kn"]' };
    }
    if (languages.length) {
      targeting.languages = languages.map((l) => l.toLowerCase());
      filter['preferences.language'] = { $in: targeting.languages };
    }
  }

  if (body.states !== undefined) {
    const states = list(body.states);
    if (!states || states.length > 40 || states.some((s) => !STATE_CODES.has(s.toUpperCase()))) {
      return { error: 'states must be a list of state codes, e.g. ["KA"]' };
    }
    if (states.length) {
      targeting.states = states.map((s) => s.toUpperCase());
      filter['preferences.region.state'] = { $in: targeting.states };
    }
  }

  if (body.categories !== undefined) {
    const categories = list(body.categories);
    const normalized = categories ? categories.map((c) => matchTaxonomy(c)) : null;
    if (!normalized || normalized.length > 20 || normalized.some((c) => !c)) {
      return { error: 'categories must be a list of known categories' };
    }
    if (normalized.length) {
      targeting.categories = [...new Set(normalized)];
      filter['preferences.categories'] = { $in: targeting.categories };
      filter['preferences.mutedCategories'] = { $nin: targeting.categories };
    }
  }

  return { filter, targeting };
}

module.exports = { buildNotificationAudience };

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

function minutesInZone(now, timezone) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === 'hour').value);
    const minute = Number(parts.find((p) => p.type === 'minute').value);
    return hour * 60 + minute;
  } catch {
    return null; // unknown time zone: do not hold the notification
  }
}

/**
 * Whether a reader's quiet hours are active at `now`, in their own time zone.
 * Windows may cross midnight (22:00-07:00).
 */
function isInQuietHours(quietHours, now = new Date()) {
  if (!quietHours || quietHours.enabled !== true) return false;
  const start = TIME.exec(String(quietHours.start || ''));
  const end = TIME.exec(String(quietHours.end || ''));
  if (!start || !end) return false;
  const current = minutesInZone(now, quietHours.timezone);
  if (current === null) return false;
  const from = Number(start[1]) * 60 + Number(start[2]);
  const to = Number(end[1]) * 60 + Number(end[2]);
  if (from === to) return false;
  return from < to ? current >= from && current < to : current >= from || current < to;
}

module.exports.isInQuietHours = isInQuietHours;
