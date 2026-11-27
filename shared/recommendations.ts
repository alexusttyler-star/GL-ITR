import { isWorkAllowedByAdultGate } from './communityTags';
import type {
  AdultContentGateState,
  BookCategory,
  BookRegion,
  BookSummary,
  CatalogSortBy,
  CatalogSortDir,
  CommunityTag,
  LanguageCode,
  TasteSurveyProfile,
  WorkFormat,
  WorkTagAssignment,
} from './types';

export interface RecommendedWork {
  book: BookSummary;
  reason: string;
  score: number;
}

export interface RecommendationContextOptions {
  disablePersonalization?: boolean;
  tasteProfile?: TasteSurveyProfile | null;
  tags?: CommunityTag[];
  workTagAssignments?: WorkTagAssignment[];
  hiddenTagIds?: string[];
  adultContentGate?: AdultContentGateState | null;
}

function getBookTags(
  bookId: string,
  tags: CommunityTag[],
  assignments: WorkTagAssignment[]
): CommunityTag[] {
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  return assignments
    .filter((a) => a.bookId === bookId)
    .map((a) => tagMap.get(a.tagId))
    .filter((t): t is CommunityTag => Boolean(t && t.status === 'approved'));
}

/**
 * Computes deterministic reading-history + My Taste recommendations.
 * Respects `disablePersonalization`, hidden tags, adult self-attestation gate,
 * and downranks disliked/strong-disliked categories and tags.
 */
export function getRecommendedWorks(
  books: BookSummary[],
  limit = 3,
  context: RecommendationContextOptions = {}
): RecommendedWork[] {
  if (books.length === 0) return [];

  const hiddenSet = new Set(context.hiddenTagIds ?? []);
  const tags = context.tags ?? [];
  const assignments = context.workTagAssignments ?? [];

  const eligibleBooks = books.filter((b) => {
    const bTags = getBookTags(b.id, tags, assignments);
    if (
      !isWorkAllowedByAdultGate({
        bookTags: bTags,
        gate: context.adultContentGate,
      })
    ) {
      return false;
    }
    if (bTags.some((t) => hiddenSet.has(t.id))) {
      return false;
    }
    return true;
  });

  if (eligibleBooks.length === 0) return [];

  if (context.disablePersonalization) {
    return [...eligibleBooks]
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, limit)
      .map((book) => ({
        book,
        reason: `Popular in ${book.region} · ${book.category} (Personalization off)`,
        score: book.popularityScore,
      }));
  }

  const historyBooks = eligibleBooks.filter(
    (b) =>
      b.progress.percentComplete > 0 ||
      b.progress.paragraphIndex > 0 ||
      b.progress.chapterNumber > 1
  );

  const taste = context.tasteProfile;
  const tagReactions = taste?.tagReactions ?? {};
  const catReactions = taste?.categoryReactions ?? {};
  const hasTaste =
    Object.keys(tagReactions).length > 0 || Object.keys(catReactions).length > 0;

  if (historyBooks.length === 0 && !hasTaste) {
    return [...eligibleBooks]
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, limit)
      .map((book) => ({
        book,
        reason: `Popular in ${book.region} · ${book.category}`,
        score: book.popularityScore,
      }));
  }

  const historyIds = new Set(historyBooks.map((b) => b.id));
  const candidates = eligibleBooks.filter((b) => !historyIds.has(b.id));
  const pool = candidates.length > 0 ? candidates : eligibleBooks;

  const scored: RecommendedWork[] = pool.map((candidate) => {
    let bestScore = candidate.popularityScore / 100;
    let bestReason = `Popular in ${candidate.category}`;

    for (const readBook of historyBooks) {
      let affinity = 0;
      const matches: string[] = [];
      if (candidate.category === readBook.category) {
        affinity += 40;
        matches.push(candidate.category);
      }
      if (candidate.region === readBook.region) {
        affinity += 30;
        matches.push(candidate.region);
      }
      if (candidate.sourceLanguage === readBook.sourceLanguage) {
        affinity += 20;
      }

      const total = affinity + candidate.popularityScore / 100;
      if (total > bestScore) {
        bestScore = total;
        if (matches.length > 0) {
          bestReason = `Because you read ${readBook.title} (${matches.join(' · ')})`;
        } else {
          bestReason = `Related to your reading in ${readBook.region}`;
        }
      }
    }

    // Apply Taste Survey weighting
    const catReaction = catReactions[candidate.category];
    if (catReaction === 'favorite') {
      bestScore += 45;
      bestReason = `Matches your Favorite genre (${candidate.category})`;
    } else if (catReaction === 'like') {
      bestScore += 22;
    } else if (catReaction === 'dislike') {
      bestScore -= 55;
    } else if (catReaction === 'strong-dislike') {
      bestScore -= 140;
    }

    const candTags = getBookTags(candidate.id, tags, assignments);
    for (const tag of candTags) {
      const r = tagReactions[tag.id];
      if (r === 'favorite') {
        bestScore += 50;
        bestReason = `Matches your Favorite tag: ${tag.label}`;
      } else if (r === 'like') {
        bestScore += 25;
      } else if (r === 'dislike') {
        bestScore -= 60;
      } else if (r === 'strong-dislike') {
        bestScore -= 160;
      }
    }

    return {
      book: candidate,
      reason: bestReason,
      score: Math.round(bestScore * 10) / 10,
    };
  });

  // Strongly disliked items are excluded from recommendations unless no other options exist
  const positiveOrNeutral = scored.filter((item) => item.score > -40);
  const finalPool = positiveOrNeutral.length > 0 ? positiveOrNeutral : scored;

  return finalPool.sort((a, b) => b.score - a.score).slice(0, limit);
}

