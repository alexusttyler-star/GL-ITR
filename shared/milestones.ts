import type {
  BookSummary,
  MilestoneBadge,
  ProfileStatusInfo,
  ReadingMilestonesSummary,
  ReadingStats,
} from './types';

function toUtcEpochDay(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return NaN;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function computeStreaks(
  activeDates: string[],
  referenceDateStr: string = new Date().toISOString().slice(0, 10)
): {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
} {
  const uniqueSorted = Array.from(new Set(activeDates))
    .filter((d) => !Number.isNaN(toUtcEpochDay(d)))
    .sort();

  if (uniqueSorted.length === 0) {
    return { currentStreak: 0, longestStreak: 0, lastActiveDate: null };
  }

  let longestStreak = 1;
  let runningStreak = 1;

  for (let i = 1; i < uniqueSorted.length; i++) {
    const prevDay = toUtcEpochDay(uniqueSorted[i - 1]);
    const currDay = toUtcEpochDay(uniqueSorted[i]);
    if (currDay - prevDay === 1) {
      runningStreak += 1;
      if (runningStreak > longestStreak) {
        longestStreak = runningStreak;
      }
    } else if (currDay > prevDay) {
      runningStreak = 1;
    }
  }

  const lastActiveDate = uniqueSorted[uniqueSorted.length - 1];
  const refDay = toUtcEpochDay(referenceDateStr);
  const lastDay = toUtcEpochDay(lastActiveDate);

  // Current streak remains active if the user read today or yesterday
  const currentStreak =
    !Number.isNaN(refDay) && refDay - lastDay <= 1 ? runningStreak : 0;

  return {
    currentStreak,
    longestStreak,
    lastActiveDate,
  };
}

export function recordReadingActivity(
  stats: ReadingStats,
  options: {
    dateStr?: string;
    completedChapterKey?: string;
    nowIso?: string;
  }
): ReadingStats {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const dateStr = options.dateStr ?? nowIso.slice(0, 10);

  const activeDates = Array.from(new Set([...stats.activeDates, dateStr])).sort();
  const completedChapterKeys = options.completedChapterKey
    ? Array.from(new Set([...stats.completedChapterKeys, options.completedChapterKey]))
    : [...stats.completedChapterKeys];

  const streakInfo = computeStreaks(activeDates, dateStr);
  return {
    completedChapterKeys,
    activeDates,
    currentStreak: streakInfo.currentStreak,
    longestStreak: Math.max(stats.longestStreak, streakInfo.longestStreak),
    lastActiveDate: streakInfo.lastActiveDate,
    unlockedBadgeDates: { ...stats.unlockedBadgeDates },
  };
}

const STATUS_TIERS: Array<{
  level: number;
  title: string;
  subtitle: string;
  minPoints: number;
}> = [
  {
    level: 1,
    title: 'Newcomer',
    subtitle: 'Starting your multilingual reading journey.',
    minPoints: 0,
  },
  {
    level: 2,
    title: 'Apprentice Reader',
    subtitle: 'Building momentum across translated chapters.',
    minPoints: 30,
  },
  {
    level: 3,
    title: 'Archive Keeper',
    subtitle: 'Maintaining a steady reading rhythm and completed chapters.',
    minPoints: 60,
  },
  {
    level: 4,
    title: 'Polyglot Scholar',
    subtitle: 'Exploring works and glossaries across traditions.',
    minPoints: 120,
  },
  {
    level: 5,
    title: 'Grand Chronicler',
    subtitle: 'Master of long-form cross-language reading.',
    minPoints: 200,
  },
];

export function computeProfileStatus(params: {
  chaptersCompleted: number;
  currentStreak: number;
  longestStreak: number;
  languagesExplored: number;
}): ProfileStatusInfo {
  const points =
    params.chaptersCompleted * 20 +
    Math.max(params.currentStreak, params.longestStreak) * 10 +
    params.languagesExplored * 10;

  let currentIdx = 0;
  for (let i = 0; i < STATUS_TIERS.length; i++) {
    if (points >= STATUS_TIERS[i].minPoints) {
      currentIdx = i;
    }
  }

  const tier = STATUS_TIERS[currentIdx];
  const nextTier = STATUS_TIERS[currentIdx + 1] ?? null;

  const progressPercent = nextTier
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((points - tier.minPoints) / (nextTier.minPoints - tier.minPoints)) * 100
          )
        )
      )
    : 100;

  return {
    title: tier.title,
    level: tier.level,
    subtitle: tier.subtitle,
    nextTitle: nextTier ? nextTier.title : null,
    points,
    nextLevelPoints: nextTier ? nextTier.minPoints : null,
    progressPercent,
  };
}

