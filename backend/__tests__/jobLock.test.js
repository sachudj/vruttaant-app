const { withJobLock, LOCK_PREFIX } = require('../src/jobs/jobLock');

const silentLogger = { log: jest.fn(), warn: jest.fn() };

function makeClient({ setResult = 'OK', setError = null } = {}) {
  return {
    set: jest.fn(async () => {
      if (setError) throw setError;
      return setResult;
    }),
    eval: jest.fn(async () => 1)
  };
}

describe('withJobLock', () => {
  const originalEnv = process.env.JOB_LOCK_REQUIRED;

  afterEach(() => {
    if (originalEnv === undefined) delete process.env.JOB_LOCK_REQUIRED;
    else process.env.JOB_LOCK_REQUIRED = originalEnv;
    jest.clearAllMocks();
  });

  it('runs the job and releases the lock when acquired', async () => {
    const client = makeClient();
    const fn = jest.fn(async () => 'done');

    const outcome = await withJobLock('news-sync', 1000, fn, {
      getClient: () => client,
      isConnected: () => true,
      logger: silentLogger
    });

    expect(outcome).toEqual({ ran: true, result: 'done' });
    expect(client.set).toHaveBeenCalledWith(`${LOCK_PREFIX}news-sync`, expect.any(String), 'PX', 1000, 'NX');
    const token = client.set.mock.calls[0][1];
    expect(client.eval).toHaveBeenCalledWith(expect.any(String), 1, `${LOCK_PREFIX}news-sync`, token);
  });

  it('skips the job when another instance holds the lock', async () => {
    const client = makeClient({ setResult: null });
    const fn = jest.fn();

    const outcome = await withJobLock('news-sync', 1000, fn, {
      getClient: () => client,
      isConnected: () => true,
      logger: silentLogger
    });

    expect(outcome).toEqual({ ran: false, reason: 'locked' });
    expect(fn).not.toHaveBeenCalled();
    expect(client.eval).not.toHaveBeenCalled();
  });

  it('releases the lock even when the job throws', async () => {
    const client = makeClient();
    const fn = jest.fn(async () => {
      throw new Error('boom');
    });

    await expect(
      withJobLock('trend-score', 1000, fn, {
        getClient: () => client,
        isConnected: () => true,
        logger: silentLogger
      })
    ).rejects.toThrow('boom');
    expect(client.eval).toHaveBeenCalledTimes(1);
  });

  it('runs unlocked without Redis by default', async () => {
    const fn = jest.fn(async () => 42);

    const outcome = await withJobLock('trend-score', 1000, fn, {
      getClient: () => null,
      isConnected: () => false,
      logger: silentLogger
    });

    expect(outcome).toEqual({ ran: true, result: 42 });
  });

  it('skips without Redis when JOB_LOCK_REQUIRED=true', async () => {
    process.env.JOB_LOCK_REQUIRED = 'true';
    const fn = jest.fn();

    const outcome = await withJobLock('trend-score', 1000, fn, {
      getClient: () => null,
      isConnected: () => false,
      logger: silentLogger
    });

    expect(outcome).toEqual({ ran: false, reason: 'redis_unavailable' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('skips on lock errors when JOB_LOCK_REQUIRED=true, runs otherwise', async () => {
    const client = makeClient({ setError: new Error('READONLY') });
    const deps = { getClient: () => client, isConnected: () => true, logger: silentLogger };

    process.env.JOB_LOCK_REQUIRED = 'true';
    const skipped = await withJobLock('x', 1000, jest.fn(), deps);
    expect(skipped).toEqual({ ran: false, reason: 'lock_error' });

    process.env.JOB_LOCK_REQUIRED = 'false';
    const ran = await withJobLock('x', 1000, async () => 'ok', deps);
    expect(ran).toEqual({ ran: true, result: 'ok' });
  });
});
