import type {
  Bookmark,
  CoinWallet,
  DailyGoalId,
  DailyGoalStatus,
  GlossaryEntry,
  NovelRequest,
  PaidCoinTierDescriptor,
  ReadingStats,
  VoteCoinType,
} from './types';

export const SILVER_PER_GOLD = 100;
export const GOLD_PRIORITY_WEIGHT = 100;
export const SILVER_PRIORITY_WEIGHT = 1;

export const PAID_COIN_TIERS: PaidCoinTierDescriptor[] = [
  {
    id: 'supporter',
    name: 'Reader Supporter Pack',
    badgeLabel: 'Starter Bundle',
    priceDisplay: '$4.99 one-time',
    goldCoinsIncluded: 25,
    bonusSilverCoins: 250,
    perks: [
      '25 Golden Coins (+2,500 Priority Points)',
      '250 Bonus Silver Coins for rapid priority bumps',
      'Direct support for licensed AI chapter batches',
    ],
    accountSetupStatus: 'separate-account-pending',
    billingNote:
      'Merchant & payment account setup is configured separately outside this reader.',
  },
  {
    id: 'scholar',
    name: 'Scholar Archivist Tier',
    badgeLabel: 'Monthly Tier',
    priceDisplay: '$9.99 / month',
    goldCoinsIncluded: 70,
    bonusSilverCoins: 500,
    perks: [
      '70 Golden Coins delivered monthly',
      '500 Bonus Silver Coins upon renewal',
      'Priority consideration during bi-weekly editorial publishing',
    ],
    accountSetupStatus: 'separate-account-pending',
    billingNote:
      'Subscription billing account is set up separately; no payment is collected here.',
  },
  {
    id: 'patron',
    name: 'Guild Patron Library Tier',
    badgeLabel: 'Patron Reserve',
    priceDisplay: '$24.99 / month',
    goldCoinsIncluded: 200,
    bonusSilverCoins: 1500,
    perks: [
      '200 Golden Coins delivered monthly',
      '1,500 Bonus Silver Coins for multi-volume anthology votes',
      'Custom glossary review priority when queued titles publish',
    ],
    accountSetupStatus: 'separate-account-pending',
    billingNote:
      'External billing account setup required separately before checkout activates.',
  },
];

export function calculatePriorityScore(goldVotes: number, silverVotes: number): number {
  const safeGold = Math.max(0, Math.floor(goldVotes));
  const safeSilver = Math.max(0, Math.floor(silverVotes));
  return safeGold * GOLD_PRIORITY_WEIGHT + safeSilver * SILVER_PRIORITY_WEIGHT;
}

