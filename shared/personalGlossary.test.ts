import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeGlossaryStats,
  exportGlossaryToJson,
  filterAndSortGlossaryEntries,
  normalizeGlossaryAliases,
  parseImportedGlossaryJson,
  resolveGlossaryEntriesForActor,
  validateGlossaryEntryInput,
} from './personalGlossary';
import type { GlossaryEntry } from './types';

function makeEntry(overrides: Partial<GlossaryEntry> = {}): GlossaryEntry {
  return {
    id: 'gloss-1',
    bookId: null,
    ownerUid: null,
    sourceTerm: '修真',
    preferredTranslation: 'Immortal Cultivation',
    category: 'terminology',
    notes: 'Core daoist practice',
    caseSensitive: false,
    isPublic: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('validateGlossaryEntryInput trims inputs, normalizes aliases, and rejects missing terms', () => {
  const invalid = validateGlossaryEntryInput({
    sourceTerm: '   ',
    preferredTranslation: 'Sect',
  });
  assert.equal(invalid.ok, false);

  const valid = validateGlossaryEntryInput({
    bookId: 'book-1',
    sourceTerm: '  青云宗 ',
    preferredTranslation: ' Azure Cloud Sect ',
    category: 'location',
    aliases: 'Qingyun Sect, 青云宗, azure sect, Qingyun Sect',
    notes: ' Main mountain sect ',
    caseSensitive: true,
    isPublic: false,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.bookId, 'book-1');
    assert.equal(valid.data.sourceTerm, '青云宗');
    assert.equal(valid.data.preferredTranslation, 'Azure Cloud Sect');
    assert.deepEqual(valid.data.aliases, ['Qingyun Sect', 'azure sect']);
    assert.equal(valid.data.caseSensitive, true);
    assert.equal(valid.data.isPublic, false);
  }

  assert.deepEqual(normalizeGlossaryAliases('A, b; A\n c'), ['A', 'b', 'c']);
});

test('resolveGlossaryEntriesForActor isolates private user entries, hides deleted starters per user, and prioritizes personal overrides', () => {
  const starter1 = makeEntry({ id: 'starter-1', sourceTerm: '金丹', preferredTranslation: 'Golden Core' });
  const starter2 = makeEntry({ id: 'starter-2', sourceTerm: '灵气', preferredTranslation: 'Spirit Qi' });
  const userAPersonal = makeEntry({
    id: 'personal-a',
    ownerUid: 'user-a',
    sourceTerm: '金丹',
    preferredTranslation: 'Aureate Core',
    isPublic: false,
    updatedAt: '2026-02-01T00:00:00.000Z',
  });
  const userBPrivate = makeEntry({
    id: 'personal-b',
    ownerUid: 'user-b',
    sourceTerm: '秘境',
    preferredTranslation: 'Secret Realm',
    isPublic: false,
  });

  const entries = [starter1, starter2, userAPersonal, userBPrivate];

  const resolvedForA = resolveGlossaryEntriesForActor({
    entries,
    actorUid: 'user-a',
    hiddenStarterIdsByUid: { 'user-a': ['starter-2'] },
  });
  assert.equal(resolvedForA.length, 1);
  assert.equal(resolvedForA[0].id, 'personal-a');
  assert.equal(resolvedForA[0].preferredTranslation, 'Aureate Core');

  const resolvedForB = resolveGlossaryEntriesForActor({
    entries,
    actorUid: 'user-b',
    hiddenStarterIdsByUid: { 'user-a': ['starter-2'] },
  });
  assert.deepEqual(
    resolvedForB.map((e) => e.id).sort(),
    ['personal-b', 'starter-1', 'starter-2']
  );
});

test('filterAndSortGlossaryEntries filters by visibility, scope, alias search, and sorts correctly', () => {
  const entries: GlossaryEntry[] = [
    makeEntry({
      id: '1',
      sourceTerm: 'Zeta',
      preferredTranslation: 'Last',
      category: 'title',
      bookId: 'book-1',
      isPublic: false,
      aliases: ['Archon'],
      updatedAt: '2026-03-01T00:00:00.000Z',
    }),
    makeEntry({
      id: '2',
      sourceTerm: 'Alpha',
      preferredTranslation: 'First',
      category: 'character',
      bookId: null,
      isPublic: true,
      updatedAt: '2026-02-01T00:00:00.000Z',
    }),
  ];

  const privateAliasSearch = filterAndSortGlossaryEntries(entries, {
    searchQuery: 'archon',
    visibilityFilter: 'private',
  });
  assert.equal(privateAliasSearch.length, 1);
  assert.equal(privateAliasSearch[0].id, '1');

  const byUpdated = filterAndSortGlossaryEntries(entries, { sortBy: 'updated' });
  assert.deepEqual(
    byUpdated.map((e) => e.id),
    ['1', '2']
  );

  const stats = computeGlossaryStats(entries);
  assert.equal(stats.total, 2);
  assert.equal(stats.globalCount, 1);
  assert.equal(stats.bookSpecificCount, 1);
  assert.equal(stats.privateCount, 1);
  assert.equal(stats.publicCount, 1);
});

test('exportGlossaryToJson and parseImportedGlossaryJson round-trip cleanly and report invalid payloads', () => {
  const sample = [
    makeEntry({
      id: '1',
      ownerUid: 'u1',
      sourceTerm: '剑气',
      preferredTranslation: 'Sword Qi',
      aliases: ['Sword Aura'],
      caseSensitive: true,
      isPublic: false,
    }),
  ];

  const json = exportGlossaryToJson(sample);
  const parsed = parseImportedGlossaryJson(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].sourceTerm, '剑气');
    assert.equal(parsed.items[0].preferredTranslation, 'Sword Qi');
    assert.deepEqual(parsed.items[0].aliases, ['Sword Aura']);
    assert.equal(parsed.items[0].caseSensitive, true);
    assert.equal(parsed.items[0].isPublic, false);
  }

  const bad = parseImportedGlossaryJson('{not valid json');
  assert.equal(bad.ok, false);
});
