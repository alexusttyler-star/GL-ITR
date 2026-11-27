import { parseRssOrAtomFeed } from '../../shared/sourcesRss';
import { validatePublicWebUrl } from '../../shared/webSourceExtractor';
import type { DataRepository } from '../db/repository';
import type { ResolvedAdminActor } from '../middleware/firebaseAuth';

export async function pollGlobalSourceFeed(
  repo: DataRepository,
  sourceId: string,
  actor?: ResolvedAdminActor
) {
  const sources = await repo.listGlobalSources();
  const source = sources.find((s) => s.id === sourceId);
  if (!source) {
    throw new Error('Global source not found.');
  }

  const targetUrl = source.feedOrApiUrl.trim() || source.canonicalUrl.trim();
  const check = validatePublicWebUrl(targetUrl);
  if (!check.valid || !check.normalizedUrl) {
    return repo.recordRssPollResult({
      sourceId: source.id,
      ok: false,
      responseMs: 0,
      errorMessage: check.error || 'Invalid source URL.',
      actor,
    });
  }

  // Catalog-Only or non-authorized sources only verify lightweight HEAD/GET metadata availability, never ingesting chapters
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(check.normalizedUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'GL-ITR-AuthorizedSourceMonitor/1.0 (+https://gl-itr.org/copyright)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8',
      },
    });
    const responseMs = Math.max(1, Date.now() - started);
    if (!response.ok) {
      return await repo.recordRssPollResult({
        sourceId: source.id,
        ok: false,
        responseMs,
        errorMessage: `HTTP ${response.status} ${response.statusText}`,
        actor,
      });
    }

    const bodyText = await response.text();
    const parsedItems =
      source.sourceType === 'catalog-web' || source.permissionMode === 'catalog-only'
        ? []
        : parseRssOrAtomFeed(bodyText).slice(0, 25);

    return await repo.recordRssPollResult({
      sourceId: source.id,
      ok: true,
      responseMs,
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
  } finally {
    clearTimeout(timeout);
  }
}

export async function runScheduledRssSweep(repo: DataRepository): Promise<void> {
  try {
    const settings = await repo.getPlatformSettings();
    if (!settings.featureFlags.rssAutoPollingEnabled) return;

    const sources = await repo.listGlobalSources();
    const nowMs = Date.now();
    for (const src of sources) {
      if (!src.isEnabled || !src.feedOrApiUrl.trim()) continue;
      if (src.permissionStatus !== 'authorized') continue;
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
