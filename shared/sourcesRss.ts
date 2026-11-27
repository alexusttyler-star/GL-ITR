import type {
  GlobalSourceRecord,
  PublicGlobalSource,
  RssReviewQueueItem,
} from './types';
import { validatePublicWebUrl } from './webSourceExtractor';

export interface ParsedFeedItem {
  guid: string;
  title: string;
  link: string;
  summary: string;
  publishedAt: string;
}

/**
 * Hard copyright & legal boundary check:
 * Only explicitly authorized sources with `licensed-translation` mode and `authorized` permission status
 * may retrieve full chapters or feed content into the AI translation queue.
 */
export function canIngestFullChapters(
  source: Pick<GlobalSourceRecord, 'permissionMode' | 'permissionStatus' | 'licenseReference' | 'isEnabled'>
): { allowed: boolean; reason: string } {
  if (!source.isEnabled) {
    return { allowed: false, reason: 'Source is disabled.' };
  }
  if (source.permissionStatus !== 'authorized') {
    return {
      allowed: false,
      reason: `Source permission status is "${source.permissionStatus}". Full chapter ingestion blocked.`,
    };
  }
  if (source.permissionMode !== 'licensed-translation') {
    return {
      allowed: false,
      reason: `Source mode "${source.permissionMode}" restricts operations to metadata/links only.`,
    };
  }
  if (!source.licenseReference.trim()) {
    return {
      allowed: false,
      reason: 'Written license or authorization reference is required before licensed translation.',
    };
  }
  return { allowed: true, reason: 'Licensed translation authorized.' };
}

