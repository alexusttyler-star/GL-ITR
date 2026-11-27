import { useState } from 'react';
import { BookOpen, Eye, ShieldAlert } from 'lucide-react';
import { isBookShareSpoilerHidden } from '../../../shared/guildGovernance';
import type { ChatBookSharePayload } from '../../../shared/types';

interface BookShareCardProps {
  bookShare: ChatBookSharePayload;
  readerChapterByBookId: Record<string, number>;
  compact?: boolean;
  onOpenSharedBook?: (bookId: string, chapterNumber?: number | null) => void;
}

export function BookShareCard({
  bookShare,
  readerChapterByBookId,
  compact = false,
  onOpenSharedBook,
}: BookShareCardProps) {
  const [revealed, setRevealed] = useState(false);

  const hidden = isBookShareSpoilerHidden({
    bookShare,
    readerChapterByBookId,
    manuallyRevealed: revealed,
  });

  if (hidden) {
    return (
      <div
        data-testid={`book-share-spoiler-${bookShare.bookId}`}
        className="rounded-xl border border-dashed border-[#CBD5E1] sepia:border-[#C9B799] dark:border-[#3A3F4B] bg-[#F8FAFC] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-2.5 text-xs space-y-2"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
              <ShieldAlert
                className="h-3.5 w-3.5 shrink-0 text-[#1E3A8A] dark:text-[#93C5FD]"
                aria-hidden="true"
              />
              <span className="truncate">
                Spoiler Guard: {bookShare.title}
                {bookShare.chapterNumber ? ` (Ch. ${bookShare.chapterNumber})` : ''}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              Shared passage is ahead of your current reading progress or marked as a spoiler.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRevealed(true)}
            data-testid={`reveal-book-share-${bookShare.bookId}`}
            className="min-h-[36px] shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reveal Shared Passage</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={`book-share-card-${bookShare.bookId}`}
      className={`rounded-xl border border-[#D6CEBE] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] ${
        compact ? 'p-2.5 space-y-1.5' : 'p-3 space-y-2'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          {bookShare.coverArtUrl && !compact ? (
            <img
              src={bookShare.coverArtUrl}
              alt=""
              className="h-12 w-9 shrink-0 rounded-md object-cover border border-[#E5DFD3] dark:border-[#2D3139]"
            />
          ) : (
            <div className="h-9 w-9 shrink-0 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] flex items-center justify-center text-[#1E3A8A] dark:text-[#93C5FD]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-reading text-xs sm:text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                {bookShare.title}
              </span>
              {bookShare.chapterNumber && (
                <span className="rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-1.5 py-0.5 font-code text-[10px] text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                  Ch. {bookShare.chapterNumber}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
              by {bookShare.author}
              {bookShare.chapterTitle ? ` · ${bookShare.chapterTitle}` : ''}
            </p>
          </div>
        </div>

        {onOpenSharedBook && (
          <button
            type="button"
            onClick={() => onOpenSharedBook(bookShare.bookId, bookShare.chapterNumber ?? null)}
            data-testid={`open-shared-book-${bookShare.bookId}`}
            className="min-h-[36px] shrink-0 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 cursor-pointer"
          >
            Open Book
          </button>
        )}
      </div>

      {bookShare.excerpt && (
        <blockquote className="rounded-lg border-l-2 border-[#1E3A8A]/45 dark:border-[#60A5FA]/50 bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-[11px] italic text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
          “{bookShare.excerpt}”
        </blockquote>
      )}

      {bookShare.note && (
        <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
          Note: {bookShare.note}
        </p>
      )}
    </div>
  );
}
