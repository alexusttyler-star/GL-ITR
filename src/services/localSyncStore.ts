import type { LocalSyncSnapshot } from '../../shared/syncMerge';
import type { Bookmark, ReadingProgress, ReadingStats, UserSettings } from '../../shared/types';

export const LAST_POSITION_KEY = 'glitr_last_reading_position';
const SYNC_STORAGE_PREFIX = 'glitr_sync_state_v1:';
const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function createEmptySyncSnapshot(): LocalSyncSnapshot {
  return {
    version: 1,
    lastPosition: null,
    readingStates: {},
    bookmarks: [],
    deletedBookmarkIds: {},
    settings: null,
    settingsUpdatedAt: null,
    settingsFieldUpdatedAt: {},
    stats: null,
    dirty: {
      bookmarkIds: [],
      deletedBookmarkIds: [],
      readingBookIds: [],
      settingsFields: [],
      stats: false,
    },
  };
}

function getScopeKey(uid?: string | null): string {
  return `${SYNC_STORAGE_PREFIX}${uid ? `uid:${uid}` : 'guest'}`;
}

function pruneOldTombstones(tombstones: Record<string, string>): Record<string, string> {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  const next: Record<string, string> = {};
  for (const [id, iso] of Object.entries(tombstones)) {
    const ms = Date.parse(iso);
    if (Number.isFinite(ms) && ms >= cutoff) {
      next[id] = iso;
    }
  }
  return next;
}

export function readSyncSnapshot(uid?: string | null): LocalSyncSnapshot {
  try {
    const raw = window.localStorage.getItem(getScopeKey(uid));
    if (!raw) return createEmptySyncSnapshot();
    const parsed = JSON.parse(raw) as Partial<LocalSyncSnapshot>;
    const empty = createEmptySyncSnapshot();
    return {
      version: 1,
      lastPosition: parsed.lastPosition ?? null,
      readingStates: parsed.readingStates ?? {},
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      deletedBookmarkIds: pruneOldTombstones(parsed.deletedBookmarkIds ?? {}),
      settings: parsed.settings ?? null,
      settingsUpdatedAt: parsed.settingsUpdatedAt ?? null,
      settingsFieldUpdatedAt: parsed.settingsFieldUpdatedAt ?? {},
      stats: parsed.stats ?? null,
      dirty: {
        bookmarkIds: Array.isArray(parsed.dirty?.bookmarkIds) ? parsed.dirty!.bookmarkIds : [],
        deletedBookmarkIds: Array.isArray(parsed.dirty?.deletedBookmarkIds)
          ? parsed.dirty!.deletedBookmarkIds
          : [],
        readingBookIds: Array.isArray(parsed.dirty?.readingBookIds)
          ? parsed.dirty!.readingBookIds
          : [],
        settingsFields: Array.isArray(parsed.dirty?.settingsFields)
          ? parsed.dirty!.settingsFields
          : [],
        stats: Boolean(parsed.dirty?.stats),
      },
    };
  } catch {
    return createEmptySyncSnapshot();
  }
}

