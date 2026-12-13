const request = require('supertest');
const { app } = require('../src/index');

describe('public legal pages', () => {
  test.each(['/privacy', '/terms', '/account-deletion'])('%s is served as HTML without sign-in', async (path) => {
    const response = await request(app).get(path);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/html/);
    expect(response.text).toContain('<html lang="en">');
  });

  test('privacy policy covers deletion, withdrawal and grievance', async () => {
    const response = await request(app).get('/privacy');
    expect(response.text).toContain('Delete account');
    expect(response.text).toContain('Personalise with my reading activity');
    expect(response.text).toContain('Grievance Officer');
  });
});
