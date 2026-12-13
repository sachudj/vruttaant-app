const crypto = require('crypto');
const User = require('../models/User');
const Bookmark = require('../models/Bookmark');
const NotificationDevice = require('../models/NotificationDevice');
const RefreshToken = require('../models/RefreshToken');
const UserActivityEvent = require('../models/UserActivityEvent');
const UserBadge = require('../models/UserBadge');
const UserCohort = require('../models/UserCohort');
const { cacheInvalidatePattern } = require('./cacheService');
const { logAuditEvent } = require('../observability/auditLogger');

/**
 * Reader rights under India's Digital Personal Data Protection Act 2023 and
 * Google Play's account deletion policy: erase an account, and export what
 * Vruttaant holds about a reader.
 */

const CURRENT_POLICY_VERSION = process.env.PRIVACY_POLICY_VERSION || '2026-12-13';
const EXPORT_EVENT_LIMIT = 5000;

/** Short one-way id for audit logs, so logs do not keep the user id or email. */
function auditRef(userId) {
  return crypto.createHash('sha256').update(String(userId)).digest('hex').slice(0, 12);
}

/**
 * Delete a reader's account and personal data.
 *
 * Reading events are kept only as anonymous counts for stories (user id,
 * session and device details removed), so per-story statistics stay correct.
 */
async function deleteAccount(userId) {
  const [bookmarks, devices, tokens, badges, cohorts, events] = await Promise.all([
    Bookmark.deleteMany({ userId }),
    NotificationDevice.deleteMany({ userId }),
    RefreshToken.deleteMany({ userId }),
    UserBadge.deleteMany({ userId }),
    UserCohort.deleteMany({ userId }),
    UserActivityEvent.updateMany(
      { userId },
      { $unset: { userId: '', sessionId: '', deviceMetadata: '' } }
    )
  ]);
  const user = await User.deleteOne({ _id: userId });

  await Promise.all([
    cacheInvalidatePattern(`news:cards:${userId}:*`),
    cacheInvalidatePattern(`news:recommended:${userId}:*`)
  ]).catch(() => {});

  const summary = {
    account: user.deletedCount || 0,
    bookmarks: bookmarks.deletedCount || 0,
    notificationDevices: devices.deletedCount || 0,
    sessions: tokens.deletedCount || 0,
    badges: badges.deletedCount || 0,
    cohorts: cohorts.deletedCount || 0,
    readingEventsAnonymised: events.modifiedCount || 0
  };
  logAuditEvent('account.deleted', { ref: auditRef(userId), ...summary });
  return summary;
}

/** Everything Vruttaant holds about a reader, as plain JSON. */
async function exportAccount(userId) {
  const user = await User.findById(userId, { passwordHash: 0 }).lean();
  if (!user) return null;

  const [bookmarks, devices, events, badges, cohorts] = await Promise.all([
    Bookmark.find({ userId }).select('-__v -userId').lean(),
    NotificationDevice.find({ userId }).select('-__v -userId -token').lean(),
    UserActivityEvent.find({ userId })
      .sort({ eventAt: -1 })
      .limit(EXPORT_EVENT_LIMIT)
      .select('eventType eventAt duration cardMetadata translation -_id')
      .lean(),
    UserBadge.find({ userId }).select('-__v -userId').lean(),
    UserCohort.find({ userId }).select('-__v -userId').lean()
  ]);

  logAuditEvent('account.exported', { ref: auditRef(userId) });

  return {
    exportedAt: new Date().toISOString(),
    account: {
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      signInMethods: {
        password: Boolean(user.passwordHash),
        google: Boolean(user.authProviders && user.authProviders.googleSub),
        apple: Boolean(user.authProviders && user.authProviders.appleSub)
      },
      consent: user.consent || null,
      preferences: user.preferences || {}
    },
    bookmarks,
    notificationDevices: devices,
    readingActivity: {
      note: `Most recent ${EXPORT_EVENT_LIMIT} events at most.`,
      events
    },
    badges,
    cohorts
  };
}

module.exports = {
  CURRENT_POLICY_VERSION,
  deleteAccount,
  exportAccount,
  auditRef
};
