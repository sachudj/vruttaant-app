const fs = require('fs');
const path = require('path');

describe('privacy policy version', () => {
  test('app, server and published policy page agree', () => {
    const saved = process.env.PRIVACY_POLICY_VERSION;
    delete process.env.PRIVACY_POLICY_VERSION;
    jest.isolateModules(() => {
      const { CURRENT_POLICY_VERSION } = require('../src/services/accountPrivacyService');
      const kotlin = fs.readFileSync(
        path.join(__dirname, '..', '..', 'mobile_app', 'app', 'src', 'main', 'java', 'com', 'example', 'vruttaant', 'data', 'model', 'NetworkModels.kt'),
        'utf8'
      );
      const appVersion = kotlin.match(/const val PRIVACY_POLICY_VERSION = "([^"]+)"/)?.[1];
      const page = fs.readFileSync(path.join(__dirname, '..', 'public', 'legal', 'privacy.html'), 'utf8');

      expect(appVersion).toBe(CURRENT_POLICY_VERSION);
      expect(page).toContain(`Version ${CURRENT_POLICY_VERSION}`);
    });
    if (saved !== undefined) process.env.PRIVACY_POLICY_VERSION = saved;
  });
});
