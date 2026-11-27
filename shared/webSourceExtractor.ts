import type { LanguageCode } from './types';

export interface ExtractedWebSource {
  title: string;
  author: string;
  sourceUrl: string;
  detectedLanguage: LanguageCode | null;
  rawText: string;
  paragraphCount: number;
}

const SUPPORTED_LANGUAGES: LanguageCode[] = ['en', 'zh', 'ja', 'ko', 'es', 'fr', 'de'];

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  copy: '©',
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : full;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : full;
    }
    return NAMED_ENTITIES[entity] ?? full;
  });
}

export function isPrivateOrLocalIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  const v4Mapped = normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;

  if (
    v4Mapped === '::1' ||
    v4Mapped === '::' ||
    v4Mapped.startsWith('fe80:') ||
    v4Mapped.startsWith('fc') ||
    v4Mapped.startsWith('fd')
  ) {
    return true;
  }

  const ipv4Parts = v4Mapped.split('.');
  if (ipv4Parts.length === 4 && ipv4Parts.every((p) => /^\d+$/.test(p))) {
    const octets = ipv4Parts.map((p) => Number(p));
    if (octets.some((o) => o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
  }

  return false;
}

export function validatePublicWebUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a website URL.' };
  }

  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  const withProtocol = hasScheme ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return { valid: false, error: 'Please enter a valid http:// or https:// URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTP and HTTPS website URLs are supported.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URLs containing embedded credentials are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    isPrivateOrLocalIp(host)
  ) {
    return {
      valid: false,
      error: 'Local, loopback, and private network addresses cannot be fetched.',
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    hostname: host,
  };
}

function stripTags(htmlFragment: string): string {
  const withoutTags = htmlFragment
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(withoutTags)
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]*${attrName}=["']${escaped}["'][^>]*content=["']([^"']+)["'][^>]*>`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${escaped}["'][^>]*>`,
    'i'
  );
  const match = html.match(patternA) ?? html.match(patternB);
  return match?.[1] ? decodeHtmlEntities(match[1]).trim() : null;
}

export function normalizeLanguageTag(langTag: string | null | undefined): LanguageCode | null {
  if (!langTag) return null;
  const primary = langTag.trim().toLowerCase().split(/[-_]/)[0] as LanguageCode;
  return SUPPORTED_LANGUAGES.includes(primary) ? primary : null;
}

export function extractReadableWebSource(params: {
  htmlOrText: string;
  sourceUrl: string;
  contentType?: string;
}): ExtractedWebSource {
  const { htmlOrText, sourceUrl, contentType = 'text/html' } = params;
  const urlObj = new URL(sourceUrl);
  const fallbackTitle = urlObj.hostname.replace(/^www\./, '');

  // Handle plain text / markdown web sources directly
  if (contentType.toLowerCase().includes('text/plain') || !/<[a-z][\s\S]*>/i.test(htmlOrText)) {
    const cleanText = decodeHtmlEntities(htmlOrText).replace(/\r\n/g, '\n').trim();
    const lines = cleanText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    return {
      title: fallbackTitle,
      author: fallbackTitle,
      sourceUrl,
      detectedLanguage: null,
      rawText: lines.join('\n\n'),
      paragraphCount: lines.length,
    };
  }

  const htmlLangMatch = htmlOrText.match(/<html[^>]*\slang=["']([^"']+)["']/i);
  const ogLocale = extractMetaContent(htmlOrText, 'property', 'og:locale');
  const detectedLanguage = normalizeLanguageTag(htmlLangMatch?.[1] ?? ogLocale);

  const ogTitle = extractMetaContent(htmlOrText, 'property', 'og:title');
  const titleTagMatch = htmlOrText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1Match = htmlOrText.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title =
    (ogTitle && ogTitle.length > 1 ? ogTitle : null) ||
    (h1Match?.[1] ? stripTags(h1Match[1]) : null) ||
    (titleTagMatch?.[1] ? stripTags(titleTagMatch[1]) : null) ||
    fallbackTitle;

  const author =
    extractMetaContent(htmlOrText, 'name', 'author') ||
    extractMetaContent(htmlOrText, 'property', 'article:author') ||
    fallbackTitle;

  // Prefer <article> or <main> if substantial, else clean <body>
  const articleMatch = htmlOrText.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = htmlOrText.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const bodyMatch = htmlOrText.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);

  const primaryRegion =
    (articleMatch?.[1] && stripTags(articleMatch[1]).length > 160 ? articleMatch[1] : null) ||
    (mainMatch?.[1] && stripTags(mainMatch[1]).length > 160 ? mainMatch[1] : null) ||
    bodyMatch?.[1] ||
    htmlOrText;

  // Remove non-reading chrome
  const cleanedHtml = primaryRegion
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<form\b[^>]*>[\s\S]*?<\/form>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const blockMatches = Array.from(
    cleanedHtml.matchAll(/<(h1|h2|h3|h4|p|blockquote|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)
  );

  const paragraphs: string[] = [];
  const seen = new Set<string>();

  for (const match of blockMatches) {
    const tag = match[1].toLowerCase();
    const text = stripTags(match[2]).replace(/\n+/g, ' ').trim();
    if (!text) continue;
    // Filter tiny boilerplate fragments unless heading
    if (!tag.startsWith('h') && text.length < 18) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    paragraphs.push(text);
  }

  // Fallback if page doesn't use standard <p> blocks (e.g., <div> prose)
  if (paragraphs.length === 0) {
    const withLineBreaks = cleanedHtml
      .replace(/<\/(div|section|article|p|h[1-6]|li|blockquote|br)>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n');
    const plain = decodeHtmlEntities(withLineBreaks.replace(/<[^>]+>/g, ' '));
    for (const chunk of plain.split(/\n{2,}/)) {
      const cleanedChunk = chunk.replace(/[ \t]+/g, ' ').trim();
      if (cleanedChunk.length >= 20 && !seen.has(cleanedChunk)) {
        seen.add(cleanedChunk);
        paragraphs.push(cleanedChunk);
      }
    }
  }

  return {
    title: title.slice(0, 180),
    author: author.slice(0, 120),
    sourceUrl,
    detectedLanguage,
    rawText: paragraphs.join('\n\n'),
    paragraphCount: paragraphs.length,
  };
}
