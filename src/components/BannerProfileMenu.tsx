import { useEffect, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cloud,
  CloudOff,
  Coins,
  Flame,
  Languages,
  ListPlus,
  LogIn,
  LogOut,
  MessageSquare,
  PlusCircle,
  Scale,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  UserCog,
  X,
} from 'lucide-react';
import type { CoinWallet, ReadingMilestonesSummary } from '../../shared/types';
import { useAuth } from '../contexts/AuthContext';
import type { AppRoute } from './TopBar';

export type SettingsSectionId =
  | 'translation'
  | 'accessibility'
  | 'adult-content'
  | 'providers'
  | 'account';

interface BannerProfileMenuProps {
  activeRoute?: AppRoute;
  activeSettingsSection?: SettingsSectionId | null;
  topOffsetClass?: string;
  compactMobile?: boolean;
  milestones: ReadingMilestonesSummary | null;
  wallet?: CoinWallet | null;
  onOpenAuth: () => void;
  onNavigate: (route: AppRoute) => void;
  onNavigateSettingsSection?: (section: SettingsSectionId) => void;
  onOpenSubmitRequest?: () => void;
  onOpenCopyright?: () => void;
}

interface SecondaryNavItem {
  id: string;
  label: string;
  description: string;
  Icon: ComponentType<{ className?: string }>;
  route: AppRoute;
  settingsSection?: SettingsSectionId;
  testId: string;
}

const SECONDARY_NAV_ITEMS: SecondaryNavItem[] = [
  {
    id: 'profile',
    label: 'Profile & Account',
    description: 'Reader stats, pseudonym, coin wallet & gifts',
    Icon: UserCog,
    route: 'profile',
    testId: 'sidebar-nav-profile',
  },
  {
    id: 'bookmarks',
    label: 'Saved Passages',
    description: 'Bookmarked chapters & paragraph jumps',
    Icon: Bookmark,
    route: 'bookmarks',
    testId: 'sidebar-nav-bookmarks',
  },
  {
    id: 'history',
    label: 'Reading History',
    description: 'Previously opened books & positions',
    Icon: Clock,
    route: 'history',
    testId: 'sidebar-nav-history',
  },
  {
    id: 'glossary',
    label: 'Glossary',
    description: 'Consistent character & world terms',
    Icon: Languages,
    route: 'glossary',
    testId: 'sidebar-nav-glossary',
  },
  {
    id: 'community',
    label: 'Community & Guilds',
    description: 'Live chat rooms, book clubs & guilds',
    Icon: MessageSquare,
    route: 'community',
    testId: 'sidebar-nav-community',
  },
  {
    id: 'requests',
    label: 'Request Queue & Coins',
    description: 'Submit titles & vote with coins',
    Icon: ListPlus,
    route: 'requests',
    testId: 'sidebar-nav-requests',
  },
];

function formatProviderName(providerId?: string): string {
  switch (providerId) {
    case 'google.com':
      return 'Google';
    case 'apple.com':
      return 'Apple';
    case 'github.com':
      return 'GitHub';
    case 'password':
      return 'Email';
    default:
      return 'Account';
  }
}

