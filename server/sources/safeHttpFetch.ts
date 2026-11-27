import dns from 'node:dns/promises';
import http, { type IncomingHttpHeaders, type RequestOptions } from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { LookupAddress } from 'node:dns';
import type { LookupFunction } from 'node:net';
import { isPrivateOrLocalIp, validatePublicWebUrl } from '../../shared/webSourceExtractor';

export interface SafeTextFetchPolicy {
  accept: string;
  allowedContentTypes: readonly string[];
  maxBytes: number;
  timeoutMs: number;
  userAgent: string;
  maxRedirects?: number;
}

export interface SafeHttpResponse {
  statusCode: number;
  statusMessage: string;
  headers: IncomingHttpHeaders;
  body: Uint8Array;
}

export class SafeTextFetchError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'SafeTextFetchError';
    this.statusCode = statusCode;
  }
}

export type SafeTextFetchDependencies = {
  lookupAll?: (hostname: string) => Promise<LookupAddress[]>;
  requestPinned?: (
    url: URL,
    address: LookupAddress,
    headers: Record<string, string>,
    policy: SafeTextFetchPolicy
  ) => Promise<SafeHttpResponse>;
};

export interface SafeTextFetchResult {
  text: string;
  contentType: string;
  finalUrl: string;
  responseMs: number;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function normalizedHostname(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '').toLowerCase();
}

