import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark as BookmarkIcon,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  FolderPlus,
  Pencil,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
} from 'lucide-react';
import {
  getRecentlyReadBookStats,
  getRecentlyReadBooks,
} from '../../shared/homeDashboard';
import {
  BOOK_CATEGORIES,
  LANGUAGE_LABELS,
  type BookCategory,
  type BookSummary,
  type Bookmark,
  type CommunityTag,
  type LanguageCode,
  type LibraryShelfId,
  type UserBookCollection,
  type UserBookShelfEntry,
  type WorkTagAssignment,
} from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { CoverArtFrame } from './CoverArtFrame';

export type LibraryTabId =
  | 'all'
  | 'currently-reading'
  | 'want-to-read'
  | 'completed'
  | 'collections'
  | 'passages'
  | 'history';

interface LibraryViewProps {
  books: BookSummary[];
  bookmarks: Bookmark[];
  loading: boolean;
  error: string | null;
  activeBookId: string | null;
  initialTab?: LibraryTabId;
  communityTags?: CommunityTag[];
  workTagAssignments?: WorkTagAssignment[];
  onTabChange?: (tab: LibraryTabId) => void;
  onResumeBook: (book: BookSummary) => void;
  onOpenDetail?: (book: BookSummary) => void;
  onSelectDiscoverFilter?: (filter: { tagId?: string; category?: BookCategory }) => void;
  onJumpToBookmark: (bookmark: Bookmark) => void;
  onRenameBookmark: (bookmarkId: string, title: string) => Promise<void>;
  onDeleteBookmark: (bookmarkId: string) => Promise<void>;
  onOpenImport?: () => void;
  onOpenAuth: () => void;
  onOpenDiscover: () => void;
  onDeleteBook: (bookId: string) => Promise<void>;
  onRetryLoad: () => void;
}

const SHELF_LABELS: Record<LibraryShelfId, string> = {
  'currently-reading': 'Currently Reading',
  'want-to-read': 'Want to Read',
  completed: 'Completed',
};

const KNOWN_BOOK_CATEGORIES = new Set<string>(BOOK_CATEGORIES);