export function BannerProfileMenu({
  activeRoute,
  activeSettingsSection = null,
  topOffsetClass = 'top-14',
  compactMobile = false,
  milestones,
  wallet = null,
  onOpenAuth,
  onNavigate,
  onNavigateSettingsSection,
  onOpenSubmitRequest,
  onOpenCopyright,
}: BannerProfileMenuProps) {
  const {
    user,
    backendVerified,
    cloudSyncStatus,
    isAdmin,
    isOwner,
    adminRole,
    publicIdentity,
    publicDisplayName,
    resendVerificationEmail,
    signOutUser,
  } = useAuth();

  const [open, setOpen] = useState(false);
  const [verificationResent, setVerificationResent] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const profileStatus = milestones?.profileStatus;
  const unlockedBadges = milestones?.badges.filter((b) => b.unlocked) ?? [];
  const displayName = publicDisplayName || 'Anonymous Reader';
  const initials = displayName
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const providerLabel = formatProviderName(user?.providerData[0]?.providerId);

  const handleSecondaryClick = (item: SecondaryNavItem) => {
    setOpen(false);
    if (item.settingsSection && onNavigateSettingsSection) {
      onNavigateSettingsSection(item.settingsSection);
      return;
    }
    onNavigate(item.route);
  };

  return (
    <div
      className="relative flex items-center gap-1 sm:gap-1.5 shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Open profile and secondary menu"
        data-testid="banner-profile-trigger"
        className="min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] sm:min-h-[34px] sm:min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-1.5 sm:px-2 py-1 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] sepia:hover:border-[#78350F] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
      >
        {user?.photoURL ? (
          <img
            src={user.photoURL}
            alt=""
            referrerPolicy="no-referrer"
            className="h-5 w-5 rounded-full object-cover"
          />
        ) : (
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1E3A8A]/12 sepia:bg-[#78350F]/15 dark:bg-[#60A5FA]/20 text-[10px] font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
            {user ? initials : <UserIcon className="h-3 w-3" aria-hidden="true" />}
          </span>
        )}
        <span className="hidden lg:inline max-w-[96px] truncate">
          {user ? displayName : 'Menu'}
        </span>
        {profileStatus && (
          <span className="hidden xl:inline font-code text-[10px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums">
            Lv.{profileStatus.level}
          </span>
        )}
        <ChevronDown
          className={`hidden sm:block h-3 w-3 text-[#78716C] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {!user && (
        <button
          type="button"
          onClick={onOpenAuth}
          aria-label="Sign In"
          data-testid="banner-signin-btn"
          className={`${
            compactMobile ? 'hidden sm:inline-flex' : 'inline-flex'
          } min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] min-[380px]:min-w-0 sm:min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#1E3A8A] sepia:border-[#78350F] dark:border-[#60A5FA] px-2 min-[380px]:px-2.5 py-1.5 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] hover:bg-[#1E3A8A]/8 sepia:hover:bg-[#78350F]/10 dark:hover:bg-[#60A5FA]/10 whitespace-nowrap shrink-0 cursor-pointer`}
        >
          <LogIn className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
          <span className="hidden min-[380px]:inline">Sign In</span>
        </button>
      )}

      {open &&
        createPortal(
          <>
            <div
              data-testid="profile-sidebar-backdrop"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              className={`fixed inset-x-0 bottom-0 ${topOffsetClass} z-40 bg-black/25 backdrop-blur-[1px]`}
              aria-hidden="true"
            />

            <aside
              role="region"
              aria-label="Profile and secondary navigation"
              data-testid="banner-profile-popover"
              onClick={(e) => e.stopPropagation()}
              className={`fixed right-0 bottom-0 ${topOffsetClass} z-50 flex w-80 max-w-[calc(100vw-1rem)] flex-col overflow-y-auto border-l border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] shadow-2xl pb-[env(safe-area-inset-bottom)]`}
            >
              <div className="flex items-center justify-between border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C] sepia:text-[#786552] dark:text-[#8E8A82]">
                  Account &amp; Tools
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close profile sidebar"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#F3EFE8] sepia:hover:bg-[#EAE0CA] dark:hover:bg-[#22252B] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 space-y-4 p-4">
                {user ? (
                  <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                          {displayName}
                        </p>
                        <p className="truncate text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          @{publicIdentity.username}
                          {publicIdentity.hideRealName ? ' · Real name hidden' : ''}
                        </p>
                        {publicIdentity.epitaph && (
                          <p className="mt-0.5 truncate text-[11px] italic text-[#78716C] dark:text-[#A19E95]">
                            “{publicIdentity.epitaph}”
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                        {providerLabel}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      <span className="inline-flex items-center gap-1">
                        {cloudSyncStatus === 'synced' ? (
                          <>
                            <Cloud className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                            <span>Cloud Synced</span>
                          </>
                        ) : cloudSyncStatus === 'offline' ? (
                          <>
                            <CloudOff className="h-3 w-3 text-[#57534E] dark:text-[#A19E95]" aria-hidden="true" />
                            <span>Offline · Queued</span>
                          </>
                        ) : cloudSyncStatus === 'verification-required' ? (
                          <>
                            <ShieldAlert className="h-3 w-3 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
                            <span>Verify Email for Sync</span>
                          </>
                        ) : (
                          <>
                            <Cloud className="h-3 w-3 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]" aria-hidden="true" />
                            <span>{cloudSyncStatus === 'syncing' ? 'Syncing...' : 'Cloud Active'}</span>
                          </>
                        )}
                      </span>

                      {backendVerified && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>Verified</span>
                          </span>
                        </>
                      )}
                    </div>

                    {!user.emailVerified && (
                      <div className="mt-2.5 rounded-lg border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FFFFFF] dark:bg-[#1A1C20] p-2 text-[11px] text-[#1C1917] dark:text-[#ECEAE4]">
                        <p>Verify your email to sync bookmarks and progress across devices.</p>
                        <button
                          type="button"
                          onClick={async () => {
                            await resendVerificationEmail();
                            setVerificationResent(true);
                          }}
                          className="mt-1 font-semibold text-[#1E3A8A] dark:text-[#93C5FD] underline cursor-pointer"
                        >
                          {verificationResent ? 'Verification email sent!' : 'Resend verification email'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      <CloudOff className="h-4 w-4 text-[#78716C] sepia:text-[#786552]" aria-hidden="true" />
                      <span>Guest Reader Session</span>
                    </div>
                    <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      Sign in with Google, Apple, GitHub, or Email to sync shelves, guild roles, and progress across devices.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onOpenAuth();
                      }}
                      data-testid="popover-signin-btn"
                      className="mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-2 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                    >
                      <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign In / Create Account</span>
                    </button>
                  </div>
                )}

                <nav aria-label="Secondary navigation" data-testid="profile-sidebar-nav">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#78716C] sepia:text-[#786552] dark:text-[#8E8A82]">
                    Reading &amp; Tools
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {SECONDARY_NAV_ITEMS.map((item) => {
                      const isActive =
                        item.route === 'profile'
                          ? activeRoute === 'profile'
                          : activeRoute === item.route;
                      const Icon = item.Icon;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSecondaryClick(item)}
                          aria-current={isActive ? 'page' : undefined}
                          data-testid={item.testId}
                          className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#1E3A8A]/10 sepia:bg-[#78350F]/12 dark:bg-[#2563EB]/20 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]'
                              : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:bg-[#F3EFE8] sepia:hover:bg-[#EAE0CA] dark:hover:bg-[#22252B]'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium leading-tight">{item.label}</div>
                            <div className="truncate text-[11px] text-[#78716C] sepia:text-[#8C7762] dark:text-[#8E8A82]">
                              {item.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    {onOpenSubmitRequest && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenSubmitRequest();
                        }}
                        data-testid="sidebar-nav-submit-request"
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5] hover:bg-[#F3EFE8] sepia:hover:bg-[#EAE0CA] dark:hover:bg-[#1C1F28] transition-colors cursor-pointer"
                      >
                        <PlusCircle className="h-4 w-4 shrink-0 text-[#1E3A8A] dark:text-[#60A5FA]" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium leading-tight">
                            Submit / Import Novel
                          </div>
                          <div className="truncate text-[11px] text-[#78716C] sepia:text-[#8C7762] dark:text-[#9CA3AF]">
                            Request a translation or import personal text
                          </div>
                        </div>
                      </button>
                    )}

                    {(isAdmin || isOwner) && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onNavigate('admin');
                        }}
                        aria-current={activeRoute === 'admin' ? 'page' : undefined}
                        data-testid="sidebar-nav-admin"
                        className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
                          activeRoute === 'admin'
                            ? 'bg-[#1E3A8A]/10 sepia:bg-[#78350F]/12 dark:bg-[#2563EB]/20 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]'
                            : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:bg-[#F3EFE8] sepia:hover:bg-[#EAE0CA] dark:hover:bg-[#22252B]'
                        }`}
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium leading-tight">Administration</span>
                            <span className="font-code text-[10px] font-medium text-emerald-700 dark:text-emerald-300 capitalize">
                              {isOwner ? 'Owner' : adminRole}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-[#78716C] sepia:text-[#8C7762] dark:text-[#8E8A82]">
                            Platform operations, moderation &amp; publishing
                          </div>
                        </div>
                      </button>
                    )}

                    {onOpenCopyright && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenCopyright();
                        }}
                        data-testid="sidebar-nav-copyright"
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:bg-[#F3EFE8] sepia:hover:bg-[#EAE0CA] dark:hover:bg-[#22252B] transition-colors cursor-pointer"
                      >
                        <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium leading-tight">
                            Copyright &amp; Safety
                          </div>
                          <div className="truncate text-[11px] text-[#78716C] sepia:text-[#8C7762] dark:text-[#8E8A82]">
                            DMCA contact, takedown &amp; abuse reports
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                </nav>

                {wallet && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onNavigate('requests');
                    }}
                    data-testid="sidebar-wallet-summary"
                    className="w-full rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-3 text-left hover:border-[#1E3A8A] sepia:hover:border-[#78350F] dark:hover:border-[#60A5FA] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                      <span className="inline-flex items-center gap-1.5">
                        <Coins className="h-3.5 w-3.5 text-[#57534E] dark:text-[#A19E95]" aria-hidden="true" />
                        <span>Coin Wallet</span>
                      </span>
                      <span className="text-[11px] text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                        Queue →
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 font-code text-xs tabular-nums">
                      <div className="rounded-lg bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5">
                        <span className="block text-[10px] text-[#78716C] sepia:text-[#786552]">Gold</span>
                        <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                          {wallet.unlimitedTokens ? '∞ Unlimited' : wallet.goldCoins}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5">
                        <span className="block text-[10px] text-[#78716C] sepia:text-[#786552]">Silver</span>
                        <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                          {wallet.unlimitedTokens ? '∞ Unlimited' : wallet.silverCoins}
                        </span>
                      </div>
                    </div>
                  </button>
                )}

                {milestones && profileStatus && (
                  <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
                        {profileStatus.title}
                      </span>
                      <span className="font-code text-[11px] text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] tabular-nums">
                        Level {profileStatus.level}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                      {profileStatus.subtitle}
                    </p>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F3EFE8] sepia:bg-[#EAE0CA] dark:bg-[#22252B]">
                      <div
                        className="h-full bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#60A5FA]"
                        style={{ width: `${profileStatus.progressPercent}%` }}
                      />
                    </div>
                    {profileStatus.nextTitle && (
                      <p className="mt-1 text-[10px] text-[#78716C] sepia:text-[#786552] dark:text-[#8E8A82]">
                        Next status: {profileStatus.nextTitle}
                      </p>
                    )}

                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5">
                        <div className="flex items-center gap-1 text-[10px] text-[#78716C] sepia:text-[#786552]">
                          <Award className="h-3 w-3" aria-hidden="true" />
                          <span>Chapters</span>
                        </div>
                        <p className="mt-0.5 font-code text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] tabular-nums">
                          {milestones.chaptersCompleted} completed
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5">
                        <div className="flex items-center gap-1 text-[10px] text-[#78716C] sepia:text-[#786552]">
                          <Flame className="h-3 w-3" aria-hidden="true" />
                          <span>Streak</span>
                        </div>
                        <p className="mt-0.5 font-code text-xs font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] tabular-nums">
                          {milestones.stats.currentStreak} day{milestones.stats.currentStreak === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    {unlockedBadges.length > 0 && (
                      <div className="mt-2.5">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-[#78716C] sepia:text-[#786552]">
                          Unlocked Badges ({unlockedBadges.length})
                        </p>
                        <p className="mt-1 text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          {unlockedBadges
                            .slice(0, 4)
                            .map((badge) => badge.title)
                            .join(' · ')}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {user && (
                <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] p-3">
                  <button
                    type="button"
                    onClick={async () => {
                      await signOutUser();
                      setOpen(false);
                    }}
                    data-testid="sign-out-btn"
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </aside>
          </>,
          document.body
        )}
    </div>
  );
}
