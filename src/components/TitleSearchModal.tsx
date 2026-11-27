import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { LANGUAGE_LABELS, type BookSummary } from '../../shared/types';

interface TitleSearchModalProps {
  isOpen: boolean;
  books: BookSummary[];
  onClose: () => void;
  onSelectBook: (book: BookSummary) => void;
}

export function TitleSearchModal({
  isOpen,
  books,
  onClose,
  onSelectBook,
}: TitleSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...books].sort((a, b) => b.popularityScore - a.popularityScore);
    }
    return books.filter((b) =>
      `${b.title} ${b.author} ${b.category} ${b.region} ${b.synopsis}`
        .toLowerCase()
        .includes(q)
    );
  }, [books, query]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search titles"
      data-testid="title-search-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-3 sm:px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pt-24 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-2.5 sm:py-3">
          <Search
            className="h-4 w-4 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] shrink-0"
            aria-hidden="true"
          />
          <label htmlFor="global-title-search-input" className="sr-only">
            Find titles by name, author, or category
          </label>
          <input
            ref={inputRef}
            id="global-title-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find titles by name, author, category, or region..."
            className="min-w-0 min-h-[38px] flex-1 bg-transparent text-sm text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] placeholder-[#57534E]/70 sepia:placeholder-[#786552]/70 dark:placeholder-[#A19E95]/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-lg p-1.5 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#F3EFE8] sepia:hover:bg-[#EADFC6] dark:hover:bg-[#22252B] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[70vh] sm:max-h-96 overflow-y-auto divide-y divide-[#E5DFD3] sepia:divide-[#DFD2B7] dark:divide-[#2D3139]">
          {matches.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              No matching titles found for &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            matches.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => {
                  onSelectBook(book);
                  onClose();
                }}
                className="flex min-h-[52px] w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#FAF8F5] sepia:hover:bg-[#F4ECD8] dark:hover:bg-[#22252B] cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <BookOpen
                      className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="font-reading text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                      {book.title}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
                    {book.author} · {book.category} · {LANGUAGE_LABELS[book.sourceLanguage]}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] tabular-nums">
                  {book.progress.percentComplete}% read
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
