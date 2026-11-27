import { useCallback, useEffect, useState, type ComponentType } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  FileClock,
  FolderTree,
  Globe,
  LayoutDashboard,
  Lock,
  LogIn,
  Menu,
  Scale,
  Settings2,
  Shield,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { ADMIN_CONSOLE_SECTIONS } from '../../shared/adminRbac';
import {
  LANGUAGE_LABELS,
  type AbuseReport,
  type AdminOverviewStats,
  type AdminPermission,
  type AdminSectionId,
  type AuditLogEntry,
  type BookSummary,
  type ContentModerationPolicy,
  type CopyrightComplaint,
  type DesignatedAgentConfig,
  type DuplicateBookCandidate,
  type GenreDefinition,
  type GlobalSourceRecord,
  type LanguageCode,
  type MembershipPlanRecord,
  type ModerationIncidentRecord,
  type ModeratorActivityRecord,
  type ModeratorApplication,
  type NovelRequest,
  type PaymentProviderConfig,
  type PlatformAnalyticsSummary,
  type PlatformSettingsConfig,
  type PlatformUserRecord,
  type ProviderDescriptor,
  type RefundRecord,
  type RegionalCategoryDefinition,
  type RevenueTransactionRecord,
  type RightsHolderRecord,
  type RoleDefinition,
  type RssCheckLogEntry,
  type RssReviewQueueItem,
  type TranslationJobRecord,
} from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import type { AppRoute } from './TopBar';
import { AdminAnalyticsSection } from './admin/AdminAnalyticsSection';
import { AdminApprovalsSection } from './admin/AdminApprovalsSection';
import { AdminAuditLogSection } from './admin/AdminAuditLogSection';
import { AdminCopyrightSection } from './admin/AdminCopyrightSection';
import { AdminDashboardSection } from './admin/AdminDashboardSection';
import { AdminGenresSection } from './admin/AdminGenresSection';
import { AdminLibrarySection } from './admin/AdminLibrarySection';
import { AdminPlatformSettingsSection } from './admin/AdminPlatformSettingsSection';
import { AdminRevenueSection } from './admin/AdminRevenueSection';
import { AdminRolesSection } from './admin/AdminRolesSection';
import { AdminSourcesSection } from './admin/AdminSourcesSection';
import { AdminSystemHealthSection } from './admin/AdminSystemHealthSection';
import { AdminUsersSection } from './admin/AdminUsersSection';

interface AdminStudioViewProps {
  onOpenAuth: () => void;
  onNavigate: (route: AppRoute) => void;
  onBookPublished: (book: BookSummary) => void;
}

const SECTION_ICONS: Record<AdminSectionId, ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  users: Users,
  roles: Shield,
  library: BookOpen,
  genres: FolderTree,
  approvals: ClipboardCheck,
  sources: Globe,
  revenue: CreditCard,
  copyright: Scale,
  analytics: BarChart3,
  'system-health': Activity,
  'platform-settings': Settings2,
  'audit-log': FileClock,
};

