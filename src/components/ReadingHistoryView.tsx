import { ArrowRight, BookOpen, Clock } from 'lucide-react';
import { getRecentlyReadBooks } from '../../shared/homeDashboard';
import { LANGUAGE_LABELS, type BookSummary } from '../../shared/types';
import { CoverArtFrame } from './CoverArtFrame';

interface ReadingHistoryViewProps {
  books: BookSummary[];
  loading: boolean;
  onResumeBook: (book: BookSummary) => void;
  onBrowseDiscover: () => void;
}

export function ReadingHistoryView({
  books,
  loading,
  onResumeBook,
  onBrowseDiscover,
}: ReadingHistoryViewProps) {
  const historyBooks = getRecentlyReadBooks(books, books.length);

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8 sm:px-6 space-y-6 overflow-x-hidden" data-testid="reading-history-view">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-6">
        <div>
          <h1 className="font-reading text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            Reading History
          </h1>
          <p className="mt-1.5 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Resume any previously opened book at your exact chapter and paragraph position.
          </p>
        </div>
        <span className="font-code text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums">
          {historyBooks.length} {historyBooks.length === 1 ? 'book' : 'books'} in history
        </span>
      </div>

      {loading && books.length === 0 ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-24 rounded-xl bg-[#E5DFD3]/50 dark:bg-[#1A1C20]" />
          <div className="h-24 rounded-xl bg-[#E5DFD3]/50 dark:bg-[#1A1C20]" />
        </div>
      ) : historyBooks.length === 0 ? (
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-10 text-center">
          <Clock
            className="mx-auto h-9 w-9 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
            aria-hidden="true"
          />
          <h2 className="mt-3 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            No Reading History Yet
          </h2>
          <p className="mt-1.5 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Open any work from Discover or My Library to track your reading progress across sessions.
          </p>
          <button
            type="button"
            onClick={onBrowseDiscover}
            className="mt-5 min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Explore Discover Catalog</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3" data-testid="reading-history-list">
          {historyBooks.map((book) => {
            const lastReadLabel = new Date(book.progress.lastReadAt).toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            });
            return (
              <article
                key={book.id}
                data-testid={`history-item-${book.id}`}
                className="flex flex-col gap-4 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3.5 sm:gap-4 min-w-0 flex-1">
                  <CoverArtFrame
                    src={book.coverArtUrl}
                    title={book.title}
                    author={book.author}
                    size="sm"
                    className="w-14"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      <span>{LANGUAGE_LABELS[book.sourceLanguage]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-code tabular-nums">
                        Chapter {book.progress.chapterNumber} of {book.chapterCount}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-code tabular-nums">
                        § {book.progress.paragraphIndex + 1}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Last read {lastReadLabel}</span>
                    </div>

                    <h2 className="mt-1 font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                      {book.title}
                    </h2>
                    <p className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
                      {book.author}
                    </p>

                    <div className="mt-2.5 flex items-center gap-3 max-w-sm">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#F3EFE8] sepia:bg-[#EAE0CA] dark:bg-[#22252B]">
                        <div
                          className="h-full bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#60A5FA]"
                          style={{ width: `${book.progress.percentComplete}%` }}
                        />
                      </div>
                      <span className="font-code text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums shrink-0">
                        {book.progress.percentComplete}%
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onResumeBook(book)}
                  className="min-h-[44px] sm:min-h-0 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Resume Reading</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
