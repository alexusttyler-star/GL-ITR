import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAndSortCatalog } from './recommendations';
import type { BookSummary, CommunityTag, WorkTagAssignment } from './types';

function makeBook(overrides: Partial<BookSummary> & { id: string }): BookSummary {
  return {
    id: overrides.id,
    title: overrides.title ?? `Novel ${overrides.id}`,
    author: overrides.author ?? 'Author',
    authorOriginal: overrides.authorOriginal,
    sourceLanguage: overrides.sourceLanguage ?? 'zh',
    sourceType: 'authorized-sample',
    category: overrides.category ?? 'Xianxia & Cultivation',
    region: overrides.region ?? 'East Asia',
    popularityScore: overrides.popularityScore ?? 500,
    publishedDate: overrides.publishedDate ?? '2026-11-01',
    isNewRelease: overrides.isNewRelease ?? false,
    averageRating: overrides.averageRating ?? null,
    ratingCount: overrides.ratingCount ?? 0,
    authorizationNote: 'Sample',
    synopsis: overrides.synopsis ?? 'Default synopsis text',
    chapterCount: overrides.chapterCount ?? 10,
    totalWords: 4000,
    chaptersMeta: [],
    universalGenreIds: overrides.universalGenreIds ?? [],
    progress: {
      chapterId: `${overrides.id}-ch-1`,
      chapterNumber: 1,
      paragraphIndex: 0,
      percentComplete: 0,
      lastReadAt: '2026-11-01T10:00:00.000Z',
    },
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
  };
}

const TAGS: CommunityTag[] = [
  {
    id: 'tag-a',
    slug: 'slow-burn',
    label: 'Slow Burn',
    family: 'theme',
    description: '',
    aliases: [],
    localizedNames: { en: 'Slow Burn' },
    isAdultExplicit: false,
    isContentWarning: false,
    isSensitive: false,
    status: 'approved',
    usageCount: 2,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'tag-b',
    slug: 'alchemy',
    label: 'Alchemy',
    family: 'theme',
    description: '',
    aliases: [],
    localizedNames: { en: 'Alchemy' },
    isAdultExplicit: false,
    isContentWarning: false,
    isSensitive: false,
    status: 'approved',
    usageCount: 1,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'tag-c',
    slug: 'tragedy',
    label: 'Tragedy',
    family: 'content-warning',
    description: '',
    aliases: [],
    localizedNames: { en: 'Tragedy' },
    isAdultExplicit: false,
    isContentWarning: true,
    isSensitive: true,
    status: 'approved',
    usageCount: 1,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
];

const ASSIGNMENTS: WorkTagAssignment[] = [
  {
    id: 'wta-1',
    bookId: 'b1',
    tagId: 'tag-a',
    appliedByUid: 'u1',
    blueVotes: 5,
    redVotes: 0,
    userVotes: {},
    reportedCount: 0,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wta-2',
    bookId: 'b1',
    tagId: 'tag-b',
    appliedByUid: 'u1',
    blueVotes: 4,
    redVotes: 0,
    userVotes: {},
    reportedCount: 0,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wta-3',
    bookId: 'b2',
    tagId: 'tag-a',
    appliedByUid: 'u1',
    blueVotes: 3,
    redVotes: 0,
    userVotes: {},
    reportedCount: 0,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'wta-4',
    bookId: 'b2',
    tagId: 'tag-c',
    appliedByUid: 'u1',
    blueVotes: 2,
    redVotes: 0,
    userVotes: {},
    reportedCount: 0,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
];

test('filterAndSortCatalog supports AND/OR tag logic and excluded tags', () => {
  const b1 = makeBook({ id: 'b1', title: 'Jade Furnace', chapterCount: 50, averageRating: 4.9, ratingCount: 12 });
  const b2 = makeBook({ id: 'b2', title: 'Broken Lantern', chapterCount: 12, averageRating: 3.8, ratingCount: 4 });
  const b3 = makeBook({ id: 'b3', title: 'Star Chart', chapterCount: 120, averageRating: 4.5, ratingCount: 2 });

  const andRes = filterAndSortCatalog([b1, b2, b3], {
    tab: 'popular',
    category: 'all',
    region: 'all',
    selectedTagIds: ['tag-a', 'tag-b'],
    tagLogic: 'and',
    tags: TAGS,
    workTagAssignments: ASSIGNMENTS,
  });
  assert.deepEqual(andRes.map((b) => b.id), ['b1']);

  const orRes = filterAndSortCatalog([b1, b2, b3], {
    tab: 'popular',
    category: 'all',
    region: 'all',
    selectedTagIds: ['tag-a', 'tag-b'],
    tagLogic: 'or',
    excludedTagIds: ['tag-c'],
    tags: TAGS,
    workTagAssignments: ASSIGNMENTS,
  });
  assert.deepEqual(orRes.map((b) => b.id), ['b1']);
});

test('filterAndSortCatalog supports descriptionOnly search, rating/chapter minimums, and sort direction', () => {
  const b1 = makeBook({
    id: 'b1',
    title: 'Clockwork Sky',
    synopsis: 'A quiet alchemist searches for bronze gears.',
    chapterCount: 40,
    averageRating: 4.2,
    ratingCount: 6,
  });
  const b2 = makeBook({
    id: 'b2',
    title: 'Bronze Lantern',
    synopsis: 'A river ferryman rows through autumn mist.',
    chapterCount: 140,
    averageRating: 4.9,
    ratingCount: 20,
  });

  const descOnly = filterAndSortCatalog([b1, b2], {
    tab: 'popular',
    category: 'all',
    region: 'all',
    searchQuery: 'bronze',
    descriptionOnly: true,
  });
  assert.deepEqual(descOnly.map((b) => b.id), ['b1']);

  const byRatingAsc = filterAndSortCatalog([b1, b2], {
    tab: 'rating',
    sortDir: 'asc',
    category: 'all',
    region: 'all',
    minRating: 4.0,
    minReviews: 5,
  });
  assert.deepEqual(byRatingAsc.map((b) => b.id), ['b1', 'b2']);

  const byChaptersDesc = filterAndSortCatalog([b1, b2], {
    tab: 'chapters',
    sortDir: 'desc',
    category: 'all',
    region: 'all',
    minChapters: 100,
  });
  assert.deepEqual(byChaptersDesc.map((b) => b.id), ['b2']);
});