export function createDefaultGlobalSources(nowIso = '2026-11-15T10:00:00.000Z'): GlobalSourceRecord[] {
  return [
    {
      id: 'src-project-gutenberg',
      name: 'Project Gutenberg Catalog (Work Rights Vary)',
      canonicalUrl: 'https://www.gutenberg.org',
      continentRegion: 'North America & Global',
      country: 'United States',
      language: 'en',
      writingSystem: 'Latin',
      category: 'Historical & Philosophy',
      feedOrApiUrl: 'https://www.gutenberg.org/cache/epub/feeds/today.rss',
      sourceType: 'rss',
      rightsHolder: 'Varies by work',
      licenseReference: 'Work-level public-domain or license verification required',
      permissionStatus: 'pending-review',
      permissionMode: 'catalog-only',
      permittedOperations: ['metadata', 'outbound-link'],
      lastCheckedAt: nowIso,
      avgResponseMs: 240,
      successRatePct: 99,
      totalChecks: 24,
      successfulChecks: 24,
      retryCount: 0,
      updateFrequencyMinutes: 1440,
      pollIntervalMinutes: 360,
      isEnabled: true,
      healthStatus: 'healthy',
      description: 'Official literature catalog; review source and work-level terms before ingestion.',
      notes: 'Catalog and outbound links only until rights and source terms are documented.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'src-aozora-bunko',
      name: 'Aozora Bunko Literary Catalog (Work Rights Vary)',
      canonicalUrl: 'https://www.aozora.gr.jp',
      continentRegion: 'East Asia',
      country: 'Japan',
      language: 'ja',
      writingSystem: 'Kanji / Kana',
      category: 'Historical & Philosophy',
      feedOrApiUrl: 'https://www.aozora.gr.jp/index_pages/whatsnew.rdf',
      sourceType: 'rss',
      rightsHolder: 'Varies by work',
      licenseReference: 'Work-level public-domain or license verification required',
      permissionStatus: 'pending-review',
      permissionMode: 'catalog-only',
      permittedOperations: ['metadata', 'outbound-link'],
      lastCheckedAt: nowIso,
      avgResponseMs: 310,
      successRatePct: 98,
      totalChecks: 18,
      successfulChecks: 18,
      retryCount: 0,
      updateFrequencyMinutes: 1440,
      pollIntervalMinutes: 360,
      isEnabled: true,
      healthStatus: 'healthy',
      description: 'Official Japanese literature catalog; review source and work-level terms before ingestion.',
      notes: 'Catalog and outbound links only until rights and source terms are documented.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'src-wikisource-zh',
      name: 'Chinese Wikisource Catalog (Work Licenses Vary)',
      canonicalUrl: 'https://zh.wikisource.org',
      continentRegion: 'East Asia',
      country: 'Global Chinese Heritage',
      language: 'zh',
      writingSystem: 'Hanzi',
      category: 'Historical & Philosophy',
      feedOrApiUrl: 'https://zh.wikisource.org/w/api.php?action=feedrecentchanges&feedformat=atom',
      sourceType: 'atom',
      rightsHolder: 'Wikimedia contributors; varies by work',
      licenseReference: 'Work-level license and attribution verification required',
      permissionStatus: 'pending-review',
      permissionMode: 'catalog-only',
      permittedOperations: ['metadata', 'outbound-link'],
      lastCheckedAt: nowIso,
      avgResponseMs: 195,
      successRatePct: 100,
      totalChecks: 12,
      successfulChecks: 12,
      retryCount: 0,
      updateFrequencyMinutes: 720,
      pollIntervalMinutes: 240,
      isEnabled: true,
      healthStatus: 'healthy',
      description: 'Open catalog of classical texts; review each work license and attribution before ingestion.',
      notes: 'Catalog and outbound links only until source terms and work-level rights are documented.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'src-korean-literature-catalog',
      name: 'KLWAVE Modern Literature Index',
      canonicalUrl: 'https://library.ltikorea.or.kr',
      continentRegion: 'East Asia',
      country: 'South Korea',
      language: 'ko',
      writingSystem: 'Hangul',
      category: 'Slice of Life',
      feedOrApiUrl: '',
      sourceType: 'catalog-web',
      rightsHolder: 'LTI Korea / Original Publishers',
      licenseReference: 'Catalog Referral Only — External Link',
      permissionStatus: 'authorized',
      permissionMode: 'catalog-only',
      permittedOperations: ['metadata', 'outbound-link'],
      lastCheckedAt: nowIso,
      avgResponseMs: 420,
      successRatePct: 96,
      totalChecks: 5,
      successfulChecks: 5,
      retryCount: 0,
      updateFrequencyMinutes: 10080,
      pollIntervalMinutes: 1440,
      isEnabled: true,
      healthStatus: 'healthy',
      description: 'Official bibliographic directory of Korean fiction with outbound canonical links.',
      notes: 'Catalog Only mode: never fetch full copyrighted chapters.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

/**
 * Strips licensing internal references, admin notes, and raw API endpoints before serving
 * the sanitized Global Sources directory to the Reader popup or public directory.
 */
export function sanitizeSourceForPublicReader(source: GlobalSourceRecord): PublicGlobalSource {
  const canTranslate = canIngestFullChapters(source).allowed;
  return {
    id: source.id,
    name: source.name,
    canonicalUrl: source.canonicalUrl,
    continentRegion: source.continentRegion,
    country: source.country,
    language: source.language,
    writingSystem: source.writingSystem,
    category: source.category,
    permissionMode: source.permissionMode,
    permissionStatus: source.permissionStatus,
    healthStatus: source.healthStatus,
    avgResponseMs: source.avgResponseMs,
    successRatePct: source.successRatePct,
    lastCheckedAt: source.lastCheckedAt,
    description: source.description,
    supportsInAppTranslation: canTranslate,
  };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (full, entity: string) => {
      const codePoint = entity.toLowerCase().startsWith('x')
        ? Number.parseInt(entity.slice(1), 16)
        : Number.parseInt(entity, 10);
      return Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : full;
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block: string, tagName: string): string {
  const match = block.match(
    new RegExp('<' + tagName + '[^>]*>([\\s\\S]*?)</' + tagName + '>', 'i')
  );
  return match ? decodeXmlEntities(match[1]) : '';
}

function safeFeedItemLink(rawLink: string, baseUrl?: string): string {
  if (!rawLink.trim()) return '';
  try {
    const candidate = baseUrl ? new URL(rawLink.trim(), baseUrl).toString() : rawLink.trim();
    const check = validatePublicWebUrl(candidate);
    return check.valid && check.normalizedUrl ? check.normalizedUrl : '';
  } catch {
    return '';
  }
}

function safePublishedAt(rawDate: string): string {
  if (!rawDate.trim()) return '';
  const time = Date.parse(rawDate);
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}

function readAtomAlternateLink(rawEntry: string): string {
  const links = Array.from(rawEntry.matchAll(/<link\b([^>]*)\/?>/gi));
  const alternate =
    links.find((match) => {
      const rel = match[1].match(/\brel=["']([^"']+)["']/i)?.[1]?.toLowerCase();
      return !rel || rel === 'alternate';
    }) ?? links[0];
  return alternate?.[1].match(/\bhref=["']([^"']+)["']/i)?.[1] ?? '';
}

export function parseRssOrAtomFeed(xmlText: string, baseUrl?: string): ParsedFeedItem[] {
  const items: ParsedFeedItem[] = [];
  const rssMatches = xmlText.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) ?? [];
  for (const raw of rssMatches) {
    const title = extractXmlTag(raw, 'title').slice(0, 300);
    const link = safeFeedItemLink(extractXmlTag(raw, 'link'), baseUrl).slice(0, 2048);
    const guid = (extractXmlTag(raw, 'guid') || link || title).slice(0, 512);
    // Feed descriptions may contain excerpts or full chapters. Keep this queue
    // strictly bibliographic and leave the compatibility summary field empty.
    const pubDate = extractXmlTag(raw, 'pubDate') || extractXmlTag(raw, 'dc:date');
    if (title || link) {
      items.push({
        guid,
        title: title || 'Untitled Update',
        link,
        summary: '',
        publishedAt: safePublishedAt(pubDate),
      });
    }
  }

  if (items.length > 0) return items;

  const atomMatches = xmlText.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) ?? [];
  for (const raw of atomMatches) {
    const title = extractXmlTag(raw, 'title').slice(0, 300);
    const rawLink = readAtomAlternateLink(raw) || extractXmlTag(raw, 'link');
    const link = safeFeedItemLink(decodeXmlEntities(rawLink), baseUrl).slice(0, 2048);
    const guid = (extractXmlTag(raw, 'id') || link || title).slice(0, 512);
    // Atom summaries/content can reproduce protected text; retain bibliographic
    // fields only and leave the compatibility summary field empty.
    const updated = extractXmlTag(raw, 'updated') || extractXmlTag(raw, 'published');
    if (title || link) {
      items.push({
        guid,
        title: title || 'Untitled Atom Entry',
        link,
        summary: '',
        publishedAt: safePublishedAt(updated),
      });
    }
  }

  return items;
}

export function filterNewFeedItems(
  source: GlobalSourceRecord,
  parsed: ParsedFeedItem[],
  existingQueue: RssReviewQueueItem[],
  nowIso: string
): { newItems: RssReviewQueueItem[]; duplicateCount: number } {
  const seenKeys = new Set(
    existingQueue
      .filter((item) => item.sourceId === source.id)
      .flatMap((item) => [item.guid, item.link, `${source.id}:${item.title.toLowerCase()}`])
      .filter(Boolean)
  );

  const newItems: RssReviewQueueItem[] = [];
  let duplicateCount = 0;

  for (const item of parsed) {
    const dedupeKey = `${source.id}:${item.title.toLowerCase()}`;
    if (
      (item.guid && seenKeys.has(item.guid)) ||
      (item.link && seenKeys.has(item.link)) ||
      seenKeys.has(dedupeKey)
    ) {
      duplicateCount += 1;
      continue;
    }
    seenKeys.add(item.guid);
    if (item.link) seenKeys.add(item.link);
    seenKeys.add(dedupeKey);

    newItems.push({
      id: `rssq-${Math.random().toString(36).slice(2, 10)}`,
      sourceId: source.id,
      sourceName: source.name,
      permissionMode: source.permissionMode,
      guid: item.guid,
      title: item.title,
      link: item.link,
      summary: item.summary,
      publishedAt: item.publishedAt,
      detectedAt: nowIso,
      status: 'pending',
    });
  }

  return { newItems, duplicateCount };
}
