const { validateProfileUpdate } = require('../src/validation/userValidators');

function run(preferences) {
  const req = { body: { preferences } };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  validateProfileUpdate(req, res, next);
  return { ok: next.mock.calls.length === 1, message: res.json.mock.calls[0]?.[0]?.error?.message };
}

describe('profile update: reader preferences', () => {
  it.each([
    [{ region: { state: 'KA', district: 'mysuru' } }],
    [{ region: { state: 'mh' } }],
    [{ region: { state: '', district: '' } }],
    [{ region: null }],
    [{ followedSources: ['The Hindu', 'Prajavani'], mutedSources: ['Loud Daily'] }],
    [{ mutedCategories: ['entertainment', 'Sports'] }]
  ])('accepts %j', (preferences) => {
    expect(run(preferences).ok).toBe(true);
  });

  it.each([
    [{ region: 'KA' }, /region must be an object/],
    [{ region: { state: 'XX' } }, /region.state/],
    [{ region: { state: 'MH', district: 'mysuru' } }, /region.district/],
    [{ region: { state: 'KA', district: 'atlantis' } }, /region.district/],
    [{ mutedSources: 'Loud Daily' }, /mutedSources/],
    [{ followedSources: Array.from({ length: 51 }, (_, i) => `s${i}`) }, /followedSources/],
    [{ mutedSources: [''] }, /mutedSources/],
    [{ mutedCategories: ['gossip'] }, /mutedCategories/]
  ])('rejects %j', (preferences, message) => {
    const result = run(preferences);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(message);
  });
});
