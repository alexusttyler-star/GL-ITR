import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mergeBookmarks,
  mergeReadingProgress,
  mergeReadingStats,
  mergeUserSettings,
} from './syncMerge';
import type { Bookmark, ReadingProgress, ReadingStats, UserSettings } from './types';

const BASE_SETTINGS: UserSettings = {
  preferredReadingLanguage: 'zh',
  preferredTranslationLanguage: 'en',
  translationStyle: 'natural',
  theme: 'light',
  fontSize: 19,
  lineHeight: 1.85,
  paragraphSpacing: 'comfortable',
  scrollBehavior: 'smooth',
  autoResumeScroll: true,
  autoScrollSpeed: 'off',
  readingStyle: 'vertical',
  readingWidth: 'standard',
  fontFamily: 'serif',
  defaultDisplayMode: 'side-by-side',
  activeProviderId: 'mock-translator',
  apiConnectionMode: 'mock',
  customApiEndpoint: '',
  customModelName: '',
  customEnvVarName: 'CUSTOM_TRANSLATION_API_KEY',
  fallbackToMockWhenUnconfigured: true,
  showGlossaryHints: true,
};

test('mergeReadingProgress picks newer timestamp and breaks ties by furthest progress', () => {
  const older: ReadingProgress = {
    chapterId: 'ch-1',
    chapterNumber: 1,
    paragraphIndex: 3,
    percentComplete: 15,
    lastReadAt: '2026-11-16T10:00:00.000Z',
  };
  const newer: ReadingProgress = {
    chapterId: 'ch-2',
    chapterNumber: 2,
    paragraphIndex: 8,
    percentComplete: 62,
    lastReadAt: '2026-11-16T11:30:00.000Z',
  };

  const localWins = mergeReadingProgress(newer, older);
  assert.equal(localWins.winner, 'local');
  assert.equal(localWins.shouldPushToCloud, true);
  assert.equal(localWins.merged?.chapterId, 'ch-2');

  const cloudWins = mergeReadingProgress(older, newer);
  assert.equal(cloudWins.winner, 'cloud');
  assert.equal(cloudWins.shouldUpdateLocal, true);
  assert.equal(cloudWins.merged?.paragraphIndex, 8);

  const sameTimeFurtherLocal = mergeReadingProgress(
    { ...newer, lastReadAt: '2026-11-16T12:00:00.000Z' },
    { ...older, lastReadAt: '2026-11-16T12:00:00.000Z' }
  );
  assert.equal(sameTimeFurtherLocal.winner, 'local');
  assert.equal(sameTimeFurtherLocal.shouldPushToCloud, true);
});

test('mergeBookmarks reconciles creations, renames, semantic duplicates, and deletion tombstones', () => {
  const cloudBm1: Bookmark = {
    id: 'bm-1',
    bookId: 'book-a',
    chapterId: 'ch-1',
    chapterNumber: 1,
    chapterTitle: 'Opening',
    paragraphIndex: 2,
    paragraphOffsetRatio: 0.25,
    scrollY: 200,
    scrollRatio: 0.2,
    title: 'Old Title',
    excerpt: 'Line two',
    note: '',
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-11-15T10:00:00.000Z',
  };
  const cloudBmDeleted: Bookmark = {
    ...cloudBm1,
    id: 'bm-del',
    paragraphIndex: 9,
    title: 'Should Delete',
    createdAt: '2026-11-15T10:05:00.000Z',
    updatedAt: '2026-11-15T10:05:00.000Z',
  };

  const localRenamedBm1: Bookmark = {
    ...cloudBm1,
    title: 'Renamed Offline',
    updatedAt: '2026-11-16T09:00:00.000Z',
  };
  const localNewBm2: Bookmark = {
    ...cloudBm1,
    id: 'bm-local-2',
    paragraphIndex: 5,
    title: 'Device B Bookmark',
    createdAt: '2026-11-16T09:30:00.000Z',
    updatedAt: '2026-11-16T09:30:00.000Z',
  };
  // Semantic duplicate at exact same spot as bm-1 with another offline ID
  const semanticDup: Bookmark = {
    ...cloudBm1,
    id: 'bm-dup-offline',
    title: '',
    note: 'Important clue',
    createdAt: '2026-11-16T08:00:00.000Z',
  };

  const res = mergeBookmarks({
    localBookmarks: [localRenamedBm1, localNewBm2, semanticDup],
    cloudBookmarks: [cloudBm1, cloudBmDeleted],
    deletedBookmarkIds: { 'bm-del': '2026-11-16T09:45:00.000Z' },
    dirtyBookmarkIds: ['bm-1', 'bm-local-2'],
  });

  assert.equal(res.merged.length, 2);
  assert.deepEqual(res.toDeleteInCloud, ['bm-del']);
  assert.deepEqual(res.toCreateInCloud.map((b) => b.id), ['bm-local-2']);
  assert.equal(res.toUpdateInCloud.length, 1);
  assert.equal(res.toUpdateInCloud[0].id, 'bm-1');
  assert.equal(res.toUpdateInCloud[0].title, 'Renamed Offline');
  assert.equal(res.toUpdateInCloud[0].note, 'Important clue');
});

