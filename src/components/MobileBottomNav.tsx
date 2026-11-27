import { Compass, Home, Library, MessageSquare, Settings } from 'lucide-react';
import type { AppRoute } from './TopBar';

interface MobileBottomNavProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export function MobileBottomNav({ activeRoute, onNavigate }: MobileBottomNavProps) {
  const items: Array<{
    id: AppRoute;
    label: string;
    active: boolean;
    Icon: typeof Home;
    testId: string;
  }> = [
    {
      id: 'home',
      label: 'Home',
      active: activeRoute === 'home',
      Icon: Home,
      testId: 'mobile-nav-home',
    },
    {
      id: 'discover',
      label: 'Discover',
      active: activeRoute === 'discover',
      Icon: Compass,
      testId: 'mobile-nav-discover',
    },
    {
      id: 'library',
      label: 'Library',
      active:
        activeRoute === 'library' ||
        activeRoute === 'bookmarks' ||
        activeRoute === 'history',
      Icon: Library,
      testId: 'mobile-nav-library',
    },
    {
      id: 'community',
      label: 'Community',
      active: activeRoute === 'community',
      Icon: MessageSquare,
      testId: 'mobile-nav-community',
    },
    {
      id: 'settings',
      label: 'Settings',
      active: activeRoute === 'settings',
      Icon: Settings,
      testId: 'mobile-nav-settings',
    },
  ];

  return (
    <nav
      aria-label="Mobile primary navigation"
      data-testid="mobile-bottom-nav"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5]/95 sepia:bg-[#F4ECD8]/95 dark:bg-[#121316]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid h-14 grid-cols-5 items-center">
        {items.map((item) => {
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={item.active ? 'page' : undefined}
              data-testid={item.testId}
              className={`relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
                item.active
                  ? 'text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] font-semibold bg-[#1E3A8A]/6 sepia:bg-[#78350F]/8 dark:bg-[#2563EB]/12'
                  : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] dark:hover:text-[#ECEAE4]'
              }`}
            >
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 top-0 h-0.5 bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#60A5FA]"
                />
              )}
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="text-[10px] leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
