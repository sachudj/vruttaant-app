const crypto = require('crypto');
const { getRedisClient, isRedisConnected } = require('../config/redis');

const LOCK_PREFIX = 'vruttaant:joblock:';

// Delete the key only if we still own it, so a slow run never releases a lock
// that has expired and been taken by another instance.
const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

/**
 * Run `fn` only if this process can take the named lock.
 *
 * Prevents a scheduled job from running more than once when several
 * instances run the scheduler (e.g. two web or worker instances).
 *
 * Without Redis there is nothing to coordinate on. By default the job then
 * runs anyway (fine for local development and for a single worker); set
 * JOB_LOCK_REQUIRED=true to skip jobs instead when Redis is unavailable.
 *
 * @param {string} name   Lock name, e.g. 'news-sync'.
 * @param {number} ttlMs  Lock expiry; should exceed the job's longest run.
 * @param {Function} fn   Async job body.
 * @param {object} [deps] Injected for tests: { getClient, isConnected, logger }.
 * @returns {Promise<{ran: boolean, reason?: string, result?: any}>}
 */
async function withJobLock(name, ttlMs, fn, deps = {}) {
  const getClient = deps.getClient || getRedisClient;
  const isConnected = deps.isConnected || isRedisConnected;
  const logger = deps.logger || console;
  const lockRequired = process.env.JOB_LOCK_REQUIRED === 'true';

  const client = getClient();
  if (!client || !isConnected()) {
    if (lockRequired) {
      logger.warn(`[jobLock] Redis unavailable; skipping '${name}' (JOB_LOCK_REQUIRED=true).`);
      return { ran: false, reason: 'redis_unavailable' };
    }
    return { ran: true, result: await fn() };
  }

  const key = `${LOCK_PREFIX}${name}`;
  const token = crypto.randomUUID();

  let acquired;
  try {
    acquired = await client.set(key, token, 'PX', ttlMs, 'NX');
  } catch (err) {
    if (lockRequired) {
      logger.warn(`[jobLock] Could not take lock '${name}': ${err.message}; skipping.`);
      return { ran: false, reason: 'lock_error' };
    }
    logger.warn(`[jobLock] Could not take lock '${name}': ${err.message}; running unlocked.`);
    return { ran: true, result: await fn() };
  }

  if (acquired !== 'OK') {
    logger.log(`[jobLock] '${name}' is already running elsewhere; skipping.`);
    return { ran: false, reason: 'locked' };
  }

  try {
    return { ran: true, result: await fn() };
  } finally {
    try {
      await client.eval(RELEASE_SCRIPT, 1, key, token);
    } catch (err) {
      logger.warn(`[jobLock] Failed to release lock '${name}': ${err.message}`);
    }
  }
}

module.exports = { withJobLock, LOCK_PREFIX };
