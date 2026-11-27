import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Edit3,
  GitMerge,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BOOK_CATEGORIES,
  BOOK_REGIONS,
  LANGUAGE_LABELS,
  type BookCategory,
  type BookRegion,
  type BookSummary,
  type DuplicateBookCandidate,
  type GenreDefinition,
  type LanguageCode,
} from '../../../shared/types';
import { api } from '../../services/api';
import { CoverArtFrame } from '../CoverArtFrame';
import { ConfirmActionModal } from './ConfirmActionModal';

interface AdminLibrarySectionProps {
  books: BookSummary[];
  duplicates: DuplicateBookCandidate[];
  genres: GenreDefinition[];
  canBulkManage?: boolean;
  onBooksUpdated: (books: BookSummary[], duplicates?: DuplicateBookCandidate[]) => void;
  onRefreshAll: () => Promise<void>;
  onFlash: (message: string) => void;
  onError: (message: string) => void;
}

export function AdminLibrarySection({
  books,
  duplicates,
  genres,
  canBulkManage = false,
  onBooksUpdated,
  onRefreshAll,
  onFlash,
  onError,
}: AdminLibrarySectionProps) {
  const [subTab, setSubTab] = useState<'catalog' | 'duplicates'>('catalog');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'archived' | 'removed'>('all');
  const [editingBookId, setEditingBookId] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editSynopsis, setEditSynopsis] = useState('');
  const [editCategory, setEditCategory] = useState<BookCategory>('Mystery & Archive');
  const [editRegion, setEditRegion] = useState<BookRegion>('Global');
  const [editLanguage, setEditLanguage] = useState<LanguageCode>('zh');
  const [editPopularity, setEditPopularity] = useState(100);
  const [editFeatured, setEditFeatured] = useState(false);
  const [editRecommended, setEditRecommended] = useState(false);
  const [editNewRelease, setEditNewRelease] = useState(false);
  const [editAuthNote, setEditAuthNote] = useState('');
  const [editGenreIds, setEditGenreIds] = useState<string[]>([]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState<BookCategory>('Xianxia & Cultivation');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    type: 'remove-book' | 'merge-dup';
    book?: BookSummary;
    pair?: DuplicateBookCandidate;
    swapPrimary?: boolean;
  } | null>(null);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books.filter((b) => {
      const effectiveStatus = b.catalogStatus ?? 'published';
      if (statusFilter !== 'all' && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q)
      );
    });
  }, [books, query, statusFilter]);

  const startEditing = (book: BookSummary) => {
    setEditingBookId(book.id);
    setEditTitle(book.title);
    setEditAuthor(book.author);
    setEditSynopsis(book.synopsis);
    setEditCategory(book.category);
    setEditRegion(book.region);
    setEditLanguage(book.sourceLanguage);
    setEditPopularity(book.popularityScore);
    setEditFeatured(Boolean(book.isFeatured));
    setEditRecommended(Boolean(book.isRecommended));
    setEditNewRelease(book.isNewRelease);
    setEditAuthNote(book.authorizationNote);
    setEditGenreIds(book.genreIds ?? []);
  };

  const handleSaveEdit = async () => {
    if (!editingBookId) return;
    setSavingId(editingBookId);
    onError('');
    try {
      const res = await api.updateAdminBookMetadata(editingBookId, {
        title: editTitle,
        author: editAuthor,
        synopsis: editSynopsis,
        category: editCategory,
        region: editRegion,
        sourceLanguage: editLanguage,
        popularityScore: Number(editPopularity) || 0,
        isFeatured: editFeatured,
        isRecommended: editRecommended,
        isNewRelease: editNewRelease,
        authorizationNote: editAuthNote,
        genreIds: editGenreIds,
      });
      onBooksUpdated(res.books);
      setEditingBookId(null);
      onFlash(`Saved metadata for "${res.book.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save book metadata.');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleCuratedFlag = async (
    book: BookSummary,
    field: 'isFeatured' | 'isRecommended' | 'isNewRelease'
  ) => {
    setSavingId(book.id);
    onError('');
    try {
      const res = await api.updateAdminBookMetadata(book.id, {
        [field]: !book[field],
      });
      onBooksUpdated(res.books);
      onFlash(`Updated curation flags for "${res.book.title}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update curation flag.');
    } finally {
      setSavingId(null);
    }
  };

  const handleRestoreBook = async (book: BookSummary) => {
    setSavingId(book.id);
    onError('');
    try {
      const res = await api.restoreAdminBook(book.id);
      onBooksUpdated(res.books);
      onFlash(`Restored "${res.book.title}" to the public catalog.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to restore book.');
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmAction = async ({ reason }: { reason: string }) => {
    if (!confirmState) return;
    setSavingId(confirmState.book?.id ?? confirmState.pair?.key ?? 'confirm');
    onError('');
    try {
      if (confirmState.type === 'remove-book' && confirmState.book) {
        const res = await api.softRemoveAdminBook(confirmState.book.id, {
          reason,
          confirmed: true,
        });
        onBooksUpdated(res.books);
        onFlash(`Reversibly removed "${res.book.title}" (chapters & bookmarks preserved).`);
      } else if (confirmState.type === 'merge-dup' && confirmState.pair) {
        const primaryBookId = confirmState.swapPrimary
          ? confirmState.pair.duplicateBook.id
          : confirmState.pair.primaryBook.id;
        const duplicateBookId = confirmState.swapPrimary
          ? confirmState.pair.primaryBook.id
          : confirmState.pair.duplicateBook.id;
        const res = await api.mergeDuplicateBooks({
          primaryBookId,
          duplicateBookId,
          confirmed: true,
        });
        onBooksUpdated(res.books, res.duplicates);
        onFlash(
          `Merged duplicate into "${res.primaryBook.title}" (+${res.appendedChaptersCount} chapters, ${res.remappedBookmarksCount} bookmarks preserved).`
        );
      }
      setConfirmState(null);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setSavingId(null);
    }
  };

  const toggleSelectBook = (bookId: string) => {
    setSelectedIds((prev) =>
      prev.includes(bookId) ? prev.filter((id) => id !== bookId) : [...prev, bookId]
    );
  };

  const handleBulkAction = async (
    patchFactory: () => Partial<{
      category: BookCategory;
      isFeatured: boolean;
      catalogStatus: 'published' | 'archived';
    }>,
    label: string
  ) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    onError('');
    try {
      const patch = patchFactory();
      for (const id of selectedIds) {
        await api.updateAdminBookMetadata(id, patch);
      }
      await onRefreshAll();
      onFlash(`Applied "${label}" to ${selectedIds.length} selected book(s).`);
      setSelectedIds([]);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Bulk update failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="admin-section-library">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-1">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'catalog'
                ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                : 'text-[#57534E] dark:text-[#A19E95]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Catalog & Metadata ({books.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('duplicates')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              subTab === 'duplicates'
                ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                : 'text-[#57534E] dark:text-[#A19E95]'
            }`}
          >
            <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Duplicate Scanner ({duplicates.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void onRefreshAll()}
          className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium cursor-pointer"
        >
          Rescan Library & Duplicates
        </button>
      </div>

      {subTab === 'catalog' && (
        <div className="space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
            <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#78716C]" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title, author, category, or book ID..."
                aria-label="Search library catalog"
                className="min-h-[38px] w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              aria-label="Filter catalog status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as never)}
              className="min-h-[38px] w-full sm:w-auto rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Statuses ({books.length})</option>
              <option value="published">Published</option>
              <option value="archived">Archived (Merged)</option>
              <option value="removed">Reversibly Removed</option>
            </select>
          </div>

          {/* Bulk Operations Bar */}
          {canBulkManage && selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E3A8A]/40 bg-[#1E3A8A]/6 dark:bg-[#2563EB]/15 px-4 py-3">
              <span className="text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                {selectedIds.length} book(s) selected for batch action
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Bulk target category"
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value as BookCategory)}
                  className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#121316] px-2 py-1 text-xs"
                >
                  {BOOK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void handleBulkAction(() => ({ category: bulkCategory }), `Category -> ${bulkCategory}`)
                  }
                  className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3 py-1 text-xs font-medium text-white cursor-pointer"
                >
                  Set Category
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction(() => ({ isFeatured: true }), 'Mark Featured')}
                  className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-3 py-1 text-xs font-medium cursor-pointer"
                >
                  Mark Featured
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction(() => ({ catalogStatus: 'archived' }), 'Archive')}
                  className="rounded-lg border border-amber-400 px-3 py-1 text-xs font-medium text-amber-800 dark:text-amber-300 cursor-pointer"
                >
                  Archive Selected
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-xs text-[#57534E] underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Book List */}
          <div className="space-y-3">
            {filteredBooks.map((book) => {
              const status = book.catalogStatus ?? 'published';
              const isEditing = editingBookId === book.id;
              return (
                <article
                  key={book.id}
                  data-testid={`admin-book-${book.id}`}
                  className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 space-y-4"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    <div className="flex items-start gap-3">
                      {canBulkManage && (
                        <input
                          type="checkbox"
                          aria-label={`Select ${book.title}`}
                          checked={selectedIds.includes(book.id)}
                          onChange={() => toggleSelectBook(book.id)}
                          className="mt-1 h-4 w-4 rounded border-[#D6CEBE] accent-[#1E3A8A]"
                        />
                      )}
                      <CoverArtFrame src={book.coverArtUrl} title={book.title} author={book.author} size="sm" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-reading text-base font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                          {book.title}
                        </h3>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            status === 'published'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : status === 'archived'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                          }`}
                        >
                          {status}
                        </span>
                        {book.isFeatured && (
                          <span className="rounded-md bg-[#1E3A8A]/10 px-2 py-0.5 text-[10px] font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                            Featured
                          </span>
                        )}
                        {book.isRecommended && (
                          <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-800 dark:bg-purple-950/40 dark:text-purple-300">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                        {book.author} · {book.category} · {book.region} · {LANGUAGE_LABELS[book.sourceLanguage]} ·{' '}
                        {book.chapterCount} ch · {book.totalWords.toLocaleString()} words · Score {book.popularityScore}
                      </p>
                      <p className="text-xs text-[#57534E] dark:text-[#C7C4BA] line-clamp-2">
                        {book.synopsis}
                      </p>
                      {book.removalReason && (
                        <p className="text-[11px] text-amber-800 dark:text-amber-300">
                          Archive/Removal Note: {book.removalReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={savingId === book.id}
                        onClick={() => void handleToggleCuratedFlag(book, 'isFeatured')}
                        className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
                      >
                        <Sparkles className="inline h-3 w-3 mr-1" aria-hidden="true" />
                        {book.isFeatured ? 'Unfeature' : 'Feature'}
                      </button>
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingBookId(null) : startEditing(book))}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        <span>{isEditing ? 'Close' : 'Edit Metadata'}</span>
                      </button>
                      {status === 'published' ? (
                        <button
                          type="button"
                          onClick={() => setConfirmState({ type: 'remove-book', book })}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-900/60 px-2.5 py-1.5 text-[11px] font-medium text-red-700 dark:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={savingId === book.id}
                          onClick={() => void handleRestoreBook(book)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-medium text-white cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>Restore</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-4 space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">Title</label>
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">Author</label>
                          <input
                            type="text"
                            value={editAuthor}
                            onChange={(e) => setEditAuthor(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">Popularity Score</label>
                          <input
                            type="number"
                            value={editPopularity}
                            onChange={(e) => setEditPopularity(Number(e.target.value))}
                            className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">Category</label>
                          <select
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value as BookCategory)}
                            className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                          >
                            {BOOK_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">Region</label>
                          <select
                            value={editRegion}
                            onChange={(e) => setEditRegion(e.target.value as BookRegion)}
                            className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                          >
                            {BOOK_REGIONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#57534E]">Source Language</label>
                          <select
                            value={editLanguage}
                            onChange={(e) => setEditLanguage(e.target.value as LanguageCode)}
                            className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                          >
                            {Object.entries(LANGUAGE_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#57534E]">Synopsis</label>
                        <textarea
                          rows={2}
                          value={editSynopsis}
                          onChange={(e) => setEditSynopsis(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#57534E]">
                          Rights / Authorization Note
                        </label>
                        <input
                          type="text"
                          value={editAuthNote}
                          onChange={(e) => setEditAuthNote(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-4">
                        <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editFeatured}
                            onChange={(e) => setEditFeatured(e.target.checked)}
                          />
                          <span>Featured on Discover</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editRecommended}
                            onChange={(e) => setEditRecommended(e.target.checked)}
                          />
                          <span>Recommended Pick</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editNewRelease}
                            onChange={(e) => setEditNewRelease(e.target.checked)}
                          />
                          <span>New Release</span>
                        </label>
                      </div>

                      {genres.length > 0 && (
                        <div>
                          <p className="text-[11px] font-medium text-[#57534E] mb-1.5">Assigned Genre Tags</p>
                          <div className="flex flex-wrap gap-2">
                            {genres
                              .filter((g) => !g.isArchived)
                              .map((g) => {
                                const checked = editGenreIds.includes(g.id);
                                return (
                                  <button
                                    key={g.id}
                                    type="button"
                                    onClick={() =>
                                      setEditGenreIds((prev) =>
                                        checked ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                                      )
                                    }
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer ${
                                      checked
                                        ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 font-semibold text-[#1E3A8A] dark:text-[#93C5FD]'
                                        : 'border-[#E5DFD3] dark:border-[#2D3139] text-[#57534E]'
                                    }`}
                                  >
                                    {g.name}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-2">
                        <button
                          type="button"
                          disabled={savingId === book.id}
                          onClick={() => void handleSaveEdit()}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-1.5 text-xs font-medium text-white cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Save Metadata</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingBookId(null)}
                          className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'duplicates' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 flex items-start gap-3">
            <AlertCircle className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
              Duplicate detection compares normalized titles, authors, and canonical source URLs. Merging records compares both listings side-by-side first, appends unique chapters, remaps all bookmarks, preserves the highest reading progress, and reversibly archives the duplicate copy without deleting user data.
            </p>
          </div>

          {duplicates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CEBE] p-10 text-center text-xs text-[#57534E]">
              No duplicate book candidates detected across active catalog titles.
            </div>
          ) : (
            duplicates.map((pair) => (
              <div
                key={pair.key}
                data-testid={`duplicate-pair-${pair.key}`}
                className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      {pair.reason} · Similarity {Math.round(pair.similarityScore * 100)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({ type: 'merge-dup', pair, swapPrimary: false })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Merge into Record A</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({ type: 'merge-dup', pair, swapPrimary: true })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-3 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      <span>Merge into Record B</span>
                    </button>
                  </div>
                </div>

                {/* Side-by-side comparison */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {[
                    { label: 'Record A (Suggested Primary)', book: pair.primaryBook },
                    { label: 'Record B (Candidate Duplicate)', book: pair.duplicateBook },
                  ].map((side) => (
                    <div
                      key={side.label}
                      className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3.5 space-y-1.5"
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                        {side.label}
                      </p>
                      <p className="font-reading text-sm font-semibold">{side.book.title}</p>
                      <p className="text-xs text-[#57534E]">
                        {side.book.author} · {side.book.chapterCount} chapters ·{' '}
                        {side.book.totalWords.toLocaleString()} words
                      </p>
                      <p className="text-[11px] font-code text-[#78716C] truncate">
                        ID: {side.book.id} {side.book.sourceUrl ? `· ${side.book.sourceUrl}` : ''}
                      </p>
                      <p className="text-xs text-[#57534E] line-clamp-2">{side.book.synopsis}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmState)}
        title={
          confirmState?.type === 'remove-book'
            ? `Reversibly Remove "${confirmState.book?.title}"?`
            : 'Confirm Non-Destructive Duplicate Merge'
        }
        description={
          confirmState?.type === 'remove-book'
            ? 'The title will be hidden from the public Library catalog and marked as removed, while chapters and reader bookmarks stay intact for future restoration.'
            : `Unique chapters, bookmarks, and higher reading progress will be preserved and consolidated into the selected primary book. The duplicate listing will be reversibly archived.`
        }
        confirmLabel={
          confirmState?.type === 'remove-book' ? 'Remove from Public Catalog' : 'Confirm Merge'
        }
        danger={confirmState?.type === 'remove-book'}
        requireReason={confirmState?.type === 'remove-book'}
        reasonPlaceholder="Document reason for removing book from public catalog..."
        busy={Boolean(savingId)}
        onCancel={() => setConfirmState(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
