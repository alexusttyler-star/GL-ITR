import { useEffect, useMemo, useRef } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Play,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  getBookAuthorNames,
  getContinueReadingBook,
  getHomeShowcaseNovels,
} from '../../shared/homeDashboard';
import { filterAndSortCatalog, getRecommendedWorks } from '../../shared/recommendations';
import {
  LANGUAGE_LABELS,
  type BookSummary,
  type Bookmark,
  type CommunityTag,
  type ReadingMilestonesSummary,
  type TasteSurveyProfile,
  type UserSettings,
  type WorkTagAssignment,
} from '../../shared/types';
import { CoverArtFrame } from './CoverArtFrame';

interface HomeViewProps {
  books: BookSummary[];
  bookmarks: Bookmark[];
  loading: boolean;
  error: string | null;
  milestones?: ReadingMilestonesSummary | null;
  milestonesLoading?: boolean;
  communityTags?: CommunityTag[];
  workTagAssignments?: WorkTagAssignment[];
  tasteProfile?: TasteSurveyProfile | null;
  settings?: UserSettings;
  onOpenBook: (book: BookSummary) => void;
  onOpenDetail?: (book: BookSummary) => void;
  onJumpToBookmark?: (bookmark: Bookmark) => void;
  onOpenDiscover: () => void;
  onOpenLibrary?: () => void;
  onOpenBookmarks: () => void;
  onOpenHistory: () => void;
  onOpenRequests?: () => void;
  onOpenCommunity?: () => void;
  onOpenImport?: () => void;
  onRetryLoad: () => void;
}

