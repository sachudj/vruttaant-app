const fs = require('fs');
const path = require('path');
const { ANDROID_CHANNEL_ID, _createMessage, _stringifyData } = require('../src/services/pushNotificationService');

const appRoot = path.join(__dirname, '..', '..', 'mobile_app', 'app', 'src', 'main');

describe('push payload for the Android app', () => {
  test('names the channel the app creates and declares as default', () => {
    const channels = fs.readFileSync(path.join(appRoot, 'java', 'com', 'example', 'vruttaant', 'service', 'NotificationChannels.kt'), 'utf8');
    const manifest = fs.readFileSync(path.join(appRoot, 'AndroidManifest.xml'), 'utf8');

    expect(channels).toContain(`const val NEWS = "${ANDROID_CHANNEL_ID}"`);
    expect(manifest).toContain(`android:value="${ANDROID_CHANNEL_ID}"`);

    const message = _createMessage('token-1', 'Title', 'Body', { cardId: 'abc' });
    expect(message.android.notification.channelId).toBe(ANDROID_CHANNEL_ID);
    expect(message.data).toEqual({ cardId: 'abc' });
    expect(JSON.stringify(message)).not.toContain('FLUTTER');
  });

  test('data values are strings, as FCM requires', () => {
    expect(_stringifyData({ a: 1, b: true, c: 'x', d: null, e: undefined, f: { g: 1 } }))
      .toEqual({ a: '1', b: 'true', c: 'x', f: '{"g":1}' });
  });
});