export function sortNovelRequestsByPriority(requests: NovelRequest[]): NovelRequest[] {
  const statusRank = (status: NovelRequest['status']): number => {
    switch (status) {
      case 'translated-review':
        return 0;
      case 'translating':
        return 1;
      case 'queued':
        return 2;
      case 'published':
        return 3;
      case 'declined':
        return 4;
      default:
        return 5;
    }
  };

  return [...requests].sort((a, b) => {
    const aActive = a.status !== 'published' && a.status !== 'declined';
    const bActive = b.status !== 'published' && b.status !== 'declined';
    if (aActive !== bActive) {
      return aActive ? -1 : 1;
    }
    if (!aActive && !bActive && a.status !== b.status) {
      return statusRank(a.status) - statusRank(b.status);
    }
    const scoreDiff = b.priorityScore - a.priorityScore;
    if (scoreDiff !== 0) return scoreDiff;
    const goldDiff = b.goldVotes - a.goldVotes;
    if (goldDiff !== 0) return goldDiff;
    const silverDiff = b.silverVotes - a.silverVotes;
    if (silverDiff !== 0) return silverDiff;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function createDefaultWallet(uid: string, todayStr: string): CoinWallet {
  return {
    uid,
    goldCoins: 2,
    silverCoins: 75,
    lifetimeGoldPurchased: 0,
    lifetimeSilverEarned: 75,
    totalSilverConverted: 0,
    paidTier: 'free',
    lastGoalResetDate: todayStr,
    claimedDailyGoals: [],
    updatedAt: `${todayStr}T00:00:00.000Z`,
  };
}

export function normalizeWalletForToday(wallet: CoinWallet, todayStr: string): CoinWallet {
  if (wallet.lastGoalResetDate === todayStr) {
    return wallet;
  }
  return {
    ...wallet,
    lastGoalResetDate: todayStr,
    claimedDailyGoals: [],
  };
}

export function convertSilverToGold(
  wallet: CoinWallet,
  goldToMint: number,
  nowIso: string
): { wallet: CoinWallet; silverSpent: number; goldGained: number } {
  const count = Math.floor(goldToMint);
  if (!Number.isFinite(count) || count < 1) {
    throw new Error('Specify at least 1 Golden Coin to convert.');
  }
  const silverRequired = count * SILVER_PER_GOLD;
  if (!wallet.unlimitedTokens && wallet.silverCoins < silverRequired) {
    throw new Error(
      `Need ${silverRequired} Silver Coins to convert into ${count} Golden Coin${
        count === 1 ? '' : 's'
      } (${SILVER_PER_GOLD} Silver = 1 Gold).`
    );
  }

  return {
    wallet: {
      ...wallet,
      silverCoins: wallet.unlimitedTokens ? wallet.silverCoins : wallet.silverCoins - silverRequired,
      goldCoins: wallet.unlimitedTokens ? wallet.goldCoins : wallet.goldCoins + count,
      totalSilverConverted: wallet.totalSilverConverted + silverRequired,
      updatedAt: nowIso,
    },
    silverSpent: wallet.unlimitedTokens ? 0 : silverRequired,
    goldGained: count,
  };
}

export function castNovelVote(
  wallet: CoinWallet,
  request: NovelRequest,
  params: {
    coinType: VoteCoinType;
    amount: number;
    nowIso: string;
  }
): {
  wallet: CoinWallet;
  request: NovelRequest;
  priorityDelta: number;
} {
  if (request.status === 'published' || request.status === 'declined') {
    throw new Error('Voting is closed for already published or declined requests.');
  }

  const amount = Math.floor(params.amount);
  if (!Number.isFinite(amount) || amount < 1) {
    throw new Error('Vote amount must be at least 1 coin.');
  }

  if (params.coinType === 'gold') {
    if (!wallet.unlimitedTokens && wallet.goldCoins < amount) {
      throw new Error(
        `Insufficient Golden Coins (have ${wallet.goldCoins}, need ${amount}).`
      );
    }
    const nextGoldVotes = request.goldVotes + amount;
    const nextPriority = calculatePriorityScore(nextGoldVotes, request.silverVotes);
    return {
      wallet: {
        ...wallet,
        goldCoins: wallet.unlimitedTokens ? wallet.goldCoins : wallet.goldCoins - amount,
        updatedAt: params.nowIso,
      },
      request: {
        ...request,
        goldVotes: nextGoldVotes,
        priorityScore: nextPriority,
        updatedAt: params.nowIso,
      },
      priorityDelta: amount * GOLD_PRIORITY_WEIGHT,
    };
  }

  if (!wallet.unlimitedTokens && wallet.silverCoins < amount) {
    throw new Error(
      `Insufficient Silver Coins (have ${wallet.silverCoins}, need ${amount}).`
    );
  }
  const nextSilverVotes = request.silverVotes + amount;
  const nextPriority = calculatePriorityScore(request.goldVotes, nextSilverVotes);
  return {
    wallet: {
      ...wallet,
      silverCoins: wallet.unlimitedTokens ? wallet.silverCoins : wallet.silverCoins - amount,
      updatedAt: params.nowIso,
    },
    request: {
      ...request,
      silverVotes: nextSilverVotes,
      priorityScore: nextPriority,
      updatedAt: params.nowIso,
    },
    priorityDelta: amount * SILVER_PRIORITY_WEIGHT,
  };
}

export function evaluateDailyGoals(params: {
  stats: ReadingStats;
  bookmarks: Bookmark[];
  glossary: GlossaryEntry[];
  wallet: CoinWallet;
  todayStr: string;
  recentProgressDates?: string[];
}): DailyGoalStatus[] {
  const normalizedWallet = normalizeWalletForToday(params.wallet, params.todayStr);
  const claimedSet = new Set(normalizedWallet.claimedDailyGoals);

  const hasReadToday =
    params.stats.activeDates.includes(params.todayStr) ||
    params.stats.lastActiveDate === params.todayStr ||
    Boolean(params.recentProgressDates?.some((d) => d.startsWith(params.todayStr)));

  const chaptersCompletedCount = params.stats.completedChapterKeys.length;
  const hasCompletedChapterGoal = chaptersCompletedCount >= 1;

  const hasBookmarkOrGlossaryToday =
    params.bookmarks.some(
      (bm) =>
        bm.createdAt.startsWith(params.todayStr) ||
        Boolean(bm.updatedAt && bm.updatedAt.startsWith(params.todayStr))
    ) ||
    params.glossary.some(
      (g) =>
        g.createdAt.startsWith(params.todayStr) || g.updatedAt.startsWith(params.todayStr)
    );

  return [
    {
      id: 'daily-reading',
      title: 'Daily Reading Session',
      description: 'Open or read any chapter in the reader today.',
      rewardSilver: 25,
      completed: hasReadToday,
      claimed: claimedSet.has('daily-reading'),
      progressText: hasReadToday ? '1 / 1 session today' : '0 / 1 session today',
    },
    {
      id: 'complete-chapter',
      title: 'Finish a Chapter',
      description: 'Mark any chapter complete (or read to the end of a chapter).',
      rewardSilver: 50,
      completed: hasCompletedChapterGoal,
      claimed: claimedSet.has('complete-chapter'),
      progressText: hasCompletedChapterGoal
        ? `${chaptersCompletedCount} completed`
        : '0 / 1 chapter completed',
    },
    {
      id: 'glossary-or-bookmark',
      title: 'Archive Bookmark or Glossary Note',
      description: 'Save a reading bookmark or customize a glossary term today.',
      rewardSilver: 25,
      completed: hasBookmarkOrGlossaryToday,
      claimed: claimedSet.has('glossary-or-bookmark'),
      progressText: hasBookmarkOrGlossaryToday ? 'Completed today' : '0 / 1 saved today',
    },
  ];
}

export function claimDailyGoalReward(
  wallet: CoinWallet,
  goals: DailyGoalStatus[],
  goalId: DailyGoalId,
  todayStr: string,
  nowIso: string
): {
  wallet: CoinWallet;
  goal: DailyGoalStatus;
  silverAwarded: number;
} {
  const normalized = normalizeWalletForToday(wallet, todayStr);
  const goal = goals.find((g) => g.id === goalId);
  if (!goal) {
    throw new Error('Unknown daily goal.');
  }
  if (!goal.completed) {
    throw new Error(`Complete "${goal.title}" before claiming its Silver Coins.`);
  }
  if (normalized.claimedDailyGoals.includes(goalId)) {
    throw new Error(`Daily goal "${goal.title}" has already been claimed today.`);
  }

  const nextWallet: CoinWallet = {
    ...normalized,
    silverCoins: normalized.silverCoins + goal.rewardSilver,
    lifetimeSilverEarned: normalized.lifetimeSilverEarned + goal.rewardSilver,
    claimedDailyGoals: [...normalized.claimedDailyGoals, goalId],
    updatedAt: nowIso,
  };

  return {
    wallet: nextWallet,
    goal: { ...goal, claimed: true },
    silverAwarded: goal.rewardSilver,
  };
}
