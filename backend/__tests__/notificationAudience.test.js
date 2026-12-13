const { buildNotificationAudience } = require('../src/services/notificationAudience');

describe('buildNotificationAudience', () => {
  it('always skips readers who switched notifications off', () => {
    expect(buildNotificationAudience({}).filter).toEqual({ 'preferences.notifications.enabled': { $ne: false } });
  });

  it('limits breaking news to readers who allow it', () => {
    expect(buildNotificationAudience({ audience: 'breakingNews' }).filter).toMatchObject({
      'preferences.notifications.breakingNews': { $ne: false }
    });
  });

  it('targets by language, state and category', () => {
    const { filter, targeting } = buildNotificationAudience({
      languages: ['KN'],
      states: ['ka'],
      categories: ['Sports']
    });

    expect(targeting).toEqual({ languages: ['kn'], states: ['KA'], categories: ['Sports'] });
    expect(filter).toMatchObject({
      'preferences.language': { $in: ['kn'] },
      'preferences.region.state': { $in: ['KA'] },
      'preferences.categories': { $in: ['Sports'] },
      'preferences.mutedCategories': { $nin: ['Sports'] }
    });
  });

  it('ignores empty lists', () => {
    const { filter } = buildNotificationAudience({ languages: [], states: [] });
    expect(Object.keys(filter)).toEqual(['preferences.notifications.enabled']);
  });

  it.each([
    [{ audience: 'everyone' }, /audience/],
    [{ languages: 'kn' }, /languages/],
    [{ languages: ['kannada!'] }, /languages/],
    [{ states: ['XX'] }, /states/],
    [{ categories: ['not-a-category-xyz'] }, /categories/]
  ])('rejects %j', (body, message) => {
    expect(buildNotificationAudience(body).error).toMatch(message);
  });
});

describe('isInQuietHours', () => {
  const { isInQuietHours } = require('../src/services/notificationAudience');
  // 2026-12-13 17:00 UTC = 22:30 in India (UTC+5:30)
  const now = new Date('2026-12-13T17:00:00Z');

  it('is off unless enabled', () => {
    expect(isInQuietHours(undefined, now)).toBe(false);
    expect(isInQuietHours({ enabled: false, start: '22:00', end: '07:00', timezone: 'Asia/Kolkata' }, now)).toBe(false);
  });

  it('uses the reader time zone and windows across midnight', () => {
    const quiet = { enabled: true, start: '22:00', end: '07:00', timezone: 'Asia/Kolkata' };
    expect(isInQuietHours(quiet, now)).toBe(true);
    expect(isInQuietHours({ ...quiet, timezone: 'UTC' }, now)).toBe(false);
    expect(isInQuietHours(quiet, new Date('2026-12-14T01:00:00Z'))).toBe(true); // 06:30 IST
    expect(isInQuietHours(quiet, new Date('2026-12-14T02:00:00Z'))).toBe(false); // 07:30 IST
  });

  it('handles same-day windows', () => {
    const quiet = { enabled: true, start: '13:00', end: '15:00', timezone: 'UTC' };
    expect(isInQuietHours(quiet, new Date('2026-12-13T14:00:00Z'))).toBe(true);
    expect(isInQuietHours(quiet, new Date('2026-12-13T15:00:00Z'))).toBe(false);
  });

  it('never holds notifications on bad settings', () => {
    expect(isInQuietHours({ enabled: true, start: '25:00', end: '07:00' }, now)).toBe(false);
    expect(isInQuietHours({ enabled: true, start: '22:00', end: '07:00', timezone: 'Mars/Base' }, now)).toBe(false);
  });
});
