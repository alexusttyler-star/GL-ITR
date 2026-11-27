import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculatePriorityScore,
  castNovelVote,
  claimDailyGoalReward,
  convertSilverToGold,
  createDefaultWallet,
  evaluateDailyGoals,
  SILVER_PER_GOLD,
  sortNovelRequestsByPriority,
} from './requestQueue';
import type { Bookmark, GlossaryEntry, NovelRequest, ReadingStats } from './types';

function makeRequest(overrides: Partial<NovelRequest> = {}): NovelRequest {
  const goldVotes = overrides.goldVotes ?? 0;
  const silverVotes = overrides.silverVotes ?? 0;
  return {
    id: 'req-1',
    title: 'Sample Novel',
    author: 'Author Name',
    summary: 'A mystery unfolds across lantern-lit canals.',
    coverArtUrl: 'preset:crimson-lantern',
    sourceLanguage: 'zh',
    category: 'Mystery & Archive',
    region: 'East Asia',
    submittedByUid: 'user-1',
    submittedByName: 'Reader',
    status: 'queued',
    goldVotes,
    silverVotes,
    priorityScore: overrides.priorityScore ?? calculatePriorityScore(goldVotes, silverVotes),
    sourceChapters: [],
    translatedChapters: [],
    translationTargetLanguage: 'en',
    translationStyle: 'natural',
    createdAt: '2026-11-16T00:00:00.000Z',
    updatedAt: '2026-11-16T00:00:00.000Z',
    ...overrides,
  };
}

test('priority score weights 100 Silver Coins equal to 1 Golden Coin', () => {
  assert.equal(SILVER_PER_GOLD, 100);
  assert.equal(calculatePriorityScore(1, 0), 100);
  assert.equal(calculatePriorityScore(0, 100), 100);
  assert.equal(calculatePriorityScore(3, 45), 345);
});

test('convertSilverToGold enforces 100:1 exchange ratio and rejects insufficient silver', () => {
  const today = '2026-11-16';
  const wallet = {
    ...createDefaultWallet('user-1', today),
    silverCoins: 250,
    goldCoins: 1,
  };

  const converted = convertSilverToGold(wallet, 2, '2026-11-16T10:00:00.000Z');
  assert.equal(converted.silverSpent, 200);
  assert.equal(converted.goldGained, 2);
  assert.equal(converted.wallet.silverCoins, 50);
  assert.equal(converted.wallet.goldCoins, 3);
  assert.equal(converted.wallet.totalSilverConverted, 200);

  assert.throws(
    () => convertSilverToGold(converted.wallet, 1, '2026-11-16T10:01:00.000Z'),
    /Need 100 Silver Coins/
  );
});

test('castNovelVote deducts coins and bumps request priority cleanly', () => {
  const today = '2026-11-16';
  const wallet = {
    ...createDefaultWallet('user-1', today),
    goldCoins: 2,
    silverCoins: 120,
  };
  const req = makeRequest({ id: 'req-alpha', goldVotes: 1, silverVotes: 20 });

  const afterGold = castNovelVote(wallet, req, {
    coinType: 'gold',
    amount: 2,
    nowIso: '2026-11-16T10:05:00.000Z',
  });
  assert.equal(afterGold.wallet.goldCoins, 0);
  assert.equal(afterGold.request.goldVotes, 3);
  assert.equal(afterGold.request.priorityScore, 320);

  const afterSilver = castNovelVote(afterGold.wallet, afterGold.request, {
    coinType: 'silver',
    amount: 100,
    nowIso: '2026-11-16T10:06:00.000Z',
  });
  assert.equal(afterSilver.wallet.silverCoins, 20);
  assert.equal(afterSilver.request.silverVotes, 120);
  assert.equal(afterSilver.request.priorityScore, 420);
});

test('sortNovelRequestsByPriority ranks highest active priority first and published last', () => {
  const sorted = sortNovelRequestsByPriority([
    makeRequest({ id: 'low', goldVotes: 1, silverVotes: 0 }),
    makeRequest({ id: 'pub', goldVotes: 50, silverVotes: 0, status: 'published' }),
    makeRequest({ id: 'top', goldVotes: 4, silverVotes: 50 }),
    makeRequest({ id: 'mid', goldVotes: 2, silverVotes: 120 }),
  ]);

  assert.deepEqual(
    sorted.map((r) => r.id),
    ['top', 'mid', 'low', 'pub']
  );
});

test('daily goals evaluate real activity and award silver once per day', () => {
  const today = '2026-11-16';
  const wallet = createDefaultWallet('user-1', today);
  const stats: ReadingStats = {
    completedChapterKeys: ['book-rain-pavilion:book-rain-pavilion-ch-1'],
    activeDates: [today],
    currentStreak: 1,
    longestStreak: 1,
    lastActiveDate: today,
    unlockedBadgeDates: {},
  };
  const bookmarks: Bookmark[] = [];
  const glossary: GlossaryEntry[] = [];

  const goals = evaluateDailyGoals({ stats, bookmarks, glossary, wallet, todayStr: today });
  assert.equal(goals.find((g) => g.id === 'daily-reading')?.completed, true);
  assert.equal(goals.find((g) => g.id === 'complete-chapter')?.completed, true);
  assert.equal(goals.find((g) => g.id === 'glossary-or-bookmark')?.completed, false);

  const claimRes = claimDailyGoalReward(
    wallet,
    goals,
    'daily-reading',
    today,
    '2026-11-16T11:00:00.000Z'
  );
  assert.equal(claimRes.silverAwarded, 25);
  assert.equal(claimRes.wallet.silverCoins, 100);

  // Double-claim prevention
  const updatedGoals = evaluateDailyGoals({
    stats,
    bookmarks,
    glossary,
    wallet: claimRes.wallet,
    todayStr: today,
  });
  assert.throws(
    () =>
      claimDailyGoalReward(
        claimRes.wallet,
        updatedGoals,
        'daily-reading',
        today,
        '2026-11-16T11:01:00.000Z'
      ),
    /already been claimed/
  );

  // Locked goal cannot be claimed
  assert.throws(
    () =>
      claimDailyGoalReward(
        claimRes.wallet,
        updatedGoals,
        'glossary-or-bookmark',
        today,
        '2026-11-16T11:02:00.000Z'
      ),
    /Complete/
  );
});
