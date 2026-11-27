import { BookOpen, Moon, Plus, Search, Sun } from 'lucide-react';
import type { CoinWallet, ReaderTheme, ReadingMilestonesSummary } from '../../shared/types';
import { BannerProfileMenu, type SettingsSectionId } from './BannerProfileMenu';

export type AppRoute =
  | 'home'
  | 'discover'
  | 'library'
  | 'community'
  | 'profile'
  | 'reader'
  | 'glossary'
  | 'requests'
  | 'admin'
  | 'bookmarks'
  | 'history'
  | 'settings';

interface TopBarProps {
  activeRoute: AppRoute;
  activeSettingsSection?: SettingsSectionId | null;
  theme: ReaderTheme;
  milestones: ReadingMilestonesSummary | null;
  wallet?: CoinWallet | null;
  onNavigate: (route: AppRoute) => void;
  onNavigateSettingsSection?: (section: SettingsSectionId) => void;
  onOpenSearch: () => void;
  onChangeTheme: (theme: ReaderTheme) => void;
  onOpenImport: () => void;
  onOpenSubmitRequest?: () => void;
  onOpenAuth: () => void;
  onOpenCopyright?: () => void;
}

const THEME_OPTIONS: Array<{ id: ReaderTheme; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'dark', label: 'Dark' },
];

export function TopBar({
  activeRoute,
  activeSettingsSection = null,
  theme,
  milestones,
  wallet = null,
  onNavigate,
  onNavigateSettingsSection,
  onOpenSearch,
  onChangeTheme,
  onOpenImport,
  onOpenSubmitRequest,
  onOpenAuth,
  onOpenCopyright,
}: TopBarProps) {
  const nextTheme: ReaderTheme =
    theme === 'light' ? 'sepia' : theme === 'sepia' ? 'dark' : 'light';

  const primaryLinks: Array<{
    id: AppRoute;
    label: string;
    active: boolean;
    testId: string;
  }> = [
    {
      id: 'home',
      label: 'Home',
      active: activeRoute === 'home',
      testId: 'top-nav-home',
    },
    {
      id: 'discover',
      label: 'Discover',
      active: activeRoute === 'discover',
      testId: 'top-nav-discover',
    },
    {
      id: 'library',
      label: 'Library',
      active:
        activeRoute === 'library' ||
        activeRoute === 'bookmarks' ||
        activeRoute === 'history',
      testId: 'top-nav-library',
    },
    {
      id: 'community',
      label: 'Community',
      active: activeRoute === 'community',
      testId: 'top-nav-community',
    },
    {
      id: 'settings',
      label: 'Settings',
      active: activeRoute === 'settings',
      testId: 'top-nav-settings',
    },
  ];

  return (
    <header
      data-testid="main-top-banner"
      className="sticky top-0 z-30 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5]/95 sepia:bg-[#F4ECD8]/95 dark:bg-[#0B0D11]/95 backdrop-blur-sm"
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-1.5 px-2.5 sm:gap-4 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          title="Global Library: International Translation Reader (GL:ITR)"
          aria-label="Global Library: International Translation Reader (GL:ITR)"
          className="min-h-[40px] min-[375px]:min-h-[42px] sm:min-h-0 inline-flex items-center font-reading text-base sm:text-lg font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA]"
        >
          GL:ITR
        </button>

        {/* Zone 2: 5 Primary Horizontal Destinations (Tablet + Desktop) */}
        <nav
          aria-label="Primary navigation"
          data-testid="primary-top-nav"
          className="hidden md:flex h-full flex-1 justify-center items-center gap-2.5 lg:gap-5 xl:gap-6 min-w-0 px-1 lg:px-2"
        >
          {primaryLinks.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => onNavigate(link.id)}
              aria-current={link.active ? 'page' : undefined}
              data-testid={link.testId}
              className={`relative flex h-full items-center text-xs lg:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:focus-visible:outline-[#60A5FA] ${
                link.active
                  ? 'text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] font-semibold'
                  : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] sepia:hover:text-[#3B2F23] dark:hover:text-[#ECEAE4]'
              }`}
            >
              <span>{link.label}</span>
              {link.active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#60A5FA]"
                />
              )}
            </button>
          ))}
        </nav>

        {/* Zone 3: Search, Theme Selector, Import & Profile/Secondary Menu */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search titles"
            data-testid="top-search-button"
            className="min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] sm:min-h-[34px] sm:min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-1.5 sm:px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] sepia:hover:border-[#78350F] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
          >
            <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Search</span>
          </button>

          {/* Compact Mobile Cycle Button (< sm) */}
          <button
            type="button"
            onClick={() => onChangeTheme(nextTheme)}
            aria-label={`Switch theme (current: ${theme})`}
            className="sm:hidden min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-1.5 text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] shrink-0 cursor-pointer"
          >
            {theme === 'light' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : theme === 'sepia' ? (
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {/* Segmented Theme Switch (sm+) */}
          <div
            role="group"
            aria-label="Reading theme selector"
            data-testid="theme-mode-switch"
            className="hidden sm:flex items-center gap-0.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-0.5"
          >
            {THEME_OPTIONS.map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTheme(opt.id)}
                  title={`${opt.label} mode`}
                  aria-label={`Switch to ${opt.label} mode`}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                      : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] sepia:hover:text-[#3B2F23] dark:hover:text-[#ECEAE4]'
                  }`}
                >
                  {opt.id === 'light' ? (
                    <Sun className="h-3 w-3" aria-hidden="true" />
                  ) : opt.id === 'sepia' ? (
                    <BookOpen className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span className="hidden 2xl:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenImport}
            aria-label="Submit novel for translation"
            data-testid="top-import-button"
            className="min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] sm:min-h-[34px] sm:min-w-0 inline-flex items-center justify-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#3B82F6] px-1.5 sm:px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A]"
          >
            <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Submit Novel</span>
          </button>

          <BannerProfileMenu
            activeRoute={activeRoute}
            activeSettingsSection={activeSettingsSection}
            milestones={milestones}
            wallet={wallet}
            onOpenAuth={onOpenAuth}
            onNavigate={onNavigate}
            onNavigateSettingsSection={onNavigateSettingsSection}
            onOpenSubmitRequest={onOpenSubmitRequest}
            onOpenCopyright={onOpenCopyright}
          />
        </div>
      </div>
    </header>
  );
}
