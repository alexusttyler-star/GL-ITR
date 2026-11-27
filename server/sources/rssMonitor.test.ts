import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultGlobalSources } from '../../shared/sourcesRss';
import type { GlobalSourceRecord } from '../../shared/types';
import type { DataRepository } from '../db/repository';
import {
  canPollGlobalSourceMetadata,
  pollGlobalSourceFeed,
} from './rssMonitor';
import type { SafeTextFetchPolicy, SafeTextFetchResult } from './safeHttpFetch';

const NOW = '2026-11-27T00:00:00.000Z';

function fakeRepository(sources: GlobalSourceRecord[]) {
  const recorded: Array<Record<string, unknown>> = [];
  const repo = {
    listGlobalSources: async () => sources,
    recordRssPollResult: async (params: Record<string, unknown>) => {
      recorded.push(params);
      return { log: params, newItemsCount: 0 };
    },
  } as unknown as DataRepository;
  return { repo, recorded };
}

test('RSS metadata polling requires an enabled, authorized RSS or Atom source with explicit permissions', () => {
  const defaults = createDefaultGlobalSources(NOW);
  assert.equal(canPollGlobalSourceMetadata(defaults[0]).allowed, false);
  assert.equal(canPollGlobalSourceMetadata(defaults[3]).allowed, false);
  assert.ok(
    defaults.slice(0, 3).every(
      (source) =>
        source.permissionStatus === 'pending-review' &&
        source.permissionMode === 'catalog-only' &&
        source.permittedOperations.includes('outbound-link') &&
        !source.permittedOperations.includes('rss-monitor') &&
        !source.permittedOperations.includes('chapter-translation')
    )
  );
  assert.equal(
    canPollGlobalSourceMetadata({ ...defaults[0], isEnabled: false }).allowed,
    false
  );
  assert.equal(
    canPollGlobalSourceMetadata({ ...defaults[0], permissionStatus: 'pending-review' }).allowed,
    false
  );
  assert.equal(
    canPollGlobalSourceMetadata({
      ...defaults[0],
      permittedOperations: ['metadata'],
    }).allowed,
    false
  );
  assert.equal(
    canPollGlobalSourceMetadata({ ...defaults[0], sourceType: 'api' }).allowed,
    false
  );
});

test('manual polling records a permission block without making a network request', async () => {
  const catalogOnly = createDefaultGlobalSources(NOW)[3];
  const { repo, recorded } = fakeRepository([catalogOnly]);
  let fetchCount = 0;
  const fetcher = async (): Promise<SafeTextFetchResult> => {
    fetchCount += 1;
    throw new Error('Should not fetch a catalog-only source.');
  };

  await pollGlobalSourceFeed(repo, catalogOnly.id, undefined, fetcher);
  assert.equal(fetchCount, 0);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].ok, false);
  assert.match(String(recorded[0].errorMessage), /Catalog-only/);
});

test('authorized RSS polling records only bounded metadata from the feed', async () => {
  const source = {
    ...createDefaultGlobalSources(NOW)[0],
    feedOrApiUrl: 'https://feed.example.org/releases.xml',
    permissionStatus: 'authorized' as const,
    permissionMode: 'authorized-updates' as const,
    permittedOperations: ['metadata', 'rss-monitor'],
  };
  const { repo, recorded } = fakeRepository([source]);
  let policy: SafeTextFetchPolicy | undefined;
  const fetcher = async (
    _rawUrl: string,
    fetchPolicy: SafeTextFetchPolicy
  ): Promise<SafeTextFetchResult> => {
    policy = fetchPolicy;
    return {
      text:
        '<rss><channel><item><title>Volume Three</title>' +
        '<link>https://publisher.example.org/volume-three</link>' +
        '<description>Short catalog summary with excerpt-like text.</description>' +
        '<content:encoded>CHAPTER_SECRET complete chapter</content:encoded>' +
        '</item></channel></rss>',
      contentType: 'application/rss+xml',
      finalUrl: 'https://feed.example.org/releases.xml',
      responseMs: 12,
    };
  };

  await pollGlobalSourceFeed(repo, source.id, undefined, fetcher);
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0].ok, true);
  assert.equal(recorded[0].responseMs, 12);
  assert.deepEqual(recorded[0].parsedItems, [
    {
      guid: 'https://publisher.example.org/volume-three',
      title: 'Volume Three',
      link: 'https://publisher.example.org/volume-three',
      summary: '',
      publishedAt: '',
    },
  ]);
  assert.equal(policy?.maxBytes, 1024 * 1024);
  assert.equal(policy?.maxRedirects, 3);
});
