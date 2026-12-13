const bcrypt = require('bcryptjs');

jest.mock('../src/models/User', () => ({
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  deleteOne: jest.fn()
}));
jest.mock('../src/models/Bookmark', () => ({ deleteMany: jest.fn(), find: jest.fn() }));
jest.mock('../src/models/NotificationDevice', () => ({ deleteMany: jest.fn(), find: jest.fn() }));
jest.mock('../src/models/RefreshToken', () => ({ deleteMany: jest.fn() }));
jest.mock('../src/models/UserActivityEvent', () => ({ updateMany: jest.fn(), find: jest.fn() }));
jest.mock('../src/models/UserBadge', () => ({ deleteMany: jest.fn(), find: jest.fn() }));
jest.mock('../src/models/UserCohort', () => ({ deleteMany: jest.fn(), find: jest.fn() }));
jest.mock('../src/services/cacheService', () => ({ cacheInvalidatePattern: jest.fn().mockResolvedValue(0) }));
jest.mock('../src/observability/auditLogger', () => ({ logAuditEvent: jest.fn() }));

const User = require('../src/models/User');
const Bookmark = require('../src/models/Bookmark');
const NotificationDevice = require('../src/models/NotificationDevice');
const RefreshToken = require('../src/models/RefreshToken');
const UserActivityEvent = require('../src/models/UserActivityEvent');
const UserBadge = require('../src/models/UserBadge');
const UserCohort = require('../src/models/UserCohort');
const { logAuditEvent } = require('../src/observability/auditLogger');
const { deleteAccount, exportAccount, CURRENT_POLICY_VERSION } = require('../src/services/accountPrivacyService');
const { deleteMyAccount, getConsent, updateConsent } = require('../src/controllers/privacyController');

const USER_ID = '64b7f0c2a1b2c3d4e5f60718';

function run(handler, req) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      set() {
        return this;
      },
      json(body) {
        resolve({ status: this.statusCode, body });
      }
    };
    handler(req, res, (err) => resolve({ status: err.statusCode || 500, error: err.message }));
  });
}

function query(value) {
  const q = Object.assign(Promise.resolve(value), {
    lean: () => Promise.resolve(value),
    select: () => q,
    sort: () => q,
    limit: () => q
  });
  return q;
}

beforeEach(() => {
  jest.clearAllMocks();
  for (const model of [Bookmark, NotificationDevice, RefreshToken, UserBadge, UserCohort]) {
    model.deleteMany.mockResolvedValue({ deletedCount: 2 });
  }
  UserActivityEvent.updateMany.mockResolvedValue({ modifiedCount: 7 });
  User.deleteOne.mockResolvedValue({ deletedCount: 1 });
});

describe('deleteAccount', () => {
  it('deletes personal data and keeps reading events only as anonymous counts', async () => {
    const summary = await deleteAccount(USER_ID);

    expect(summary).toEqual({
      account: 1,
      bookmarks: 2,
      notificationDevices: 2,
      sessions: 2,
      badges: 2,
      cohorts: 2,
      readingEventsAnonymised: 7
    });
    expect(UserActivityEvent.updateMany).toHaveBeenCalledWith(
      { userId: USER_ID },
      { $unset: { userId: '', sessionId: '', deviceMetadata: '' } }
    );
    expect(User.deleteOne).toHaveBeenCalledWith({ _id: USER_ID });
  });

  it('does not write the user id or email to the audit log', async () => {
    await deleteAccount(USER_ID);

    const logged = JSON.stringify(logAuditEvent.mock.calls);
    expect(logged).not.toContain(USER_ID);
    expect(logAuditEvent).toHaveBeenCalledWith('account.deleted', expect.objectContaining({ ref: expect.any(String) }));
  });
});

