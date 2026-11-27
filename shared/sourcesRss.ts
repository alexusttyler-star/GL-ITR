import type {
  GlobalSourceRecord,
  PublicGlobalSource,
  RssReviewQueueItem,
} from './types';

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
      name: 'Project Gutenberg Public Domain',
      canonicalUrl: 'https://www.gutenberg.org',
      continentRegion: 'North America & Global',
      country: 'United States',
      language: 'en',
      writingSystem: 'Latin',
      category: 'Historical & Philosophy',
      feedOrApiUrl: 'https://www.gutenberg.org/cache/epub/feeds/today.rss',
      sourceType: 'rss',
      rightsHolder: 'Public Domain Works',
      licenseReference: 'PD-US-GLOBAL Public Domain Heritage',
      permissionStatus: 'authorized',
      permissionMode: 'licensed-translation',
      permittedOperations: ['metadata', 'rss-monitor', 'chapter-translation'],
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
      description: 'Verified public-domain classic literature archive eligible for full translation.',
      notes: 'Public-domain verified.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'src-aozora-bunko',
      name: 'Aozora Bunko Digital Library',
      canonicalUrl: 'https://www.aozora.gr.jp',
      continentRegion: 'East Asia',
      country: 'Japan',
      language: 'ja',
      writingSystem: 'Kanji / Kana',
      category: 'Historical & Philosophy',
      feedOrApiUrl: 'https://www.aozora.gr.jp/index_pages/whatsnew.rdf',
      sourceType: 'rss',
      rightsHolder: 'Aozora Bunko Public Domain Archive',
      licenseReference: 'JP-PD-1970+ Public Domain Registry',
      permissionStatus: 'authorized',
      permissionMode: 'licensed-translation',
      permittedOperations: ['metadata', 'rss-monitor', 'chapter-translation'],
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
      description: 'Japanese public-domain literary digital library and classic short works.',
      notes: 'Only select PD-verified works.',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'src-wikisource-zh',
      name: 'Chinese Wikisource Classical Texts',
      canonicalUrl: 'https://zh.wikisource.org',
      continentRegion: 'East Asia',
      country: 'Global Chinese Heritage',
      language: 'zh',
      writingSystem: 'Hanzi',
      category: 'Historical & Philosophy',
      feedOrApiUrl: 'https://zh.wikisource.org/w/api.php?action=feedrecentchanges&feedformat=atom',
      sourceType: 'atom',
      rightsHolder: 'Wikimedia Foundation / Public Domain',
      licenseReference: 'CC-BY-SA-4.0 / Ancient Public Domain',
      permissionStatus: 'authorized',
      permissionMode: 'authorized-updates',
      permittedOperations: ['metadata', 'rss-monitor'],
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
      description: 'Open collaborative repository of classical Chinese texts and historical annals.',
      notes: 'Authorized update metadata checks.',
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
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block: string, tagName: string): string {
  const match = block.match(new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  return match ? decodeXmlEntities(match[1]) : '';
}

export function parseRssOrAtomFeed(xmlText: string): ParsedFeedItem[] {
  const items: ParsedFeedItem[] = [];
  const rssMatches = xmlText.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) ?? [];
  for (const raw of rssMatches) {
    const title = extractXmlTag(raw, 'title');
    const link = extractXmlTag(raw, 'link');
    const guid = extractXmlTag(raw, 'guid') || link || title;
    const summary =
      extractXmlTag(raw, 'description') || extractXmlTag(raw, 'content:encoded') || '';
    const pubDate = extractXmlTag(raw, 'pubDate') || extractXmlTag(raw, 'dc:date');
    if (title || link) {
      items.push({
        guid,
        title: title || 'Untitled Update',
        link,
        summary: summary.slice(0, 360),
        publishedAt: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
      });
    }
  }

  if (items.length > 0) return items;

  const atomMatches = xmlText.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) ?? [];
  for (const raw of atomMatches) {
    const title = extractXmlTag(raw, 'title');
    const hrefMatch = raw.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
    const link = hrefMatch ? decodeXmlEntities(hrefMatch[1]) : extractXmlTag(raw, 'link');
    const guid = extractXmlTag(raw, 'id') || link || title;
    const summary = extractXmlTag(raw, 'summary') || extractXmlTag(raw, 'content') || '';
    const updated = extractXmlTag(raw, 'updated') || extractXmlTag(raw, 'published');
    if (title || link) {
      items.push({
        guid,
        title: title || 'Untitled Atom Entry',
        link,
        summary: summary.slice(0, 360),
        publishedAt: updated ? new Date(updated).toISOString() : new Date().toISOString(),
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
