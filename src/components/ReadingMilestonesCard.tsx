import { Award, BookCheck, CheckCircle2, Flame, Globe2, Lock, Sparkles, Trophy } from 'lucide-react';
import type { MilestoneBadge, ReadingMilestonesSummary } from '../../shared/types';

interface ReadingMilestonesCardProps {
  milestones: ReadingMilestonesSummary | null;
  loading?: boolean;
}

function getBadgeIcon(badge: MilestoneBadge) {
  if (badge.category === 'streak') {
    return badge.tier === 'gold' ? Trophy : Flame;
  }
  if (badge.category === 'exploration') {
    return Globe2;
  }
  if (badge.tier === 'gold') {
    return Sparkles;
  }
  return badge.tier === 'silver' ? Award : BookCheck;
}

function getTierColors(tier: MilestoneBadge['tier'], unlocked: boolean) {
  if (!unlocked) {
    return 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8]/70 dark:bg-[#121316] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]';
  }
  if (tier === 'gold') {
    return 'border-slate-300 dark:border-slate-400 bg-slate-100/80 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100';
  }
  if (tier === 'silver') {
    return 'border-[#1E3A8A]/30 sepia:border-[#78350F]/35 dark:border-[#60A5FA]/40 bg-[#1E3A8A]/5 sepia:bg-[#78350F]/10 dark:bg-[#2563EB]/15 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]';
  }
  return 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300';
}

export function ReadingMilestonesCard({
  milestones,
  loading = false,
}: ReadingMilestonesCardProps) {
  if (loading && !milestones) {
    return (
      <section
        aria-labelledby="milestones-heading"
        data-testid="reading-milestones-section"
        className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-6"
      >
        <div className="space-y-4 animate-pulse">
          <div className="h-5 w-48 rounded bg-[#E5DFD3] dark:bg-[#22252B]" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-16 rounded-lg bg-[#E5DFD3]/70 dark:bg-[#22252B]" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!milestones) return null;

  const { profileStatus, stats, chaptersCompleted, languagesExplored, badges, unlockedCount } =
    milestones;

  return (
    <section
      aria-labelledby="milestones-heading"
      data-testid="reading-milestones-section"
      className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-6 space-y-6"
    >
      {/* Profile Status Header & Tier Progress */}
      <div className="flex flex-col gap-4 border-b border-[#E5DFD3]/80 sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#1E3A8A]/25 sepia:border-[#78350F]/30 dark:border-[#60A5FA]/35 bg-[#1E3A8A]/10 sepia:bg-[#78350F]/10 dark:bg-[#2563EB]/15 px-2.5 py-0.5 text-xs font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              <span data-testid="profile-status-badge">
                Level {profileStatus.level} · {profileStatus.title}
              </span>
            </span>
            <span className="font-code text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums">
              {unlockedCount}/{badges.length} badges unlocked
            </span>
          </div>

          <h2
            id="milestones-heading"
            className="mt-2 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
          >
            Reading Milestones &amp; Streak
          </h2>
          <p className="mt-1 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            {profileStatus.subtitle}
          </p>
        </div>

        {/* Profile Rank Progress Bar */}
        <div className="w-full lg:w-72 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8]/70 dark:bg-[#121316] p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
              {profileStatus.nextTitle ? `Next: ${profileStatus.nextTitle}` : 'Highest Rank Reached'}
            </span>
            <span className="font-code text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums">
              {profileStatus.nextLevelPoints
                ? `${profileStatus.points} / ${profileStatus.nextLevelPoints} pts`
                : `${profileStatus.points} pts`}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5DFD3] sepia:bg-[#DFD2B7] dark:bg-[#2D3139]">
            <div
              className="h-full bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#60A5FA] transition-[width] duration-300"
              style={{ width: `${profileStatus.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Key Streak & Completion Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8]/65 dark:bg-[#121316] px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            <Flame className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Current Streak</span>
          </div>
          <div
            data-testid="milestone-current-streak"
            className="mt-1 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] tabular-nums"
          >
            {stats.currentStreak} {stats.currentStreak === 1 ? 'day' : 'days'}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8]/65 dark:bg-[#121316] px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            <Trophy className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>Longest Streak</span>
          </div>
          <div
            data-testid="milestone-longest-streak"
            className="mt-1 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] tabular-nums"
          >
            {stats.longestStreak} {stats.longestStreak === 1 ? 'day' : 'days'}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8]/65 dark:bg-[#121316] px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            <BookCheck className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Chapters Completed</span>
          </div>
          <div
            data-testid="milestone-chapters-completed"
            className="mt-1 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] tabular-nums"
          >
            {chaptersCompleted}
          </div>
        </div>

        <div className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8]/65 dark:bg-[#121316] px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            <Globe2 className="h-3.5 w-3.5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>Languages Explored</span>
          </div>
          <div
            data-testid="milestone-languages-explored"
            className="mt-1 font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] tabular-nums"
          >
            {languagesExplored}
          </div>
        </div>
      </div>

      {/* Virtual Badges Grid */}
      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Virtual Badges
          </h3>
          <span className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Finish chapters or read daily to unlock rewards
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((badge) => {
            const Icon = getBadgeIcon(badge);
            const pct = Math.min(100, Math.round((badge.current / badge.target) * 100));
            return (
              <div
                key={badge.id}
                data-testid={`milestone-badge-${badge.id}`}
                data-unlocked={badge.unlocked ? 'true' : 'false'}
                className={`flex flex-col justify-between rounded-lg border p-4 transition-colors ${
                  badge.unlocked
                    ? 'border-[#1E3A8A]/35 sepia:border-[#78350F]/40 dark:border-[#60A5FA]/40 bg-[#FAF8F5] sepia:bg-[#F4ECD8]/80 dark:bg-[#121316]'
                    : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5]/55 sepia:bg-[#F4ECD8]/35 dark:bg-[#121316]/60 opacity-85'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${getTierColors(
                        badge.tier,
                        badge.unlocked
                      )}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>

                    {badge.unlocked ? (
                      <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Unlocked</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium bg-[#E5DFD3]/70 sepia:bg-[#DFD2B7]/70 dark:bg-[#22252B] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span className="capitalize">{badge.tier}</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-3 font-reading text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    {badge.title}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                    {badge.description}
                  </p>
                </div>

                <div className="mt-3 pt-2 border-t border-[#E5DFD3]/60 sepia:border-[#DFD2B7]/60 dark:border-[#2D3139]/60">
                  <div className="flex items-center justify-between text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums">
                    <span>
                      {badge.current} / {badge.target} {badge.unit}
                    </span>
                    <span className="font-code">{pct}%</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#E5DFD3] sepia:bg-[#DFD2B7] dark:bg-[#2D3139]">
                    <div
                      className={`h-full transition-[width] duration-300 ${
                        badge.unlocked
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-[#1E3A8A]/70 sepia:bg-[#78350F]/70 dark:bg-[#60A5FA]/70'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
