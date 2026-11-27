import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Compass,
  EyeOff,
  Filter,
  Flag,
  Info,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  computeTagSentimentSummary,
  TAG_FAMILY_LABELS,
} from '../../shared/communityTags';
import {
  createSeedCountryOrigins,
  createSeedCulturalSubgenres,
  createSeedRegionGroupings,
  createSeedTropeTags,
  createSeedUniversalGenres,
} from '../../shared/genreTaxonomy';
import {
  filterAndSortCatalog,
  type DiscoverySortTab,
} from '../../shared/recommendations';
import {
  BOOK_CATEGORIES,
  LANGUAGE_LABELS,
  WORK_FORMATS,
  WORK_FORMAT_LABELS,
  type BookCategory,
  type BookSummary,
  type CatalogSortDir,
  type CommunityTag,
  type CountryOriginRecord,
  type CulturalSubgenreRecord,
  type LanguageCode,
  type RegionGroupingRecord,
  type TagFamily,
  type TagSentimentVote,
  type TasteSurveyProfile,
  type TropeTagRecord,
  type UniversalGenreRecord,
  type UserSettings,
  type WorkFormat,
  type WorkTagAssignment,
} from '../../shared/types';
import { api, getClientSessionId } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { CoverArtFrame } from './CoverArtFrame';

interface DiscoverViewProps {
  books: BookSummary[];
  loading: boolean;
  initialTab?: DiscoverySortTab;
  initialTagId?: string | null;
  initialCategory?: BookCategory | null;
  onConsumeInitialFilter?: () => void;
  onTabChange?: (tab: DiscoverySortTab) => void;
  communityTags?: CommunityTag[];
  workTagAssignments?: WorkTagAssignment[];
  tasteProfile?: TasteSurveyProfile | null;
  settings?: UserSettings;
  onUpdateSettings?: (patch: Partial<UserSettings>) => Promise<void>;
  onOpenTasteSurvey?: () => void;
  onOpenAdultGate?: () => void;
  onTagsChanged?: () => Promise<void> | void;
  onOpenBook: (book: BookSummary) => void;
  onOpenDetail?: (book: BookSummary) => void;
  onOpenImport?: () => void;
}

const SORT_TABS: Array<{ id: DiscoverySortTab; label: string }> = [
  { id: 'popular', label: 'Popular' },
  { id: 'trending', label: 'Trending' },
  { id: 'new', label: 'New' },
  { id: 'rating', label: 'Rating' },
  { id: 'chapters', label: 'Chapters' },
  { id: 'recommended', label: 'For You' },
];

