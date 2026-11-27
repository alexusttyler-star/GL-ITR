import type {
  BookCategory,
  BookRegion,
  BookSummary,
  Bookmark,
  CommunityTag,
  WorkTagAssignment,
} from './types';

export interface LibraryBookPreview {
  book: BookSummary;
  statusLabel: string;
  hasProgress: boolean;
}

export interface BookAuthorNames {
  translated: string;
  original: string | null;
}

export interface RecentlyReadBookStats {
  book: BookSummary;
  author: BookAuthorNames;
  progressPercent: number;
  chapterNumber: number;
  paragraphNumber: number;
  bookmarkCount: number;
  bookmarkedChapters: number[];
  averageRating: number | null;
  ratingCount: number;
  categories: string[];
  genreTags: string[];
}

const SEEDED_ORIGINAL_AUTHORS: Record<string, string> = {
  'book-rain-pavilion': '林墨',
  'book-clocktower-ledger': '高橋 亮',
  'book-jade-sword-pavilion': '沈静',
  'book-seoul-teahouse': '강민재',
  'book-meditations-public': 'Μάρκος Αὐρήλιος',
  'book-glass-observatory': 'C. Valdés',
};

export function hasBookReadingHistory(book: BookSummary): boolean {
  return (
    book.progress.percentComplete > 0 ||
    book.progress.paragraphIndex > 0 ||
    book.progress.chapterNumber > 1
  );
}

export function getBookAuthorNames(
  book: Pick<BookSummary, 'id' | 'author' | 'authorOriginal'>
): BookAuthorNames {
  const translated = book.author?.trim() || 'Unknown Author';
  const rawOriginal =
    book.authorOriginal?.trim() || SEEDED_ORIGINAL_AUTHORS[book.id] || '';
  const original =
    rawOriginal && rawOriginal.toLowerCase() !== translated.toLowerCase()
      ? rawOriginal
      : null;
  return { translated, original };
}

export function getContinueReadingBook(books: BookSummary[]): BookSummary | null {
  const active = books.filter(hasBookReadingHistory);
  if (active.length === 0) return null;
  return [...active].sort((a, b) =>
    b.progress.lastReadAt.localeCompare(a.progress.lastReadAt)
  )[0];
}

export function getRecentlyReadBooks(books: BookSummary[], limit = 4): BookSummary[] {
  return [...books]
    .filter(hasBookReadingHistory)
    .sort((a, b) => b.progress.lastReadAt.localeCompare(a.progress.lastReadAt))
    .slice(0, limit);
}

/**
 * Selects New Releases and Popular novels for the top right-to-left Home showcase slideshow.
 */
export function getHomeShowcaseNovels(books: BookSummary[], limit = 8): BookSummary[] {
  const scored = [...books].sort((a, b) => {
    const aNew = a.isNewRelease ? 1 : 0;
    const bNew = b.isNewRelease ? 1 : 0;
    const aScore = a.popularityScore + aNew * 220;
    const bScore = b.popularityScore + bNew * 220;
    if (bScore !== aScore) return bScore - aScore;
    return b.publishedDate.localeCompare(a.publishedDate);
  });

  const seen = new Set<string>();
  const result: BookSummary[] = [];
  for (const book of scored) {
    if (seen.has(book.id)) continue;
    seen.add(book.id);
    result.push(book);
    if (result.length >= limit) break;
  }
  return result;
}

export function getRecentlyReadBookStats(params: {
  book: BookSummary;
  bookmarks: Bookmark[];
  communityTags?: CommunityTag[];
  workTagAssignments?: WorkTagAssignment[];
}): RecentlyReadBookStats {
  const { book, bookmarks, communityTags = [], workTagAssignments = [] } = params;
  const bookBookmarks = bookmarks.filter((bm) => bm.bookId === book.id);
  const bookmarkedChapters = Array.from(
    new Set(bookBookmarks.map((bm) => bm.chapterNumber))
  ).sort((a, b) => a - b);

  const tagById = new Map(communityTags.map((t) => [t.id, t]));
  const assignedLabels = workTagAssignments
    .filter((a) => a.bookId === book.id)
    .sort((a, b) => (b.blueVotes - b.redVotes) - (a.blueVotes - a.redVotes))
    .map((a) => tagById.get(a.tagId)?.label)
    .filter((label): label is string => Boolean(label));

  const fallbackGenres = [
    ...(book.universalGenreIds ?? []),
    ...(book.culturalSubgenreIds ?? []),
    ...(book.tropeIds ?? []),
  ]
    .map((id) =>
      id
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
    )
    .filter(Boolean);

  const genreTags = Array.from(
    new Set(assignedLabels.length > 0 ? assignedLabels : fallbackGenres)
  ).slice(0, 5);

  const categories = Array.from(
    new Set(
      [book.category, book.region].filter((v): v is BookCategory | BookRegion =>
        Boolean(v && v.trim())
      )
    )
  );

  return {
    book,
    author: getBookAuthorNames(book),
    progressPercent: book.progress.percentComplete,
    chapterNumber: book.progress.chapterNumber,
    paragraphNumber: book.progress.paragraphIndex + 1,
    bookmarkCount: bookBookmarks.length,
    bookmarkedChapters,
    averageRating: typeof book.averageRating === 'number' ? book.averageRating : null,
    ratingCount: book.ratingCount ?? 0,
    categories,
    genreTags,
  };
}

export function getLibraryBookStatusLabel(book: BookSummary): string {
  if (book.progress.percentComplete >= 100) {
    return 'Completed';
  }
  if (hasBookReadingHistory(book)) {
    return `In Progress · ${book.progress.percentComplete}%`;
  }
  return 'Not Started';
}

export function getMyLibraryPreview(books: BookSummary[], limit = 4): LibraryBookPreview[] {
  const ordered = [...books].sort((a, b) => {
    const aUser = a.sourceType !== 'authorized-sample' ? 1 : 0;
    const bUser = b.sourceType !== 'authorized-sample' ? 1 : 0;
    if (aUser !== bUser) return bUser - aUser;

    const aActive = hasBookReadingHistory(a) ? 1 : 0;
    const bActive = hasBookReadingHistory(b) ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;

    return b.progress.lastReadAt.localeCompare(a.progress.lastReadAt);
  });

  return ordered.slice(0, limit).map((book) => ({
    book,
    statusLabel: getLibraryBookStatusLabel(book),
    hasProgress: hasBookReadingHistory(book),
  }));
}
