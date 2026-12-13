const fs = require('fs');

describe('Android region list', () => {
  it('matches backend/src/constants/regions.js (run scripts/generate-android-regions.js)', () => {
    const { render, OUTPUT } = require('../../scripts/generate-android-regions.js');
    expect(fs.readFileSync(OUTPUT, 'utf8')).toBe(render());
  });
});