export function writeSyncSnapshot(snapshot: LocalSyncSnapshot, uid?: string | null): void {
  try {
    const pruned: LocalSyncSnapshot = {
      ...snapshot,
      deletedBookmarkIds: pruneOldTombstones(snapshot.deletedBookmarkIds),
    };
    window.localStorage.setItem(getScopeKey(uid), JSON.stringify(pruned));
    if (pruned.lastPosition) {
      window.localStorage.setItem(LAST_POSITION_KEY, JSON.stringify(pruned.lastPosition));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function readLegacyLastPosition(): {
  bookId: string;
  chapterId: string;
  paragraphIndex: number;
  lastReadAt: string;
} | null {
  try {
    const raw = window.localStorage.getItem(LAST_POSITION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      bookId?: string;
      chapterId?: string;
      paragraphIndex?: number;
      lastReadAt?: string;
    };
    if (parsed.bookId && parsed.chapterId) {
      return {
        bookId: parsed.bookId,
        chapterId: parsed.chapterId,
        paragraphIndex: typeof parsed.paragraphIndex === 'number' ? parsed.paragraphIndex : 0,
        lastReadAt: parsed.lastReadAt || new Date(0).toISOString(),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function updateSyncSnapshot(
  uid: string | null | undefined,
  updater: (prev: LocalSyncSnapshot) => LocalSyncSnapshot
): LocalSyncSnapshot {
  const prev = readSyncSnapshot(uid);
  const next = updater(prev);
  writeSyncSnapshot(next, uid);
  return next;
}

export function recordLocalReadingProgress(
  uid: string | null | undefined,
  bookId: string,
  progress: ReadingProgress,
  markDirty: boolean
): LocalSyncSnapshot {
  return updateSyncSnapshot(uid, (prev) => {
    const readingBookIds = markDirty
      ? Array.from(new Set([...prev.dirty.readingBookIds, bookId]))
      : prev.dirty.readingBookIds;
    return {
      ...prev,
      lastPosition: {
        bookId,
        chapterId: progress.chapterId,
        paragraphIndex: progress.paragraphIndex,
        lastReadAt: progress.lastReadAt,
      },
      readingStates: {
        ...prev.readingStates,
        [bookId]: progress,
      },
      dirty: {
        ...prev.dirty,
        readingBookIds,
      },
    };
  });
}

export function recordLocalBookmarkSave(
  uid: string | null | undefined,
  bookmark: Bookmark,
  markDirty: boolean
): LocalSyncSnapshot {
  return updateSyncSnapshot(uid, (prev) => {
    const nextDeleted = { ...prev.deletedBookmarkIds };
    delete nextDeleted[bookmark.id];
    const bookmarkIds = markDirty
      ? Array.from(new Set([...prev.dirty.bookmarkIds, bookmark.id]))
      : prev.dirty.bookmarkIds;
    return {
      ...prev,
      bookmarks: [bookmark, ...prev.bookmarks.filter((b) => b.id !== bookmark.id)],
      deletedBookmarkIds: nextDeleted,
      dirty: {
        ...prev.dirty,
        bookmarkIds,
        deletedBookmarkIds: prev.dirty.deletedBookmarkIds.filter((id) => id !== bookmark.id),
      },
    };
  });
}

export function recordLocalBookmarkDelete(
  uid: string | null | undefined,
  bookmarkId: string,
  markDirty: boolean
): LocalSyncSnapshot {
  const nowIso = new Date().toISOString();
  return updateSyncSnapshot(uid, (prev) => ({
    ...prev,
    bookmarks: prev.bookmarks.filter((b) => b.id !== bookmarkId),
    deletedBookmarkIds: {
      ...prev.deletedBookmarkIds,
      [bookmarkId]: nowIso,
    },
    dirty: {
      ...prev.dirty,
      bookmarkIds: prev.dirty.bookmarkIds.filter((id) => id !== bookmarkId),
      deletedBookmarkIds: markDirty
        ? Array.from(new Set([...prev.dirty.deletedBookmarkIds, bookmarkId]))
        : prev.dirty.deletedBookmarkIds,
    },
  }));
}

export function recordLocalSettingsChange(
  uid: string | null | undefined,
  nextSettings: UserSettings,
  changedKeys: Array<keyof UserSettings>,
  markDirty: boolean,
  minTimestampMs = 0
): LocalSyncSnapshot {
  const nowIso = new Date(Math.max(Date.now(), minTimestampMs)).toISOString();
  return updateSyncSnapshot(uid, (prev) => {
    const fieldTimes = { ...prev.settingsFieldUpdatedAt };
    for (const key of changedKeys) {
      const prevMs = fieldTimes[key] ? Date.parse(fieldTimes[key]!) : 0;
      const effectiveMs = Math.max(Date.now(), minTimestampMs, Number.isFinite(prevMs) ? prevMs + 1 : 0);
      fieldTimes[key] = new Date(effectiveMs).toISOString();
    }
    const dirtyFields = markDirty
      ? Array.from(new Set([...prev.dirty.settingsFields, ...changedKeys]))
      : prev.dirty.settingsFields;
    return {
      ...prev,
      settings: nextSettings,
      settingsUpdatedAt: nowIso,
      settingsFieldUpdatedAt: fieldTimes,
      dirty: {
        ...prev.dirty,
        settingsFields: dirtyFields,
      },
    };
  });
}

export function recordLocalStatsChange(
  uid: string | null | undefined,
  stats: ReadingStats,
  markDirty: boolean
): LocalSyncSnapshot {
  return updateSyncSnapshot(uid, (prev) => ({
    ...prev,
    stats,
    dirty: {
      ...prev.dirty,
      stats: markDirty ? true : prev.dirty.stats,
    },
  }));
}

/**
 * Extracts guest-created dirty mutations when transitioning from signed-out to signed-in
 * and clears guest dirty flags once handed off so they do not cross-contaminate future accounts.
 */
export function consumeGuestDirtyOverrides(): {
  bookmarks: Bookmark[];
  deletedBookmarkIds: Record<string, string>;
  dirtyBookmarkIds: string[];
  readingStates: Record<string, ReadingProgress>;
  settings: UserSettings | null;
  settingsUpdatedAt: string | null;
  settingsFieldUpdatedAt: Partial<Record<keyof UserSettings, string>>;
  dirtySettingsFields: Array<keyof UserSettings>;
  stats: ReadingStats | null;
  hasGuestDirtyStats: boolean;
} | null {
  const guest = readSyncSnapshot(null);
  const hasAnything =
    guest.dirty.bookmarkIds.length > 0 ||
    guest.dirty.deletedBookmarkIds.length > 0 ||
    guest.dirty.readingBookIds.length > 0 ||
    guest.dirty.settingsFields.length > 0 ||
    guest.dirty.stats;

  if (!hasAnything) return null;

  const dirtyReadingStates: Record<string, ReadingProgress> = {};
  for (const bookId of guest.dirty.readingBookIds) {
    if (guest.readingStates[bookId]) {
      dirtyReadingStates[bookId] = guest.readingStates[bookId];
    }
  }

  const dirtyBookmarkSet = new Set(guest.dirty.bookmarkIds);
  const dirtyBookmarks = guest.bookmarks.filter((b) => dirtyBookmarkSet.has(b.id));

  const dirtyDeleted: Record<string, string> = {};
  for (const id of guest.dirty.deletedBookmarkIds) {
    if (guest.deletedBookmarkIds[id]) {
      dirtyDeleted[id] = guest.deletedBookmarkIds[id];
    }
  }

  // Clear dirty flags in guest store now that they are being merged into user store
  writeSyncSnapshot(
    {
      ...guest,
      dirty: {
        bookmarkIds: [],
        deletedBookmarkIds: [],
        readingBookIds: [],
        settingsFields: [],
        stats: false,
      },
    },
    null
  );

  return {
    bookmarks: dirtyBookmarks,
    deletedBookmarkIds: dirtyDeleted,
    dirtyBookmarkIds: guest.dirty.bookmarkIds,
    readingStates: dirtyReadingStates,
    settings: guest.settings,
    settingsUpdatedAt: guest.settingsUpdatedAt,
    settingsFieldUpdatedAt: guest.settingsFieldUpdatedAt,
    dirtySettingsFields: guest.dirty.settingsFields,
    stats: guest.stats,
    hasGuestDirtyStats: guest.dirty.stats,
  };
}
