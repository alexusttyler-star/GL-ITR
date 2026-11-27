import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReadingMilestones,
  computeStreaks,
  recordReadingActivity,
} from './milestones';
import type { BookSummary, ReadingStats } from './types';

const makeBook = (overrides: Partial<BookSummary>): BookSummary => ({
  id: 'b1',
  title: 'Book One',
  author: 'Author',
  sourceLanguage: 'zh',
  sourceType: 'authorized-sample',
  category: 'Xianxia & Cultivation',
  region: 'East Asia',
  popularityScore: 500,
  publishedDate: '2026-11-01',
  isNewRelease: false,
  authorizationNote: 'Authorized',
  synopsis: 'Synopsis',
  chapterCount: 2,
  totalWords: 200,
  progress: {
    chapterId: 'b1-ch-1',
    chapterNumber: 1,
    paragraphIndex: 0,
    percentComplete: 0,
    lastReadAt: '2026-11-15T00:00:00.000Z',
  },
  chaptersMeta: [
    { id: 'b1-ch-1', chapterNumber: 1, title: 'Ch 1', wordCount: 100 },
    { id: 'b1-ch-2', chapterNumber: 2, title: 'Ch 2', wordCount: 100 },
  ],
  createdAt: '2026-11-15T00:00:00.000Z',
  updatedAt: '2026-11-15T00:00:00.000Z',
  ...overrides,
});

test('computeStreaks calculates consecutive days and preserves longest streak after gap', () => {
  const result = computeStreaks(
    ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-14', '2026-11-15'],
    '2026-11-15'
  );
  assert.equal(result.currentStreak, 2);
  assert.equal(result.longestStreak, 3);
  assert.equal(result.lastActiveDate, '2026-11-15');

  const broken = computeStreaks(['2026-11-01', '2026-11-02'], '2026-11-15');
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.longestStreak, 2);
});

test('computeReadingMilestones unlocks chapter, streak, and language badges and upgrades profile status', () => {
  let stats: ReadingStats = {
    completedChapterKeys: [],
    activeDates: ['2026-11-14'],
    currentStreak: 1,
    longestStreak: 1,
    lastActiveDate: '2026-11-14',
    unlockedBadgeDates: {},
  };

  stats = recordReadingActivity(stats, {
    dateStr: '2026-11-15',
    completedChapterKey: 'b1:b1-ch-1',
    nowIso: '2026-11-15T12:00:00.000Z',
  });

  const books: BookSummary[] = [
    makeBook({
      id: 'b1',
      sourceLanguage: 'zh',
      progress: {
        chapterId: 'b1-ch-1',
        chapterNumber: 1,
        paragraphIndex: 4,
        percentComplete: 50,
        lastReadAt: '2026-11-15T12:00:00.000Z',
      },
    }),
    makeBook({
      id: 'b2',
      sourceLanguage: 'ja',
      progress: {
        chapterId: 'b2-ch-1',
        chapterNumber: 1,
        paragraphIndex: 1,
        percentComplete: 20,
        lastReadAt: '2026-11-15T11:00:00.000Z',
      },
    }),
  ];

  const summary = computeReadingMilestones(stats, books, '2026-11-15');
  assert.equal(summary.chaptersCompleted, 1);
  assert.equal(summary.stats.currentStreak, 2);
  assert.equal(summary.languagesExplored, 2);
  assert.equal(summary.profileStatus.title, 'Archive Keeper');

  const firstChapBadge = summary.badges.find((b) => b.id === 'first-chapter');
  const streak2Badge = summary.badges.find((b) => b.id === 'streak-2');
  const polyglotBadge = summary.badges.find((b) => b.id === 'polyglot-2');
  const chapter5Badge = summary.badges.find((b) => b.id === 'chapter-five');

  assert.equal(firstChapBadge?.unlocked, true);
  assert.equal(streak2Badge?.unlocked, true);
  assert.equal(polyglotBadge?.unlocked, true);
  assert.equal(chapter5Badge?.unlocked, false);
});