function getHeader(headers: IncomingHttpHeaders, name: string): string {
  const value = headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function normalizeMimeType(contentType: string): string {
  return contentType.split(';', 1)[0].trim().toLowerCase();
}

function assertMimeType(contentType: string, allowedContentTypes: readonly string[]): void {
  const mimeType = normalizeMimeType(contentType);
  if (!mimeType || !allowedContentTypes.some((allowed) => normalizeMimeType(allowed) === mimeType)) {
    throw new SafeTextFetchError(
      'The remote server returned an unsupported content type.',
      422
    );
  }
}

function assertIdentityEncoding(headers: IncomingHttpHeaders): void {
  const encoding = getHeader(headers, 'content-encoding').trim().toLowerCase();
  if (encoding && encoding !== 'identity') {
    throw new SafeTextFetchError(
      'Compressed remote responses are not supported for safe source fetching.',
      422
    );
  }
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage = 'Operation timed out.'
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new SafeTextFetchError(timeoutMessage, 504)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function lookupAll(hostname: string): Promise<LookupAddress[]> {
  const host = normalizedHostname(hostname);
  const family = net.isIP(host);
  if (family) return [{ address: host, family }];
  return dns.lookup(host, { all: true, verbatim: true });
}

function requestPinned(
  url: URL,
  address: LookupAddress,
  headers: Record<string, string>,
  policy: SafeTextFetchPolicy
): Promise<SafeHttpResponse> {
  return new Promise((resolve, reject) => {
    let request: http.ClientRequest | undefined;
    let response: http.IncomingMessage | undefined;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (error?: Error, result?: SafeHttpResponse) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (error) {
        response?.destroy();
        request?.destroy();
        reject(error);
      } else if (result) {
        resolve(result);
      }
    };

    const host = normalizedHostname(url.hostname);
    const requestOptions: RequestOptions = {
      hostname: host,
      port: url.port ? Number(url.port) : undefined,
      path: (url.pathname || '/') + url.search,
      method: 'GET',
      headers: { ...headers, Host: url.host },
      agent: false,
      lookup: ((_: string, options: number | { all?: boolean }, callback: (
        error: NodeJS.ErrnoException | null,
        address: string | LookupAddress[],
        family?: number
      ) => void) => {
        const pinned = { address: address.address, family: address.family };
        if (typeof options !== 'number' && options.all) {
          callback(null, [pinned]);
        } else {
          callback(null, pinned.address, pinned.family);
        }
      }) as LookupFunction,
    };

    const onResponse = (incoming: http.IncomingMessage) => {
      response = incoming;
      const statusCode = incoming.statusCode ?? 0;
      const responseHeaders = incoming.headers;
      const emptyResponse = () => {
        finish(undefined, {
          statusCode,
          statusMessage: incoming.statusMessage ?? '',
          headers: responseHeaders,
          body: new Uint8Array(),
        });
        incoming.destroy();
      };

      if (REDIRECT_STATUSES.has(statusCode) || statusCode < 200 || statusCode >= 300) {
        emptyResponse();
        return;
      }

      try {
        assertMimeType(
          getHeader(responseHeaders, 'content-type'),
          policy.allowedContentTypes
        );
        assertIdentityEncoding(responseHeaders);
      } catch (error) {
        finish(error instanceof Error ? error : new SafeTextFetchError('Invalid response headers.', 422));
        return;
      }

      const contentLength = Number(getHeader(responseHeaders, 'content-length'));
      if (Number.isFinite(contentLength) && contentLength > policy.maxBytes) {
        finish(new SafeTextFetchError('Remote response exceeded the configured size limit.', 413));
        return;
      }

      const chunks: Buffer[] = [];
      let byteCount = 0;
      incoming.on('data', (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        byteCount += buffer.byteLength;
        if (byteCount > policy.maxBytes) {
          finish(new SafeTextFetchError('Remote response exceeded the configured size limit.', 413));
          return;
        }
        chunks.push(buffer);
      });
      incoming.on('end', () => {
        finish(undefined, {
          statusCode,
          statusMessage: incoming.statusMessage ?? '',
          headers: responseHeaders,
          body: Buffer.concat(chunks, byteCount),
        });
      });
      incoming.on('error', (error) => {
        finish(
          error instanceof Error
            ? error
            : new SafeTextFetchError('Failed while reading the remote response.')
        );
      });
      incoming.on('aborted', () => {
        finish(new SafeTextFetchError('The remote response ended before it was complete.'));
      });
    };

    try {
      request =
        url.protocol === 'https:'
          ? https.request(requestOptions, onResponse)
          : http.request(requestOptions, onResponse);
    } catch (error) {
      reject(
        error instanceof Error
          ? error
          : new SafeTextFetchError('Could not start the remote request.')
      );
      return;
    }

    timer = setTimeout(
      () => finish(new SafeTextFetchError('Remote request timed out.', 504)),
      policy.timeoutMs
    );
    const outgoing = request;
    outgoing.setTimeout(policy.timeoutMs, () => {
      finish(new SafeTextFetchError('Remote request timed out.', 504));
    });
    outgoing.on('error', (error) => finish(error));
    outgoing.end();
  });
}

export async function fetchSafeText(
  rawUrl: string,
  policy: SafeTextFetchPolicy,
  dependencies: SafeTextFetchDependencies = {}
): Promise<SafeTextFetchResult> {
  if (!Number.isSafeInteger(policy.maxBytes) || policy.maxBytes < 1) {
    throw new SafeTextFetchError('A positive response size limit is required.', 500);
  }
  if (!Number.isSafeInteger(policy.timeoutMs) || policy.timeoutMs < 1) {
    throw new SafeTextFetchError('A positive request timeout is required.', 500);
  }

  const maxRedirects = policy.maxRedirects ?? 3;
  if (!Number.isSafeInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > 8) {
    throw new SafeTextFetchError('The redirect limit is invalid.', 500);
  }

  const started = Date.now();
  const deadline = started + policy.timeoutMs;
  const resolver = dependencies.lookupAll ?? lookupAll;
  const requester = dependencies.requestPinned ?? requestPinned;
  let currentUrl: URL;
  const initialCheck = validatePublicWebUrl(rawUrl);
  if (!initialCheck.valid || !initialCheck.normalizedUrl) {
    throw new SafeTextFetchError(initialCheck.error || 'Invalid source URL.', 400);
  }
  currentUrl = new URL(initialCheck.normalizedUrl);

  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new SafeTextFetchError('Source fetch timed out.', 504);
    }

    const check = validatePublicWebUrl(currentUrl.toString());
    if (!check.valid || !check.normalizedUrl || !check.hostname) {
      throw new SafeTextFetchError(check.error || 'Invalid redirect URL.', 400);
    }
    currentUrl = new URL(check.normalizedUrl);

    let addresses: LookupAddress[];
    try {
      addresses = await withTimeout(resolver(check.hostname), remainingMs, 'DNS lookup timed out.');
    } catch (error) {
      if (error instanceof SafeTextFetchError) throw error;
      throw new SafeTextFetchError('Could not resolve the remote hostname.', 400);
    }

    if (!addresses.length || addresses.length > 16) {
      throw new SafeTextFetchError('The remote hostname returned an invalid address set.', 400);
    }
    if (
      addresses.some(
        (resolved) =>
          net.isIP(resolved.address) !== resolved.family ||
          isPrivateOrLocalIp(resolved.address)
      )
    ) {
      throw new SafeTextFetchError(
        'Local, loopback, and private network addresses cannot be fetched.',
        400
      );
    }

    const requestTimeoutMs = deadline - Date.now();
    if (requestTimeoutMs <= 0) {
      throw new SafeTextFetchError('Source fetch timed out.', 504);
    }
    const response = await withTimeout(
      requester(
        currentUrl,
        addresses[0],
        {
          Accept: policy.accept,
          'Accept-Encoding': 'identity',
          'User-Agent': policy.userAgent,
        },
        { ...policy, timeoutMs: requestTimeoutMs }
      ),
      requestTimeoutMs,
      'Source fetch timed out.'
    );

    if (REDIRECT_STATUSES.has(response.statusCode)) {
      const location = getHeader(response.headers, 'location');
      if (!location) {
        throw new SafeTextFetchError('The remote server returned an empty redirect.', 422);
      }
      if (redirectCount === maxRedirects) {
        throw new SafeTextFetchError('Too many redirects while fetching the source.', 422);
      }
      let redirectUrl: URL;
      try {
        redirectUrl = new URL(location, currentUrl);
      } catch {
        throw new SafeTextFetchError('The remote server returned an invalid redirect URL.', 422);
      }
      if (currentUrl.protocol === 'https:' && redirectUrl.protocol === 'http:') {
        throw new SafeTextFetchError('HTTPS redirects to HTTP are not allowed.', 400);
      }
      currentUrl = redirectUrl;
      continue;
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new SafeTextFetchError(
        'The remote server returned HTTP ' +
          response.statusCode +
          (response.statusMessage ? ' ' + response.statusMessage : '') +
          '.',
        422
      );
    }

    const contentType = getHeader(response.headers, 'content-type');
    assertMimeType(contentType, policy.allowedContentTypes);
    assertIdentityEncoding(response.headers);
    if (response.body.byteLength > policy.maxBytes) {
      throw new SafeTextFetchError('Remote response exceeded the configured size limit.', 413);
    }

    return {
      text: new TextDecoder('utf-8', { fatal: false }).decode(response.body),
      contentType,
      finalUrl: currentUrl.toString(),
      responseMs: Math.max(1, Date.now() - started),
    };
  }

  throw new SafeTextFetchError('Too many redirects while fetching the source.', 422);
}
