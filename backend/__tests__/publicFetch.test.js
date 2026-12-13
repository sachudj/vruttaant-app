const dns = require('node:dns');
const http = require('node:http');
const {
  isPublicAddress,
  assertPublicHttpUrl,
  publicLookup,
  fetchPublic,
  BlockedAddressError
} = require('../src/services/publicFetch');

describe('publicFetch', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('isPublicAddress', () => {
    it.each([
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.1',
      '192.168.1.10',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      '::',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:10.0.0.1',
      'not-an-ip'
    ])('rejects %s', (address) => {
      expect(isPublicAddress(address)).toBe(false);
    });

    it.each(['8.8.8.8', '142.250.183.14', '2606:4700:4700::1111', '::ffff:8.8.8.8'])('allows %s', (address) => {
      expect(isPublicAddress(address)).toBe(true);
    });
  });

  describe('assertPublicHttpUrl', () => {
    it('accepts public http(s) URLs', () => {
      expect(assertPublicHttpUrl('https://news.example.com/feed').hostname).toBe('news.example.com');
    });

    it.each([
      'ftp://news.example.com/file',
      'file:///etc/passwd',
      'http://127.0.0.1/admin',
      'http://[::1]/',
      'http://169.254.169.254/latest/meta-data',
      'http://localhost:5000/',
      'http://printer.local/',
      'http://user:pass@news.example.com/',
      'not a url'
    ])('rejects %s', (url) => {
      expect(() => assertPublicHttpUrl(url)).toThrow(BlockedAddressError);
    });
  });

  describe('publicLookup', () => {
    function mockDns(addresses) {
      jest.spyOn(dns, 'lookup').mockImplementation((host, opts, cb) => cb(null, addresses));
    }

    it('returns the first address when all are public', (done) => {
      mockDns([{ address: '93.184.216.34', family: 4 }]);
      publicLookup('news.example.com', {}, (err, address, family) => {
        expect(err).toBeNull();
        expect(address).toBe('93.184.216.34');
        expect(family).toBe(4);
        done();
      });
    });

    it('returns the full list when asked for all', (done) => {
      mockDns([{ address: '93.184.216.34', family: 4 }]);
      publicLookup('news.example.com', { all: true }, (err, list) => {
        expect(err).toBeNull();
        expect(list).toEqual([{ address: '93.184.216.34', family: 4 }]);
        done();
      });
    });

    it('refuses a host when any address is private', (done) => {
      mockDns([
        { address: '93.184.216.34', family: 4 },
        { address: '10.0.0.5', family: 4 }
      ]);
      publicLookup('rebind.example.com', {}, (err) => {
        expect(err).toBeInstanceOf(BlockedAddressError);
        done();
      });
    });
  });

  describe('fetchPublic', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
      global.fetch = originalFetch;
    });

    function response(status, headers = {}) {
      return { status, ok: status >= 200 && status < 300, headers: new Headers(headers) };
    }

    it('follows redirects by hand and checks every hop', async () => {
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce(response(301, { location: '/moved' }))
        .mockResolvedValueOnce(response(200));
      const seen = [];

      const res = await fetchPublic('https://news.example.com/feed', {}, {
        beforeRequest: async (url) => {
          seen.push(url);
        }
      });

      expect(res.status).toBe(200);
      expect(seen).toEqual(['https://news.example.com/feed', 'https://news.example.com/moved']);
      expect(global.fetch.mock.calls[0][1].redirect).toBe('manual');
      expect(global.fetch.mock.calls[0][1].dispatcher).toBeDefined();
    });

    it('refuses a redirect to a private address', async () => {
      global.fetch = jest.fn().mockResolvedValueOnce(response(302, { location: 'http://169.254.169.254/latest' }));

      await expect(fetchPublic('https://news.example.com/feed')).rejects.toThrow(BlockedAddressError);
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('stops after too many redirects', async () => {
      global.fetch = jest.fn().mockResolvedValue(response(302, { location: '/again' }));

      await expect(fetchPublic('https://news.example.com/a', {}, { maxRedirects: 2 })).rejects.toThrow(/Too many redirects/);
      expect(global.fetch).toHaveBeenCalledTimes(3);
    });

    it('does not connect when a public-looking name resolves to a private address', async () => {
      const server = http.createServer((req, res) => res.end('internal secret'));
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      jest.spyOn(dns, 'lookup').mockImplementation((host, opts, cb) => cb(null, [{ address: '127.0.0.1', family: 4 }]));

      try {
        const error = await fetchPublic(`http://internal.example.com:${port}/`).catch((err) => err);
        // fetch() errors come from Node's own realm, so compare by name and message.
        expect(error && error.name).toBe('TypeError');
        expect(String(error.cause && error.cause.message)).toMatch(/non-public address/);
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    });
  });
});
