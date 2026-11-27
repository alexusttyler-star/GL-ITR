import {
  Activity,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  AdminOverviewStats,
  AdminSectionId,
  ModeratorActivityRecord,
} from '../../../shared/types';

interface AdminDashboardSectionProps {
  overview: AdminOverviewStats | null;
  recentActivity: ModeratorActivityRecord[];
  onSelectSection: (section: AdminSectionId) => void;
  accessibleSections: AdminSectionId[];
}

export function AdminDashboardSection({
  overview,
  recentActivity,
  onSelectSection,
  accessibleSections,
}: AdminDashboardSectionProps) {
  const canVisit = (section: AdminSectionId) => accessibleSections.includes(section);

  const cards = [
    {
      label: 'Platform Accounts',
      value: overview?.totalUsers ?? 0,
      sub: `${overview?.activeUsers ?? 0} active · ${overview?.suspendedUsers ?? 0} suspended`,
      Icon: Users,
      target: 'users' as AdminSectionId,
    },
    {
      label: 'Staff & Moderators',
      value: overview?.staffCount ?? 0,
      sub: `${overview?.pendingModeratorApplications ?? 0} pending application(s)`,
      Icon: UserCheck,
      target: 'roles' as AdminSectionId,
    },
    {
      label: 'Approval Queue',
      value: overview?.pendingRequests ?? 0,
      sub: `${overview?.totalRequests ?? 0} total novel requests`,
      Icon: ClipboardCheck,
      target: 'approvals' as AdminSectionId,
    },
    {
      label: 'Published Library',
      value: overview?.totalBooks ?? 0,
      sub: `${overview?.auditEntriesCount ?? 0} logged governance events`,
      Icon: BookOpen,
      target: 'library' as AdminSectionId,
    },
  ];

  return (
    <div className="space-y-6" data-testid="admin-section-dashboard">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.Icon;
          const clickable = canVisit(card.target);
          return (
            <button
              key={card.label}
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onSelectSection(card.target)}
              className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-4 text-left transition-colors hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] disabled:opacity-75 cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  {card.label}
                </span>
                <Icon className="h-4 w-4 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-code text-2xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] tabular-nums">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                {card.sub}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5">
          <div className="flex items-center justify-between border-b border-[#E5DFD3] dark:border-[#2D3139] pb-3">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
              <Activity className="h-4 w-4 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
              <span>Recent Staff &amp; Moderation Activity</span>
            </h2>
            {canVisit('audit-log') && (
              <button
                type="button"
                onClick={() => onSelectSection('audit-log')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:underline cursor-pointer"
              >
                <span>Full Audit Log</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {recentActivity.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#57534E] dark:text-[#A19E95]">
              No administrative or moderation actions recorded yet.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[#E5DFD3]/70 dark:divide-[#2D3139]">
              {recentActivity.map((item) => (
                <li key={item.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      {item.summary}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#57534E] dark:text-[#A19E95]">
                      <span className="font-code">{item.actorEmail}</span> ({item.actorRole}) ·{' '}
                      <span className="font-code">{item.action}</span>
                    </p>
                  </div>
                  <time className="shrink-0 font-code text-[10px] text-[#78716C] tabular-nums">
                    {item.createdAt.slice(0, 16).replace('T', ' ')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 space-y-4">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A19E95]">
            <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>Moderation &amp; Compliance Summary</span>
          </h2>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2.5">
              <span className="text-[#57534E] dark:text-[#A19E95]">Suspended accounts</span>
              <span className="font-code font-semibold tabular-nums">
                {overview?.suspendedUsers ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2.5">
              <span className="text-[#57534E] dark:text-[#A19E95]">Permanently banned</span>
              <span className="font-code font-semibold text-red-700 dark:text-red-300 tabular-nums">
                {overview?.bannedUsers ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2.5">
              <span className="text-[#57534E] dark:text-[#A19E95]">Soft-deleted (recoverable)</span>
              <span className="font-code font-semibold tabular-nums">
                {overview?.softDeletedUsers ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2.5">
              <span className="text-[#57534E] dark:text-[#A19E95]">Pending moderator reviews</span>
              <span className="font-code font-semibold text-[#1E3A8A] dark:text-[#93C5FD] tabular-nums">
                {overview?.pendingModeratorApplications ?? 0}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-3 text-[11px] text-[#57534E] dark:text-[#A19E95] flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#1E3A8A] dark:text-[#93C5FD] mt-0.5" aria-hidden="true" />
            <span>
              All permissions, suspensions, role updates, and destructive deletions are enforced server-side via verified Firebase ID tokens and recorded to the Audit Log.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
