jest.mock('../src/jobs/newsSyncJob', () => ({ startNewsSyncJob: jest.fn(), stopNewsSyncJob: jest.fn() }));
jest.mock('../src/jobs/trendScoreJob', () => ({ startTrendScoreJob: jest.fn(), stopTrendScoreJob: jest.fn() }));
jest.mock('../src/jobs/dailyDigestWorker', () => ({ startCronJob: jest.fn(), stopCronJob: jest.fn() }));

const { startNewsSyncJob, stopNewsSyncJob } = require('../src/jobs/newsSyncJob');
const { startTrendScoreJob, stopTrendScoreJob } = require('../src/jobs/trendScoreJob');
const { startCronJob, stopCronJob } = require('../src/jobs/dailyDigestWorker');
const {
  shouldRunJobsInWeb,
  startScheduledJobs,
  stopScheduledJobs
} = require('../src/jobs/scheduler');

describe('scheduler', () => {
  const originalDigest = process.env.ENABLE_DAILY_DIGEST;

  afterEach(() => {
    if (originalDigest === undefined) delete process.env.ENABLE_DAILY_DIGEST;
    else process.env.ENABLE_DAILY_DIGEST = originalDigest;
    jest.clearAllMocks();
  });

  describe('shouldRunJobsInWeb', () => {
    it('defaults to off in production and on elsewhere', () => {
      expect(shouldRunJobsInWeb({ NODE_ENV: 'production' })).toBe(false);
      expect(shouldRunJobsInWeb({ NODE_ENV: 'development' })).toBe(true);
      expect(shouldRunJobsInWeb({})).toBe(true);
    });

    it('honours an explicit RUN_JOBS_IN_WEB', () => {
      expect(shouldRunJobsInWeb({ NODE_ENV: 'production', RUN_JOBS_IN_WEB: 'true' })).toBe(true);
      expect(shouldRunJobsInWeb({ NODE_ENV: 'development', RUN_JOBS_IN_WEB: 'false' })).toBe(false);
    });
  });

  it('starts news sync and trend score, but not the digest by default', () => {
    delete process.env.ENABLE_DAILY_DIGEST;
    jest.spyOn(console, 'log').mockImplementation(() => {});
    startScheduledJobs();
    expect(startNewsSyncJob).toHaveBeenCalled();
    expect(startTrendScoreJob).toHaveBeenCalled();
    expect(startCronJob).not.toHaveBeenCalled();
    console.log.mockRestore();
  });

  it('starts the digest when ENABLE_DAILY_DIGEST=true', () => {
    process.env.ENABLE_DAILY_DIGEST = 'true';
    startScheduledJobs();
    expect(startCronJob).toHaveBeenCalled();
  });

  it('stops every job', () => {
    stopScheduledJobs();
    expect(stopNewsSyncJob).toHaveBeenCalled();
    expect(stopTrendScoreJob).toHaveBeenCalled();
    expect(stopCronJob).toHaveBeenCalled();
  });
});
