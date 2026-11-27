import { BarChart3, BookOpen, Coins, Languages, UserCheck } from 'lucide-react';
import { LANGUAGE_LABELS, type PlatformAnalyticsSummary } from '../../../shared/types';

interface AdminAnalyticsSectionProps {
  analytics: PlatformAnalyticsSummary | null;
}

export function AdminAnalyticsSection({ analytics }: AdminAnalyticsSectionProps) {
  if (!analytics) {
    return (
      <section
        data-testid="admin-section-analytics"
        className="rounded-xl border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] p-8 text-center text-xs text-[#57534E]"
      >
        Analytics metrics are loading or unavailable for your permission scope.
      </section>
    );
  }

  const maxCatCount = Math.max(1, ...analytics.categoryDistribution.map((c) => c.count));

  return (
    <div className="space-y-6" data-testid="admin-section-analytics">
      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            <span>Translated Cache</span>
            <Languages className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-code text-2xl font-semibold tabular-nums">
            {analytics.totalTranslatedParagraphs}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">Cached paragraph translations</p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            <span>Wallet Coins</span>
            <Coins className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-code text-2xl font-semibold tabular-nums">
            {analytics.totalGoldCoinsInWallets}G · {analytics.totalSilverCoinsInWallets}S
          </p>
          <p className="mt-1 text-xs text-[#57534E]">Active balances across reader wallets</p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            <span>Request Votes Cast</span>
            <BarChart3 className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-code text-2xl font-semibold tabular-nums">
            {analytics.totalRequestGoldVotes}G · {analytics.totalRequestSilverVotes}S
          </p>
          <p className="mt-1 text-xs text-[#57534E]">Total community priority votes</p>
        </div>

        <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            <span>Active Catalog Works</span>
            <BookOpen className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2 font-code text-2xl font-semibold tabular-nums">
            {analytics.topBooks.length}
          </p>
          <p className="mt-1 text-xs text-[#57534E]">Top-ranked published titles</p>
        </div>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
            Popular Books Leaderboard
          </h2>
          <div className="md:hidden space-y-2">
            {analytics.topBooks.map((book) => (
              <div
                key={`mob-${book.id}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3]/80 sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                    {book.title}
                  </p>
                  <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
                    {book.author} · {book.chapterCount} ch
                  </p>
                </div>
                <span className="shrink-0 font-code font-semibold tabular-nums text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                  {book.popularityScore}
                </span>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5DFD3] dark:border-[#2D3139] text-[11px] text-[#78716C]">
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Author</th>
                  <th className="py-2 pr-3 text-right">Chapters</th>
                  <th className="py-2 text-right">Popularity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]/60 dark:divide-[#2D3139]">
                {analytics.topBooks.map((book) => (
                  <tr key={book.id}>
                    <td className="py-2 pr-3 font-medium">{book.title}</td>
                    <td className="py-2 pr-3 text-[#57534E]">{book.author}</td>
                    <td className="py-2 pr-3 text-right font-code tabular-nums">
                      {book.chapterCount}
                    </td>
                    <td className="py-2 text-right font-code font-semibold tabular-nums">
                      {book.popularityScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
            Category &amp; Language Mix
          </h2>

          <div className="space-y-2">
            {analytics.categoryDistribution.map((cat) => (
              <div key={cat.category} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>{cat.category}</span>
                  <span className="font-code tabular-nums">{cat.count}</span>
                </div>
                <div className="h-1.5 rounded-full bg-[#FAF8F5] dark:bg-[#121316] overflow-hidden">
                  <div
                    className="h-full bg-[#1E3A8A] dark:bg-[#60A5FA]"
                    style={{ width: `${Math.round((cat.count / maxCatCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-3 space-y-1.5 text-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Source Languages
            </p>
            <div className="flex flex-wrap gap-3">
              {analytics.languageDistribution.map((l) => (
                <span key={l.language} className="font-code tabular-nums">
                  {LANGUAGE_LABELS[l.language] || l.language}: {l.count}
                </span>
              ))}
            </div>
          </div>

          <div className="border-t border-[#E5DFD3] dark:border-[#2D3139] pt-3 space-y-1.5 text-xs">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Moderator &amp; Admin Activity Volume</span>
            </p>
            {analytics.moderatorActionCounts.length === 0 ? (
              <p className="text-[#78716C]">No recorded moderator activity yet.</p>
            ) : (
              <ul className="space-y-1">
                {analytics.moderatorActionCounts.map((m) => (
                  <li key={m.actorEmail} className="flex justify-between font-code text-[11px] tabular-nums">
                    <span className="truncate">{m.actorEmail}</span>
                    <span>{m.count} actions</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