export type DiscoverySortTab = CatalogSortBy;

export interface CatalogFilterOptions {
  tab: DiscoverySortTab;
  sortDir?: CatalogSortDir;
  category: 'all' | BookCategory;
  selectedCategories?: BookCategory[];
  genreLogic?: 'and' | 'or';
  region: 'all' | BookRegion;
  language?: 'all' | LanguageCode;
  translationLanguage?: 'all' | LanguageCode;
  workFormat?: 'all' | WorkFormat;
  universalGenreId?: 'all' | string;
  selectedUniversalGenreIds?: string[];
  culturalSubgenreId?: 'all' | string;
  tropeId?: 'all' | string;
  countryCode?: 'all' | string;
  completionStatus?: 'all' | 'ongoing' | 'completed' | 'hiatus';
  searchQuery?: string;
  descriptionOnly?: boolean;
  selectedTagIds?: string[];
  excludedTagIds?: string[];
  tagLogic?: 'and' | 'or';
  minChapters?: number;
  minRating?: number;
  minReviews?: number;
  hiddenTagIds?: string[];
  tags?: CommunityTag[];
  workTagAssignments?: WorkTagAssignment[];
  adultContentGate?: AdultContentGateState | null;
  tasteProfile?: TasteSurveyProfile | null;
  disablePersonalization?: boolean;
}