export function LibraryView({
  books,
  bookmarks,
  loading,
  error,
  initialTab = 'all',
  communityTags = [],
  workTagAssignments = [],
  onTabChange,
  onResumeBook,
  onOpenDetail,
  onSelectDiscoverFilter,
  onJumpToBookmark,
  onRenameBookmark,
  onDeleteBookmark,
  onOpenAuth,
  onOpenDiscover,
  onDeleteBook,
  onRetryLoad,
}: LibraryViewProps) {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<LibraryTabId>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | LanguageCode>('all');
  const [organizeMode, setOrganizeMode] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const PAGE_BATCH_SIZE = 16;
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  const [shelves, setShelves] = useState<UserBookShelfEntry[]>([]);
  const [collections, setCollections] = useState<UserBookCollection[]>([]);
  const [libraryFeedback, setLibraryFeedback] = useState<string | null>(null);

  const [showNewCollection, setShowNewCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newCollectionDesc, setNewCollectionDesc] = useState('');
  const [newCollectionBookIds, setNewCollectionBookIds] = useState<string[]>([]);
  const [savingCollection, setSavingCollection] = useState(false);

  const [renamingBmId, setRenamingBmId] = useState<string | null>(null);
  const [renameBmTitle, setRenameBmTitle] = useState('');
  const [tabMenuOpen, setTabMenuOpen] = useState(false);
  const tabMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!tabMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (tabMenuRef.current && !tabMenuRef.current.contains(e.target as Node)) {
        setTabMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTabMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [tabMenuOpen]);

  useEffect(() => {
    setVisibleCount(PAGE_BATCH_SIZE);
  }, [activeTab, searchQuery, languageFilter]);

  useEffect(() => {
    if (!user) {
      setShelves([]);
      setCollections([]);
      return;
    }
    let active = true;
    void api
      .getLibraryState()
      .then((res) => {
        if (!active) return;
        setShelves(res.shelves);
        setCollections(res.collections);
      })
      .catch(() => {
        // Handled cleanly if unauthenticated or offline
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const selectTab = (tab: LibraryTabId) => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  const shelfByBookId = useMemo(
    () => new Map(shelves.map((entry) => [entry.bookId, entry.shelf])),
    [shelves]
  );

  const bookById = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const tagByLabelLower = useMemo(
    () => new Map(communityTags.map((t) => [t.label.toLowerCase(), t])),
    [communityTags]
  );

  const availableLanguages = useMemo(
    () => Array.from(new Set(books.map((b) => b.sourceLanguage))),
    [books]
  );

  const recentlyReadStats = useMemo(() => {
    const recent = getRecentlyReadBooks(books, 1);
    return recent.map((book) =>
      getRecentlyReadBookStats({
        book,
        bookmarks,
        communityTags,
        workTagAssignments,
      })
    );
  }, [books, bookmarks, communityTags, workTagAssignments]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      if (
        activeTab === 'currently-reading' ||
        activeTab === 'want-to-read' ||
        activeTab === 'completed'
      ) {
        const assignedShelf = shelfByBookId.get(book.id);
        if (assignedShelf !== activeTab) return false;
      }
      if (languageFilter !== 'all' && book.sourceLanguage !== languageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.synopsis.toLowerCase().includes(q)
      );
    });
  }, [books, activeTab, shelfByBookId, searchQuery, languageFilter]);

  const displayedBooks = useMemo(
    () => filteredBooks.slice(0, Math.min(visibleCount, filteredBooks.length)),
    [filteredBooks, visibleCount]
  );

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;
    if (visibleCount >= filteredBooks.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(filteredBooks.length, prev + PAGE_BATCH_SIZE));
        }
      },
      { rootMargin: '180px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filteredBooks.length, visibleCount]);

  const filteredBookmarks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter((bm) => {
      const book = bookById.get(bm.bookId);
      return (
        (bm.title ?? '').toLowerCase().includes(q) ||
        bm.excerpt.toLowerCase().includes(q) ||
        (book?.title.toLowerCase().includes(q) ?? false)
      );
    });
  }, [bookmarks, searchQuery, bookById]);

  const historyBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...books]
      .filter((b) => {
        const hasOpened =
          Boolean(b.progress.lastReadAt) ||
          b.progress.percentComplete > 0 ||
          b.progress.chapterNumber > 1 ||
          b.progress.paragraphIndex > 0;
        if (!hasOpened) return false;
        if (!q) return true;
        return (
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const timeA = a.progress.lastReadAt ? Date.parse(a.progress.lastReadAt) : 0;
        const timeB = b.progress.lastReadAt ? Date.parse(b.progress.lastReadAt) : 0;
        return timeB - timeA;
      });
  }, [books, searchQuery]);

  const handleAssignShelf = async (bookId: string, shelf: LibraryShelfId | null) => {
    if (!user) {
      setLibraryFeedback('Sign in to organize works into reading shelves across sessions.');
      return;
    }
    try {
      const res = await api.setBookShelf(bookId, shelf);
      setShelves(res.shelves);
      setLibraryFeedback(
        shelf ? `Moved to ${SHELF_LABELS[shelf]}.` : 'Removed from custom reading shelf.'
      );
    } catch (err) {
      setLibraryFeedback(err instanceof Error ? err.message : 'Could not update shelf.');
    }
  };

  const handleCreateCollection = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!newCollectionName.trim()) return;
    setSavingCollection(true);
    try {
      const res = await api.upsertBookCollection({
        name: newCollectionName.trim(),
        description: newCollectionDesc.trim(),
        bookIds: newCollectionBookIds,
      });
      setCollections(res.collections);
      setNewCollectionName('');
      setNewCollectionDesc('');
      setNewCollectionBookIds([]);
      setShowNewCollection(false);
      setLibraryFeedback('Collection saved.');
    } catch (err) {
      setLibraryFeedback(err instanceof Error ? err.message : 'Failed to create collection.');
    } finally {
      setSavingCollection(false);
    }
  };

  const handleDeleteCollection = async (collectionId: string) => {
    try {
      const res = await api.deleteBookCollection(collectionId);
      setCollections(res.collections);
    } catch (err) {
      setLibraryFeedback(err instanceof Error ? err.message : 'Failed to remove collection.');
    }
  };

  const tabs: Array<{ id: LibraryTabId; label: string; count?: number }> = [
    { id: 'all', label: 'All Works', count: books.length },
    {
      id: 'currently-reading',
      label: 'Currently Reading',
      count: shelves.filter((s) => s.shelf === 'currently-reading').length,
    },
    {
      id: 'want-to-read',
      label: 'Want to Read',
      count: shelves.filter((s) => s.shelf === 'want-to-read').length,
    },
    {
      id: 'completed',
      label: 'Completed',
      count: shelves.filter((s) => s.shelf === 'completed').length,
    },
    { id: 'collections', label: 'Collections', count: collections.length },
    { id: 'passages', label: 'Saved Passages', count: bookmarks.length },
    { id: 'history', label: 'Reading History', count: historyBooks.length },
  ];

  const isShelfGridTab =
    activeTab === 'all' ||
    activeTab === 'currently-reading' ||
    activeTab === 'want-to-read' ||
    activeTab === 'completed';

  return (
    <main
      data-testid="library-view"
      className="mx-auto max-w-6xl px-3 py-4 sm:py-8 sm:px-6 overflow-x-hidden space-y-4 sm:space-y-5"
    >
      {/* Clean Title Only above Search Bar */}
      <h1 className="font-reading text-xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
        My Library
      </h1>

      {/* Search & Language Filter immediately below title */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4">
        <div className="relative w-full sm:flex-1 sm:min-w-[240px] sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E] dark:text-[#9CA3AF]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search library"
            placeholder="Search titles, authors, or saved passages..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] py-2 pl-9 pr-3 text-sm text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
          />
        </div>

        {isShelfGridTab && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter library by source language"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value as 'all' | LanguageCode)}
              className="min-h-[44px] sm:min-h-[38px] min-w-0 flex-1 sm:flex-initial rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] px-3 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#F1F3F5]"
            >
              <option value="all">All Languages</option>
              {availableLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-pressed={organizeMode}
              onClick={() => setOrganizeMode((v) => !v)}
              data-testid="library-organize-toggle"
              className={`min-h-[44px] sm:min-h-[38px] shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                organizeMode
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                  : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] text-[#57534E] dark:text-[#9CA3AF]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{organizeMode ? 'Done Organizing' : 'Organize'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Library Section Dropdown Selector + Shelf Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div ref={tabMenuRef} className="relative" data-testid="library-tabs">
          {(() => {
            const activeTabMeta = tabs.find((t) => t.id === activeTab) ?? tabs[0];
            return (
              <>
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={tabMenuOpen}
                  aria-label={`Library view: ${activeTabMeta.label}`}
                  data-testid="library-tab-dropdown"
                  onClick={() => setTabMenuOpen((open) => !open)}
                  className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-between gap-2.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <span>{activeTabMeta.label}</span>
                    {typeof activeTabMeta.count === 'number' && (
                      <span className="font-code text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] tabular-nums">
                        ({activeTabMeta.count})
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#57534E] dark:text-[#9CA3AF] transition-transform duration-150 ${
                      tabMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {tabMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Library sections"
                    className="absolute left-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-1.5 shadow-xl"
                  >
                    {tabs.map((tab) => {
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          data-testid={`library-tab-${tab.id}`}
                          onClick={() => {
                            selectTab(tab.id);
                            setTabMenuOpen(false);
                          }}
                          className={`min-h-[40px] sm:min-h-[36px] flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] text-white'
                              : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] hover:bg-[#FAF8F5] sepia:hover:bg-[#F4ECD8] dark:hover:bg-[#1A1D26]'
                          }`}
                        >
                          <span className="truncate">{tab.label}</span>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            {typeof tab.count === 'number' && (
                              <span
                                className={`font-code text-[11px] tabular-nums ${
                                  active
                                    ? 'text-white/85'
                                    : 'text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]'
                                }`}
                              >
                                {tab.count}
                              </span>
                            )}
                            {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </div>

      {!user && (
        <div
          data-testid="library-guest-shelf-notice"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D6CEBE] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] px-4 py-3 text-xs"
        >
          <span className="text-[#57534E] dark:text-[#9CA3AF]">
            Sign in to sync custom reading shelves and collections across devices. Saved passages &amp; reading history work locally anytime.
          </span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-3 py-1.5 font-medium text-white cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      {libraryFeedback && (
        <p role="status" className="text-xs font-medium text-[#1E3A8A] dark:text-[#60A5FA]">
          {libraryFeedback}
        </p>
      )}

      {/* RECENTLY READ SECTION (Above the Bookshelf on Shelf Tabs) */}
      {isShelfGridTab && !loading && recentlyReadStats.length > 0 && (
        <section
          aria-label="Recently Read"
          data-testid="library-recently-read"
          className="space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 font-reading text-sm sm:text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
              <Clock className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>Recently Read</span>
            </h2>
            <button
              type="button"
              onClick={() => selectTab('history')}
              className="text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              Full History →
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {recentlyReadStats.map((stat) => {
              const { book, author } = stat;
              return (
                <article
                  key={book.id}
                  data-testid={`library-recent-card-${book.id}`}
                  className="flex gap-2.5 sm:gap-3.5 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-2.5 sm:p-3.5"
                >
                  <button
                    type="button"
                    onClick={() => onResumeBook(book)}
                    aria-label={`Resume ${book.title}`}
                    className="shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] cursor-pointer"
                  >
                    <CoverArtFrame
                      src={book.coverArtUrl}
                      title={book.title}
                      author={author.translated}
                      size="sm"
                      className="w-12 sm:w-16 shrink-0"
                    />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-reading text-sm sm:text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] leading-snug line-clamp-1">
                        <button
                          type="button"
                          onClick={() => onResumeBook(book)}
                          className="text-left hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] hover:underline underline-offset-2 cursor-pointer"
                        >
                          {book.title}
                        </button>
                      </h3>
                      <span className="inline-flex items-center gap-0.5 shrink-0 font-code text-[11px] font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                        <span>
                          {stat.averageRating !== null ? stat.averageRating.toFixed(1) : '—'}
                        </span>
                        {stat.ratingCount > 0 && (
                          <span className="text-[#78716C] dark:text-[#7D8596] font-normal">
                            ({stat.ratingCount})
                          </span>
                        )}
                      </span>
                    </div>

                    {/* Author: Translated + Untranslated/Original */}
                    <p
                      data-testid={`library-recent-author-${book.id}`}
                      className="truncate text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]"
                    >
                      <span>{author.translated}</span>
                      {author.original && (
                        <span className="ml-1.5 text-[#78716C] dark:text-[#7D8596]">
                          ({author.original})
                        </span>
                      )}
                    </p>

                    {/* Reading progress & Bookmarked chapters */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-code tabular-nums text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                      <span>
                        {stat.progressPercent}% · Ch. {stat.chapterNumber} ¶ {stat.paragraphNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {stat.bookmarkedChapters.length > 0
                          ? `Bookmarked Ch. ${stat.bookmarkedChapters.join(', ')}`
                          : 'No chapter bookmarks'}
                      </span>
                    </div>

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3EFE8] sepia:bg-[#EAE0CA] dark:bg-[#1E222D]">
                      <div
                        className="h-full bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6]"
                        style={{ width: `${stat.progressPercent}%` }}
                      />
                    </div>

                    {/* Clickable Categories & Genre Tags + Detail Sheet link */}
                    <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[10px]">
                      {stat.categories.map((cat) => {
                        const isBookCat = KNOWN_BOOK_CATEGORIES.has(cat);
                        return isBookCat && onSelectDiscoverFilter ? (
                          <button
                            key={cat}
                            type="button"
                            onClick={() =>
                              onSelectDiscoverFilter({ category: cat as BookCategory })
                            }
                            className="rounded border border-[#D6CEBE] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#181B22] px-1.5 py-0.5 font-medium text-[#1E3A8A] dark:text-[#60A5FA] hover:border-[#1E3A8A] cursor-pointer"
                          >
                            {cat}
                          </button>
                        ) : (
                          <span
                            key={cat}
                            className="rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#181B22] px-1.5 py-0.5 font-medium text-[#57534E] dark:text-[#9CA3AF]"
                          >
                            {cat}
                          </span>
                        );
                      })}
                      {stat.genreTags.slice(0, 3).map((tagLabel) => {
                        const matchedTag = tagByLabelLower.get(tagLabel.toLowerCase());
                        return matchedTag && onSelectDiscoverFilter ? (
                          <button
                            key={tagLabel}
                            type="button"
                            onClick={() => onSelectDiscoverFilter({ tagId: matchedTag.id })}
                            className="rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#0B0D11] px-1.5 py-0.5 font-medium text-[#57534E] dark:text-[#C7C4BA] hover:border-[#1E3A8A] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] cursor-pointer"
                          >
                            #{tagLabel}
                          </button>
                        ) : (
                          <span
                            key={tagLabel}
                            className="rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#0B0D11] px-1.5 py-0.5 text-[#78716C] dark:text-[#9CA3AF]"
                          >
                            #{tagLabel}
                          </span>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => onResumeBook(book)}
                        className="ml-auto font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        Resume →
                      </button>
                      {onOpenDetail && (
                        <button
                          type="button"
                          onClick={() => onOpenDetail(book)}
                          className="font-medium text-[#57534E] dark:text-[#9CA3AF] hover:underline cursor-pointer"
                        >
                          Details
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* SAVED PASSAGES (BOOKMARKS) TAB */}
      {activeTab === 'passages' && (
        <section data-testid="library-passages-panel" className="space-y-3">
          {filteredBookmarks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CEBE] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-8 text-center">
              <BookmarkIcon className="mx-auto h-8 w-8 text-[#57534E]" aria-hidden="true" />
              <p className="mt-2 font-reading text-base font-semibold">No saved passages yet</p>
              <p className="mt-1 text-xs text-[#57534E] dark:text-[#9CA3AF]">
                Tap the Bookmark button inside the Reader to save your exact chapter and paragraph position.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredBookmarks.map((bm) => {
                const book = bookById.get(bm.bookId);
                const isEditing = renamingBmId === bm.id;
                return (
                  <article
                    key={bm.id}
                    data-testid={`library-bookmark-${bm.id}`}
                    className="rounded-xl border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[11px] font-medium text-[#57534E] dark:text-[#9CA3AF]">
                        {book?.title ?? 'Book'} · Chapter {bm.chapterNumber} · Paragraph{' '}
                        {bm.paragraphIndex + 1}
                      </div>
                      {isEditing ? (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={renameBmTitle}
                            onChange={(e) => setRenameBmTitle(e.target.value)}
                            className="flex-1 rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1 text-xs"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (!renameBmTitle.trim()) return;
                              await onRenameBookmark(bm.id, renameBmTitle.trim());
                              setRenamingBmId(null);
                            }}
                            className="rounded bg-[#1E3A8A] dark:bg-[#3B82F6] px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingBmId(null)}
                            className="rounded border border-[#E5DFD3] dark:border-[#262A34] px-2 py-1 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <h2 className="font-reading text-base font-semibold text-[#1C1917] dark:text-[#F1F3F5]">
                          {bm.title}
                        </h2>
                      )}
                      {bm.excerpt && (
                        <p className="text-xs italic text-[#57534E] dark:text-[#9CA3AF] line-clamp-2">
                          “{bm.excerpt}”
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingBmId(bm.id);
                          setRenameBmTitle(bm.title ?? 'Saved Passage');
                        }}
                        aria-label={`Rename ${bm.title ?? 'Saved Passage'}`}
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2.5 py-1 text-xs cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        <span>Rename</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteBookmark(bm.id)}
                        aria-label={`Delete ${bm.title}`}
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-2.5 py-1 text-xs text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToBookmark(bm)}
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                      >
                        <span>Jump to Passage</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* READING HISTORY TAB */}
      {activeTab === 'history' && (
        <section data-testid="library-history-panel" className="space-y-3">
          {historyBooks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CEBE] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-8 text-center">
              <Clock className="mx-auto h-8 w-8 text-[#57534E]" aria-hidden="true" />
              <p className="mt-2 font-reading text-base font-semibold">No reading history yet</p>
              <button
                type="button"
                onClick={onOpenDiscover}
                className="mt-3 rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                Explore Discover
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {historyBooks.map((book) => (
                <article
                  key={book.id}
                  className="rounded-xl border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onResumeBook(book)}
                      aria-label={`Resume ${book.title}`}
                      className="shrink-0 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] cursor-pointer"
                    >
                      <CoverArtFrame
                        src={book.coverArtUrl}
                        title={book.title}
                        author={book.author}
                        size="sm"
                        className="w-10 shrink-0"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-reading text-base font-semibold text-[#1C1917] dark:text-[#F1F3F5]">
                        <button
                          type="button"
                          onClick={() => onResumeBook(book)}
                          className="text-left hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] hover:underline underline-offset-4 cursor-pointer"
                        >
                          {book.title}
                        </button>
                      </h2>
                      <p className="text-xs text-[#57534E] dark:text-[#9CA3AF] tabular-nums">
                        Chapter {book.progress.chapterNumber} · Paragraph{' '}
                        {book.progress.paragraphIndex + 1} · {book.progress.percentComplete}% complete
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* COLLECTIONS TAB */}
      {activeTab === 'collections' && (
        <section data-testid="library-collections-panel" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#57534E] dark:text-[#9CA3AF]">
              Create personal reading lists across languages, regions, and translation projects.
            </p>
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onOpenAuth();
                  return;
                }
                setShowNewCollection((p) => !p);
              }}
              data-testid="new-collection-btn"
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Collection</span>
            </button>
          </div>

          {showNewCollection && (
            <div className="rounded-xl border border-[#D6CEBE] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-4 space-y-3 text-xs">
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="Collection name (e.g., Southeast Asian Legends)"
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newCollectionDesc}
                onChange={(e) => setNewCollectionDesc(e.target.value)}
                placeholder="Description (optional)"
                className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-3 py-2 text-xs"
              />
              <div className="space-y-1">
                <p className="font-semibold">Include Books:</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                  {books.map((b) => {
                    const checked = newCollectionBookIds.includes(b.id);
                    return (
                      <label
                        key={b.id}
                        className="flex items-center gap-2 rounded border border-[#E5DFD3] dark:border-[#262A34] px-2 py-1 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setNewCollectionBookIds((prev) =>
                              e.target.checked
                                ? [...prev, b.id]
                                : prev.filter((id) => id !== b.id)
                            )
                          }
                        />
                        <span className="truncate">{b.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewCollection(false)}
                  className="rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-3 py-1.5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingCollection || !newCollectionName.trim()}
                  onClick={() => void handleCreateCollection()}
                  className="rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] px-3.5 py-1.5 font-medium text-white disabled:opacity-50 cursor-pointer"
                >
                  {savingCollection ? 'Saving...' : 'Create Collection'}
                </button>
              </div>
            </div>
          )}

          {collections.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CEBE] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-8 text-center text-xs text-[#57534E] dark:text-[#9CA3AF]">
              {user
                ? 'No custom collections created yet.'
                : 'Sign in to create and save custom collections.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {collections.map((col) => (
                <article
                  key={col.id}
                  className="rounded-xl border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-reading text-base font-semibold">{col.name}</h2>
                      {col.description && (
                        <p className="text-xs text-[#57534E] dark:text-[#9CA3AF]">
                          {col.description}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCollection(col.id)}
                      aria-label={`Delete ${col.name}`}
                      className="text-xs text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="divide-y divide-[#E5DFD3]/70 dark:divide-[#262A34]/70">
                    {col.bookIds.map((bid) => {
                      const book = bookById.get(bid);
                      if (!book) return null;
                      return (
                        <button
                          key={bid}
                          type="button"
                          onClick={() => onResumeBook(book)}
                          className="flex w-full items-center justify-between gap-2 py-2 px-1 text-left text-xs hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] cursor-pointer"
                        >
                          <span className="truncate font-medium">{book.title}</span>
                          <span className="font-code text-[11px] text-[#57534E] dark:text-[#9CA3AF] shrink-0">
                            Ch. {book.progress.chapterNumber}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* WORKS / SHELVES TABS (Minimalist 4+ Column Bookshelf: Cover + Title Only) */}
      {isShelfGridTab && (
        <>
          {loading && (
            <div className="grid grid-cols-4 gap-4" aria-busy="true">
              <div className="h-44 animate-pulse rounded-xl bg-[#E5DFD3]/50 dark:bg-[#12141A]" />
              <div className="h-44 animate-pulse rounded-xl bg-[#E5DFD3]/50 dark:bg-[#12141A]" />
              <div className="h-44 animate-pulse rounded-xl bg-[#E5DFD3]/50 dark:bg-[#12141A]" />
              <div className="h-44 animate-pulse rounded-xl bg-[#E5DFD3]/50 dark:bg-[#12141A]" />
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-6 text-sm text-red-800 dark:text-red-300"
            >
              <p className="font-medium">Failed to load library</p>
              <p className="mt-1">{error}</p>
              <button
                type="button"
                onClick={onRetryLoad}
                className="mt-3 rounded-md border border-red-400 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {!loading && !error && filteredBooks.length === 0 && (
            <div className="rounded-xl border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-10 text-center">
              <BookOpen className="mx-auto h-9 w-9 text-[#57534E]" aria-hidden="true" />
              <h2 className="mt-3 font-reading text-xl font-semibold">
                {activeTab === 'all'
                  ? 'No matching works found'
                  : `No books in ${SHELF_LABELS[activeTab as LibraryShelfId]}`}
              </h2>
              <p className="mt-1 text-sm text-[#57534E] dark:text-[#9CA3AF]">
                {activeTab === 'all'
                  ? 'Use the + button in the top bar or explore Discover to begin.'
                  : 'Assign any book from All Works into this shelf using Organize.'}
              </p>
            </div>
          )}

          {!loading && !error && filteredBooks.length > 0 && (
            <>
              <div
                className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-3 sm:gap-4"
                data-testid="library-books-grid"
              >
                {displayedBooks.map((book) => {
                  const currentShelf = shelfByBookId.get(book.id) ?? '';
                  return (
                    <div
                      key={book.id}
                      data-testid={`library-book-item-${book.id}`}
                      className="flex flex-col items-stretch gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => onResumeBook(book)}
                        data-testid={`library-cover-${book.id}`}
                        aria-label={`Open ${book.title}`}
                        className="group flex flex-col items-stretch text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] rounded-lg cursor-pointer"
                      >
                        <CoverArtFrame
                          src={book.coverArtUrl}
                          title={book.title}
                          author={book.author}
                          size="lg"
                          className="w-full"
                        />
                        <span
                          data-testid={`library-title-${book.id}`}
                          className="mt-1.5 block font-reading text-xs sm:text-sm font-medium leading-snug text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] line-clamp-2 group-hover:text-[#1E3A8A] dark:group-hover:text-[#60A5FA]"
                        >
                          {book.title}
                        </span>
                      </button>

                      {organizeMode && (
                        <div className="flex flex-col gap-1 pt-0.5">
                          <select
                            aria-label={`Shelf for ${book.title}`}
                            value={currentShelf}
                            onChange={(e) =>
                              void handleAssignShelf(
                                book.id,
                                (e.target.value || null) as LibraryShelfId | null
                              )
                            }
                            className="w-full rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-1.5 py-1 text-[10px]"
                          >
                            <option value="">Shelf: None</option>
                            <option value="currently-reading">Reading</option>
                            <option value="want-to-read">Want</option>
                            <option value="completed">Done</option>
                          </select>

                          {(book.sourceType === 'user-paste' ||
                            book.sourceType === 'user-upload' ||
                            book.sourceType === 'web-url') && (
                            <button
                              type="button"
                              disabled={deletingId === book.id}
                              onClick={async () => {
                                setDeletingId(book.id);
                                try {
                                  await onDeleteBook(book.id);
                                } finally {
                                  setDeletingId(null);
                                }
                              }}
                              aria-label={`Delete ${book.title}`}
                              className="inline-flex items-center justify-center gap-1 rounded border border-[#E5DFD3] dark:border-[#262A34] px-1.5 py-1 text-[10px] text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {displayedBooks.length < filteredBooks.length && (
                <div
                  ref={loadMoreSentinelRef}
                  data-testid="library-infinite-sentinel"
                  className="py-4 text-center text-xs text-[#57534E] dark:text-[#9CA3AF]"
                >
                  Showing {displayedBooks.length} of {filteredBooks.length} works…
                </div>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}