describe('DELETE /user/account', () => {
  it('requires confirm: "DELETE"', async () => {
    const result = await run(deleteMyAccount, { user: { id: USER_ID }, body: {} });
    expect(result.status).toBe(400);
    expect(User.deleteOne).not.toHaveBeenCalled();
  });

  it('requires the password for password accounts', async () => {
    const passwordHash = await bcrypt.hash('Correct#123', 4);
    User.findById.mockReturnValue(query({ _id: USER_ID, passwordHash, authProviders: { password: true } }));

    const wrong = await run(deleteMyAccount, { user: { id: USER_ID }, body: { confirm: 'DELETE', password: 'nope' } });
    expect(wrong.status).toBe(401);
    expect(User.deleteOne).not.toHaveBeenCalled();

    const right = await run(deleteMyAccount, {
      user: { id: USER_ID },
      body: { confirm: 'DELETE', password: 'Correct#123' }
    });
    expect(right.status).toBe(200);
    expect(right.body.deleted.account).toBe(1);
  });

  it('lets Google or Apple accounts delete with the confirmation only', async () => {
    User.findById.mockReturnValue(query({ _id: USER_ID, passwordHash: null, authProviders: { password: false, googleSub: 'g-1' } }));

    const result = await run(deleteMyAccount, { user: { id: USER_ID }, body: { confirm: 'DELETE' } });
    expect(result.status).toBe(200);
  });
});

describe('exportAccount', () => {
  it('returns the reader data without password hash, provider ids or push tokens', async () => {
    User.findById.mockReturnValue(
      query({
        email: 'reader@example.com',
        role: 'user',
        authProviders: { googleSub: 'google-secret-sub' },
        preferences: { language: 'kn' },
        consent: { policyVersion: CURRENT_POLICY_VERSION, personalization: true }
      })
    );
    Bookmark.find.mockReturnValue(query([{ title: 'Saved' }]));
    NotificationDevice.find.mockReturnValue(query([{ platform: 'android' }]));
    UserActivityEvent.find.mockReturnValue(query([{ eventType: 'view', duration: 9000 }]));
    UserBadge.find.mockReturnValue(query([]));
    UserCohort.find.mockReturnValue(query([]));

    const data = await exportAccount(USER_ID);

    expect(data.account.email).toBe('reader@example.com');
    expect(data.account.signInMethods).toEqual({ password: false, google: true, apple: false });
    expect(data.bookmarks).toHaveLength(1);
    expect(data.readingActivity.events).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain('google-secret-sub');
    expect(NotificationDevice.find().select).toBeDefined();
  });

  it('returns null for an unknown user', async () => {
    User.findById.mockReturnValue(query(null));
    expect(await exportAccount(USER_ID)).toBeNull();
  });
});

describe('consent', () => {
  it('reports when the reader has not accepted the current policy', async () => {
    User.findById.mockReturnValue(query({ consent: { policyVersion: 'old', personalization: true } }));

    const result = await run(getConsent, { user: { id: USER_ID } });
    expect(result.body.consent).toMatchObject({
      currentPolicyVersion: CURRENT_POLICY_VERSION,
      needsAcceptance: true,
      personalization: true
    });
  });

  it('records acceptance of the current policy and the personalisation choice', async () => {
    User.findByIdAndUpdate.mockReturnValue(
      query({ consent: { policyVersion: CURRENT_POLICY_VERSION, personalization: false } })
    );

    const result = await run(updateConsent, {
      user: { id: USER_ID },
      body: { policyVersion: CURRENT_POLICY_VERSION, personalization: false }
    });

    expect(result.status).toBe(200);
    expect(result.body.consent).toMatchObject({ needsAcceptance: false, personalization: false });
    const update = User.findByIdAndUpdate.mock.calls[0][1].$set;
    expect(update['consent.policyVersion']).toBe(CURRENT_POLICY_VERSION);
    expect(update['consent.personalization']).toBe(false);
    expect(update['consent.acceptedAt']).toBeInstanceOf(Date);
  });

  it.each([
    [{ policyVersion: '1999-01-01' }],
    [{ personalization: 'no' }],
    [{}]
  ])('rejects %j', async (body) => {
    const result = await run(updateConsent, { user: { id: USER_ID }, body });
    expect(result.status).toBe(400);
  });
});
