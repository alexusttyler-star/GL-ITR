import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBookAuthorNames,
  getContinueReadingBook,
  getHomeShowcaseNovels,
  getLibraryBookStatusLabel,
  getMyLibraryPreview,
  getRecentlyReadBooks,
  getRecentlyReadBookStats,
  hasBookReadingHistory,
} from './homeDashboard';
import type { BookSummary, Bookmark, CommunityTag, WorkTagAssignment } from './types';

function makeBook(overrides: Partial<BookSummary> & { id: string }): BookSummary {
  return {
    id: overrides.id,
    title: overrides.title ?? `Book ${overrides.id}`,
    author: overrides.author ?? 'Author',
    authorOriginal: overrides.authorOriginal,
    sourceLanguage: overrides.sourceLanguage ?? 'zh',
    sourceType: overrides.sourceType ?? 'authorized-sample',
    category: overrides.category ?? 'Xianxia & Cultivation',
    region: overrides.region ?? 'East Asia',
    popularityScore: overrides.popularityScore ?? 500,
    publishedDate: overrides.publishedDate ?? '2026-11-01',
    isNewRelease: overrides.isNewRelease ?? false,
    averageRating: overrides.averageRating ?? null,
    ratingCount: overrides.ratingCount ?? 0,
    authorizationNote: 'Sample',
    synopsis: 'Synopsis',
    chapterCount: overrides.chapterCount ?? 3,
    totalWords: overrides.totalWords ?? 1200,
    chaptersMeta: [],
    progress: {
      chapterId: `${overrides.id}-ch-1`,
      chapterNumber: 1,
      paragraphIndex: 0,
      percentComplete: 0,
      lastReadAt: '2026-11-01T10:00:00.000Z',
      ...(overrides.progress ?? {}),
    },
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
  };
}

test('getContinueReadingBook returns null when no book has reading history', () => {
  const books = [makeBook({ id: 'a' }), makeBook({ id: 'b' })];
  assert.equal(hasBookReadingHistory(books[0]), false);
  assert.equal(getContinueReadingBook(books), null);
  assert.deepEqual(getRecentlyReadBooks(books), []);
});

test('getContinueReadingBook and getRecentlyReadBooks sort active history newest first', () => {
  const older = makeBook({
    id: 'older',
    progress: {
      chapterId: 'older-ch-1',
      chapterNumber: 1,
      paragraphIndex: 3,
      percentComplete: 25,
      lastReadAt: '2026-11-10T10:00:00.000Z',
    },
  });
  const newest = makeBook({
    id: 'newest',
    progress: {
      chapterId: 'newest-ch-2',
      chapterNumber: 2,
      paragraphIndex: 1,
      percentComplete: 55,
      lastReadAt: '2026-11-15T12:00:00.000Z',
    },
  });
  const unread = makeBook({ id: 'unread' });

  const continueBook = getContinueReadingBook([older, unread, newest]);
  assert.equal(continueBook?.id, 'newest');

  const recent = getRecentlyReadBooks([older, unread, newest], 4);
  assert.deepEqual(
    recent.map((b) => b.id),
    ['newest', 'older']
  );
});

test('getMyLibraryPreview prioritizes user imports and active books with accurate status labels', () => {
  const completed = makeBook({
    id: 'done',
    progress: {
      chapterId: 'done-ch-3',
      chapterNumber: 3,
      paragraphIndex: 0,
      percentComplete: 100,
      lastReadAt: '2026-11-12T10:00:00.000Z',
    },
  });
  const imported = makeBook({
    id: 'user-import',
    sourceType: 'user-paste',
    progress: {
      chapterId: 'user-import-ch-1',
      chapterNumber: 1,
      paragraphIndex: 0,
      percentComplete: 0,
      lastReadAt: '2026-11-05T10:00:00.000Z',
    },
  });
  const unread = makeBook({ id: 'unread' });

  assert.equal(getLibraryBookStatusLabel(completed), 'Completed');
  assert.equal(getLibraryBookStatusLabel(unread), 'Not Started');

  const preview = getMyLibraryPreview([unread, completed, imported], 3);
  assert.deepEqual(
    preview.map((p) => p.book.id),
    ['user-import', 'done', 'unread']
  );
});