export function HomeView({
  books,
  loading,
  error,
  communityTags = [],
  workTagAssignments = [],
  tasteProfile = null,
  settings,
  onOpenBook,
  onOpenDetail,
  onOpenDiscover,
  onOpenHistory,
  onRetryLoad,
}: HomeViewProps) {
  const showcaseViewportRef = useRef<HTMLDivElement | null>(null);
  const showcaseHoveredRef = useRef(false);
  const showcasePauseUntilRef = useRef(Date.now() + 1800);

  const showcaseNovels = useMemo(() => getHomeShowcaseNovels(books, 8), [books]);
  const showcaseLoopItems = useMemo(
    () =>
      showcaseNovels.length > 1
        ? [...showcaseNovels, ...showcaseNovels]
        : showcaseNovels,
    [showcaseNovels]
  );

  // Gentle auto-scroll right-to-left that yields cleanly to manual left/right controls or hover
  useEffect(() => {
    if (showcaseNovels.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let carry = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const el = showcaseViewportRef.current;
      if (
        el &&
        !showcaseHoveredRef.current &&
        Date.now() >= showcasePauseUntilRef.current &&
        !el.contains(document.activeElement)
      ) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > el.clientWidth) {
          carry += 28 * dt;
          const step = Math.floor(carry);
          if (step >= 1) {
            carry -= step;
            const nextScroll = el.scrollLeft + step;
            el.scrollLeft = nextScroll >= halfWidth ? nextScroll - halfWidth : nextScroll;
          }
        }
      } else {
        carry = 0;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [showcaseNovels.length]);

  const stepShowcase = (direction: 'prev' | 'next') => {
    const el = showcaseViewportRef.current;
    if (!el) return;
    showcasePauseUntilRef.current = Date.now() + 2600;
    const stepPx = Math.min(300, Math.max(220, Math.round(el.clientWidth * 0.72)));
    const halfWidth = el.scrollWidth / 2;

    if (direction === 'prev') {
      if (showcaseNovels.length > 1 && el.scrollLeft <= 12 && halfWidth > 0) {
        el.scrollLeft += halfWidth;
      }
      el.scrollBy({ left: -stepPx, behavior: 'smooth' });
      return;
    }

    if (showcaseNovels.length > 1 && halfWidth > 0 && el.scrollLeft >= halfWidth - 12) {
      el.scrollLeft -= halfWidth;
    }
    el.scrollBy({ left: stepPx, behavior: 'smooth' });
  };

  const filterContext = useMemo(
    () => ({
      disablePersonalization: settings?.disablePersonalization,
      tasteProfile,
      tags: communityTags,
      workTagAssignments,
      hiddenTagIds: settings?.hiddenTagIds,
      adultContentGate: settings?.adultContentGate,
    }),
    [
      settings?.disablePersonalization,
      settings?.hiddenTagIds,
      settings?.adultContentGate,
      tasteProfile,
      communityTags,
      workTagAssignments,
    ]
  );

  const recommendedPreview = useMemo(() => {
    return getRecommendedWorks(books, 4, filterContext).map((item) => item.book);
  }, [books, filterContext]);

  const trendingPreview = useMemo(() => {
    return filterAndSortCatalog(books, {
      tab: 'trending',
      category: 'all',
      region: 'all',
      ...filterContext,
    }).slice(0, 4);
  }, [books, filterContext]);

  const newReleasesPreview = useMemo(() => {
    return filterAndSortCatalog(books, {
      tab: 'new',
      category: 'all',
      region: 'all',
      ...filterContext,
    }).slice(0, 4);
  }, [books, filterContext]);

  const continueBook = useMemo(() => getContinueReadingBook(books), [books]);
  const continueAuthors = useMemo(
    () => (continueBook ? getBookAuthorNames(continueBook) : null),
    [continueBook]
  );

  const openBookCard = (book: BookSummary) => {
    if (onOpenDetail) {
      onOpenDetail(book);
      return;
    }
    onOpenBook(book);
  };

  return (
    <main
      data-testid="home-dashboard"
      className="mx-auto max-w-6xl px-3 py-3.5 sm:py-6 sm:px-6 space-y-5 sm:space-y-7 overflow-x-hidden"
    >
      {/* Compact Continue Reading Card (Primary Resume Action) */}
      {continueBook && continueAuthors && (
        <section
          aria-label="Continue Reading"
          data-testid="home-continue-reading"
          className="rounded-xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-3 sm:p-4"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="font-code text-[10px] font-semibold uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]">
              Continue Reading
            </span>
            <button
              type="button"
              onClick={onOpenHistory}
              className="text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] hover:underline cursor-pointer"
            >
              History →
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openBookCard(continueBook)}
              aria-label={`Inspect ${continueBook.title}`}
              className="shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] cursor-pointer"
            >
              <CoverArtFrame
                src={continueBook.coverArtUrl}
                title={continueBook.title}
                author={continueAuthors.translated}
                size="sm"
                className="w-12 sm:w-14 shrink-0"
              />
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-reading text-sm sm:text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] leading-snug truncate">
                    <button
                      type="button"
                      onClick={() => openBookCard(continueBook)}
                      className="text-left hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] hover:underline cursor-pointer truncate max-w-full"
                    >
                      {continueBook.title}
                    </button>
                  </h2>
                  <p className="truncate text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                    {continueAuthors.translated} · Ch. {continueBook.progress.chapterNumber} ({continueBook.progress.percentComplete}%)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenBook(continueBook)}
                  data-testid="home-resume-reading-btn"
                  className="min-h-[38px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Resume Reading</span>
                </button>
              </div>

              <div
                aria-hidden="true"
                className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3EFE8] sepia:bg-[#EAE0CA] dark:bg-[#1E222D]"
              >
                <div
                  className="h-full bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6]"
                  style={{ width: `${Math.max(4, continueBook.progress.percentComplete)}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Top Right-to-Left New & Popular Showcase Slideshow */}
      {showcaseNovels.length > 0 && (
        <section
          aria-label="New and Popular Showcase"
          data-testid="home-showcase-slideshow"
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Flame className="h-4 w-4 shrink-0 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]" aria-hidden="true" />
              <h1 className="font-reading text-base sm:text-lg font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] truncate">
                New &amp; Popular Spotlight
              </h1>
            </div>
            <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="Spotlight feed navigation">
              <button
                type="button"
                onClick={() => stepShowcase('prev')}
                aria-label="Scroll spotlight feed left"
                data-testid="home-showcase-prev-btn"
                className="min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] hover:border-[#1E3A8A] hover:text-[#1E3A8A] dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => stepShowcase('next')}
                aria-label="Scroll spotlight feed right"
                data-testid="home-showcase-next-btn"
                className="min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] hover:border-[#1E3A8A] hover:text-[#1E3A8A] dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            ref={showcaseViewportRef}
            data-testid="home-showcase-viewport"
            onMouseEnter={() => {
              showcaseHoveredRef.current = true;
            }}
            onMouseLeave={() => {
              showcaseHoveredRef.current = false;
            }}
            onTouchStart={() => {
              showcasePauseUntilRef.current = Date.now() + 2600;
            }}
            className="glitr-showcase-viewport overflow-x-auto no-scrollbar rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] py-2.5 sm:py-3 px-1.5 sm:px-2"
          >
            <div className="glitr-showcase-track gap-2.5 sm:gap-3.5 px-1.5 sm:px-2">
              {showcaseLoopItems.map((book, idx) => {
                const authors = getBookAuthorNames(book);
                return (
                  <button
                    key={`${book.id}-${idx}`}
                    type="button"
                    onClick={() => openBookCard(book)}
                    data-testid={idx < showcaseNovels.length ? `home-showcase-item-${book.id}` : undefined}
                    className="group flex w-60 sm:w-72 shrink-0 items-center gap-2.5 sm:gap-3 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8]/70 dark:bg-[#181B22] p-2 sm:p-2.5 text-left transition-colors hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] cursor-pointer"
                  >
                    <CoverArtFrame
                      src={book.coverArtUrl}
                      title={book.title}
                      author={authors.translated}
                      size="sm"
                      className="w-14 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]">
                        <span>{book.isNewRelease ? 'New Release' : 'Popular'}</span>
                        {typeof book.averageRating === 'number' && (
                          <span className="inline-flex items-center gap-0.5 font-code tabular-nums text-amber-600 dark:text-amber-400">
                            <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                            <span>{book.averageRating.toFixed(1)}</span>
                          </span>
                        )}
                      </div>
                      <p className="font-reading text-sm font-semibold leading-snug text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] line-clamp-2 group-hover:text-[#1E3A8A] dark:group-hover:text-[#93C5FD]">
                        {book.title}
                      </p>
                      <p className="truncate text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                        {authors.translated}
                      </p>
                      <p className="truncate text-[10px] text-[#78716C] sepia:text-[#8C7762] dark:text-[#7D8596]">
                        {book.category} · {book.chapterCount} ch.
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-800 dark:text-red-300"
        >
          <p className="font-medium">Unable to load reading catalog</p>
          <p className="mt-1 text-xs">{error}</p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="mt-2.5 rounded-lg border border-red-400 px-3 py-1 text-xs font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading && showcaseNovels.length === 0 && (
        <div className="h-32 animate-pulse rounded-xl bg-[#E5DFD3]/50 sepia:bg-[#DFD2B7]/50 dark:bg-[#12141A]" />
      )}

      {/* Recommendations */}
      <section aria-label="Recommended For You" data-testid="home-recommended-preview" className="space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 font-reading text-base sm:text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
              <Sparkles className="h-4 w-4 shrink-0 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>Recommended For You</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
              Tailored from your reading history and saved taste preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenDiscover}
            className="text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA] hover:underline shrink-0 cursor-pointer"
          >
            All Picks →
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 sm:grid-cols-4">
          {recommendedPreview.map((book) => (
            <article
              key={book.id}
              className="flex flex-col rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-2.5 sm:p-3 transition-colors hover:border-[#1E3A8A]/60 dark:hover:border-[#60A5FA]/60"
            >
              <button
                type="button"
                onClick={() => openBookCard(book)}
                className="block w-full text-left cursor-pointer"
                aria-label={`Inspect ${book.title}`}
              >
                <CoverArtFrame
                  src={book.coverArtUrl}
                  title={book.title}
                  author={book.author}
                  size="full"
                />
              </button>
              <h3 className="mt-2 font-reading text-xs sm:text-sm font-semibold leading-snug text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] line-clamp-2">
                <button
                  type="button"
                  onClick={() => openBookCard(book)}
                  className="text-left hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] hover:underline underline-offset-2 cursor-pointer"
                >
                  {book.title}
                </button>
              </h3>
              <p className="mt-0.5 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] truncate">
                {book.author}
              </p>
              <p className="mt-0.5 text-[10px] sm:text-[11px] text-[#78716C] sepia:text-[#8C7762] dark:text-[#7D8596] truncate">
                {LANGUAGE_LABELS[book.sourceLanguage]} · {book.chapterCount} ch.
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Popular & Trending + New Releases */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <section
          aria-label="Popular and Trending"
          data-testid="home-trending-preview"
          className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-3.5 sm:p-5 space-y-2.5 sm:space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
              <Flame className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>Popular &amp; Trending</span>
            </h2>
            <button
              type="button"
              onClick={onOpenDiscover}
              className="text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              Discover →
            </button>
          </div>
          <div className="divide-y divide-[#E5DFD3]/70 sepia:divide-[#DFD2B7]/70 dark:divide-[#262A34]/70">
            {trendingPreview.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => openBookCard(book)}
                className="flex w-full items-center gap-3 py-2.5 first:pt-1 last:pb-1 text-left hover:bg-[#FAF8F5] sepia:hover:bg-[#F4ECD8]/60 dark:hover:bg-[#181B22] rounded-lg px-1.5 transition-colors cursor-pointer"
              >
                <CoverArtFrame
                  src={book.coverArtUrl}
                  title={book.title}
                  author={book.author}
                  size="sm"
                  className="w-9 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-reading text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
                    {book.title}
                  </p>
                  <p className="truncate text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                    {book.category} · {LANGUAGE_LABELS[book.sourceLanguage]}
                  </p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#78716C]" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>

        <section
          aria-label="New Releases"
          data-testid="home-new-releases-preview"
          className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-3.5 sm:p-5 space-y-2.5 sm:space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
              New Releases
            </h2>
            <button
              type="button"
              onClick={onOpenDiscover}
              className="text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              View All →
            </button>
          </div>
          <div className="divide-y divide-[#E5DFD3]/70 sepia:divide-[#DFD2B7]/70 dark:divide-[#262A34]/70">
            {newReleasesPreview.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => openBookCard(book)}
                className="flex w-full items-center gap-3 py-2 first:pt-1 last:pb-1 text-left hover:bg-[#FAF8F5] sepia:hover:bg-[#F4ECD8]/60 dark:hover:bg-[#181B22] rounded-lg px-1.5 transition-colors cursor-pointer"
              >
                <CoverArtFrame
                  src={book.coverArtUrl}
                  title={book.title}
                  author={book.author}
                  size="sm"
                  className="w-9 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-reading text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
                    {book.title}
                  </p>
                  <p className="truncate text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                    {book.author} · {book.chapterCount} ch.
                  </p>
                </div>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#78716C]" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
