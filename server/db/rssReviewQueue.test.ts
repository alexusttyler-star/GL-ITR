import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createDefaultGlobalSources } from '../../shared/sourcesRss';
import { JsonFileRepository } from './repository';

test('RSS monitor state clears legacy feed text and updates stale queue permissions', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'gl-itr-rss-'));
  const filePath = path.join(directory, 'db.json');
  const source = createDefaultGlobalSources('2026-11-27T00:00:00.000Z')[2];
  const queueItem = {
    id: 'rssq-legacy',
    sourceId: source.id,
    sourceName: source.name,
    permissionMode: 'authorized-updates',
    guid: 'legacy-guid',
    title: 'Legacy Work',
    link: 'https://catalog.example.org/work',
    summary: 'Legacy chapter-like text must be removed.',
    publishedAt: '2026-11-26T00:00:00.000Z',
    detectedAt: '2026-11-26T01:00:00.000Z',
    status: 'pending',
  };

  try {
    await writeFile(
      filePath,
      JSON.stringify({ globalSources: [source], rssReviewQueue: [queueItem] }),
      'utf8'
    );
    const repository = new JsonFileRepository(filePath);
    const state = await repository.listRssMonitorState();

    assert.equal(state.reviewQueue.length, 1);
    assert.equal(state.reviewQueue[0].summary, '');
    assert.equal(state.reviewQueue[0].permissionMode, 'catalog-only');

    const persisted = JSON.parse(await readFile(filePath, 'utf8'));
    assert.equal(persisted.rssReviewQueue[0].summary, '');
    assert.equal(persisted.rssReviewQueue[0].permissionMode, 'catalog-only');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
