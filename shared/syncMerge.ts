import { computeStreaks } from './milestones';
import type { Bookmark, ReadingProgress, ReadingStats, UserSettings } from './types';

export interface SyncDirtyFlags {
  bookmarkIds: string[];
  deletedBookmarkIds: string[];
  readingBookIds: string[];
  settingsFields: Array<keyof UserSettings>;
  stats: boolean;
}

export interface LocalSyncSnapshot {
  version: 1;
  lastPosition: {
    bookId: string;
    chapterId: string;
    paragraphIndex: number;
    lastReadAt: string;
  } | null;
  readingStates: Record<string, ReadingProgress>;
  bookmarks: Bookmark[];
  deletedBookmarkIds: Record<string, string>;
  settings: UserSettings | null;
  settingsUpdatedAt: string | null;
  settingsFieldUpdatedAt: Partial<Record<keyof UserSettings, string>>;
  stats: ReadingStats | null;
  dirty: SyncDirtyFlags;
}

export function parseIsoMs(iso: string | null | undefined): number {
  if (!iso || typeof iso !== 'string') return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function progressMagnitudeScore(p: ReadingProgress): number {
  return (
    (p.chapterNumber || 1) * 1_000_000 +
    (p.percentComplete || 0) * 1_000 +
    (p.paragraphIndex || 0)
  );
}

function isSameReadingProgress(a: ReadingProgress, b: ReadingProgress): boolean {
  return (
    a.chapterId === b.chapterId &&
    a.chapterNumber === b.chapterNumber &&
    a.paragraphIndex === b.paragraphIndex &&
    Math.round(a.percentComplete) === Math.round(b.percentComplete)
  );
}

/**
 * Deterministic multi-device merge for per-book reading progress.
 * Prefers the strictly newer `lastReadAt` timestamp; when timestamps are equal or
 * missing, falls back to furthest reading progress so position never regresses.
 */
export function mergeReadingProgress(
  local: ReadingProgress | undefined,
  cloud: ReadingProgress | undefined
): {
  merged: ReadingProgress | undefined;
  winner: 'local' | 'cloud' | 'none';
  shouldPushToCloud: boolean;
  shouldUpdateLocal: boolean;
} {
  if (!local && !cloud) {
    return {
      merged: undefined,
      winner: 'none',
      shouldPushToCloud: false,
      shouldUpdateLocal: false,
    };
  }
  if (local && !cloud) {
    return {
      merged: local,
      winner: 'local',
      shouldPushToCloud: true,
      shouldUpdateLocal: false,
    };
  }
  if (!local && cloud) {
    return {
      merged: cloud,
      winner: 'cloud',
      shouldPushToCloud: false,
      shouldUpdateLocal: true,
    };
  }

  const l = local!;
  const c = cloud!;
  const lMs = parseIsoMs(l.lastReadAt);
  const cMs = parseIsoMs(c.lastReadAt);

  if (lMs > cMs) {
    return {
      merged: l,
      winner: 'local',
      shouldPushToCloud: !isSameReadingProgress(l, c),
      shouldUpdateLocal: false,
    };
  }
  if (cMs > lMs) {
    return {
      merged: c,
      winner: 'cloud',
      shouldPushToCloud: false,
      shouldUpdateLocal: !isSameReadingProgress(l, c),
    };
  }

  // Tie on timestamp: keep furthest reading position
  if (progressMagnitudeScore(l) > progressMagnitudeScore(c)) {
    return {
      merged: l,
      winner: 'local',
      shouldPushToCloud: !isSameReadingProgress(l, c),
      shouldUpdateLocal: false,
    };
  }

  return {
    merged: c,
    winner: 'cloud',
    shouldPushToCloud: false,
    shouldUpdateLocal: !isSameReadingProgress(l, c),
  };
}

function bookmarkTimestampMs(bm: Bookmark): number {
  return Math.max(parseIsoMs(bm.updatedAt), parseIsoMs(bm.createdAt));
}

function bookmarkSemanticKey(bm: Bookmark): string {
  const ratioBucket = Math.round((bm.paragraphOffsetRatio ?? 0) * 20);
  return `${bm.bookId}:${bm.chapterId}:${bm.paragraphIndex}:${ratioBucket}`;
}

function bookmarksDiffer(a: Bookmark, b: Bookmark): boolean {
  return (
    (a.title || '') !== (b.title || '') ||
    (a.note || '') !== (b.note || '') ||
    a.paragraphIndex !== b.paragraphIndex ||
    Math.abs((a.paragraphOffsetRatio ?? 0) - (b.paragraphOffsetRatio ?? 0)) > 0.001 ||
    Math.abs((a.scrollY ?? 0) - (b.scrollY ?? 0)) > 1
  );
}

/**
 * Merges local & cloud exact-position bookmarks with deletion tombstones and
 * semantic duplicate collapse (e.g. identical passage bookmarked offline on two devices).
 */
export function mergeBookmarks(params: {
  localBookmarks: Bookmark[];
  cloudBookmarks: Bookmark[];
  deletedBookmarkIds?: Record<string, string>;
  dirtyBookmarkIds?: string[];
}): {
  merged: Bookmark[];
  toCreateInCloud: Bookmark[];
  toUpdateInCloud: Bookmark[];
  toDeleteInCloud: string[];
  resolvedDeletedIds: string[];
} {
  const {
    localBookmarks,
    cloudBookmarks,
    deletedBookmarkIds = {},
    dirtyBookmarkIds = [],
  } = params;

  const dirtySet = new Set(dirtyBookmarkIds);
  const cloudById = new Map(cloudBookmarks.map((b) => [b.id, b]));
  const localById = new Map(localBookmarks.map((b) => [b.id, b]));
  const allIds = new Set([...cloudById.keys(), ...localById.keys()]);

  const candidates: Bookmark[] = [];
  const toCreateInCloud: Bookmark[] = [];
  const toUpdateInCloud: Bookmark[] = [];
  const toDeleteInCloud: string[] = [];
  const resolvedDeletedIds: string[] = [];

  for (const id of allIds) {
    const localBm = localById.get(id);
    const cloudBm = cloudById.get(id);
    const deletedAtMs = parseIsoMs(deletedBookmarkIds[id]);

    if (deletedAtMs > 0) {
      const cloudMs = cloudBm ? bookmarkTimestampMs(cloudBm) : 0;
      const localMs = localBm ? bookmarkTimestampMs(localBm) : 0;
      // If deletion is newer than or equal to the last edit on cloud/local, keep deleted
      if (deletedAtMs >= cloudMs && deletedAtMs >= localMs) {
        if (cloudBm) {
          toDeleteInCloud.push(id);
        } else {
          resolvedDeletedIds.push(id);
        }
        continue;
      }
    }

    if (localBm && !cloudBm) {
      candidates.push(localBm);
      toCreateInCloud.push(localBm);
      continue;
    }

    if (!localBm && cloudBm) {
      candidates.push(cloudBm);
      continue;
    }

    if (localBm && cloudBm) {
      const localMs = bookmarkTimestampMs(localBm);
      const cloudMs = bookmarkTimestampMs(cloudBm);
      const localIsNewer =
        localMs > cloudMs || (dirtySet.has(id) && localMs >= cloudMs && bookmarksDiffer(localBm, cloudBm));

      if (localIsNewer && bookmarksDiffer(localBm, cloudBm)) {
        const mergedBm: Bookmark = {
          ...cloudBm,
          ...localBm,
          createdAt: cloudBm.createdAt || localBm.createdAt,
          updatedAt: localBm.updatedAt || localBm.createdAt,
        };
        candidates.push(mergedBm);
        toUpdateInCloud.push(mergedBm);
      } else {
        candidates.push(cloudBm);
      }
    }
  }

  // Collapse semantic duplicates created offline on different devices with different IDs
  const dedupedBySemantic = new Map<string, Bookmark>();
  for (const bm of candidates) {
    const semKey = bookmarkSemanticKey(bm);
    const existing = dedupedBySemantic.get(semKey);
    if (!existing) {
      dedupedBySemantic.set(semKey, bm);
      continue;
    }

    // Keep the one that exists in cloud or has a custom title/note or newer timestamp
    const existingInCloud = cloudById.has(existing.id);
    const currentInCloud = cloudById.has(bm.id);
    const existingHasMeta = Boolean(existing.title?.trim() || existing.note?.trim());
    const currentHasMeta = Boolean(bm.title?.trim() || bm.note?.trim());

    let keeper = existing;
    let loser = bm;
    if (
      (!existingInCloud && currentInCloud) ||
      (existingInCloud === currentInCloud && !existingHasMeta && currentHasMeta) ||
      (existingInCloud === currentInCloud &&
        existingHasMeta === currentHasMeta &&
        bookmarkTimestampMs(bm) > bookmarkTimestampMs(existing))
    ) {
      keeper = bm;
      loser = existing;
    }

    // Preserve any custom title/note from the loser onto the keeper if keeper lacked one
    const combinedKeeper: Bookmark = {
      ...keeper,
      title: keeper.title?.trim() ? keeper.title : loser.title || '',
      note: keeper.note?.trim() ? keeper.note : loser.note || '',
    };
    dedupedBySemantic.set(semKey, combinedKeeper);

    // Cancel cloud creation for a semantic duplicate that was only local
    const createIdx = toCreateInCloud.findIndex((c) => c.id === loser.id);
    if (createIdx >= 0) {
      toCreateInCloud.splice(createIdx, 1);
    }
    if (cloudById.has(loser.id) && loser.id !== keeper.id) {
      toDeleteInCloud.push(loser.id);
    }
    if (bookmarksDiffer(combinedKeeper, keeper)) {
      const keeperCreateIdx = toCreateInCloud.findIndex((c) => c.id === combinedKeeper.id);
      if (keeperCreateIdx >= 0) {
        toCreateInCloud[keeperCreateIdx] = combinedKeeper;
      } else if (cloudById.has(combinedKeeper.id)) {
        const existingUpdateIdx = toUpdateInCloud.findIndex((u) => u.id === combinedKeeper.id);
        if (existingUpdateIdx >= 0) {
          toUpdateInCloud[existingUpdateIdx] = combinedKeeper;
        } else {
          toUpdateInCloud.push(combinedKeeper);
        }
      }
    }
  }

  const merged = Array.from(dedupedBySemantic.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  return {
    merged,
    toCreateInCloud,
    toUpdateInCloud,
    toDeleteInCloud,
    resolvedDeletedIds,
  };
}

const SYNCABLE_SETTINGS_KEYS: Array<keyof UserSettings> = [
  'preferredReadingLanguage',
  'preferredTranslationLanguage',
  'translationStyle',
  'theme',
  'fontSize',
  'lineHeight',
  'paragraphSpacing',
  'scrollBehavior',
  'autoResumeScroll',
  'autoScrollSpeed',
  'readingStyle',
  'readerLayoutMode',
  'pageTurnDirection',
  'textDirection',
  'writingMode',
  'readingWidth',
  'fontFamily',
  'defaultDisplayMode',
  'activeProviderId',
  'showGlossaryHints',
  'accessibility',
  'adultContentGate',
  'disablePersonalization',
  'hiddenTagIds',
  'censorProfanity',
];

/**
 * Per-field Last-Write-Wins merge for UserSettings.
 * Prevents an offline/secondary device that only modified `fontSize` from overwriting
 * another device's newer `theme` or `preferredTranslationLanguage`.
 */
export function mergeUserSettings(params: {
  baseDefaults: UserSettings;
  localSettings: UserSettings | null;
  localUpdatedAt?: string | null;
  localFieldUpdatedAt?: Partial<Record<keyof UserSettings, string>>;
  dirtyFields?: Array<keyof UserSettings>;
  cloudSettings: Partial<UserSettings> | null;
  cloudUpdatedAt?: string | null;
}): {
  merged: UserSettings;
  shouldPushToCloud: boolean;
  shouldUpdateLocal: boolean;
} {
  const {
    baseDefaults,
    localSettings,
    localUpdatedAt = null,
    localFieldUpdatedAt = {},
    dirtyFields = [],
    cloudSettings,
    cloudUpdatedAt = null,
  } = params;

  const localBase: UserSettings = localSettings
    ? {
        ...baseDefaults,
        ...localSettings,
        accessibility: baseDefaults.accessibility
          ? {
              ...baseDefaults.accessibility,
              ...(localSettings.accessibility ?? {}),
              narrationTouchZones: {
                ...baseDefaults.accessibility.narrationTouchZones,
                ...(localSettings.accessibility?.narrationTouchZones ?? {}),
              },
            }
          : localSettings.accessibility,
        adultContentGate: baseDefaults.adultContentGate
          ? { ...baseDefaults.adultContentGate, ...(localSettings.adultContentGate ?? {}) }
          : localSettings.adultContentGate,
      }
    : { ...baseDefaults };

  if (!cloudSettings) {
    return {
      merged: localBase,
      shouldPushToCloud: Boolean(localSettings),
      shouldUpdateLocal: false,
    };
  }

  const cloudMs = parseIsoMs(cloudUpdatedAt);
  const localDocMs = parseIsoMs(localUpdatedAt);
  const dirtyFieldSet = new Set(dirtyFields);

  const merged: UserSettings = { ...localBase };
  let shouldPushToCloud = false;
  let shouldUpdateLocal = false;

  for (const key of SYNCABLE_SETTINGS_KEYS) {
    const cloudVal = cloudSettings[key];
    const localVal = localBase[key];

    if (cloudVal === undefined) {
      if (localSettings && localVal !== baseDefaults[key]) {
        shouldPushToCloud = true;
      }
      continue;
    }

    if (!localSettings) {
      (merged[key] as UserSettings[typeof key]) = cloudVal as UserSettings[typeof key];
      shouldUpdateLocal = true;
      continue;
    }

    if (JSON.stringify(cloudVal) === JSON.stringify(localVal)) {
      continue;
    }

    const fieldMs = parseIsoMs(localFieldUpdatedAt[key]) || (dirtyFieldSet.has(key) ? localDocMs : 0);

    // Pending dirty local edits always win over stale cloud snapshots (even under minor serverTimestamp skew)
    if (dirtyFieldSet.has(key)) {
      (merged[key] as UserSettings[typeof key]) = localVal;
      shouldPushToCloud = true;
    } else if (fieldMs > cloudMs) {
      (merged[key] as UserSettings[typeof key]) = localVal;
      shouldPushToCloud = true;
    } else {
      if (key === 'accessibility' && baseDefaults.accessibility && cloudVal && typeof cloudVal === 'object') {
        const cA11y = cloudVal as NonNullable<UserSettings['accessibility']>;
        merged.accessibility = {
          ...baseDefaults.accessibility,
          ...cA11y,
          narrationTouchZones: {
            ...baseDefaults.accessibility.narrationTouchZones,
            ...(cA11y.narrationTouchZones ?? {}),
          },
        };
      } else if (
        key === 'adultContentGate' &&
        baseDefaults.adultContentGate &&
        cloudVal &&
        typeof cloudVal === 'object'
      ) {
        merged.adultContentGate = {
          ...baseDefaults.adultContentGate,
          ...(cloudVal as NonNullable<UserSettings['adultContentGate']>),
        };
      } else {
        (merged[key] as UserSettings[typeof key]) = cloudVal as UserSettings[typeof key];
      }
      shouldUpdateLocal = true;
    }
  }

  return { merged, shouldPushToCloud, shouldUpdateLocal };
}

/**
 * Conflict-free union merge for ReadingStats & streaks across devices.
 * Guarantees completed chapters, active reading days, and earliest badge unlock dates
 * are never lost when two devices read offline or sign in out of order.
 */
export function mergeReadingStats(
  local: ReadingStats | null | undefined,
  cloud: ReadingStats | null | undefined,
  referenceDateStr: string = new Date().toISOString().slice(0, 10)
): {
  merged: ReadingStats;
  shouldPushToCloud: boolean;
  shouldUpdateLocal: boolean;
} {
  const empty: ReadingStats = {
    completedChapterKeys: [],
    activeDates: [],
    currentStreak: 0,
    longestStreak: 0,
    lastActiveDate: null,
    unlockedBadgeDates: {},
  };

  const l = local ?? empty;
  const c = cloud ?? empty;

  const completedSet = new Set([...c.completedChapterKeys, ...l.completedChapterKeys]);
  const completedChapterKeys = Array.from(completedSet).sort();

  const activeDatesSet = new Set([...c.activeDates, ...l.activeDates]);
  const activeDates = Array.from(activeDatesSet)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  const unlockedBadgeDates: Record<string, string> = { ...(c.unlockedBadgeDates ?? {}) };
  for (const [badgeId, dateStr] of Object.entries(l.unlockedBadgeDates ?? {})) {
    const existing = unlockedBadgeDates[badgeId];
    if (!existing || dateStr < existing) {
      unlockedBadgeDates[badgeId] = dateStr;
    }
  }

  const streaks = computeStreaks(activeDates, referenceDateStr);
  const longestStreak = Math.max(
    streaks.longestStreak,
    l.longestStreak || 0,
    c.longestStreak || 0
  );

  const merged: ReadingStats = {
    completedChapterKeys,
    activeDates,
    currentStreak: streaks.currentStreak,
    longestStreak,
    lastActiveDate: streaks.lastActiveDate,
    unlockedBadgeDates,
  };

  const cloudCompletedSet = new Set(c.completedChapterKeys);
  const cloudDatesSet = new Set(c.activeDates);
  const shouldPushToCloud =
    !cloud ||
    completedChapterKeys.some((k) => !cloudCompletedSet.has(k)) ||
    activeDates.some((d) => !cloudDatesSet.has(d)) ||
    Object.keys(unlockedBadgeDates).some((id) => !c.unlockedBadgeDates?.[id]) ||
    longestStreak > (c.longestStreak || 0) ||
    streaks.currentStreak !== (c.currentStreak || 0);

  const localCompletedSet = new Set(l.completedChapterKeys);
  const localDatesSet = new Set(l.activeDates);
  const shouldUpdateLocal =
    !local ||
    completedChapterKeys.some((k) => !localCompletedSet.has(k)) ||
    activeDates.some((d) => !localDatesSet.has(d)) ||
    Object.keys(unlockedBadgeDates).some((id) => !l.unlockedBadgeDates?.[id]) ||
    longestStreak > (l.longestStreak || 0);

  return { merged, shouldPushToCloud, shouldUpdateLocal };
}
