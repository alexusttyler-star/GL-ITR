import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  Globe,
  Layers,
  ListPlus,
  Plus,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { computeTagSentimentSummary, TAG_FAMILY_LABELS } from '../../shared/communityTags';
import { getBookAuthorNames } from '../../shared/homeDashboard';
import {
  LANGUAGE_LABELS,
  type BookCategory,
  type BookSummary,
  type CommunityTag,
  type LibraryShelfId,
  type SimilarBookRecommendation,
  type TagFamily,
  type TagSentimentVote,
  type UserBookShelfEntry,
  type WorkTagAssignment,
} from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import { api, getClientSessionId } from '../services/api';
import { CoverArtFrame } from './CoverArtFrame';

interface NovelDetailModalProps {
  book: BookSummary | null;
  allBooks: BookSummary[];
  communityTags: CommunityTag[];
  workTagAssignments: WorkTagAssignment[];
  onClose: () => void;
  onStartReading: (book: BookSummary) => void;
  onSelectBook: (book: BookSummary) => void;
  onSelectFilter: (filter: { tagId?: string; category?: BookCategory }) => void;
  onTagsChanged?: () => Promise<void> | void;
  onOpenAuth?: () => void;
}

const SHELF_LABELS: Record<LibraryShelfId, string> = {
  'currently-reading': 'Currently Reading',
  'want-to-read': 'Want to Read',
  completed: 'Completed',
};

