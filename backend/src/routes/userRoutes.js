const express = require('express');
const { getProfile, updateProfile, getActivityHistory, getReadingFeed, getActivityStats } = require('../controllers/userController');
const {
	getNotificationPreferences,
	updateNotificationPreferences,
	registerNotificationDevice,
	listNotificationDevices,
	deleteNotificationDevice
} = require('../controllers/notificationController');
const { getUserBadges, getBadgeProgress, markBadgeViewed, evaluateUserBadges, getEngagementMetrics } = require('../controllers/badgeController');
const { getUserCohorts, refreshUserCohorts } = require('../controllers/cohortController');
const { validateProfileUpdate } = require('../validation/userValidators');
const {
	validateNotificationPreferencesUpdate,
	validateRegisterNotificationDevice,
	validateNotificationDeviceId
} = require('../validation/notificationValidators');
const { verifyAccessToken } = require('../middleware/authMiddleware');
const { deleteMyAccount, exportMyData, getConsent, updateConsent } = require('../controllers/privacyController');

const router = express.Router();

router.use(verifyAccessToken);

router.get('/profile', getProfile);

// Privacy: consent, data export and account deletion
router.get('/consent', getConsent);
router.put('/consent', updateConsent);
router.get('/export', exportMyData);
router.delete('/account', deleteMyAccount);
router.patch('/profile', validateProfileUpdate, updateProfile);

router.get('/notifications/preferences', getNotificationPreferences);
router.patch(
	'/notifications/preferences',
	validateNotificationPreferencesUpdate,
	updateNotificationPreferences
);

router.post(
	'/notifications/devices',
	validateRegisterNotificationDevice,
	registerNotificationDevice
);
router.get('/notifications/devices', listNotificationDevices);
router.delete(
	'/notifications/devices/:deviceId',
	validateNotificationDeviceId,
	deleteNotificationDevice
);

router.get('/activity/history', getActivityHistory);
router.get('/activity/reading-feed', getReadingFeed);
router.get('/activity/stats', getActivityStats);

router.get('/badges', getUserBadges);
router.get('/badges/progress', getBadgeProgress);
router.post('/badges/evaluate', evaluateUserBadges);
router.post('/badges/:badgeId/view', markBadgeViewed);
router.get('/badges/metrics', getEngagementMetrics);

router.get('/cohorts', getUserCohorts);
router.post('/cohorts/refresh', refreshUserCohorts);

module.exports = router;