import {
  extractReadableWebSource,
  type ExtractedWebSource,
} from '../../shared/webSourceExtractor';
import {
  fetchSafeText,
  SafeTextFetchError,
  type SafeTextFetchResult,
} from './safeHttpFetch';

export class WebFetchHttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function fetchAndExtractWebSource(rawUrl: string): Promise<ExtractedWebSource> {
  let response: SafeTextFetchResult;
  try {
    response = await fetchSafeText(rawUrl, {
      accept: 'text/html, text/plain, application/xhtml+xml, application/xml, text/xml',
      allowedContentTypes: [
        'text/html',
        'text/plain',
        'application/xhtml+xml',
        'application/xml',
        'text/xml',
      ],
      maxBytes: 2 * 1024 * 1024,
      maxRedirects: 3,
      timeoutMs: 12000,
      userAgent: 'GL-ITR-Reader/1.0 (+authorized-reading-importer)',
    });
  } catch (error) {
    if (error instanceof SafeTextFetchError) {
      throw new WebFetchHttpError(error.statusCode, error.message);
    }
    throw new WebFetchHttpError(
      502,
      error instanceof Error ? error.message : 'Failed to fetch website source.'
    );
  }

  const extracted = extractReadableWebSource({
    htmlOrText: response.text,
    sourceUrl: response.finalUrl,
    contentType: response.contentType,
  });

  if (!extracted.rawText.trim() || extracted.paragraphCount === 0) {
    throw new WebFetchHttpError(
      422,
      'No readable article or chapter paragraphs could be extracted from that URL (the site may require client-side JavaScript or authentication).'
    );
  }

  return extracted;
}
