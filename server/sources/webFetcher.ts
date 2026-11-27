import dns from 'node:dns/promises';
import {
  extractReadableWebSource,
  isPrivateOrLocalIp,
  validatePublicWebUrl,
  type ExtractedWebSource,
} from '../../shared/webSourceExtractor';

export class WebFetchHttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function assertHostResolvesPublicly(hostname: string): Promise<void> {
  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve website hostname.');
  }
  for (const rec of records) {
    if (isPrivateOrLocalIp(rec.address)) {
      throw new Error('Local, loopback, and private network addresses cannot be fetched.');
    }
  }
}

export async function fetchAndExtractWebSource(rawUrl: string): Promise<ExtractedWebSource> {
  let currentUrl = rawUrl;
  let finalResponse: globalThis.Response | null = null;

  for (let redirectCount = 0; redirectCount < 4; redirectCount += 1) {
    const check = validatePublicWebUrl(currentUrl);
    if (!check.valid || !check.normalizedUrl || !check.hostname) {
      throw new WebFetchHttpError(400, check.error || 'Invalid website URL.');
    }

    try {
      await assertHostResolvesPublicly(check.hostname);
    } catch (err) {
      throw new WebFetchHttpError(
        400,
        err instanceof Error ? err.message : 'Host validation failed.'
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const resp = await fetch(check.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'GL-ITR-Reader/1.0 (+authorized-reading-importer)',
          Accept: 'text/html,text/plain,application/xhtml+xml;q=0.9,*/*;q=0.8',
        },
      });

      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) {
          throw new WebFetchHttpError(422, 'Website returned an empty redirect.');
        }
        currentUrl = new URL(location, check.normalizedUrl).toString();
        continue;
      }

      finalResponse = resp;
      currentUrl = check.normalizedUrl;
      break;
    } catch (err) {
      if (err instanceof WebFetchHttpError) throw err;
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Fetching website timed out after 12 seconds.'
          : err instanceof Error
          ? err.message
          : 'Failed to fetch website source.';
      throw new WebFetchHttpError(502, message);
    } finally {
      clearTimeout(timeout);
    }
  }

  if (!finalResponse) {
    throw new WebFetchHttpError(422, 'Too many redirects while fetching website.');
  }

  if (!finalResponse.ok) {
    throw new WebFetchHttpError(
      422,
      `Website responded with HTTP ${finalResponse.status} (${finalResponse.statusText || 'Error'}).`
    );
  }

  const contentType = finalResponse.headers.get('content-type') || 'text/html';
  if (
    !contentType.toLowerCase().includes('text/') &&
    !contentType.toLowerCase().includes('xhtml') &&
    !contentType.toLowerCase().includes('xml')
  ) {
    throw new WebFetchHttpError(
      422,
      `Unsupported content type (${contentType}). Please provide an HTML article or plain text page.`
    );
  }

  const rawBytes = await finalResponse.arrayBuffer();
  const maxBytes = 2 * 1024 * 1024;
  if (rawBytes.byteLength > maxBytes) {
    throw new WebFetchHttpError(413, 'Website page exceeds the 2 MB reading import limit.');
  }

  const htmlOrText = new TextDecoder('utf-8', { fatal: false }).decode(rawBytes);
  const extracted = extractReadableWebSource({
    htmlOrText,
    sourceUrl: currentUrl,
    contentType,
  });

  if (!extracted.rawText.trim() || extracted.paragraphCount === 0) {
    throw new WebFetchHttpError(
      422,
      'No readable article or chapter paragraphs could be extracted from that URL (the site may require client-side JavaScript or authentication).'
    );
  }

  return extracted;
}