test('mergeUserSettings merges per-field timestamps without clobbering untouched fields', () => {
  const localSettings: UserSettings = {
    ...BASE_SETTINGS,
    theme: 'light',
    fontSize: 22, // Edited offline on Device B
  };
  const cloudSettings: Partial<UserSettings> = {
    ...BASE_SETTINGS,
    theme: 'dark', // Edited earlier on Device A
    fontSize: 19,
  };

  const res = mergeUserSettings({
    baseDefaults: BASE_SETTINGS,
    localSettings,
    localUpdatedAt: '2026-11-16T12:00:00.000Z',
    localFieldUpdatedAt: { fontSize: '2026-11-16T12:00:00.000Z' },
    dirtyFields: ['fontSize'],
    cloudSettings,
    cloudUpdatedAt: '2026-11-16T11:00:00.000Z',
  });

  assert.equal(res.merged.theme, 'dark'); // Preserved from cloud!
  assert.equal(res.merged.fontSize, 22); // Preserved local edit!
  assert.equal(res.shouldPushToCloud, true);
  assert.equal(res.shouldUpdateLocal, true);
});

test('mergeUserSettings never reverts pending dirty local spacing or layout edits due to clock skew', () => {
  const localSettings: UserSettings = {
    ...BASE_SETTINGS,
    paragraphSpacing: 'relaxed',
    readerLayoutMode: 'paginated',
    pageTurnDirection: 'rtl',
    fontSize: 23,
  };
  const cloudSettings: Partial<UserSettings> = {
    ...BASE_SETTINGS,
    paragraphSpacing: 'comfortable',
    readerLayoutMode: 'vertical',
    pageTurnDirection: 'ltr',
    fontSize: 19,
  };

  const res = mergeUserSettings({
    baseDefaults: BASE_SETTINGS,
    localSettings,
    localUpdatedAt: '2026-11-16T12:00:00.000Z',
    localFieldUpdatedAt: {
      paragraphSpacing: '2026-11-16T12:00:00.000Z',
      readerLayoutMode: '2026-11-16T12:00:00.000Z',
      pageTurnDirection: '2026-11-16T12:00:00.000Z',
      fontSize: '2026-11-16T12:00:00.000Z',
    },
    dirtyFields: ['paragraphSpacing', 'readerLayoutMode', 'pageTurnDirection', 'fontSize'],
    cloudSettings,
    // Cloud serverTimestamp slightly ahead of local device clock
    cloudUpdatedAt: '2026-11-16T12:00:05.000Z',
  });

  assert.equal(res.merged.paragraphSpacing, 'relaxed');
  assert.equal(res.merged.readerLayoutMode, 'paginated');
  assert.equal(res.merged.pageTurnDirection, 'rtl');
  assert.equal(res.merged.fontSize, 23);
  assert.equal(res.shouldPushToCloud, true);
});

test('mergeReadingStats unions completed chapters and active reading dates across devices', () => {
  const localStats: ReadingStats = {
    completedChapterKeys: ['b1:c1', 'b1:c2'],
    activeDates: ['2026-11-14', '2026-11-16'],
    currentStreak: 1,
    longestStreak: 1,
    lastActiveDate: '2026-11-16',
    unlockedBadgeDates: { 'first-chapter': '2026-11-14' },
  };
  const cloudStats: ReadingStats = {
    completedChapterKeys: ['b1:c1', 'b2:c1'],
    activeDates: ['2026-11-15'],
    currentStreak: 1,
    longestStreak: 1,
    lastActiveDate: '2026-11-15',
    unlockedBadgeDates: { 'first-chapter': '2026-11-15', 'polyglot-2': '2026-11-15' },
  };

  const res = mergeReadingStats(localStats, cloudStats, '2026-11-16');
  assert.deepEqual(res.merged.completedChapterKeys, ['b1:c1', 'b1:c2', 'b2:c1']);
  assert.deepEqual(res.merged.activeDates, ['2026-11-14', '2026-11-15', '2026-11-16']);
  assert.equal(res.merged.currentStreak, 3);
  assert.equal(res.merged.longestStreak, 3);
  assert.equal(res.merged.unlockedBadgeDates['first-chapter'], '2026-11-14');
  assert.equal(res.merged.unlockedBadgeDates['polyglot-2'], '2026-11-15');
  assert.equal(res.shouldPushToCloud, true);
  assert.equal(res.shouldUpdateLocal, true);
});
