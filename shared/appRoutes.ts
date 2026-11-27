import type { DiscoverySortTab } from './recommendations';

export type NavAppRoute =
  | 'home'
  | 'discover'
  | 'library'
  | 'bookmarks'
  | 'history'
  | 'community'
  | 'profile'
  | 'settings'
  | 'reader'
  | 'glossary'
  | 'requests'
  | 'admin';

export type RouteLibraryTabId =
  | 'all'
  | 'currently-reading'
  | 'want-to-read'
  | 'completed'
  | 'collections'
  | 'passages'
  | 'history';

export type ProfileSectionId =
  | 'overview'
  | 'reading'
  | 'languages'
  | 'accessibility'
  | 'privacy';

export type SettingsSectionTabId =
  | 'reading'
  | 'languages'
  | 'providers'
  | 'accessibility'
  | 'privacy'
  | 'account';

export const VALID_LIBRARY_TABS: readonly RouteLibraryTabId[] = [
  'all',
  'currently-reading',
  'want-to-read',
  'completed',
  'collections',
  'passages',
  'history',
];

export const VALID_DISCOVER_TABS: readonly DiscoverySortTab[] = [
  'popular',
  'trending',
  'new',
  'rating',
  'chapters',
  'recommended',
];

export const VALID_PROFILE_SECTIONS: readonly ProfileSectionId[] = [
  'overview',
  'reading',
  'languages',
  'accessibility',
  'privacy',
];

export const VALID_SETTINGS_SECTIONS: readonly SettingsSectionTabId[] = [
  'reading',
  'languages',
  'providers',
  'accessibility',
  'privacy',
  'account',
];

export function mapToProfileSection(raw?: string | null): ProfileSectionId {
  switch (raw) {
    case 'reading':
      return 'reading';
    case 'languages':
    case 'translation':
    case 'providers':
      return 'languages';
    case 'accessibility':
      return 'accessibility';
    case 'privacy':
    case 'adult-content':
    case 'taste':
      return 'privacy';
    case 'overview':
    case 'account':
    default:
      return 'overview';
  }
}

export function mapToSettingsSection(raw?: string | null): SettingsSectionTabId {
  switch (raw) {
    case 'languages':
    case 'translation':
      return 'languages';
    case 'providers':
    case 'ai':
      return 'providers';
    case 'accessibility':
      return 'accessibility';
    case 'privacy':
    case 'adult-content':
    case 'taste':
      return 'privacy';
    case 'account':
    case 'overview':
      return 'account';
    case 'reading':
    default:
      return 'reading';
  }
}

export interface ParsedAppLocation {
  route: NavAppRoute;
  libraryTab?: RouteLibraryTabId;
  discoverTab?: DiscoverySortTab;
  profileSection?: ProfileSectionId;
  settingsSection?: SettingsSectionTabId;
  bookId?: string;
  chapterId?: string;
}

export function parseAppLocation(pathname: string, search = ''): ParsedAppLocation {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  if (path === '/discover') {
    const rawTab = params.get('tab') as DiscoverySortTab | null;
    const discoverTab =
      rawTab && VALID_DISCOVER_TABS.includes(rawTab) ? rawTab : undefined;
    return { route: 'discover', discoverTab };
  }
  if (path === '/library') {
    const rawTab = params.get('tab') as RouteLibraryTabId | null;
    const libraryTab = rawTab && VALID_LIBRARY_TABS.includes(rawTab) ? rawTab : undefined;
    return { route: 'library', libraryTab };
  }
  if (path === '/bookmarks') {
    return { route: 'library', libraryTab: 'passages' };
  }
  if (path === '/history') {
    return { route: 'library', libraryTab: 'history' };
  }
  if (path === '/community') {
    return { route: 'community' };
  }
  if (path === '/settings') {
    const rawSection = params.get('section');
    const settingsSection = rawSection ? mapToSettingsSection(rawSection) : undefined;
    return { route: 'settings', settingsSection };
  }
  if (path === '/profile') {
    const rawSection = params.get('section');
    const profileSection = rawSection ? mapToProfileSection(rawSection) : undefined;
    return profileSection ? { route: 'profile', profileSection } : { route: 'profile' };
  }
  if (path === '/reader') {
    const bookId = params.get('book')?.trim() || undefined;
    const chapterId = params.get('chapter')?.trim() || undefined;
    return { route: 'reader', bookId, chapterId };
  }
  if (path === '/glossary') {
    return { route: 'glossary' };
  }
  if (path === '/requests') {
    return { route: 'requests' };
  }
  if (path === '/admin') {
    return { route: 'admin' };
  }
  return { route: 'home' };
}

export function buildAppPath(params: {
  route: NavAppRoute;
  libraryTab?: RouteLibraryTabId;
  discoverTab?: DiscoverySortTab;
  profileSection?: ProfileSectionId;
  settingsSection?: SettingsSectionTabId;
  bookId?: string | null;
  chapterId?: string | null;
}): string {
  switch (params.route) {
    case 'discover':
      return params.discoverTab && params.discoverTab !== 'popular'
        ? `/discover?tab=${encodeURIComponent(params.discoverTab)}`
        : '/discover';
    case 'library':
      return params.libraryTab && params.libraryTab !== 'all'
        ? `/library?tab=${encodeURIComponent(params.libraryTab)}`
        : '/library';
    case 'bookmarks':
      return '/library?tab=passages';
    case 'history':
      return '/library?tab=history';
    case 'community':
      return '/community';
    case 'settings':
      return params.settingsSection && params.settingsSection !== 'reading'
        ? `/settings?section=${encodeURIComponent(params.settingsSection)}`
        : '/settings';
    case 'profile':
      return params.profileSection && params.profileSection !== 'overview'
        ? `/profile?section=${encodeURIComponent(params.profileSection)}`
        : '/profile';
    case 'reader': {
      const qs = new URLSearchParams();
      if (params.bookId) qs.set('book', params.bookId);
      if (params.chapterId) qs.set('chapter', params.chapterId);
      const q = qs.toString();
      return q ? `/reader?${q}` : '/reader';
    }
    case 'glossary':
      return '/glossary';
    case 'requests':
      return '/requests';
    case 'admin':
      return '/admin';
    case 'home':
    default:
      return '/';
  }
}
