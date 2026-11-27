import assert from 'node:assert/strict';
import test from 'node:test';
import {
  fetchSafeText,
  SafeTextFetchError,
  type SafeHttpResponse,
  type SafeTextFetchPolicy,
} from './safeHttpFetch';

const rssPolicy: SafeTextFetchPolicy = {
  accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
  allowedContentTypes: [
    'application/rss+xml',
    'application/atom+xml',
    'application/xml',
    'text/xml',
  ],
  maxBytes: 1024,
  maxRedirects: 3,
  timeoutMs: 100,
  userAgent: 'GL-ITR-Test/1.0',
};

function response(
  statusCode: number,
  headers: SafeHttpResponse['headers'],
  bodyText = ''
): SafeHttpResponse {
  return {
    statusCode,
    statusMessage: statusCode === 200 ? 'OK' : 'Found',
    headers,
    body: new TextEncoder().encode(bodyText),
  };
}

test('safe fetch manually follows redirects and pins each validated hop', async () => {
  const lookups: string[] = [];
  const requests: Array<{ host: string; address: string; encoding: string }> = [];
  const result = await fetchSafeText('https://feed.example.org/releases.xml', rssPolicy, {
    lookupAll: async (hostname) => {
      lookups.push(hostname);
      return [
        {
          address: hostname === 'feed.example.org' ? '93.184.216.34' : '1.1.1.1',
          family: 4,
        },
      ];
    },
    requestPinned: async (url, address, headers) => {
      requests.push({
        host: url.hostname,
        address: address.address,
        encoding: headers['Accept-Encoding'],
      });
      if (url.hostname === 'feed.example.org') {
        return response(302, { location: 'https://cdn.example.net/releases.xml' });
      }
      return response(200, { 'content-type': 'application/rss+xml; charset=utf-8' }, '<rss />');
    },
  });

  assert.deepEqual(lookups, ['feed.example.org', 'cdn.example.net']);
  assert.deepEqual(
    requests.map((request) => [request.host, request.address, request.encoding]),
    [
      ['feed.example.org', '93.184.216.34', 'identity'],
      ['cdn.example.net', '1.1.1.1', 'identity'],
    ]
  );
  assert.equal(result.finalUrl, 'https://cdn.example.net/releases.xml');
  assert.equal(result.text, '<rss />');
});

test('safe fetch rejects a DNS answer set containing any private address', async () => {
  let requestCount = 0;
  await assert.rejects(
    fetchSafeText('https://feed.example.org/releases.xml', rssPolicy, {
      lookupAll: async () => [
        { address: '93.184.216.34', family: 4 },
        { address: '192.168.1.8', family: 4 },
      ],
      requestPinned: async () => {
        requestCount += 1;
        return response(200, { 'content-type': 'application/rss+xml' });
      },
    }),
    (error: unknown) =>
      error instanceof SafeTextFetchError &&
      error.statusCode === 400 &&
      error.message.includes('private network')
  );
  assert.equal(requestCount, 0);
});

test('safe fetch rejects redirects to private hosts before opening a second connection', async () => {
  let requestCount = 0;
  await assert.rejects(
    fetchSafeText('https://feed.example.org/releases.xml', rssPolicy, {
      lookupAll: async () => [{ address: '93.184.216.34', family: 4 }],
      requestPinned: async () => {
        requestCount += 1;
        return response(302, { location: 'http://127.0.0.1/private' });
      },
    }),
    (error: unknown) => error instanceof SafeTextFetchError && error.statusCode === 400
  );
  assert.equal(requestCount, 1);
});

test('safe fetch enforces the byte cap and strict feed MIME allowlist', async () => {
  await assert.rejects(
    fetchSafeText('https://feed.example.org/releases.xml', rssPolicy, {
      lookupAll: async () => [{ address: '93.184.216.34', family: 4 }],
      requestPinned: async () =>
        response(200, { 'content-type': 'application/rss+xml' }, 'x'.repeat(rssPolicy.maxBytes + 1)),
    }),
    (error: unknown) => error instanceof SafeTextFetchError && error.statusCode === 413
  );

  await assert.rejects(
    fetchSafeText('https://feed.example.org/releases.xml', rssPolicy, {
      lookupAll: async () => [{ address: '93.184.216.34', family: 4 }],
      requestPinned: async () => response(200, { 'content-type': 'text/html' }, '<html />'),
    }),
    (error: unknown) => error instanceof SafeTextFetchError && error.statusCode === 422
  );
});

test('safe fetch blocks HTTPS downgrade redirects', async () => {
  let requestCount = 0;
  await assert.rejects(
    fetchSafeText('https://feed.example.org/releases.xml', rssPolicy, {
      lookupAll: async () => [{ address: '93.184.216.34', family: 4 }],
      requestPinned: async () => {
        requestCount += 1;
        return response(302, { location: 'http://cdn.example.net/releases.xml' });
      },
    }),
    (error: unknown) =>
      error instanceof SafeTextFetchError &&
      error.statusCode === 400 &&
      error.message.includes('HTTPS redirects')
  );
  assert.equal(requestCount, 1);
});

test('safe fetch applies one deadline across DNS and the HTTP request', async () => {
  const shortPolicy = { ...rssPolicy, timeoutMs: 60 };
  let requestTimeoutMs = 0;

  await assert.rejects(
    fetchSafeText('https://feed.example.org/releases.xml', shortPolicy, {
      lookupAll: async () => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        return [{ address: '93.184.216.34', family: 4 }];
      },
      requestPinned: async (_url, _address, _headers, policy) => {
        requestTimeoutMs = policy.timeoutMs;
        return new Promise<SafeHttpResponse>(() => {});
      },
    }),
    (error: unknown) =>
      error instanceof SafeTextFetchError &&
      error.statusCode === 504 &&
      error.message === 'Source fetch timed out.'
  );

  assert.ok(requestTimeoutMs > 0 && requestTimeoutMs < shortPolicy.timeoutMs);
});
