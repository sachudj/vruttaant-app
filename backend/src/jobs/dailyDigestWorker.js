const cron = require('node-cron');
const { readerVisibleFilter } = require('../constants/cardVisibility');
const User = require('../models/User');
const NewsCard = require('../models/NewsCard');
const NotificationDevice = require('../models/NotificationDevice');
const pushNotificationService = require('../services/pushNotificationService');
const digestEmailService = require('../services/digestEmailService');
const { withJobLock } = require('./jobLock');

const DAILY_DIGEST_LOCK_TTL_MS = Number(process.env.DAILY_DIGEST_LOCK_TTL_MS || 60 * 60 * 1000);

/**
 * Job to send Daily Digest to users who have opted in.
 */
async function sendDailyDigest() {
  const jobId = `digest_${Date.now()}`;
  console.info({ jobId }, 'Starting daily digest job');

  try {
    // 1. Fetch top 3 latest cards from the last 24 hours
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const latestCards = await NewsCard.find({ publishedAt: { $gte: yesterday }, ...readerVisibleFilter() })
      .sort({ publishedAt: -1 })
      .limit(3)
      .lean();

    if (latestCards.length === 0) {
      console.info({ jobId }, 'No new cards in the last 24 hours, skipping digest');
      return;
    }

    const digestTitle = 'Your Daily Vruttaant Digest';
    const digestBody = `Catch up on today's top stories: ${latestCards[0].title} and more.`;
    const payloadData = {
      type: 'daily_digest',
      cardId: String(latestCards[0]._id)
    };

    // 2. Find users who have dailyDigest enabled
    // Note: user.preferences.notifications.dailyDigest
    const usersCursor = User.find({
      'preferences.notifications.dailyDigest': true
    })
      .select('_id email')
      .cursor();

    let usersProcessed = 0;
    let tokensPushed = 0;
    let emailsSent = 0;

    // Process users in chunks/cursor to avoid memory bloat
    for await (const user of usersCursor) {
      usersProcessed++;

      // --- Push notifications ---
      const devices = await NotificationDevice.find({
        userId: user._id,
        enabled: true
      }).lean();

      const tokens = devices.map(d => d.token);
      if (tokens.length > 0) {
        // Send multicast to all user's devices
        const response = await pushNotificationService.sendMulticast(
          tokens,
          digestTitle,
          digestBody,
          payloadData
        );

        tokensPushed += tokens.length;
        
        // Handle token cleanup if necessary (response.responses has error info)
        if (response && response.responses) {
           response.responses.forEach((res, idx) => {
             if (!res.success && res.error) {
               // Usually error codes like 'messaging/invalid-registration-token' or 'messaging/registration-token-not-registered'
               // indicate the token is invalid and should be removed.
               if (
                 res.error.code === 'messaging/invalid-registration-token' ||
                 res.error.code === 'messaging/registration-token-not-registered'
               ) {
                 NotificationDevice.deleteOne({ token: tokens[idx] }).catch(err => 
                   console.error({ err: err.message, token: tokens[idx] }, 'Failed to delete invalid token')
                 );
               }
             }
           });
        }
      }

      // --- Email digest ---
      if (user.email) {
        try {
          const result = await digestEmailService.sendDigestEmail(user, latestCards);
          if (result.sent) {
            emailsSent++;
          }
        } catch (emailErr) {
          console.error(
            { userId: String(user._id), error: emailErr.message },
            'Failed to send digest email to user'
          );
        }
      }
    }

    console.info(
      { jobId, usersProcessed, tokensPushed, emailsSent },
      'Daily digest job completed successfully'
    );
  } catch (error) {
    console.error({ jobId, error: error.message, stack: error.stack }, 'Daily digest job failed');
  }
}

/**
 * Initialize the cron job.
 * By default, runs every day at 08:00 AM.
 * Cron expression: "0 8 * * *"
 */
let cronJob = null;

function startCronJob(schedule = process.env.DAILY_DIGEST_CRON_SCHEDULE || '0 8 * * *') {
  console.info({ schedule }, 'Registering daily digest cron job');
  cronJob = cron.schedule(
    schedule,
    () => {
      void withJobLock('daily-digest', DAILY_DIGEST_LOCK_TTL_MS, sendDailyDigest);
    },
    { timezone: process.env.DAILY_DIGEST_TIMEZONE || 'Asia/Kolkata' }
  );
}

function stopCronJob() {
  if (cronJob) {
    cronJob.stop();
    cronJob = null;
  }
}

// If run directly from command line
if (require.main === module) {
  const mongoose = require('mongoose');
  const dotenv = require('dotenv');
  dotenv.config();

  mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/vruttaant')
    .then(async () => {
      await sendDailyDigest();
      process.exit(0);
    })
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = {
  sendDailyDigest,
  startCronJob,
  stopCronJob
};
