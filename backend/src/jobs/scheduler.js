const { startNewsSyncJob, stopNewsSyncJob } = require('./newsSyncJob');
const { startTrendScoreJob, stopTrendScoreJob } = require('./trendScoreJob');
const { startCronJob: startDailyDigestJob, stopCronJob: stopDailyDigestJob } = require('./dailyDigestWorker');

/**
 * Whether the web process should also run the scheduled jobs.
 *
 * In production the jobs belong in the separate worker (`npm run worker`), so
 * adding web instances never multiplies job runs. Locally it is handier to run
 * everything in one process. RUN_JOBS_IN_WEB overrides either default.
 */
function shouldRunJobsInWeb(env = process.env) {
  if (env.RUN_JOBS_IN_WEB === 'true') return true;
  if (env.RUN_JOBS_IN_WEB === 'false') return false;
  return env.NODE_ENV !== 'production';
}

function isDailyDigestEnabled(env = process.env) {
  return env.ENABLE_DAILY_DIGEST === 'true';
}

function startScheduledJobs() {
  startNewsSyncJob();
  startTrendScoreJob();
  if (isDailyDigestEnabled()) {
    startDailyDigestJob();
  } else {
    console.log('[scheduler] Daily digest disabled (set ENABLE_DAILY_DIGEST=true to enable).');
  }
}

function stopScheduledJobs() {
  stopNewsSyncJob();
  stopTrendScoreJob();
  stopDailyDigestJob();
}

module.exports = {
  shouldRunJobsInWeb,
  isDailyDigestEnabled,
  startScheduledJobs,
  stopScheduledJobs
};
