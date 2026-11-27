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
      return Number.isSafeInteger(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : full;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isSafeInteger(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : full;
    }
    return NAMED_ENTITIES[entity] ?? full;
  });
}

export function isPrivateOrLocalIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  if (!normalized) return true;

  const isPrivateIpv4 = (address: string): boolean | null => {
    const parts = address.split('.');
    if (parts.length !== 4 || !parts.every((part) => /^\d+$/.test(part))) return null;
    const octets = parts.map((part) => Number(part));
    if (octets.some((octet) => octet < 0 || octet > 255)) return true;

    const [a, b, c] = octets;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local / cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && c === 0) || // IETF protocol assignments
      (a === 192 && b === 0 && c === 2) || // documentation
      (a === 192 && b === 88 && c === 99) || // deprecated 6to4 relay
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) || // benchmarking
      (a === 198 && b === 51 && c === 100) || // documentation
      (a === 203 && b === 0 && c === 113) || // documentation
      a >= 224 // multicast and reserved
    );
  };

  const v4Result = isPrivateIpv4(normalized);
  if (v4Result !== null) return v4Result;
  if (!normalized.includes(':')) return /^[\d.]+$/.test(normalized);

  // Convert an IPv6 address to eight 16-bit groups. A malformed or scoped
  // address fails closed because its routing scope cannot be classified here.
  if (normalized.includes('%')) return true;
  let ipv6 = normalized;
  if (ipv6.includes('.')) {
    const lastColon = ipv6.lastIndexOf(':');
    const suffix = ipv6.slice(lastColon + 1);
    if (lastColon < 0 || isPrivateIpv4(suffix) === null) return true;
    const octets = suffix.split('.').map(Number);
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    ipv6 = ipv6.slice(0, lastColon + 1) + high + ':' + low;
  }

  const compressionIndex = ipv6.indexOf('::');
  if (compressionIndex !== ipv6.lastIndexOf('::')) return true;
  const compressed = compressionIndex >= 0;
  const leftText = compressed ? ipv6.slice(0, compressionIndex) : ipv6;
  const rightText = compressed ? ipv6.slice(compressionIndex + 2) : '';
  const left = leftText ? leftText.split(':') : [];
  const right = rightText ? rightText.split(':') : [];
  const zeroCount = 8 - left.length - right.length;
  if ((!compressed && zeroCount !== 0) || (compressed && zeroCount < 1)) return true;
  const groups = [...left, ...(compressed ? Array(zeroCount).fill('0') : []), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return true;

  const words = groups.map((group) => Number.parseInt(group, 16));
  if (
    words.every((word) => word === 0) ||
    (words.slice(0, 7).every((word) => word === 0) && words[7] === 1)
  ) {
    return true; // unspecified and loopback
  }

  const mappedIpv4 = words.slice(0, 5).every((word) => word === 0) && words[5] === 0xffff;
  if (mappedIpv4) {
    const address = [
      words[6] >> 8,
      words[6] & 0xff,
      words[7] >> 8,
      words[7] & 0xff,
    ].join('.');
    return isPrivateIpv4(address) ?? true;
  }

  // IPv4-compatible addresses are deprecated and should not be used for a
  // public web fetch. Reject them even when their embedded IPv4 is public.
  if (words.slice(0, 6).every((word) => word === 0)) return true;

  const first = words[0];
  const second = words[1];
  const isUniqueLocal = (first & 0xfe00) === 0xfc00; // fc00::/7
  const isLinkLocal = (first & 0xffc0) === 0xfe80; // fe80::/10
  const isMulticast = (first & 0xff00) === 0xff00; // ff00::/8
  const isGlobalUnicast = first >= 0x2000 && first <= 0x3fff;
  const isSpecialPurpose =
    (first === 0x2001 && second <= 0x01ff) || // IETF special-purpose / transition ranges
    (first === 0x2001 && second === 0x0db8) || // documentation
    first === 0x2002; // 6to4 embeds an IPv4 address

  return !isGlobalUnicast || isUniqueLocal || isLinkLocal || isMulticast || isSpecialPurpose;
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

  const expectedPort = parsed.protocol === 'https:' ? '443' : '80';
  if (parsed.port && parsed.port !== expectedPort) {
    return { valid: false, error: 'Only the standard HTTP and HTTPS ports are supported.' };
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