export function DiscoverView({
  books,
  loading,
  initialTab = 'popular',
  initialTagId = null,
  initialCategory = null,
  onConsumeInitialFilter,
  onTabChange,
  communityTags = [],
  workTagAssignments = [],
  tasteProfile = null,
  settings,
  onUpdateSettings,
  onOpenTasteSurvey,
  onOpenAdultGate,
  onTagsChanged,
  onOpenBook,
  onOpenDetail,
}: DiscoverViewProps) {
  const { user } = useAuth();
  const myActorId = user?.uid ?? getClientSessionId();

  const [universalGenres, setUniversalGenres] = useState<UniversalGenreRecord[]>(() =>
    createSeedUniversalGenres()
  );
  const [culturalSubgenres, setCulturalSubgenres] = useState<CulturalSubgenreRecord[]>(() =>
    createSeedCulturalSubgenres()
  );
  const [tropeTags, setTropeTags] = useState<TropeTagRecord[]>(() => createSeedTropeTags());
  const [countryOrigins, setCountryOrigins] = useState<CountryOriginRecord[]>(() =>
    createSeedCountryOrigins()
  );
  const [regionGroupings, setRegionGroupings] = useState<RegionGroupingRecord[]>(() =>
    createSeedRegionGroupings()
  );

  // Advanced Novel Finder states
  const [searchQuery, setSearchQuery] = useState('');
  const [descriptionOnly, setDescriptionOnly] = useState(false);
  const [catalogMode, setCatalogMode] = useState<DiscoverySortTab>(initialTab);
  const [sortDir, setSortDir] = useState<CatalogSortDir>('desc');

  const [selectedCategories, setSelectedCategories] = useState<BookCategory[]>([]);
  const [selectedUniversalIds, setSelectedUniversalIds] = useState<string[]>([]);
  const [selectedWorkFormat, setSelectedWorkFormat] = useState<'all' | WorkFormat>('all');
  const [taxonomySearch, setTaxonomySearch] = useState('');
  const [genreLogic, setGenreLogic] = useState<'and' | 'or'>('or');

  const [selectedCommunityTagIds, setSelectedCommunityTagIds] = useState<string[]>([]);
  const [excludedCommunityTagIds, setExcludedCommunityTagIds] = useState<string[]>([]);
  const [tagLogic, setTagLogic] = useState<'and' | 'or'>('and');

  const [minChapters, setMinChapters] = useState<number>(0);
  const [minRating, setMinRating] = useState<number>(0);
  const [minReviews, setMinReviews] = useState<number>(0);

  const [selectedSubgenreId, setSelectedSubgenreId] = useState<string>('all');
  const [selectedTropeIds, setSelectedTropeIds] = useState<string[]>([]);
  const [selectedRegionGroupingId, setSelectedRegionGroupingId] = useState<string>('all');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('all');
  const [selectedLanguage, setSelectedLanguage] = useState<'all' | LanguageCode>('all');
  const [selectedTranslationLanguage, setSelectedTranslationLanguage] = useState<
    'all' | LanguageCode
  >('all');
  const [selectedCompletion, setSelectedCompletion] = useState<
    'all' | 'ongoing' | 'completed' | 'hiatus'
  >('all');

  useEffect(() => {
    setCatalogMode(initialTab);
  }, [initialTab]);

  // Apply cross-linked tag or category preset from NovelDetailModal / Library Recently Read
  useEffect(() => {
    if (!initialTagId && !initialCategory) return;
    if (initialTagId) {
      setExcludedCommunityTagIds((prev) => prev.filter((id) => id !== initialTagId));
      setSelectedCommunityTagIds([initialTagId]);
    }
    if (initialCategory) {
      setSelectedCategories([initialCategory]);
    }
    setDesktopFilterOpen(true);
    onConsumeInitialFilter?.();
  }, [initialTagId, initialCategory, onConsumeInitialFilter]);

  const [desktopFilterOpen, setDesktopFilterOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [tagActionFeedback, setTagActionFeedback] = useState<string | null>(null);
  const [expandedTagBookId, setExpandedTagBookId] = useState<string | null>(null);
  const [applyTagByBook, setApplyTagByBook] = useState<Record<string, string>>({});

  // Per-book Suggest & Apply Tag form states
  const [bookSuggestLabel, setBookSuggestLabel] = useState<Record<string, string>>({});
  const [bookSuggestFamily, setBookSuggestFamily] = useState<Record<string, TagFamily>>({});
  const [bookSuggestAdult, setBookSuggestAdult] = useState<Record<string, boolean>>({});
  const [bookSuggestBusy, setBookSuggestBusy] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void api
      .getTaxonomy()
      .then((res) => {
        if (!active) return;
        setUniversalGenres(res.universalGenres);
        setCulturalSubgenres(res.culturalSubgenres);
        setTropeTags(res.tropeTags);
        setCountryOrigins(res.countryOrigins);
        setRegionGroupings(res.regionGroupings);
      })
      .catch(() => {
        // Seed taxonomy fallback already initialized
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mobileFilterOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileFilterOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileFilterOpen]);

  const approvedTags = useMemo(
    () =>
      communityTags.filter((t) => {
        if (t.status !== 'approved') return false;
        if (
          t.isAdultExplicit &&
          !(
            settings?.adultContentGate?.selfAttested &&
            settings?.adultContentGate?.showExplicitContent
          )
        ) {
          return false;
        }
        return true;
      }),
    [communityTags, settings?.adultContentGate]
  );

  const tagById = useMemo(
    () => new Map(communityTags.map((t) => [t.id, t])),
    [communityTags]
  );

  const hiddenTagSet = useMemo(
    () => new Set(settings?.hiddenTagIds ?? []),
    [settings?.hiddenTagIds]
  );

  const subgenreById = useMemo(
    () => new Map(culturalSubgenres.map((sg) => [sg.id, sg])),
    [culturalSubgenres]
  );

  const universalById = useMemo(
    () => new Map(universalGenres.map((ug) => [ug.id, ug])),
    [universalGenres]
  );

  const filteredCategoriesList = useMemo(() => {
    const q = taxonomySearch.trim().toLowerCase();
    if (!q) return BOOK_CATEGORIES;
    return BOOK_CATEGORIES.filter((cat) => cat.toLowerCase().includes(q));
  }, [taxonomySearch]);

  const filteredUniversalGenres = useMemo(() => {
    const q = taxonomySearch.trim().toLowerCase();
    if (!q) return universalGenres;
    return universalGenres.filter((ug) => ug.name.toLowerCase().includes(q));
  }, [taxonomySearch, universalGenres]);

  const filteredCatalog = useMemo(() => {
    const base = filterAndSortCatalog(books, {
      tab: catalogMode,
      sortDir,
      category: 'all',
      selectedCategories,
      selectedUniversalGenreIds: selectedUniversalIds,
      genreLogic,
      region: 'all',
      language: selectedLanguage,
      translationLanguage: selectedTranslationLanguage,
      workFormat: selectedWorkFormat,
      completionStatus: selectedCompletion,
      searchQuery,
      descriptionOnly,
      selectedTagIds: selectedCommunityTagIds,
      excludedTagIds: excludedCommunityTagIds,
      tagLogic,
      minChapters: minChapters > 0 ? minChapters : undefined,
      minRating: minRating > 0 ? minRating : undefined,
      minReviews: minReviews > 0 ? minReviews : undefined,
      hiddenTagIds: settings?.hiddenTagIds,
      tags: communityTags,
      workTagAssignments,
      adultContentGate: settings?.adultContentGate,
      tasteProfile,
      disablePersonalization: settings?.disablePersonalization,
    });

    const allowedCountriesInRegion =
      selectedRegionGroupingId === 'all'
        ? null
        : new Set(
            countryOrigins
              .filter((c) => c.regionGroupingId === selectedRegionGroupingId)
              .map((c) => c.code)
          );
    const selectedRegionObj =
      selectedRegionGroupingId === 'all'
        ? null
        : regionGroupings.find((r) => r.id === selectedRegionGroupingId) ?? null;

    return base.filter((book) => {
      if (selectedSubgenreId !== 'all') {
        const bookSubs = book.culturalSubgenreIds ?? [];
        const matchedObj = subgenreById.get(selectedSubgenreId);
        const matchesSub =
          bookSubs.includes(selectedSubgenreId) ||
          (matchedObj?.legacyCategory && book.category === matchedObj.legacyCategory);
        if (!matchesSub) return false;
      }
      if (selectedTropeIds.length > 0) {
        const bookTropes = book.tropeIds ?? [];
        if (!selectedTropeIds.every((id) => bookTropes.includes(id))) {
          return false;
        }
      }
      if (selectedCountryCode !== 'all') {
        if (book.countryOfOriginCode !== selectedCountryCode) return false;
      }
      if (allowedCountriesInRegion) {
        const matchesCountry =
          book.countryOfOriginCode && allowedCountriesInRegion.has(book.countryOfOriginCode);
        const matchesLegacy =
          selectedRegionObj?.legacyRegion && book.region === selectedRegionObj.legacyRegion;
        if (!matchesCountry && !matchesLegacy) return false;
      }
      return true;
    });
  }, [
    books,
    catalogMode,
    sortDir,
    searchQuery,
    descriptionOnly,
    selectedCategories,
    selectedUniversalIds,
    genreLogic,
    selectedLanguage,
    selectedTranslationLanguage,
    selectedWorkFormat,
    selectedCommunityTagIds,
    excludedCommunityTagIds,
    tagLogic,
    minChapters,
    minRating,
    minReviews,
    settings?.hiddenTagIds,
    settings?.adultContentGate,
    settings?.disablePersonalization,
    communityTags,
    workTagAssignments,
    tasteProfile,
    selectedSubgenreId,
    selectedTropeIds,
    selectedRegionGroupingId,
    selectedCountryCode,
    selectedCompletion,
    countryOrigins,
    regionGroupings,
    subgenreById,
  ]);

  const activeFilterCount =
    (catalogMode !== 'popular' ? 1 : 0) +
    (sortDir !== 'desc' ? 1 : 0) +
    (selectedWorkFormat !== 'all' ? 1 : 0) +
    selectedCategories.length +
    selectedUniversalIds.length +
    (selectedSubgenreId !== 'all' ? 1 : 0) +
    selectedTropeIds.length +
    (selectedRegionGroupingId !== 'all' ? 1 : 0) +
    (selectedCountryCode !== 'all' ? 1 : 0) +
    (selectedLanguage !== 'all' ? 1 : 0) +
    (selectedTranslationLanguage !== 'all' ? 1 : 0) +
    (selectedCompletion !== 'all' ? 1 : 0) +
    selectedCommunityTagIds.length +
    excludedCommunityTagIds.length +
    (minChapters > 0 ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (minReviews > 0 ? 1 : 0) +
    (descriptionOnly ? 1 : 0);

  const resetAllFilters = () => {
    setCatalogMode('popular');
    onTabChange?.('popular');
    setSortDir('desc');
    setSearchQuery('');
    setTaxonomySearch('');
    setDescriptionOnly(false);
    setSelectedWorkFormat('all');
    setSelectedCategories([]);
    setSelectedUniversalIds([]);
    setGenreLogic('or');
    setSelectedCommunityTagIds([]);
    setExcludedCommunityTagIds([]);
    setTagLogic('and');
    setMinChapters(0);
    setMinRating(0);
    setMinReviews(0);
    setSelectedSubgenreId('all');
    setSelectedTropeIds([]);
    setSelectedRegionGroupingId('all');
    setSelectedCountryCode('all');
    setSelectedLanguage('all');
    setSelectedTranslationLanguage('all');
    setSelectedCompletion('all');
  };

  const toggleCategory = (cat: BookCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  };

  const toggleUniversal = (id: string) => {
    setSelectedUniversalIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleTrope = (id: string) => {
    setSelectedTropeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleCommunityTag = (id: string) => {
    setExcludedCommunityTagIds((prev) => prev.filter((item) => item !== id));
    setSelectedCommunityTagIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleExcludeTag = (id: string) => {
    setSelectedCommunityTagIds((prev) => prev.filter((item) => item !== id));
    setExcludedCommunityTagIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBookSuggestTag = async (bookId: string) => {
    const label = (bookSuggestLabel[bookId] ?? '').trim();
    if (!label) return;
    setBookSuggestBusy(bookId);
    setTagActionFeedback(null);
    try {
      const res = await api.suggestCommunityTag({
        label,
        family: bookSuggestFamily[bookId] ?? 'theme',
        description: `${label} reader tag.`,
        requestedAdultExplicit: Boolean(bookSuggestAdult[bookId]),
        bookId,
      });
      setBookSuggestLabel((prev) => ({ ...prev, [bookId]: '' }));
      setTagActionFeedback(
        res.tag.status === 'approved'
          ? `Tag "${res.tag.label}" added and linked in Advanced Search.`
          : `Tag "${res.tag.label}" submitted to Admin moderation queue.`
      );
      await onTagsChanged?.();
    } catch (err) {
      setTagActionFeedback(err instanceof Error ? err.message : 'Could not suggest tag.');
    } finally {
      setBookSuggestBusy(null);
    }
  };

  const handleApplyTag = async (bookId: string) => {
    const tagId = applyTagByBook[bookId] || approvedTags[0]?.id;
    if (!tagId) return;
    try {
      await api.applyTagToWork(bookId, tagId);
      setTagActionFeedback('Tag applied to work and indexed in Advanced Search.');
      await onTagsChanged?.();
    } catch (err) {
      setTagActionFeedback(err instanceof Error ? err.message : 'Failed to apply tag.');
    }
  };

  const handleVoteTag = async (bookId: string, tagId: string, vote: TagSentimentVote) => {
    try {
      await api.voteOnWorkTag(bookId, tagId, vote);
      await onTagsChanged?.();
    } catch (err) {
      setTagActionFeedback(err instanceof Error ? err.message : 'Tag vote failed.');
    }
  };

  const handleHideTag = async (tagId: string) => {
    try {
      const nextHidden = Array.from(new Set([...(settings?.hiddenTagIds ?? []), tagId]));
      if (onUpdateSettings) {
        await onUpdateSettings({ hiddenTagIds: nextHidden });
      } else {
        await api.updateSettings({ hiddenTagIds: nextHidden });
      }
      setTagActionFeedback('Tag hidden from your discovery feeds.');
    } catch {
      // Ignore
    }
  };

  const handleReportTag = async (bookId: string, tagId: string) => {
    try {
      await api.reportWorkTag(
        bookId,
        tagId,
        'Misapplied or inaccurate tag on this work'
      );
      setTagActionFeedback('Tag report queued for moderator review.');
    } catch (err) {
      setTagActionFeedback(err instanceof Error ? err.message : 'Failed to report tag.');
    }
  };

  const filterPanelContent = (
    <div className="space-y-5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
          Novel Finder Filters
        </span>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-[11px] font-medium text-[#1E3A8A] dark:text-[#60A5FA] underline cursor-pointer"
          >
            Reset ({activeFilterCount})
          </button>
        )}
      </div>

      {/* Merged Sort, Search Scope & Personalization Options */}
      <div
        data-testid="discover-filter-sort-options"
        className="space-y-2.5 pb-3 border-b border-[#E5DFD3] dark:border-[#262A34]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
            Sort &amp; Ordering
          </span>
          <button
            type="button"
            onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
            data-testid="discover-sort-dir-toggle"
            className="min-h-[32px] inline-flex items-center gap-1 rounded-md border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2 py-1 text-[11px] font-medium text-[#57534E] dark:text-[#9CA3AF] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap cursor-pointer"
          >
            <ArrowDownUp className="h-3 w-3" aria-hidden="true" />
            <span>{sortDir === 'desc' ? 'High → Low' : 'Low → High'}</span>
          </button>
        </div>

        <div
          role="group"
          aria-label="Sort catalog"
          className="grid grid-cols-3 gap-1.5"
        >
          {SORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setCatalogMode(tab.id);
                onTabChange?.(tab.id);
              }}
              aria-pressed={catalogMode === tab.id}
              data-testid={`discover-tab-${tab.id}`}
              className={`min-h-[36px] sm:min-h-[32px] rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                catalogMode === tab.id
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                  : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5 pt-0.5">
          <button
            type="button"
            aria-pressed={descriptionOnly}
            onClick={() => setDescriptionOnly((prev) => !prev)}
            data-testid="discover-description-only-toggle"
            className={`min-h-[36px] sm:min-h-[32px] rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
              descriptionOnly
                ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
            }`}
          >
            Description Only
          </button>

          {onOpenTasteSurvey && (
            <button
              type="button"
              onClick={onOpenTasteSurvey}
              data-testid="discover-my-taste-btn"
              className="min-h-[36px] sm:min-h-[32px] inline-flex items-center gap-1 rounded-md border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1 text-[11px] font-medium text-[#1E3A8A] dark:text-[#60A5FA] whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>My Taste</span>
            </button>
          )}

          {onUpdateSettings && (
            <button
              type="button"
              onClick={() =>
                void onUpdateSettings({
                  disablePersonalization: !settings?.disablePersonalization,
                })
              }
              data-testid="discover-personalization-toggle"
              className={`min-h-[36px] sm:min-h-[32px] rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                !settings?.disablePersonalization
                  ? 'border-[#1E3A8A]/40 bg-[#1E3A8A]/8 text-[#1E3A8A] dark:border-[#3B82F6]/50 dark:bg-[#3B82F6]/15 dark:text-[#93C5FD]'
                  : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
              }`}
            >
              {settings?.disablePersonalization ? 'Personalization: Off' : 'Personalization: On'}
            </button>
          )}

          {onOpenAdultGate && (
            <button
              type="button"
              onClick={onOpenAdultGate}
              data-testid="discover-adult-gate-btn"
              className="min-h-[36px] sm:min-h-[32px] inline-flex items-center gap-1 rounded-md border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1 text-[11px] font-medium text-[#57534E] dark:text-[#9CA3AF] whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>
                {settings?.adultContentGate?.selfAttested &&
                settings?.adultContentGate?.showExplicitContent
                  ? '18+ Explicit: Shown'
                  : '18+ Explicit: Hidden'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Numeric Thresholds: Min Chapters, Min Rating, Min Reviews */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label htmlFor="discover-min-chapters" className="block text-[10px] text-[#57534E] dark:text-[#9CA3AF] mb-1">
            Min Ch.
          </label>
          <input
            id="discover-min-chapters"
            data-testid="discover-min-chapters"
            type="number"
            min={0}
            value={minChapters || ''}
            placeholder="0"
            onChange={(e) => setMinChapters(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2 py-1.5 text-xs tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="discover-min-rating" className="block text-[10px] text-[#57534E] dark:text-[#9CA3AF] mb-1">
            Min Rating
          </label>
          <input
            id="discover-min-rating"
            data-testid="discover-min-rating"
            type="number"
            min={0}
            max={5}
            step={0.5}
            value={minRating || ''}
            placeholder="0★"
            onChange={(e) => setMinRating(Math.min(5, Math.max(0, Number(e.target.value) || 0)))}
            className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2 py-1.5 text-xs tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="discover-min-reviews" className="block text-[10px] text-[#57534E] dark:text-[#9CA3AF] mb-1">
            Min Reviews
          </label>
          <input
            id="discover-min-reviews"
            data-testid="discover-min-reviews"
            type="number"
            min={0}
            value={minReviews || ''}
            placeholder="0"
            onChange={(e) => setMinReviews(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2 py-1.5 text-xs tabular-nums"
          />
        </div>
      </div>

      {/* Format Filter: Webnovel, Light Novel, Manga, Manhwa, Manhua, Webtoon */}
      <div className="space-y-2 pb-2 border-b border-[#E5DFD3] dark:border-[#262A34]">
        <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
          Format
        </span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by work format">
          <button
            type="button"
            onClick={() => setSelectedWorkFormat('all')}
            aria-pressed={selectedWorkFormat === 'all'}
            data-testid="discover-format-all"
            className={`min-h-[34px] sm:min-h-[28px] rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
              selectedWorkFormat === 'all'
                ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
            }`}
          >
            All Formats
          </button>
          {WORK_FORMATS.map((fmt) => {
            const active = selectedWorkFormat === fmt;
            return (
              <button
                key={fmt}
                type="button"
                onClick={() => setSelectedWorkFormat(active ? 'all' : fmt)}
                aria-pressed={active}
                data-testid={`discover-format-${fmt}`}
                className={`min-h-[34px] sm:min-h-[28px] rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                  active
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                    : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
                }`}
              >
                {WORK_FORMAT_LABELS[fmt]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Categories & Universal Genres + AND/OR */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
            Categories &amp; Genres ({BOOK_CATEGORIES.length})
          </span>
          <div className="inline-flex rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setGenreLogic('or')}
              data-testid="discover-genre-logic-or"
              className={`rounded px-1.5 py-0.5 font-semibold cursor-pointer ${
                genreLogic === 'or'
                  ? 'bg-[#1E3A8A] dark:bg-[#3B82F6] text-white'
                  : 'text-[#57534E] dark:text-[#9CA3AF]'
              }`}
            >
              OR
            </button>
            <button
              type="button"
              onClick={() => setGenreLogic('and')}
              data-testid="discover-genre-logic-and"
              className={`rounded px-1.5 py-0.5 font-semibold cursor-pointer ${
                genreLogic === 'and'
                  ? 'bg-[#1E3A8A] dark:bg-[#3B82F6] text-white'
                  : 'text-[#57534E] dark:text-[#9CA3AF]'
              }`}
            >
              AND
            </button>
          </div>
        </div>

        <input
          type="search"
          value={taxonomySearch}
          onChange={(e) => setTaxonomySearch(e.target.value)}
          aria-label="Filter categories and genres"
          data-testid="discover-taxonomy-search"
          placeholder="Quick filter genres (e.g., Isekai, LitRPG, Villainess, Murim)..."
          className="min-h-[36px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-[11px] text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] focus:outline-none"
        />

        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto rounded-lg border border-[#E5DFD3]/80 sepia:border-[#DFD2B7] dark:border-[#262A34] p-2">
          {filteredCategoriesList.map((cat) => {
            const active = selectedCategories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                data-testid={`discover-cat-${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                  active
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                    : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
                }`}
              >
                {cat}
              </button>
            );
          })}
          {filteredCategoriesList.length === 0 && (
            <span className="text-[11px] text-[#78716C] dark:text-[#7D8596]">
              No categories match "{taxonomySearch}".
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto rounded-lg border border-[#E5DFD3]/80 sepia:border-[#DFD2B7] dark:border-[#262A34] p-2">
          {filteredUniversalGenres.map((ug) => {
            const active = selectedUniversalIds.includes(ug.id);
            return (
              <button
                key={ug.id}
                type="button"
                onClick={() => toggleUniversal(ug.id)}
                data-testid={`discover-ugenre-${ug.slug}`}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                  active
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                    : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
                }`}
              >
                {ug.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Community Tags Include & Exclude + AND/OR */}
      {approvedTags.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[#E5DFD3] dark:border-[#262A34]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
              Community Tags (Include / Exclude)
            </span>
            <div className="inline-flex rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] p-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setTagLogic('and')}
                data-testid="discover-tag-logic-and"
                className={`rounded px-1.5 py-0.5 font-semibold cursor-pointer ${
                  tagLogic === 'and'
                    ? 'bg-[#1E3A8A] dark:bg-[#3B82F6] text-white'
                    : 'text-[#57534E] dark:text-[#9CA3AF]'
                }`}
              >
                AND
              </button>
              <button
                type="button"
                onClick={() => setTagLogic('or')}
                data-testid="discover-tag-logic-or"
                className={`rounded px-1.5 py-0.5 font-semibold cursor-pointer ${
                  tagLogic === 'or'
                    ? 'bg-[#1E3A8A] dark:bg-[#3B82F6] text-white'
                    : 'text-[#57534E] dark:text-[#9CA3AF]'
                }`}
              >
                OR
              </button>
            </div>
          </div>
          <p className="text-[10px] text-[#78716C] dark:text-[#7D8596]">
            Click a tag to Include; click &minus; to Exclude works with that tag.
          </p>
          <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
            {approvedTags.map((tag) => {
              const included = selectedCommunityTagIds.includes(tag.id);
              const excluded = excludedCommunityTagIds.includes(tag.id);
              const isHidden = hiddenTagSet.has(tag.id);
              if (isHidden && !included && !excluded) return null;
              return (
                <div
                  key={tag.id}
                  className={`inline-flex items-center rounded-md border text-[11px] font-medium overflow-hidden ${
                    included
                      ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                      : excluded
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCommunityTag(tag.id)}
                    data-testid={`filter-tag-${tag.slug}`}
                    className="px-2 py-1 cursor-pointer"
                  >
                    {tag.isContentWarning ? `CW: ${tag.label}` : tag.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleExcludeTag(tag.id)}
                    aria-label={`Exclude tag ${tag.label}`}
                    title={`Exclude ${tag.label}`}
                    data-testid={`exclude-tag-${tag.slug}`}
                    className="border-l border-current/20 px-1.5 py-1 text-[10px] hover:bg-black/15 cursor-pointer"
                  >
                    &minus;
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Cultural Subgenres */}
      <div className="space-y-1.5 pt-2 border-t border-[#E5DFD3] dark:border-[#262A34]">
        <label
          htmlFor="discover-subgenre-select"
          className="block font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]"
        >
          Cultural Subgenres
        </label>
        <select
          id="discover-subgenre-select"
          data-testid="discover-subgenre-select"
          value={selectedSubgenreId}
          onChange={(e) => setSelectedSubgenreId(e.target.value)}
          className="min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#F1F3F5]"
        >
          <option value="all">All Cultural Subgenres ({culturalSubgenres.length})</option>
          {culturalSubgenres.map((sg) => (
            <option key={sg.id} value={sg.id}>
              {sg.name} · {sg.traditionRegion}
            </option>
          ))}
        </select>
      </div>

      {/* Tropes & Themes */}
      <div className="space-y-1.5">
        <label className="block font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
          Tropes &amp; Themes
        </label>
        <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
          {tropeTags.map((tr) => {
            const active = selectedTropeIds.includes(tr.id);
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => toggleTrope(tr.id)}
                data-testid={`discover-trope-${tr.slug}`}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                  active
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6]'
                    : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] text-[#57534E] dark:text-[#9CA3AF]'
                }`}
              >
                {tr.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Origin, Language & Status */}
      <div className="space-y-2.5 pt-2 border-t border-[#E5DFD3] dark:border-[#262A34]">
        <p className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
          Origin, Language &amp; Status
        </p>

        <div>
          <label htmlFor="discover-region-select" className="block text-[11px] text-[#57534E] dark:text-[#9CA3AF] mb-1">
            Regional Grouping
          </label>
          <select
            id="discover-region-select"
            data-testid="discover-region-select"
            value={selectedRegionGroupingId}
            onChange={(e) => {
              setSelectedRegionGroupingId(e.target.value);
              setSelectedCountryCode('all');
            }}
            className="min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Region Groupings</option>
            {regionGroupings.map((rg) => (
              <option key={rg.id} value={rg.id}>
                {rg.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="discover-country-select" className="block text-[11px] text-[#57534E] dark:text-[#9CA3AF] mb-1">
            Country of Origin (ISO)
          </label>
          <select
            id="discover-country-select"
            data-testid="discover-country-select"
            value={selectedCountryCode}
            onChange={(e) => setSelectedCountryCode(e.target.value)}
            className="min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Countries</option>
            {countryOrigins
              .filter(
                (c) =>
                  selectedRegionGroupingId === 'all' ||
                  c.regionGroupingId === selectedRegionGroupingId
              )
              .map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
          </select>
        </div>

        <div>
          <label htmlFor="discover-lang-select" className="block text-[11px] text-[#57534E] dark:text-[#9CA3AF] mb-1">
            Original Language
          </label>
          <select
            id="discover-lang-select"
            data-testid="discover-lang-select"
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value as 'all' | LanguageCode)}
            className="min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Languages (35+)</option>
            {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="discover-translation-lang-select" className="block text-[11px] text-[#57534E] dark:text-[#9CA3AF] mb-1">
            Translation Language
          </label>
          <select
            id="discover-translation-lang-select"
            data-testid="discover-translation-lang-select"
            value={selectedTranslationLanguage}
            onChange={(e) => setSelectedTranslationLanguage(e.target.value as 'all' | LanguageCode)}
            className="min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Translation Languages</option>
            {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="discover-status-select" className="block text-[11px] text-[#57534E] dark:text-[#9CA3AF] mb-1">
            Completion Status
          </label>
          <select
            id="discover-status-select"
            data-testid="discover-status-select"
            value={selectedCompletion}
            onChange={(e) =>
              setSelectedCompletion(
                e.target.value as 'all' | 'ongoing' | 'completed' | 'hiatus'
              )
            }
            className="min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-2.5 py-1.5 text-xs"
          >
            <option value="all">Any Status</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
            <option value="hiatus">On Hiatus</option>
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <main
      data-testid="discover-page"
      className="mx-auto max-w-7xl px-3 py-4 sm:py-8 sm:px-6 space-y-4 sm:space-y-5 overflow-x-hidden"
    >
      {/* Novel Finder Header (No Import Source or Header Suggest Tag clutter) */}
      <div className="flex flex-col gap-3 sm:gap-4 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] pb-4 sm:pb-5">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Novel Finder &amp; Advanced Search</span>
          </p>
          <h1 className="mt-1 font-reading text-xl sm:text-3xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
            Discover Global Fiction &amp; Archives
          </h1>
        </div>

        {/* Single Clean Search + Filters Row */}
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E] dark:text-[#9CA3AF]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search Discover catalog"
              data-testid="discover-search-input"
              placeholder={
                descriptionOnly
                  ? 'Search synopses & descriptions only...'
                  : 'Search title, author, tag, or synopsis...'
              }
              className="min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] py-2 pl-9 pr-3 text-sm text-[#1C1917] dark:text-[#F1F3F5] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            data-testid="discover-mobile-filters-btn"
            className="lg:hidden min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-3 py-2 text-xs font-medium text-[#1C1917] dark:text-[#F1F3F5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Filter className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" aria-hidden="true" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setDesktopFilterOpen((p) => !p)}
            data-testid="discover-desktop-filters-btn"
            aria-expanded={desktopFilterOpen}
            className={`hidden lg:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              desktopFilterOpen || activeFilterCount > 0
                ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 text-[#1E3A8A] dark:border-[#60A5FA] dark:text-[#60A5FA]'
                : 'border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] text-[#1C1917] dark:text-[#F1F3F5]'
            }`}
          >
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {desktopFilterOpen ? 'Hide Filters' : 'Filters & Sort'}
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </span>
          </button>
        </div>

        {/* Active Filter Chips Bar */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]" data-testid="discover-active-chips">
            {catalogMode !== 'popular' && (
              <button
                type="button"
                onClick={() => {
                  setCatalogMode('popular');
                  onTabChange?.('popular');
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#1E3A8A]/40 bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-2 py-0.5 font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
              >
                <span>Sort: {SORT_TABS.find((t) => t.id === catalogMode)?.label ?? catalogMode}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {sortDir !== 'desc' && (
              <button
                type="button"
                onClick={() => setSortDir('desc')}
                className="inline-flex items-center gap-1 rounded-md border border-[#1E3A8A]/40 bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-2 py-0.5 font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
              >
                <span>Order: Low → High</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {descriptionOnly && (
              <button
                type="button"
                onClick={() => setDescriptionOnly(false)}
                className="inline-flex items-center gap-1 rounded-md border border-[#1E3A8A]/40 bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-2 py-0.5 font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
              >
                <span>Description Only</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {selectedWorkFormat !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedWorkFormat('all')}
                className="inline-flex items-center gap-1 rounded-md border border-[#1E3A8A]/40 bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-2 py-0.5 font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
              >
                <span>Format: {WORK_FORMAT_LABELS[selectedWorkFormat]}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
            {selectedCategories.map((cat) => (
              <button
                key={`cat-${cat}`}
                type="button"
                onClick={() => toggleCategory(cat)}
                className="inline-flex items-center gap-1 rounded-md border border-[#1E3A8A]/40 bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-2 py-0.5 font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
              >
                <span>{cat}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ))}
            {selectedCommunityTagIds.map((tagId) => {
              const t = tagById.get(tagId);
              if (!t) return null;
              return (
                <button
                  key={`inc-${tagId}`}
                  type="button"
                  onClick={() => toggleCommunityTag(tagId)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#1E3A8A]/40 bg-[#1E3A8A]/10 dark:bg-[#3B82F6]/20 px-2 py-0.5 font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
                >
                  <span>+{t.label}</span>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              );
            })}
            {excludedCommunityTagIds.map((tagId) => {
              const t = tagById.get(tagId);
              if (!t) return null;
              return (
                <button
                  key={`exc-${tagId}`}
                  type="button"
                  onClick={() => toggleExcludeTag(tagId)}
                  className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-2 py-0.5 font-medium text-red-600 dark:text-red-400 cursor-pointer"
                >
                  <span>&minus;{t.label}</span>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}

        {tagActionFeedback && (
          <p
            role="status"
            data-testid="discover-tag-feedback"
            className="text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]"
          >
            {tagActionFeedback}
          </p>
        )}
      </div>

      {/* Main Layout: Collapsible Desktop Filter Panel + Catalog Grid */}
      <div className="flex flex-col lg:flex-row gap-6">
        {desktopFilterOpen && (
          <aside
            data-testid="discover-desktop-filter-panel"
            className="hidden lg:block w-80 shrink-0 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 h-fit"
          >
            {filterPanelContent}
          </aside>
        )}

        <section className="min-w-0 flex-1 space-y-5">
          <div className="flex items-center justify-between text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
            <span data-testid="discover-result-count">
              Showing {filteredCatalog.length} {filteredCatalog.length === 1 ? 'work' : 'works'}
            </span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-[#1E3A8A] dark:text-[#60A5FA] underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 animate-pulse rounded-xl bg-[#E5DFD3]/50 dark:bg-[#12141A]"
                />
              ))}
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6CEBE] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-10 text-center">
              <p className="text-sm font-medium text-[#1C1917] dark:text-[#F1F3F5]">
                No works match the current taxonomy and search filters.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-3 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-3.5 py-1.5 text-xs font-medium text-[#1E3A8A] dark:text-[#60A5FA] cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div
              data-testid="discover-catalog-grid"
              className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-4"
            >
              {filteredCatalog.map((book) => {
                const primaryUniversal =
                  book.universalGenreIds?.[0] && universalById.get(book.universalGenreIds[0])?.name;
                const primarySub =
                  book.culturalSubgenreIds?.[0] && subgenreById.get(book.culturalSubgenreIds[0]);
                const bookAssignments = workTagAssignments.filter((a) => {
                  if (a.bookId !== book.id) return false;
                  const t = tagById.get(a.tagId);
                  return Boolean(t && t.status === 'approved');
                });
                const tagPanelOpen = expandedTagBookId === book.id;

                return (
                  <article
                    key={book.id}
                    data-testid={`novel-card-${book.id}`}
                    className="flex flex-col justify-between rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-2 sm:p-3 transition-colors hover:border-[#1E3A8A]/60 dark:hover:border-[#60A5FA]/60"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => (onOpenDetail ? onOpenDetail(book) : onOpenBook(book))}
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

                      <h2 className="mt-2.5 font-reading text-sm font-semibold leading-snug text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] line-clamp-2">
                        <button
                          type="button"
                          onClick={() => (onOpenDetail ? onOpenDetail(book) : onOpenBook(book))}
                          className="text-left hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] hover:underline underline-offset-2 cursor-pointer"
                        >
                          {book.title}
                        </button>
                      </h2>

                      <p className="mt-1 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] truncate">
                        {book.author} · {LANGUAGE_LABELS[book.sourceLanguage]}
                      </p>

                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#78716C] sepia:text-[#8C7762] dark:text-[#7D8596] font-code tabular-nums">
                        <span className="truncate">
                          {primarySub
                            ? primarySub.name
                            : primaryUniversal || book.category}{' '}
                          · {book.chapterCount} ch.
                        </span>
                        {typeof book.averageRating === 'number' && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 shrink-0">
                            <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                            <span>{book.averageRating.toFixed(1)}</span>
                          </span>
                        )}
                      </div>

                      {/* Clickable Format, Category & Top 2 Tags to filter linked works */}
                      <div className="mt-2 flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const fmt = book.workFormat ?? 'webnovel';
                            setSelectedWorkFormat((prev) => (prev === fmt ? 'all' : fmt));
                          }}
                          data-testid={`card-format-${book.id}`}
                          className="rounded border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#F4F1EA] dark:bg-[#181B22] px-1.5 py-0.5 text-[10px] font-semibold text-[#57534E] dark:text-[#C7C4BA] hover:border-[#1E3A8A] cursor-pointer"
                        >
                          {WORK_FORMAT_LABELS[book.workFormat ?? 'webnovel']}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCategory(book.category)}
                          className="rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-1.5 py-0.5 text-[10px] font-medium text-[#1E3A8A] dark:text-[#60A5FA] hover:border-[#1E3A8A] cursor-pointer"
                        >
                          {book.category}
                        </button>
                        {bookAssignments.slice(0, 2).map((assign) => {
                          const t = tagById.get(assign.tagId);
                          if (!t) return null;
                          return (
                            <button
                              key={assign.id}
                              type="button"
                              onClick={() => toggleCommunityTag(t.id)}
                              className="rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] px-1.5 py-0.5 text-[10px] text-[#57534E] dark:text-[#9CA3AF] hover:border-[#1E3A8A] hover:text-[#1E3A8A] dark:hover:text-[#60A5FA] cursor-pointer"
                            >
                              #{t.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-2.5 sm:mt-3 space-y-1.5">
                      <div className="grid grid-cols-2 gap-1 sm:gap-1.5">
                        <button
                          type="button"
                          onClick={() => (onOpenDetail ? onOpenDetail(book) : onOpenBook(book))}
                          data-testid={`card-details-btn-${book.id}`}
                          className="min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#181B22] px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px] font-medium text-[#1C1917] dark:text-[#F1F3F5] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap cursor-pointer"
                        >
                          <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTagBookId((prev) => (prev === book.id ? null : book.id))
                          }
                          data-testid={`card-tags-toggle-${book.id}`}
                          className="min-h-[34px] rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-1.5 sm:px-2 py-1 text-[10px] sm:text-[11px] font-medium text-[#57534E] dark:text-[#9CA3AF] hover:text-[#1C1917] dark:hover:text-[#F1F3F5] whitespace-nowrap cursor-pointer"
                        >
                          {tagPanelOpen ? 'Hide' : `Tags (${bookAssignments.length})`}
                        </button>
                      </div>

                      {tagPanelOpen && (
                        <div
                          data-testid={`book-tag-panel-${book.id}`}
                          className="rounded-lg border border-[#E5DFD3] dark:border-[#262A34] bg-[#FAF8F5] dark:bg-[#0B0D11] p-2 space-y-2 text-[11px]"
                        >
                          {bookAssignments.map((assign) => {
                            const t = tagById.get(assign.tagId);
                            if (!t) return null;
                            const summary = computeTagSentimentSummary(
                              assign.blueVotes,
                              assign.redVotes
                            );
                            const myVote = assign.userVotes[myActorId];
                            return (
                              <div
                                key={assign.id}
                                className="rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] p-1.5 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleCommunityTag(t.id)}
                                    className="font-semibold truncate hover:underline text-left cursor-pointer"
                                  >
                                    {t.label}
                                  </button>
                                  <span className="font-code text-[9px] text-[#57534E] dark:text-[#9CA3AF] shrink-0">
                                    {summary.label}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleVoteTag(book.id, t.id, 'blue')}
                                    aria-label={`Blue vote endorse ${t.label}`}
                                    data-testid={`vote-blue-${book.id}-${t.slug}`}
                                    style={
                                      myVote === 'blue'
                                        ? { backgroundColor: 'var(--cvd-blue)', color: '#fff' }
                                        : { borderColor: 'var(--cvd-blue)', color: 'var(--cvd-blue)' }
                                    }
                                    className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                                  >
                                    <ThumbsUp className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>{summary.bluePercent}%</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleVoteTag(book.id, t.id, 'red')}
                                    aria-label={`Red vote dispute ${t.label}`}
                                    data-testid={`vote-red-${book.id}-${t.slug}`}
                                    style={
                                      myVote === 'red'
                                        ? { backgroundColor: 'var(--cvd-red)', color: '#fff' }
                                        : { borderColor: 'var(--cvd-red)', color: 'var(--cvd-red)' }
                                    }
                                    className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                                  >
                                    <ThumbsDown className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>{summary.redPercent}%</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleHideTag(t.id)}
                                    title="Hide tag from feeds"
                                    aria-label={`Hide ${t.label}`}
                                    className="p-0.5 text-[#57534E] hover:text-[#1C1917] dark:hover:text-[#F1F3F5] cursor-pointer"
                                  >
                                    <EyeOff className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleReportTag(book.id, t.id)}
                                    title="Report misapplied tag"
                                    aria-label={`Report ${t.label}`}
                                    className="p-0.5 text-[#57534E] hover:text-red-700 cursor-pointer"
                                  >
                                    <Flag className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          {/* Apply existing tag */}
                          {approvedTags.length > 0 && (
                            <div className="flex gap-1 pt-1">
                              <select
                                aria-label={`Select tag to add to ${book.title}`}
                                value={applyTagByBook[book.id] ?? approvedTags[0]?.id ?? ''}
                                onChange={(e) =>
                                  setApplyTagByBook((prev) => ({
                                    ...prev,
                                    [book.id]: e.target.value,
                                  }))
                                }
                                className="min-w-0 flex-1 rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-1.5 py-1 text-[10px]"
                              >
                                {approvedTags.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => void handleApplyTag(book.id)}
                                className="rounded bg-[#1E3A8A] dark:bg-[#3B82F6] px-2 py-1 text-[10px] font-medium text-white cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          )}

                          {/* Per-book Suggest & Create New Tag (links into Advanced Search) */}
                          <div className="space-y-1.5 border-t border-[#E5DFD3] dark:border-[#262A34] pt-2">
                            <p className="text-[10px] font-semibold text-[#57534E] dark:text-[#9CA3AF]">
                              Suggest &amp; Apply New Tag
                            </p>
                            <input
                              type="text"
                              value={bookSuggestLabel[book.id] ?? ''}
                              onChange={(e) =>
                                setBookSuggestLabel((prev) => ({
                                  ...prev,
                                  [book.id]: e.target.value,
                                }))
                              }
                              placeholder="New tag (e.g., Cozy Mystery)"
                              data-testid={`book-suggest-tag-input-${book.id}`}
                              className="w-full rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-2 py-1 text-[10px]"
                            />
                            <div className="flex items-center gap-1">
                              <select
                                aria-label={`New tag family for ${book.title}`}
                                value={bookSuggestFamily[book.id] ?? 'theme'}
                                onChange={(e) =>
                                  setBookSuggestFamily((prev) => ({
                                    ...prev,
                                    [book.id]: e.target.value as TagFamily,
                                  }))
                                }
                                className="min-w-0 flex-1 rounded border border-[#E5DFD3] dark:border-[#262A34] bg-[#FFFFFF] dark:bg-[#12141A] px-1.5 py-1 text-[10px]"
                              >
                                {Object.entries(TAG_FAMILY_LABELS).map(([fam, lbl]) => (
                                  <option key={fam} value={fam}>
                                    {lbl}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={
                                  bookSuggestBusy === book.id ||
                                  !(bookSuggestLabel[book.id] ?? '').trim()
                                }
                                onClick={() => void handleBookSuggestTag(book.id)}
                                data-testid={`book-suggest-tag-submit-${book.id}`}
                                className="inline-flex items-center gap-0.5 rounded bg-[#1E3A8A] dark:bg-[#3B82F6] px-2 py-1 text-[10px] font-medium text-white disabled:opacity-45 cursor-pointer"
                              >
                                <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>Suggest</span>
                              </button>
                            </div>
                            <label className="inline-flex items-center gap-1 text-[10px] text-[#78716C] dark:text-[#7D8596] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(bookSuggestAdult[book.id])}
                                onChange={(e) =>
                                  setBookSuggestAdult((prev) => ({
                                    ...prev,
                                    [book.id]: e.target.checked,
                                  }))
                                }
                                className="h-3 w-3 rounded"
                              />
                              <span>18+ explicit tag</span>
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Mobile Slide-Up Filter Drawer */}
      {mobileFilterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Taxonomy filters"
          data-testid="discover-filter-drawer"
          onClick={() => setMobileFilterOpen(false)}
          className="fixed inset-0 z-50 flex items-end bg-black/55 lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-[#D6CEBE] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E5DFD3] dark:border-[#262A34] pb-3">
              <h2 className="font-reading text-base font-semibold">Novel Finder Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                aria-label="Close filters"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#57534E] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {filterPanelContent}
            <button
              type="button"
              onClick={() => setMobileFilterOpen(false)}
              className="min-h-[44px] w-full rounded-lg bg-[#1E3A8A] dark:bg-[#3B82F6] py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              Show {filteredCatalog.length} Results
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