test('getHomeShowcaseNovels and getRecentlyReadBookStats compute author names, bookmarks, ratings, and tags', () => {
  const popularOld = makeBook({ id: 'pop', popularityScore: 950, isNewRelease: false });
  const newHit = makeBook({
    id: 'book-rain-pavilion',
    author: 'Lin Mo (Original Authorized Sample)',
    popularityScore: 985,
    isNewRelease: true,
    averageRating: 4.8,
    ratingCount: 5,
    progress: {
      chapterId: 'book-rain-pavilion-ch-2',
      chapterNumber: 2,
      paragraphIndex: 1,
      percentComplete: 60,
      lastReadAt: '2026-11-16T10:00:00.000Z',
    },
  });
  const newMinor = makeBook({ id: 'new-minor', popularityScore: 760, isNewRelease: true });

  const showcase = getHomeShowcaseNovels([popularOld, newMinor, newHit], 3);
  assert.deepEqual(
    showcase.map((b) => b.id),
    ['book-rain-pavilion', 'new-minor', 'pop']
  );

  const author = getBookAuthorNames(newHit);
  assert.equal(author.translated, 'Lin Mo (Original Authorized Sample)');
  assert.equal(author.original, '林墨');

  const bookmarks: Bookmark[] = [
    {
      id: 'bm-1',
      bookId: 'book-rain-pavilion',
      chapterId: 'book-rain-pavilion-ch-1',
      chapterNumber: 1,
      chapterTitle: 'Chapter 1: Gate',
      paragraphIndex: 0,
      excerpt: 'Rain',
      note: '',
      title: 'Gate',
      createdAt: '2026-11-16T10:00:00.000Z',
    },
    {
      id: 'bm-2',
      bookId: 'book-rain-pavilion',
      chapterId: 'book-rain-pavilion-ch-2',
      chapterNumber: 2,
      chapterTitle: 'Chapter 2: Tea Lamp',
      paragraphIndex: 1,
      excerpt: 'Tea',
      note: '',
      title: 'Tea Lamp',
      createdAt: '2026-11-16T11:00:00.000Z',
    },
  ];
  const tags: CommunityTag[] = [
    {
      id: 'tag-cultivation',
      label: 'Cultivation',
      slug: 'cultivation',
      family: 'genre',
      description: 'Daoist cultivation progression',
      aliases: [],
      localizedNames: { en: 'Cultivation' },
      isAdultExplicit: false,
      isContentWarning: false,
      isSensitive: false,
      status: 'approved',
      usageCount: 1,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    },
  ];
  const assignments: WorkTagAssignment[] = [
    {
      id: 'wta-1',
      bookId: 'book-rain-pavilion',
      tagId: 'tag-cultivation',
      appliedByUid: 'u1',
      blueVotes: 14,
      redVotes: 0,
      userVotes: { u1: 'blue' },
      reportedCount: 0,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    },
  ];

  const stats = getRecentlyReadBookStats({
    book: newHit,
    bookmarks,
    communityTags: tags,
    workTagAssignments: assignments,
  });
  assert.equal(stats.progressPercent, 60);
  assert.equal(stats.chapterNumber, 2);
  assert.equal(stats.paragraphNumber, 2);
  assert.equal(stats.bookmarkCount, 2);
  assert.deepEqual(stats.bookmarkedChapters, [1, 2]);
  assert.equal(stats.averageRating, 4.8);
  assert.equal(stats.ratingCount, 5);
  assert.deepEqual(stats.categories, ['Xianxia & Cultivation', 'East Asia']);
  assert.deepEqual(stats.genreTags, ['Cultivation']);
});