export function filterAndSortCatalog(
  books: BookSummary[],
  options: CatalogFilterOptions
): BookSummary[] {
  const query = options.searchQuery?.trim().toLowerCase() ?? '';
  const selectedTagIds = Array.from(new Set(options.selectedTagIds ?? []));
  const excludedTagSet = new Set(options.excludedTagIds ?? []);
  const selectedCategories = Array.from(new Set(options.selectedCategories ?? []));
  const selectedUniversalGenreIds = Array.from(
    new Set(options.selectedUniversalGenreIds ?? [])
  );
  const hiddenTagSet = new Set(options.hiddenTagIds ?? []);
  const tags = options.tags ?? [];
  const assignments = options.workTagAssignments ?? [];
  const genreLogic = options.genreLogic ?? 'or';
  const tagLogic = options.tagLogic ?? 'and';
  const sortDir = options.sortDir ?? 'desc';

  const hasExplicitSearchOrTagFilter =
    query.length > 0 || selectedTagIds.length > 0 || selectedCategories.length > 0;

  const filtered = books.filter((book) => {
    const bookTags = getBookTags(book.id, tags, assignments);
    const bookTagIds = new Set(bookTags.map((t) => t.id));

    // Adult content gate is ALWAYS enforced even during search unless explicitly attested & enabled
    if (
      !isWorkAllowedByAdultGate({
        bookTags,
        gate: options.adultContentGate,
      })
    ) {
      return false;
    }

    // Hidden tags hide matching books unless the user specifically filtered/searched for that tag
    if (
      !hasExplicitSearchOrTagFilter &&
      bookTags.some((t) => hiddenTagSet.has(t.id))
    ) {
      return false;
    }

    // Excluded tags always filter out matching books
    for (const exTagId of excludedTagSet) {
      if (bookTagIds.has(exTagId)) return false;
    }

    if (options.category !== 'all' && book.category !== options.category) return false;

    if (selectedCategories.length > 0) {
      if (genreLogic === 'and') {
        if (!selectedCategories.every((cat) => book.category === cat)) return false;
      } else {
        if (!selectedCategories.includes(book.category)) return false;
      }
    }

    if (selectedUniversalGenreIds.length > 0) {
      const bookGenres = new Set(book.universalGenreIds ?? []);
      if (genreLogic === 'and') {
        if (!selectedUniversalGenreIds.every((id) => bookGenres.has(id))) return false;
      } else {
        if (!selectedUniversalGenreIds.some((id) => bookGenres.has(id))) return false;
      }
    }

    if (options.region !== 'all' && book.region !== options.region) return false;
    if (options.language && options.language !== 'all') {
      const orig = book.originalLanguage ?? book.sourceLanguage;
      if (orig !== options.language && book.sourceLanguage !== options.language) return false;
    }
    if (options.translationLanguage && options.translationLanguage !== 'all') {
      const langs = book.availableTranslationLanguages ?? ['en'];
      if (!langs.includes(options.translationLanguage)) return false;
    }
    if (options.universalGenreId && options.universalGenreId !== 'all') {
      if (!(book.universalGenreIds ?? []).includes(options.universalGenreId)) return false;
    }
    if (options.culturalSubgenreId && options.culturalSubgenreId !== 'all') {
      if (!(book.culturalSubgenreIds ?? []).includes(options.culturalSubgenreId)) return false;
    }
    if (options.tropeId && options.tropeId !== 'all') {
      if (!(book.tropeIds ?? []).includes(options.tropeId)) return false;
    }
    if (options.countryCode && options.countryCode !== 'all') {
      if ((book.countryOfOriginCode ?? '').toUpperCase() !== options.countryCode.toUpperCase()) {
        return false;
      }
    }
    if (options.completionStatus && options.completionStatus !== 'all') {
      if ((book.completionStatus ?? 'ongoing') !== options.completionStatus) return false;
    }
    if (options.workFormat && options.workFormat !== 'all') {
      if ((book.workFormat ?? 'webnovel') !== options.workFormat) return false;
    }

    if (typeof options.minChapters === 'number' && options.minChapters > 0) {
      if (book.chapterCount < options.minChapters) return false;
    }
    if (typeof options.minRating === 'number' && options.minRating > 0) {
      if ((book.averageRating ?? 0) < options.minRating) return false;
    }
    if (typeof options.minReviews === 'number' && options.minReviews > 0) {
      if ((book.ratingCount ?? 0) < options.minReviews) return false;
    }

    if (selectedTagIds.length > 0) {
      if (tagLogic === 'and') {
        if (!selectedTagIds.every((reqTagId) => bookTagIds.has(reqTagId))) return false;
      } else {
        if (!selectedTagIds.some((reqTagId) => bookTagIds.has(reqTagId))) return false;
      }
    }

    if (query.length > 0) {
      if (options.descriptionOnly) {
        if (!book.synopsis.toLowerCase().includes(query)) return false;
      } else {
        const tagText = bookTags.map((t) => `${t.label} ${t.aliases.join(' ')}`).join(' ');
        const haystack = `${book.title} ${book.author} ${book.authorOriginal ?? ''} ${book.synopsis} ${book.category} ${book.workFormat ?? 'webnovel'} ${book.region} ${book.countryOfOriginCode ?? ''} ${tagText}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
    }

    // Direct search/tag filter bypasses strong-dislike suppression ("except when directly searched")
    if (!hasExplicitSearchOrTagFilter && !options.disablePersonalization && options.tasteProfile) {
      const catReaction = options.tasteProfile.categoryReactions[book.category];
      const hasStrongDislikeTag = bookTags.some(
        (t) => options.tasteProfile?.tagReactions[t.id] === 'strong-dislike'
      );
      if (catReaction === 'strong-dislike' || hasStrongDislikeTag) {
        return false;
      }
    }

    if (options.tab === 'new') {
      return book.isNewRelease || books.every((b) => !b.isNewRelease);
    }
    return true;
  });

  if (options.tab === 'recommended') {
    const recs = getRecommendedWorks(filtered, filtered.length, {
      disablePersonalization: options.disablePersonalization,
      tasteProfile: options.tasteProfile,
      tags,
      workTagAssignments: assignments,
      hiddenTagIds: options.hiddenTagIds,
      adultContentGate: options.adultContentGate,
    });
    if (recs.length > 0) {
      const ordered = recs.map((r) => r.book);
      return sortDir === 'asc' ? [...ordered].reverse() : ordered;
    }
  }

  const direction = sortDir === 'asc' ? -1 : 1;
  return [...filtered].sort((a, b) => {
    let diff = 0;
    if (options.tab === 'new') {
      diff = b.publishedDate.localeCompare(a.publishedDate);
    } else if (options.tab === 'rating') {
      const ratingDiff = (b.averageRating ?? 0) - (a.averageRating ?? 0);
      diff = ratingDiff !== 0 ? ratingDiff : (b.ratingCount ?? 0) - (a.ratingCount ?? 0);
    } else if (options.tab === 'chapters') {
      diff = b.chapterCount - a.chapterCount;
    } else if (options.tab === 'trending') {
      const scoreA = a.popularityScore + (a.isNewRelease ? 120 : 0) + a.chapterCount * 10;
      const scoreB = b.popularityScore + (b.isNewRelease ? 120 : 0) + b.chapterCount * 10;
      diff = scoreB - scoreA;
    } else {
      diff = b.popularityScore - a.popularityScore;
    }
    return diff * direction;
  });
}