export function NovelDetailModal({
  book,
  allBooks,
  communityTags,
  workTagAssignments,
  onClose,
  onStartReading,
  onSelectBook,
  onSelectFilter,
  onTagsChanged,
  onOpenAuth,
}: NovelDetailModalProps) {
  const { user } = useAuth();
  const myActorId = user?.uid ?? getClientSessionId();

  const [similarRecs, setSimilarRecs] = useState<SimilarBookRecommendation[]>([]);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [selectedSimilarBookId, setSelectedSimilarBookId] = useState('');
  const [similarReason, setSimilarReason] = useState('');
  const [addingSimilar, setAddingSimilar] = useState(false);

  const [shelves, setShelves] = useState<UserBookShelfEntry[]>([]);
  const [shelfSaving, setShelfSaving] = useState(false);

  const [showAddTagForm, setShowAddTagForm] = useState(false);
  const [newTagLabel, setNewTagLabel] = useState('');
  const [newTagFamily, setNewTagFamily] = useState<TagFamily>('theme');
  const [selectedExistingTagId, setSelectedExistingTagId] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!book) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [book, onClose]);

  useEffect(() => {
    if (!book) return;
    let active = true;
    setSimilarLoading(true);
    setFeedbackMsg(null);
    setShowAddTagForm(false);
    setSimilarReason('');

    const otherCandidates = allBooks.filter((b) => b.id !== book.id);
    setSelectedSimilarBookId(otherCandidates[0]?.id ?? '');

    void api
      .getSimilarBooks(book.id)
      .then((res) => {
        if (!active) return;
        setSimilarRecs(res.recommendations);
      })
      .catch(() => {
        if (!active) return;
        setSimilarRecs([]);
      })
      .finally(() => {
        if (active) setSimilarLoading(false);
      });

    if (user) {
      void api
        .getLibraryState()
        .then((res) => {
          if (active) setShelves(res.shelves);
        })
        .catch(() => {});
    } else {
      setShelves([]);
    }

    return () => {
      active = false;
    };
  }, [book?.id, allBooks, user]);

  const tagById = useMemo(() => new Map(communityTags.map((t) => [t.id, t])), [communityTags]);
  const bookById = useMemo(() => new Map(allBooks.map((b) => [b.id, b])), [allBooks]);

  const approvedTags = useMemo(
    () => communityTags.filter((t) => t.status === 'approved' && !t.isAdultExplicit),
    [communityTags]
  );

  useEffect(() => {
    if (!selectedExistingTagId && approvedTags.length > 0) {
      setSelectedExistingTagId(approvedTags[0].id);
    }
  }, [approvedTags, selectedExistingTagId]);

  if (!book) return null;

  const authorNames = getBookAuthorNames(book);
  const currentShelf = shelves.find((s) => s.bookId === book.id)?.shelf ?? '';
  const hasProgress =
    book.progress.percentComplete > 0 ||
    book.progress.paragraphIndex > 0 ||
    book.progress.chapterNumber > 1;

  const bookAssignments = workTagAssignments.filter((a) => {
    if (a.bookId !== book.id) return false;
    const t = tagById.get(a.tagId);
    return Boolean(t && t.status === 'approved');
  });

  const candidateSimilarBooks = allBooks.filter((b) => b.id !== book.id);

  const handleShelfChange = async (nextShelf: string) => {
    if (!user) {
      setFeedbackMsg('Sign in to save this novel to custom library shelves.');
      onOpenAuth?.();
      return;
    }
    setShelfSaving(true);
    setFeedbackMsg(null);
    try {
      const value = (nextShelf || null) as LibraryShelfId | null;
      const res = await api.setBookShelf(book.id, value);
      setShelves(res.shelves);
      setFeedbackMsg(
        value ? `Saved to "${SHELF_LABELS[value]}" shelf.` : 'Removed from custom shelf.'
      );
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Could not update shelf.');
    } finally {
      setShelfSaving(false);
    }
  };

  const handleVoteTag = async (tagId: string, vote: TagSentimentVote) => {
    try {
      await api.voteOnWorkTag(book.id, tagId, vote);
      await onTagsChanged?.();
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Could not record vote.');
    }
  };

  const handleApplyExistingTag = async () => {
    if (!selectedExistingTagId) return;
    setFeedbackMsg(null);
    try {
      await api.applyTagToWork(book.id, selectedExistingTagId);
      await onTagsChanged?.();
      setFeedbackMsg('Tag added to this novel.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Could not apply tag.');
    }
  };

  const handleSuggestNewTag = async (e: FormEvent) => {
    e.preventDefault();
    const label = newTagLabel.trim();
    if (!label) return;
    setFeedbackMsg(null);
    try {
      const res = await api.suggestCommunityTag({
        label,
        family: newTagFamily,
        description: `${label} tag linked to ${book.title}.`,
        requestedAdultExplicit: false,
        bookId: book.id,
      });
      setNewTagLabel('');
      setShowAddTagForm(false);
      await onTagsChanged?.();
      setFeedbackMsg(
        res.tag.status === 'approved'
          ? `Tag "${res.tag.label}" added and linked across matching books.`
          : `Tag "${res.tag.label}" submitted to moderation.`
      );
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Could not add tag.');
    }
  };

  const handleAddSimilar = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSimilarBookId) return;
    setAddingSimilar(true);
    setFeedbackMsg(null);
    try {
      const res = await api.addSimilarBook(book.id, {
        similarBookId: selectedSimilarBookId,
        reason: similarReason.trim() || 'Shared atmosphere, genre craft, and reading appeal.',
      });
      setSimilarRecs(res.recommendations);
      setSimilarReason('');
      setFeedbackMsg('Added to reader-curated Similar Novels list.');
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Could not add similar novel.');
    } finally {
      setAddingSimilar(false);
    }
  };

  const handleVoteSimilar = async (recId: string) => {
    try {
      const res = await api.voteSimilarBook(book.id, recId);
      setSimilarRecs(res.recommendations);
    } catch (err) {
      setFeedbackMsg(err instanceof Error ? err.message : 'Could not update vote.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${book.title}`}
      data-testid="novel-detail-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col w-full max-w-3xl max-h-[92vh] sm:max-h-[90vh] overflow-hidden rounded-t-2xl sm:rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] shadow-2xl"
      >
        {/* Pinned Header Bar */}
        <div className="shrink-0 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] px-5 pt-2.5 pb-3 sm:px-6 sm:py-3.5">
          <div
            className="mx-auto mb-2 h-1 w-10 rounded-full bg-[#D6CEBE] dark:bg-[#2F3542] sm:hidden"
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                <span>{LANGUAGE_LABELS[book.sourceLanguage]}</span>
                <span aria-hidden="true">·</span>
                <span>{book.region}</span>
                {book.completionStatus && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{book.completionStatus}</span>
                  </>
                )}
              </div>
              <h2 className="font-reading text-lg sm:text-xl font-semibold leading-snug text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] truncate">
                {book.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close novel details"
              data-testid="detail-close-btn"
              className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] inline-flex items-center justify-center rounded-lg text-[#57534E] dark:text-[#9CA3AF] hover:bg-[#F3EFE8] dark:hover:bg-[#1E222B] shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-6 space-y-6">
        {/* Hero Overview */}
        <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-5 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] pb-5">
          <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 min-w-0 flex-1 w-full">
            <CoverArtFrame
              src={book.coverArtUrl}
              title={book.title}
              author={book.author}
              size="lg"
              className="mx-auto sm:mx-0"
            />
            <div className="min-w-0 flex-1 space-y-2">

              <p className="text-xs sm:text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                Author:{' '}
                <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB]">
                  {authorNames.translated}
                </span>
                {authorNames.original && (
                  <span className="ml-1.5 text-[#78716C] dark:text-[#9CA3AF]">
                    ({authorNames.original})
                  </span>
                )}
              </p>

              {/* 4-Stat Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs tabular-nums">
                <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#181B22] px-2.5 py-1.5">
                  <span className="block text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                    Chapters
                  </span>
                  <span className="font-code font-semibold text-[#1C1917] dark:text-[#F1F3F5]">
                    {book.chapterCount}
                  </span>
                </div>
                <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#181B22] px-2.5 py-1.5">
                  <span className="block text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                    Rating
                  </span>
                  <span className="font-code font-semibold inline-flex items-center gap-1 text-[#1C1917] dark:text-[#F1F3F5]">
                    <Star className="h-3 w-3 text-amber-500 fill-amber-500" aria-hidden="true" />
                    {typeof book.averageRating === 'number'
                      ? `${book.averageRating.toFixed(1)}`
                      : '—'}
                  </span>
                </div>
                <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#181B22] px-2.5 py-1.5">
                  <span className="block text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                    Reviews
                  </span>
                  <span className="font-code font-semibold text-[#1C1917] dark:text-[#F1F3F5]">
                    {book.ratingCount ?? 0}
                  </span>
                </div>
                <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#181B22] px-2.5 py-1.5">
                  <span className="block text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                    Progress
                  </span>
                  <span className="font-code font-semibold text-[#1C1917] dark:text-[#F1F3F5]">
                    {hasProgress ? `${book.progress.percentComplete}%` : 'Unread'}
                  </span>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartReading(book);
                  }}
                  data-testid="detail-start-reading-btn"
                  className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {hasProgress ? `Resume Ch. ${book.progress.chapterNumber}` : 'Start Reading'}
                  </span>
                </button>

                <select
                  aria-label="Add to shelf"
                  disabled={shelfSaving}
                  value={currentShelf}
                  onChange={(e) => void handleShelfChange(e.target.value)}
                  data-testid="detail-shelf-select"
                  className="min-h-[44px] sm:min-h-[38px] rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#181B22] px-3 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] cursor-pointer"
                >
                  <option value="">+ Add to Shelf</option>
                  <option value="currently-reading">Shelf: Currently Reading</option>
                  <option value="want-to-read">Shelf: Want to Read</option>
                  <option value="completed">Shelf: Completed</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {feedbackMsg && (
          <p
            role="status"
            className="rounded-lg border border-[#2563EB]/30 bg-[#2563EB]/10 px-3 py-2 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD]"
          >
            {feedbackMsg}
          </p>
        )}

        {/* Synopsis */}
        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#9CA3AF]">
            Synopsis
          </h3>
          <p className="text-sm leading-relaxed text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#D1D5DB]">
            {book.synopsis}
          </p>
        </section>

        {/* Categories & Tags with Click-to-Filter & Per-Book Tagging */}
        <section
          data-testid="detail-tags-section"
          className="space-y-3 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] pt-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#9CA3AF]">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Categories &amp; Community Tags</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowAddTagForm((p) => !p)}
              data-testid="detail-suggest-tag-toggle"
              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#181B22] px-2.5 py-1 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showAddTagForm ? 'Cancel' : 'Suggest / Apply Tag'}</span>
            </button>
          </div>

          {/* Clickable Category Filter Button */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectFilter({ category: book.category });
              }}
              data-testid={`detail-category-filter-${book.category}`}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/40 bg-[#2563EB]/10 px-3 py-1 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#2563EB]/20 cursor-pointer"
            >
              <Globe className="h-3 w-3" aria-hidden="true" />
              <span>{book.category}</span>
            </button>

            {bookAssignments.map((assign) => {
              const t = tagById.get(assign.tagId);
              if (!t) return null;
              const summary = computeTagSentimentSummary(assign.blueVotes, assign.redVotes);
              const myVote = assign.userVotes[myActorId];
              return (
                <div
                  key={assign.id}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#181B22] px-2 py-1 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectFilter({ tagId: t.id });
                    }}
                    data-testid={`detail-tag-filter-${t.slug}`}
                    className="font-medium text-[#1C1917] dark:text-[#E5E7EB] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:underline cursor-pointer"
                  >
                    {t.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleVoteTag(t.id, 'blue')}
                    aria-label={`Endorse ${t.label}`}
                    style={
                      myVote === 'blue'
                        ? { color: '#2563EB', fontWeight: 700 }
                        : { color: '#6B7280' }
                    }
                    className="inline-flex items-center gap-0.5 px-1 cursor-pointer"
                  >
                    <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                    <span className="font-code text-[10px] tabular-nums">
                      {summary.bluePercent}%
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleVoteTag(t.id, 'red')}
                    aria-label={`Dispute ${t.label}`}
                    style={
                      myVote === 'red'
                        ? { color: '#DC2626', fontWeight: 700 }
                        : { color: '#6B7280' }
                    }
                    className="inline-flex items-center gap-0.5 px-1 cursor-pointer"
                  >
                    <ThumbsDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          {showAddTagForm && (
            <div
              data-testid="detail-tag-form"
              className="rounded-xl border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#181B22] p-3.5 space-y-3 text-xs"
            >
              {approvedTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Choose existing community tag"
                    value={selectedExistingTagId}
                    onChange={(e) => setSelectedExistingTagId(e.target.value)}
                    className="min-h-[38px] flex-1 min-w-[180px] rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2.5 py-1.5 text-xs"
                  >
                    {approvedTags.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} ({TAG_FAMILY_LABELS[t.family]})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleApplyExistingTag()}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-[#2563EB] px-3 py-1.5 font-medium text-[#2563EB] dark:text-[#60A5FA] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Apply Existing Tag</span>
                  </button>
                </div>
              )}

              <form onSubmit={(e) => void handleSuggestNewTag(e)} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newTagLabel}
                  onChange={(e) => setNewTagLabel(e.target.value)}
                  placeholder="Create & apply new tag (e.g., Time Loop)"
                  data-testid="detail-new-tag-input"
                  className="min-h-[38px] flex-1 min-w-[180px] rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2.5 py-1.5 text-xs"
                />
                <select
                  aria-label="New tag family"
                  value={newTagFamily}
                  onChange={(e) => setNewTagFamily(e.target.value as TagFamily)}
                  className="min-h-[38px] rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2.5 py-1.5 text-xs"
                >
                  {Object.entries(TAG_FAMILY_LABELS).map(([fam, lbl]) => (
                    <option key={fam} value={fam}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!newTagLabel.trim()}
                  data-testid="detail-new-tag-submit"
                  className="min-h-[38px] rounded-lg bg-[#2563EB] px-3.5 py-1.5 font-semibold text-white disabled:opacity-45 cursor-pointer"
                >
                  Add Tag to Book
                </button>
              </form>
            </div>
          )}
        </section>

        {/* User-Curated Similar Novels List */}
        <section
          data-testid="detail-similar-section"
          className="space-y-3 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] pt-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#9CA3AF]">
              <Sparkles className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>Similar Novels (Reader Curated)</span>
            </h3>
            <span className="font-code text-[11px] text-[#78716C] dark:text-[#9CA3AF] tabular-nums">
              {similarRecs.length} listed
            </span>
          </div>

          {similarLoading ? (
            <div className="h-20 animate-pulse rounded-xl bg-[#E5DFD3]/40 dark:bg-[#181B22]" />
          ) : similarRecs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#D6CEBE] dark:border-[#262A34] px-3 py-4 text-center text-xs text-[#57534E] dark:text-[#9CA3AF]">
              No similar novels recommended yet. Add the first recommendation below!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="similar-books-list">
              {similarRecs.map((rec) => {
                const targetBook = bookById.get(rec.similarBookId);
                if (!targetBook) return null;
                const upvoted = rec.upvoterUids.includes(myActorId);
                return (
                  <div
                    key={rec.id}
                    data-testid={`similar-book-card-${targetBook.id}`}
                    className="flex gap-3 rounded-xl border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#181B22] p-3"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectBook(targetBook)}
                      className="shrink-0 cursor-pointer"
                      aria-label={`Inspect ${targetBook.title}`}
                    >
                      <CoverArtFrame
                        src={targetBook.coverArtUrl}
                        title={targetBook.title}
                        author={targetBook.author}
                        size="sm"
                      />
                    </button>
                    <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectBook(targetBook)}
                          className="block w-full text-left font-reading text-sm font-semibold leading-snug text-[#1C1917] dark:text-[#F1F3F5] hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          <span className="block truncate">{targetBook.title}</span>
                        </button>
                        <p className="text-[11px] leading-relaxed text-[#57534E] dark:text-[#9CA3AF] line-clamp-2 mt-1">
                          “{rec.reason}”
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-[#78716C] dark:text-[#9CA3AF]">
                          By {rec.recommendedByName}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleVoteSimilar(rec.id)}
                          data-testid={`vote-similar-${rec.id}`}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-code text-[11px] tabular-nums cursor-pointer ${
                            upvoted
                              ? 'border-[#2563EB] bg-[#2563EB] text-white'
                              : 'border-[#E5DFD3] dark:border-[#262A34] text-[#57534E] dark:text-[#9CA3AF]'
                          }`}
                        >
                          <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                          <span>{rec.upvoterUids.length}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add Similar Novel Form */}
          {candidateSimilarBooks.length > 0 && (
            <form
              onSubmit={(e) => void handleAddSimilar(e)}
              data-testid="add-similar-book-form"
              className="rounded-xl border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#181B22] p-3.5 space-y-2.5 text-xs"
            >
              <p className="flex items-center gap-1.5 font-semibold text-[#1C1917] dark:text-[#F1F3F5]">
                <ListPlus className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>Recommend a Similar Novel</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Select similar novel"
                  value={selectedSimilarBookId}
                  onChange={(e) => setSelectedSimilarBookId(e.target.value)}
                  data-testid="similar-book-select"
                  className="min-h-[38px] rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2.5 py-1.5 text-xs"
                >
                  {candidateSimilarBooks.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.title} ({candidate.category})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={similarReason}
                  onChange={(e) => setSimilarReason(e.target.value)}
                  placeholder="Why are they similar? (tone, magic system, pacing...)"
                  data-testid="similar-reason-input"
                  className="min-h-[38px] rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={addingSimilar || !selectedSimilarBookId}
                  data-testid="add-similar-submit-btn"
                  className="min-h-[38px] rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-45 cursor-pointer"
                >
                  {addingSimilar ? 'Adding...' : 'Add to Similar List'}
                </button>
              </div>
            </form>
          )}
        </section>
        </div>
      </div>
    </div>
  );
}
