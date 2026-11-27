import { useMemo, useState } from 'react';
import { ArrowRight, Bookmark as BookmarkIcon, Check, Pencil, Search, Trash2, X } from 'lucide-react';
import type { BookSummary, Bookmark } from '../../shared/types';

interface BookmarksViewProps {
  bookmarks: Bookmark[];
  books: BookSummary[];
  loading: boolean;
  onJumpToBookmark: (bookmark: Bookmark) => void;
  onRenameBookmark: (bookmarkId: string, title: string) => Promise<void>;
  onDeleteBookmark: (bookmarkId: string) => Promise<void>;
}

export function BookmarksView({
  bookmarks,
  books,
  loading,
  onJumpToBookmark,
  onRenameBookmark,
  onDeleteBookmark,
}: BookmarksViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [bookFilter, setBookFilter] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const bookTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of books) map.set(b.id, b.title);
    return map;
  }, [books]);

  const filteredBookmarks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookmarks.filter((bm) => {
      if (bookFilter !== 'all' && bm.bookId !== bookFilter) return false;
      if (!q) return true;
      const bTitle = (bm.bookTitle || bookTitleById.get(bm.bookId) || '').toLowerCase();
      return (
        (bm.title || '').toLowerCase().includes(q) ||
        bm.chapterTitle.toLowerCase().includes(q) ||
        bm.excerpt.toLowerCase().includes(q) ||
        bTitle.includes(q)
      );
    });
  }, [bookmarks, bookFilter, searchQuery, bookTitleById]);

  const startRename = (bm: Bookmark) => {
    setEditingId(bm.id);
    setEditTitle(bm.title || '');
  };

  const submitRename = async (bookmarkId: string) => {
    setSavingId(bookmarkId);
    try {
      await onRenameBookmark(bookmarkId, editTitle.trim());
      setEditingId(null);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8 sm:px-6 space-y-6 overflow-x-hidden">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-6">
        <div>
          <h1 className="font-reading text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            Bookmarks
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Jump straight back to exact saved passages across your library. Positions adapt automatically if you change font size, reading width, or theme.
          </p>
        </div>
        <span className="font-code text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums">
          {bookmarks.length} {bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search bookmarks"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, chapter, or passage..."
            className="min-h-[44px] sm:min-h-0 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] py-2 pl-9 pr-3 text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
          />
        </div>

        <div className="w-full sm:w-auto">
          <label htmlFor="bookmarks-book-filter" className="sr-only">
            Filter bookmarks by book
          </label>
          <select
            id="bookmarks-book-filter"
            value={bookFilter}
            onChange={(e) => setBookFilter(e.target.value)}
            className="min-h-[44px] sm:min-h-0 w-full sm:w-auto rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
          >
            <option value="all">All Books</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && bookmarks.length === 0 ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-24 rounded-xl bg-[#E5DFD3]/50 dark:bg-[#1A1C20]" />
          <div className="h-24 rounded-xl bg-[#E5DFD3]/50 dark:bg-[#1A1C20]" />
        </div>
      ) : filteredBookmarks.length === 0 ? (
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-10 text-center">
          <BookmarkIcon
            className="mx-auto h-9 w-9 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
            aria-hidden="true"
          />
          <h2 className="mt-3 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            No Bookmarks Saved Yet
          </h2>
          <p className="mt-1.5 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            While reading any chapter, click the Bookmark control in the reader toolbar to save your exact position.
          </p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="bookmarks-list">
          {filteredBookmarks.map((bm) => {
            const bookTitle = bm.bookTitle || bookTitleById.get(bm.bookId) || bm.bookId;
            const isEditing = editingId === bm.id;
            const displayTitle =
              bm.title && bm.title.trim().length > 0
                ? bm.title
                : `Chapter ${bm.chapterNumber} · Passage § ${bm.paragraphIndex + 1}`;
            const createdLabel = new Date(bm.createdAt).toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            });

            return (
              <article
                key={bm.id}
                data-testid={`bookmark-card-${bm.id}`}
                className="flex flex-col gap-4 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    <span className="font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                      {bookTitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{bm.chapterTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-code tabular-nums">§ {bm.paragraphIndex + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{createdLabel}</span>
                  </div>

                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label htmlFor={`rename-bm-${bm.id}`} className="sr-only">
                        Bookmark title
                      </label>
                      <input
                        id={`rename-bm-${bm.id}`}
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void submitRename(bm.id);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        placeholder="Enter bookmark title..."
                        autoFocus
                        className="min-h-[44px] sm:min-h-0 w-full sm:flex-1 sm:min-w-[200px] rounded-lg border border-[#1E3A8A] dark:border-[#60A5FA] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-1.5 text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingId === bm.id}
                        onClick={() => void submitRename(bm.id)}
                        aria-label={`Save title for ${displayTitle}`}
                        className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-2.5 py-1.5 text-xs font-medium text-[#57534E] dark:text-[#A19E95] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <h2 className="font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      {displayTitle}
                    </h2>
                  )}

                  <p className="font-reading text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] line-clamp-2">
                    “{bm.excerpt}”
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => startRename(bm)}
                    aria-label={`Rename bookmark ${displayTitle}`}
                    className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Rename</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void onDeleteBookmark(bm.id)}
                    aria-label={`Delete bookmark ${displayTitle}`}
                    className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-2 text-xs font-medium text-[#57534E] dark:text-[#A19E95] hover:border-red-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onJumpToBookmark(bm)}
                    className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                  >
                    <span>Jump</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
