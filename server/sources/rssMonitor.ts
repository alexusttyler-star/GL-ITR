import { parseRssOrAtomFeed } from '../../shared/sourcesRss';
import type { GlobalSourceRecord } from '../../shared/types';
import {
  fetchSafeText,
  type SafeTextFetchPolicy,
  type SafeTextFetchResult,
} from './safeHttpFetch';
import type { DataRepository } from '../db/repository';
import type { ResolvedAdminActor } from '../middleware/firebaseAuth';

type SafeFeedFetcher = (
  rawUrl: string,
  policy: SafeTextFetchPolicy
) => Promise<SafeTextFetchResult>;

export function canPollGlobalSourceMetadata(
  source: Pick<
    GlobalSourceRecord,
    'isEnabled' | 'permissionStatus' | 'permissionMode' | 'permittedOperations' | 'sourceType'
  >
): { allowed: boolean; reason: string } {
  if (!source.isEnabled) return { allowed: false, reason: 'Source is disabled.' };
  if (source.permissionStatus !== 'authorized') {
    return {
      allowed: false,
      reason: 'Source permission status is "' + source.permissionStatus + '". RSS polling is blocked.',
    };
  }
  if (source.permissionMode === 'catalog-only') {
    return {
      allowed: false,
      reason: 'Catalog-only sources are not polled; use their official outbound links.',
    };
  }
  if (source.sourceType !== 'rss' && source.sourceType !== 'atom') {
    return { allowed: false, reason: 'Only RSS and Atom metadata feeds can be polled.' };
  }
  const operations = Array.isArray(source.permittedOperations) ? source.permittedOperations : [];
  if (!operations.includes('metadata') || !operations.includes('rss-monitor')) {
    return {
      allowed: false,
      reason: 'The source does not permit metadata-only RSS monitoring.',
    };
  }
  return { allowed: true, reason: 'Metadata-only RSS polling is authorized.' };
}

export async function pollGlobalSourceFeed(
  repo: DataRepository,
  sourceId: string,
  actor?: ResolvedAdminActor,
  safeFetch: SafeFeedFetcher = fetchSafeText
) {
  const sources = await repo.listGlobalSources();
  const source = sources.find((s) => s.id === sourceId);
  if (!source) {
    throw new Error('Global source not found.');
  }

  const permission = canPollGlobalSourceMetadata(source);
  if (!permission.allowed) {
    return repo.recordRssPollResult({
      sourceId: source.id,
      ok: false,
      responseMs: 0,
      errorMessage: permission.reason,
      actor,
    });
  }

  const feedUrl = source.feedOrApiUrl.trim();
  if (!feedUrl) {
    return repo.recordRssPollResult({
      sourceId: source.id,
      ok: false,
      responseMs: 0,
      errorMessage: 'An RSS or Atom feed URL is required; canonical catalog pages are not polled.',
      actor,
    });
  }

  const started = Date.now();
  try {
    const response = await safeFetch(feedUrl, {
      accept: 'application/rss+xml, application/atom+xml, application/rdf+xml, application/xml, text/xml',
      allowedContentTypes: [
        'application/rss+xml',
        'application/atom+xml',
        'application/rdf+xml',
        'application/xml',
        'text/xml',
      ],
      maxBytes: 1024 * 1024,
      maxRedirects: 3,
      timeoutMs: 9000,
      userAgent: 'GL-ITR-MetadataMonitor/1.0 (+https://gl-itr.org/copyright)',
    });
    const parsedItems = parseRssOrAtomFeed(response.text, response.finalUrl).slice(0, 25);

    return await repo.recordRssPollResult({
      sourceId: source.id,
      ok: true,
      responseMs: response.responseMs,
      parsedItems,
      actor,
    });
  } catch (err) {
    const responseMs = Math.max(1, Date.now() - started);
    return await repo.recordRssPollResult({
      sourceId: source.id,
      ok: false,
      responseMs,
      errorMessage: err instanceof Error ? err.message : 'Feed polling network error',
      actor,
    });
  }
}

export async function runScheduledRssSweep(repo: DataRepository): Promise<void> {
  try {
    const settings = await repo.getPlatformSettings();
    if (!settings.featureFlags.rssAutoPollingEnabled) return;

    const sources = await repo.listGlobalSources();
    const nowMs = Date.now();
    for (const src of sources) {
      if (!canPollGlobalSourceMetadata(src).allowed || !src.feedOrApiUrl.trim()) continue;
      const lastMs = src.lastCheckedAt ? Date.parse(src.lastCheckedAt) : 0;
      const dueMs = src.pollIntervalMinutes * 60 * 1000;
      if (!lastMs || nowMs - lastMs >= dueMs) {
        await pollGlobalSourceFeed(repo, src.id).catch(() => {});
      }
    }
  } catch {
    // Non-fatal background sweep
  }
}

let schedulerTimer: NodeJS.Timeout | null = null;

export function startRssMonitorScheduler(repo: DataRepository): void {
  if (schedulerTimer) return;
  // Check due feeds periodically (every 10 minutes) without blocking startup
  schedulerTimer = setInterval(() => {
    void runScheduledRssSweep(repo);
  }, 10 * 60 * 1000);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
}