export function AdminStudioView({
  onOpenAuth,
  onNavigate,
  onBookPublished,
}: AdminStudioViewProps) {
  const {
    user,
    isAdmin,
    isOwner,
    adminRole,
    adminPermissions,
    accessibleAdminSections,
    accountStatus,
    adminChecked,
  } = useAuth();

  const [activeSection, setActiveSection] = useState<AdminSectionId>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Core state
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [recentActivity, setRecentActivity] = useState<ModeratorActivityRecord[]>([]);
  const [users, setUsers] = useState<PlatformUserRecord[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [applications, setApplications] = useState<ModeratorApplication[]>([]);
  const [activity, setActivity] = useState<ModeratorActivityRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Approval workbench state (Section 6)
  const [requests, setRequests] = useState<NovelRequest[]>([]);
  const [providers, setProviders] = useState<ProviderDescriptor[]>([]);

  // Phase 3 Library & Genres state
  const [adminBooks, setAdminBooks] = useState<BookSummary[]>([]);
  const [duplicatePairs, setDuplicatePairs] = useState<DuplicateBookCandidate[]>([]);
  const [genres, setGenres] = useState<GenreDefinition[]>([]);
  const [regionalCategories, setRegionalCategories] = useState<RegionalCategoryDefinition[]>([]);

  // Phase 5 & 6 Sources & RSS state
  const [globalSources, setGlobalSources] = useState<GlobalSourceRecord[]>([]);
  const [rssLogs, setRssLogs] = useState<RssCheckLogEntry[]>([]);
  const [rssQueue, setRssQueue] = useState<RssReviewQueueItem[]>([]);

  // Phase 8 Revenue state
  const [paymentProviders, setPaymentProviders] = useState<PaymentProviderConfig[]>([]);
  const [membershipPlans, setMembershipPlans] = useState<MembershipPlanRecord[]>([]);
  const [transactions, setTransactions] = useState<RevenueTransactionRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);

  // Phase 9 Copyright state
  const [designatedAgent, setDesignatedAgent] = useState<DesignatedAgentConfig | null>(null);
  const [complaints, setComplaints] = useState<CopyrightComplaint[]>([]);
  const [rightsHolders, setRightsHolders] = useState<RightsHolderRecord[]>([]);

  // Phase 10 Analytics, System Health & Platform Settings state
  const [analytics, setAnalytics] = useState<PlatformAnalyticsSummary | null>(null);
  const [systemHealth, setSystemHealth] = useState<{
    uptimeSeconds: number;
    memoryMb: number;
    booksCount: number;
    sourcesCount: number;
    failingSourcesCount: number;
    translationJobs: TranslationJobRecord[];
  } | null>(null);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettingsConfig | null>(null);
  const [abuseReports, setAbuseReports] = useState<AbuseReport[]>([]);
  const [moderationWorkspace, setModerationWorkspace] = useState<{
    policy: ContentModerationPolicy;
    incidents: ModerationIncidentRecord[];
    bannedUsers: PlatformUserRecord[];
    bannedActorIds: string[];
  } | null>(null);

  // Non-admin moderator application state
  const [applyRole, setApplyRole] = useState<'moderator' | 'publisher' | 'translator'>('moderator');
  const [applyLanguages, setApplyLanguages] = useState<LanguageCode[]>(['en']);
  const [applyExperience, setApplyExperience] = useState('');
  const [applyStatement, setApplyStatement] = useState('');
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applySubmittedMsg, setApplySubmittedMsg] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const hasPerm = useCallback(
    (perm: AdminPermission) =>
      isOwner || adminPermissions.includes('*') || adminPermissions.includes(perm),
    [isOwner, adminPermissions]
  );

  const visibleSections = ADMIN_CONSOLE_SECTIONS.filter(
    (sec) => isOwner || accessibleAdminSections.includes(sec.id) || hasPerm(sec.requiredPermission)
  );

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadWorkspace = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [
        reqRes,
        provRes,
        overviewRes,
        usersRes,
        rolesRes,
        appsRes,
        activityRes,
        auditRes,
        booksRes,
        dupRes,
        genresRes,
        regCatsRes,
        sourcesRes,
        rssRes,
        revRes,
        copyrightRes,
        analyticsRes,
        healthRes,
        settingsRes,
        moderationRes,
      ] = await Promise.all([
        api.getNovelRequests(),
        api.getProviders(),
        hasPerm('admin.dashboard.view') ? api.getAdminOverview().catch(() => null) : Promise.resolve(null),
        hasPerm('users.view') ? api.getAdminUsers().catch(() => ({ users: [] })) : Promise.resolve({ users: [] }),
        hasPerm('roles.manage') ? api.getAdminRoles().catch(() => ({ roles: [] })) : Promise.resolve({ roles: [] }),
        hasPerm('moderators.review')
          ? api.getModeratorApplications('all').catch(() => ({ applications: [] }))
          : Promise.resolve({ applications: [] }),
        hasPerm('users.view')
          ? api.getModeratorActivity(100).catch(() => ({ activity: [] }))
          : Promise.resolve({ activity: [] }),
        hasPerm('audit.view')
          ? api.getAuditLogs().catch(() => ({ logs: [] }))
          : Promise.resolve({ logs: [] }),
        hasPerm('library.manage')
          ? api.getAdminBooks(true).catch(() => ({ books: [] }))
          : Promise.resolve({ books: [] }),
        hasPerm('library.manage')
          ? api.getDuplicateBooks().catch(() => ({ duplicates: [] }))
          : Promise.resolve({ duplicates: [] }),
        hasPerm('genres.manage')
          ? api.getGenres().catch(() => ({ genres: [] }))
          : Promise.resolve({ genres: [] }),
        hasPerm('genres.manage')
          ? api.getRegionalCategories().catch(() => ({ categories: [] }))
          : Promise.resolve({ categories: [] }),
        hasPerm('sources.manage')
          ? api.getAdminGlobalSources().catch(() => ({ sources: [] }))
          : Promise.resolve({ sources: [] }),
        hasPerm('rss.manage')
          ? api.getRssMonitorState().catch(() => ({ sources: [], logs: [], reviewQueue: [] }))
          : Promise.resolve({ sources: [], logs: [], reviewQueue: [] }),
        hasPerm('revenue.view') ? api.getRevenueOverview().catch(() => null) : Promise.resolve(null),
        hasPerm('copyright.manage') ? api.getCopyrightWorkspace().catch(() => null) : Promise.resolve(null),
        hasPerm('analytics.view') ? api.getAnalyticsSummary().catch(() => null) : Promise.resolve(null),
        hasPerm('system.health') ? api.getSystemHealth().catch(() => null) : Promise.resolve(null),
        hasPerm('system.settings')
          ? api.getAdminPlatformSettings().catch(() => null)
          : Promise.resolve(null),
        hasPerm('users.moderate') ? api.getAdminModeration().catch(() => null) : Promise.resolve(null),
      ]);

      setRequests(reqRes.requests);
      setProviders(provRes.providers);
      if (overviewRes) {
        setOverview(overviewRes.overview);
        setRecentActivity(overviewRes.recentActivity);
      }
      setUsers(usersRes.users);
      setRoles(rolesRes.roles);
      setApplications(appsRes.applications);
      setActivity(activityRes.activity);
      setAuditLogs(auditRes.logs);

      setAdminBooks(booksRes.books);
      setDuplicatePairs(dupRes.duplicates);
      setGenres(genresRes.genres);
      setRegionalCategories(regCatsRes.categories);

      setGlobalSources(sourcesRes.sources.length > 0 ? sourcesRes.sources : rssRes.sources);
      setRssLogs(rssRes.logs);
      setRssQueue(rssRes.reviewQueue);

      if (revRes) {
        setPaymentProviders(revRes.providers);
        setMembershipPlans(revRes.plans);
        setTransactions(revRes.transactions);
        setRefunds(revRes.refunds);
      }

      if (copyrightRes) {
        setDesignatedAgent(copyrightRes.designatedAgent);
        setComplaints(copyrightRes.complaints);
        setRightsHolders(copyrightRes.rightsHolders);
      }

      if (analyticsRes) setAnalytics(analyticsRes.analytics);
      if (healthRes) setSystemHealth(healthRes.health);
      if (settingsRes) {
        setPlatformSettings(settingsRes.platformSettings);
        setAbuseReports(settingsRes.abuseReports);
      }
      if (moderationRes) {
        setModerationWorkspace(moderationRes.workspace);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Administration Console.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, hasPerm]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Keep activeSection within accessible sections
  useEffect(() => {
    if (visibleSections.length > 0 && !visibleSections.some((s) => s.id === activeSection)) {
      setActiveSection(visibleSections[0].id);
    }
  }, [visibleSections, activeSection]);

  const handleSubmitModApplication = async () => {
    setApplySubmitting(true);
    setError(null);
    setApplySubmittedMsg(null);
    try {
      await api.submitModeratorApplication({
        requestedRole: applyRole,
        statement: applyStatement,
        languages: applyLanguages,
        experience: applyExperience,
      });
      setApplySubmittedMsg(
        'Your staff application has been submitted and is awaiting administrator review.'
      );
      setApplyStatement('');
      setApplyExperience('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit application.');
    } finally {
      setApplySubmitting(false);
    }
  };

  if (!adminChecked && user) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-[#57534E]">
        Verifying administration credentials...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <div
          data-testid="admin-gate-signin"
          className="rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-8 text-center"
        >
          <Lock className="mx-auto h-10 w-10 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
          <h1 className="mt-4 font-reading text-2xl font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
            Administration Console
          </h1>
          <p className="mt-2 text-sm text-[#57534E] dark:text-[#A19E95]">
            Sign in with a verified owner, administrator, moderator, publisher, or translator account to access platform operations.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('requests')}
              className="min-h-[44px] sm:min-h-0 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-2 text-xs font-medium cursor-pointer"
            >
              Back to Request Queue
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign In</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!isAdmin || accountStatus !== 'active') {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 sm:py-12 space-y-6">
        <div
          data-testid="admin-gate-forbidden"
          className="rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-6 sm:p-8 text-center"
        >
          <ShieldCheck className="mx-auto h-10 w-10 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <h1 className="mt-4 font-reading text-2xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
            Administration Access Restricted
          </h1>
          <p className="mt-2 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Signed in as <span className="font-code">{user.email || 'Reader'}</span> (Role: {adminRole} · Status: {accountStatus}).
            Only active owner and authorized staff accounts can access the Administration Console.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('requests')}
            className="mt-5 min-h-[44px] sm:min-h-0 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-2 text-xs font-medium cursor-pointer"
          >
            Return to Request Queue
          </button>
        </div>

        {/* Verified reader application for staff / moderator role */}
        {accountStatus === 'active' && user.emailVerified && (
          <section className="rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-reading text-lg font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
                Apply to Join the Moderation or Editorial Team
              </h2>
              <p className="mt-1 text-xs text-[#57534E] dark:text-[#A19E95]">
                Verified readers can apply for Moderator, Publisher, or Translator responsibilities. All appointments are reviewed and approved by the Owner or Senior Administrators.
              </p>
            </div>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                {error}
              </p>
            )}
            {applySubmittedMsg && (
              <p role="status" className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                {applySubmittedMsg}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="mod-apply-role" className="block text-[11px] font-medium text-[#57534E]">
                  Requested Role
                </label>
                <select
                  id="mod-apply-role"
                  value={applyRole}
                  onChange={(e) => setApplyRole(e.target.value as never)}
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
                >
                  <option value="moderator">Moderator</option>
                  <option value="publisher">Publisher</option>
                  <option value="translator">Translator</option>
                </select>
              </div>
              <div>
                <label htmlFor="mod-apply-lang" className="block text-[11px] font-medium text-[#57534E]">
                  Primary Language
                </label>
                <select
                  id="mod-apply-lang"
                  value={applyLanguages[0]}
                  onChange={(e) => setApplyLanguages([e.target.value as LanguageCode])}
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-2 text-xs"
                >
                  {Object.entries(LANGUAGE_LABELS).map(([c, l]) => (
                    <option key={c} value={c}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="mod-apply-exp" className="block text-[11px] font-medium text-[#57534E]">
                Relevant Moderation or Translation Experience
              </label>
              <input
                id="mod-apply-exp"
                type="text"
                value={applyExperience}
                onChange={(e) => setApplyExperience(e.target.value)}
                placeholder="e.g., Translated serial fiction or moderated reading communities"
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label htmlFor="mod-apply-statement" className="block text-[11px] font-medium text-[#57534E]">
                Application Statement
              </label>
              <textarea
                id="mod-apply-statement"
                rows={3}
                value={applyStatement}
                onChange={(e) => setApplyStatement(e.target.value)}
                placeholder="Tell us why you would like to help moderate or translate on GL:ITR..."
                className="mt-1 w-full rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
              />
            </div>

            <button
              type="button"
              disabled={applySubmitting || applyStatement.trim().length < 10}
              onClick={() => void handleSubmitModApplication()}
              className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
            >
              {applySubmitting ? 'Submitting Application...' : 'Submit Moderator Application'}
            </button>
          </section>
        )}
      </main>
    );
  }

  const activeDescriptor =
    ADMIN_CONSOLE_SECTIONS.find((s) => s.id === activeSection) ?? ADMIN_CONSOLE_SECTIONS[0];

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:py-6 sm:px-6" data-testid="admin-console-shell">
      <div className="flex flex-col gap-5 lg:gap-6 lg:flex-row">
        {/* Mobile Section Header + Sticky Horizontal Quick-Rail */}
        <div className="space-y-2.5 lg:hidden">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 capitalize">
                {isOwner ? 'Owner' : adminRole} · {user.email}
              </p>
              <p className="truncate font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                {activeDescriptor.number}. {activeDescriptor.label}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle administration navigation"
              aria-expanded={mobileNavOpen}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] text-xs cursor-pointer shrink-0"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Administration quick sections"
            data-testid="admin-mobile-quick-rail"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x pb-0.5"
          >
            {visibleSections.map((section) => {
              const Icon = SECTION_ICONS[section.id];
              const isActive = activeSection === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveSection(section.id);
                    setMobileNavOpen(false);
                  }}
                  className={`snap-start min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                      : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {section.number}. {section.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dedicated 13-Section Administration Sidebar */}
        <aside
          aria-label="Administration sections"
          data-testid="admin-console-sidebar"
          className={`${
            mobileNavOpen ? 'block' : 'hidden'
          } lg:block w-full lg:w-64 shrink-0 space-y-2`}
        >
          <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3">
            <div className="border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-2.5 mb-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 capitalize">
                {isOwner ? 'Verified Owner' : `${adminRole} Session`}
              </p>
              <p className="truncate font-code text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                {user.email}
              </p>
            </div>

            <nav className="space-y-0.5">
              {visibleSections.map((section) => {
                const Icon = SECTION_ICONS[section.id];
                const isActive = activeSection === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(section.id);
                      setMobileNavOpen(false);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    data-testid={`admin-nav-${section.id}`}
                    className={`flex w-full min-h-[44px] lg:min-h-0 items-center gap-2.5 rounded-lg px-2.5 py-2.5 lg:py-2 text-left text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#1E3A8A]/10 sepia:bg-[#78350F]/12 dark:bg-[#2563EB]/20 font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]'
                        : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#FAF8F5] sepia:hover:bg-[#F4ECD8] dark:hover:bg-[#121316]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {section.number}. {section.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Administration Content Area */}
        <div className="min-w-0 flex-1 space-y-5">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end justify-between gap-3 sm:gap-4 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                Administration Console · Section {activeDescriptor.number} of 13
              </p>
              <h1 className="mt-1 font-reading text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                {activeDescriptor.label}
              </h1>
              <p className="mt-0.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                {activeDescriptor.shortDescription}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => void loadWorkspace()}
                className="min-h-[44px] sm:min-h-0 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                Refresh Data
              </button>
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className="min-h-[44px] sm:min-h-0 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                Public Queue
              </button>
            </div>
          </div>

          {toast && (
            <div
              role="status"
              className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200"
            >
              {toast}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="h-64 animate-pulse rounded-xl bg-[#E5DFD3]/45 dark:bg-[#1A1C20]" />
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <AdminDashboardSection
                  overview={overview}
                  recentActivity={recentActivity}
                  accessibleSections={visibleSections.map((s) => s.id)}
                  onSelectSection={setActiveSection}
                />
              )}

              {activeSection === 'users' && (
                <AdminUsersSection
                  users={users}
                  applications={applications}
                  activity={activity}
                  actorUid={user.uid}
                  actorEmail={user.email || ''}
                  actorRole={adminRole}
                  actorPermissions={adminPermissions}
                  isOwner={isOwner}
                  onUsersUpdated={setUsers}
                  onApplicationsUpdated={(apps, updatedUsers) => {
                    setApplications(apps);
                    setUsers(updatedUsers);
                  }}
                  onRefreshAll={loadWorkspace}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'roles' && (
                <AdminRolesSection
                  roles={roles}
                  users={users}
                  actorUid={user.uid}
                  actorRole={adminRole}
                  isOwner={isOwner}
                  onRolesUpdated={setRoles}
                  onUsersUpdated={setUsers}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'library' && (
                <AdminLibrarySection
                  books={adminBooks}
                  duplicates={duplicatePairs}
                  genres={genres}
                  canBulkManage={hasPerm('bulk.manage')}
                  onBooksUpdated={(nextBooks, nextDuplicates) => {
                    setAdminBooks(nextBooks);
                    if (nextDuplicates) setDuplicatePairs(nextDuplicates);
                  }}
                  onRefreshAll={loadWorkspace}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'genres' && (
                <AdminGenresSection
                  genres={genres}
                  regionalCategories={regionalCategories}
                  onGenresUpdated={setGenres}
                  onRegionalCategoriesUpdated={setRegionalCategories}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'approvals' && (
                <AdminApprovalsSection
                  requests={requests}
                  users={users}
                  providers={providers}
                  onRequestsUpdated={setRequests}
                  onBookPublished={(book) => {
                    onBookPublished(book);
                    void loadWorkspace();
                  }}
                  onNavigate={onNavigate}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'sources' && (
                <AdminSourcesSection
                  sources={globalSources}
                  rssLogs={rssLogs}
                  reviewQueue={rssQueue}
                  canManageSources={hasPerm('sources.manage')}
                  canManageRss={hasPerm('rss.manage')}
                  onSourcesUpdated={setGlobalSources}
                  onRssUpdated={(next) => {
                    setGlobalSources(next.sources);
                    setRssLogs(next.logs);
                    setRssQueue(next.reviewQueue);
                  }}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'revenue' && (
                <AdminRevenueSection
                  providers={paymentProviders}
                  plans={membershipPlans}
                  transactions={transactions}
                  refunds={refunds}
                  canManageRevenue={hasPerm('revenue.manage')}
                  onRevenueUpdated={(next) => {
                    if (next.providers) setPaymentProviders(next.providers);
                    if (next.plans) setMembershipPlans(next.plans);
                    if (next.transactions) setTransactions(next.transactions);
                    if (next.refunds) setRefunds(next.refunds);
                  }}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'copyright' && (
                <AdminCopyrightSection
                  designatedAgent={designatedAgent}
                  complaints={complaints}
                  rightsHolders={rightsHolders}
                  onWorkspaceUpdated={(next) => {
                    if (next.designatedAgent) setDesignatedAgent(next.designatedAgent);
                    if (next.complaints) setComplaints(next.complaints);
                    if (next.rightsHolders) setRightsHolders(next.rightsHolders);
                  }}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'analytics' && <AdminAnalyticsSection analytics={analytics} />}

              {activeSection === 'system-health' && (
                <AdminSystemHealthSection
                  health={systemHealth}
                  onHealthUpdated={setSystemHealth}
                  onRefreshAll={loadWorkspace}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'platform-settings' && (
                <AdminPlatformSettingsSection
                  platformSettings={platformSettings}
                  abuseReports={abuseReports}
                  moderationWorkspace={moderationWorkspace}
                  canManageSettings={hasPerm('system.settings')}
                  canModerateAbuse={hasPerm('users.moderate')}
                  canBanUsers={hasPerm('users.ban')}
                  onSettingsUpdated={setPlatformSettings}
                  onAbuseUpdated={setAbuseReports}
                  onModerationUpdated={({ workspace, users: nextUsers }) => {
                    setModerationWorkspace(workspace);
                    if (nextUsers) setUsers(nextUsers);
                  }}
                  onFlash={flash}
                  onError={(msg) => setError(msg || null)}
                />
              )}

              {activeSection === 'audit-log' && <AdminAuditLogSection logs={auditLogs} />}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
