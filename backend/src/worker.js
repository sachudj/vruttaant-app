require('dotenv').config();

const mongoose = require('mongoose');
const { connectDatabase } = require('./config/database');
const { connectRedis, closeRedis } = require('./config/redis');
const { initErrorTracker } = require('./observability/errorTracker');
const { startScheduledJobs, stopScheduledJobs } = require('./jobs/scheduler');

/**
 * Background worker: runs the scheduled jobs (news sync, trend scores, daily
 * digest) outside the web process. Run exactly one per environment; the Redis
 * job lock also guards against accidental duplicates.
 */
async function bootstrapWorker() {
  initErrorTracker();
  connectRedis();

  const databaseConnected = await connectDatabase();
  if (!databaseConnected) {
    console.error('[worker] Database not connected; exiting so the platform can restart the worker.');
    await closeRedis();
    process.exit(1);
    return;
  }

  startScheduledJobs();
  console.log('[worker] Scheduled jobs started.');

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[worker] ${signal} received; stopping scheduled jobs.`);
    stopScheduledJobs();
    await closeRedis();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.close();
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

if (require.main === module) {
  bootstrapWorker().catch((err) => {
    console.error('[worker] Failed to start:', err);
    process.exit(1);
  });
}

module.exports = { bootstrapWorker };