export function computeReadingMilestones(
  rawStats: ReadingStats,
  books: BookSummary[],
  referenceDateStr: string = new Date().toISOString().slice(0, 10)
): ReadingMilestonesSummary {
  const streaks = computeStreaks(rawStats.activeDates, referenceDateStr);
  const longestStreak = Math.max(rawStats.longestStreak, streaks.longestStreak);

  const startedBooks = books.filter(
    (b) =>
      b.progress.percentComplete > 0 ||
      b.progress.paragraphIndex > 0 ||
      b.progress.chapterNumber > 1 ||
      rawStats.completedChapterKeys.some((key) => key.startsWith(`${b.id}:`))
  );

  const chaptersCompleted = rawStats.completedChapterKeys.length;
  const booksStarted = startedBooks.length;
  const languagesExplored = new Set(startedBooks.map((b) => b.sourceLanguage)).size;

  const badgeDefs: Array<{
    id: string;
    title: string;
    description: string;
    category: MilestoneBadge['category'];
    tier: MilestoneBadge['tier'];
    current: number;
    target: number;
    unit: string;
  }> = [
    {
      id: 'first-chapter',
      title: 'First Chapter',
      description: 'Complete your first translated chapter.',
      category: 'chapters',
      tier: 'bronze',
      current: chaptersCompleted,
      target: 1,
      unit: 'chapters',
    },
    {
      id: 'chapter-trio',
      title: 'Steady Turn',
      description: 'Complete 3 chapters across your library.',
      category: 'chapters',
      tier: 'silver',
      current: chaptersCompleted,
      target: 3,
      unit: 'chapters',
    },
    {
      id: 'chapter-five',
      title: 'Volume Finisher',
      description: 'Complete 5 chapters of reading.',
      category: 'chapters',
      tier: 'gold',
      current: chaptersCompleted,
      target: 5,
      unit: 'chapters',
    },
    {
      id: 'streak-2',
      title: 'Returning Reader',
      description: 'Read on 2 consecutive days.',
      category: 'streak',
      tier: 'bronze',
      current: Math.max(streaks.currentStreak, longestStreak),
      target: 2,
      unit: 'days',
    },
    {
      id: 'streak-7',
      title: 'Weekly Habit',
      description: 'Maintain a 7-day reading streak.',
      category: 'streak',
      tier: 'gold',
      current: Math.max(streaks.currentStreak, longestStreak),
      target: 7,
      unit: 'days',
    },
    {
      id: 'polyglot-2',
      title: 'Cross-Border Reader',
      description: 'Read works in 2 or more source languages.',
      category: 'exploration',
      tier: 'silver',
      current: languagesExplored,
      target: 2,
      unit: 'languages',
    },
  ];

  const badges: MilestoneBadge[] = badgeDefs.map((def) => {
    const unlocked = def.current >= def.target;
    return {
      ...def,
      current: Math.min(def.current, def.target),
      unlocked,
      unlockedAt: unlocked ? rawStats.unlockedBadgeDates[def.id] : undefined,
    };
  });

  const stats: ReadingStats = {
    ...rawStats,
    currentStreak: streaks.currentStreak,
    longestStreak,
    lastActiveDate: streaks.lastActiveDate,
  };

  const profileStatus = computeProfileStatus({
    chaptersCompleted,
    currentStreak: streaks.currentStreak,
    longestStreak,
    languagesExplored,
  });

  return {
    stats,
    profileStatus,
    chaptersCompleted,
    booksStarted,
    languagesExplored,
    badges,
    unlockedCount: badges.filter((b) => b.unlocked).length,
  };
}
