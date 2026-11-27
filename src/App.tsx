import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ACCESSIBILITY_SETTINGS,
  getHtmlAccessibilityAttributes,
  mergeAccessibilitySettings,
} from '../shared/accessibility';
import { DEFAULT_ADULT_CONTENT_GATE } from '../shared/communityTags';
import {
  buildAppPath,
  mapToSettingsSection,
  parseAppLocation,
  type ProfileSectionId,
  type SettingsSectionTabId,
} from '../shared/appRoutes';
import { computeReadingMilestones } from '../shared/milestones';
import type { DiscoverySortTab } from '../shared/recommendations';
import {
  mergeBookmarks,
  mergeReadingProgress,
  mergeReadingStats,
  mergeUserSettings,
  parseIsoMs,
} from '../shared/syncMerge';
import type {
  BookCategory,
  BookSummary,
  Bookmark,
  CoinWallet,
  CommunityTag,
  GlossaryEntry,
  NovelRequest,
  PlatformAnnouncement,
  ReadingMilestonesSummary,
  ReadingProgress,
  TasteSurveyProfile,
  UserSettings,
  WorkTagAssignment,
} from '../shared/types';
import { AdminStudioView } from './components/AdminStudioView';
import { AdultContentGateModal } from './components/AdultContentGateModal';
import { AuthModal } from './components/AuthModal';
import type { SettingsSectionId } from './components/BannerProfileMenu';
import { CommunityView } from './components/CommunityView';
import { CopyrightNoticeModal } from './components/CopyrightNoticeModal';
import { DiscoverView } from './components/DiscoverView';
import { FloatingChatWidget } from './components/FloatingChatWidget';
import { GlossaryView } from './components/GlossaryView';
import { HomeView } from './components/HomeView';
import { ImportSourceModal, type SourceModalMode } from './components/ImportSourceModal';
import { LibraryView, type LibraryTabId } from './components/LibraryView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { NovelDetailModal } from './components/NovelDetailModal';
import { ProfileView } from './components/ProfileView';
import { ReaderView } from './components/ReaderView';
import { RequestQueueView } from './components/RequestQueueView';
import { SettingsView } from './components/SettingsView';
import { TasteSurveyModal } from './components/TasteSurveyModal';
import { TitleSearchModal } from './components/TitleSearchModal';
import { TopBar, type AppRoute } from './components/TopBar';
import { useAuth } from './contexts/AuthContext';
import { useMobileKeyboardLayout } from './hooks/useMobileKeyboardLayout';
import { api } from './services/api';
import {
  consumeGuestDirtyOverrides,
  readLegacyLastPosition,
  readSyncSnapshot,
  recordLocalBookmarkDelete,
  recordLocalBookmarkSave,
  recordLocalReadingProgress,
  recordLocalSettingsChange,
  recordLocalStatsChange,
  updateSyncSnapshot,
} from './services/localSyncStore';

const DEFAULT_SETTINGS: UserSettings = {
  preferredReadingLanguage: 'zh',
  preferredTranslationLanguage: 'en',
  translationStyle: 'natural',
  theme: 'dark',
  fontSize: 19,
  lineHeight: 1.85,
  paragraphSpacing: 'comfortable',
  scrollBehavior: 'smooth',
  autoResumeScroll: true,
  autoScrollSpeed: 'off',
  readingStyle: 'vertical',
  readerLayoutMode: 'vertical',
  pageTurnDirection: 'ltr',
  textDirection: 'auto',
  writingMode: 'horizontal-tb',
  readingWidth: 'standard',
  fontFamily: 'serif',
  defaultDisplayMode: 'side-by-side',
  activeProviderId: 'mock-translator',
  apiConnectionMode: 'mock',
  customApiEndpoint: '',
  customModelName: '',
  customEnvVarName: 'CUSTOM_TRANSLATION_API_KEY',
  fallbackToMockWhenUnconfigured: true,
  showGlossaryHints: true,
  accessibility: DEFAULT_ACCESSIBILITY_SETTINGS,
  adultContentGate: DEFAULT_ADULT_CONTENT_GATE,
  disablePersonalization: false,
  hiddenTagIds: [],
  censorProfanity: true,
};

function parseCurrentLocation() {
  if (typeof window === 'undefined') {
    return parseAppLocation('/', '');
  }
  return parseAppLocation(window.location.pathname, window.location.search);
}

export default function App() {
  const {
    user,
    isOnline,
    profileDocReady,
    cloudState,
    saveBookmarkToCloud,
    updateBookmarkInCloud,
    deleteBookmarkFromCloud,
    saveReadingStateToCloud,
    savePreferencesToCloud,
    syncUserProfileMetadata,
  } = useAuth();

  const activeUid = user?.uid ?? null;
  const isVerifiedCloudUser = Boolean(user && user.emailVerified);
  const allCloudStreamsLoaded =
    cloudState.cloudLoaded.bookmarks &&
    cloudState.cloudLoaded.readingStates &&
    cloudState.cloudLoaded.preferences;

  const [initialLocation] = useState(() => parseCurrentLocation());
  const [route, setRoute] = useState<AppRoute>(initialLocation.route as AppRoute);
  const keyboardLayout = useMobileKeyboardLayout(route === 'community');
  const [libraryTab, setLibraryTab] = useState<LibraryTabId>(
    (initialLocation.libraryTab as LibraryTabId | undefined) ?? 'all'
  );
  const [discoverTab, setDiscoverTab] = useState<DiscoverySortTab>(
    initialLocation.discoverTab ?? 'popular'
  );
  const [profileSection, setProfileSection] = useState<ProfileSectionId>(
    initialLocation.profileSection ?? 'overview'
  );
  const [settingsTab, setSettingsTab] = useState<SettingsSectionTabId>(
    initialLocation.settingsSection ?? 'reading'
  );
  const [settingsSectionFocus, setSettingsSectionFocus] = useState<SettingsSectionId | null>(null);
  const requestedReaderTargetRef = useRef<{ bookId?: string; chapterId?: string } | null>(
    initialLocation.route === 'reader' && (initialLocation.bookId || initialLocation.chapterId)
      ? { bookId: initialLocation.bookId, chapterId: initialLocation.chapterId }
      : null
  );
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [booksLoading, setBooksLoading] = useState(true);
  const [booksError, setBooksError] = useState<string | null>(null);

  const [glossary, setGlossary] = useState<GlossaryEntry[]>([]);
  const [glossaryLoading, setGlossaryLoading] = useState(true);
  const [glossaryError, setGlossaryError] = useState<string | null>(null);

  const [settings, setSettings] = useState<UserSettings>(() => {
    const snap = readSyncSnapshot(null);
    return snap.settings ? { ...DEFAULT_SETTINGS, ...snap.settings } : DEFAULT_SETTINGS;
  });
  const [milestones, setMilestones] = useState<ReadingMilestonesSummary | null>(null);
  const [milestonesLoading, setMilestonesLoading] = useState(true);
  const [wallet, setWallet] = useState<CoinWallet | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => {
    const snap = readSyncSnapshot(null);
    return snap.bookmarks;
  });
  const [bookmarksLoading, setBookmarksLoading] = useState(true);
  const [bookmarkJumpTarget, setBookmarkJumpTarget] = useState<Bookmark | null>(null);
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [resumeParagraphIndex, setResumeParagraphIndex] = useState<number>(0);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importModalMode, setImportModalMode] = useState<SourceModalMode>('import');
  const [selectedDetailBook, setSelectedDetailBook] = useState<BookSummary | null>(null);
  const [discoverFilterPreset, setDiscoverFilterPreset] = useState<{
    tagId?: string;
    category?: BookCategory;
  } | null>(null);
  const [latestSubmittedRequests, setLatestSubmittedRequests] = useState<NovelRequest[] | null>(
    null
  );
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [copyrightModalOpen, setCopyrightModalOpen] = useState(false);
  const [tasteModalOpen, setTasteModalOpen] = useState(false);
  const [adultGateModalOpen, setAdultGateModalOpen] = useState(false);
  const [communityTags, setCommunityTags] = useState<CommunityTag[]>([]);
  const [workTagAssignments, setWorkTagAssignments] = useState<WorkTagAssignment[]>([]);
  const [tasteProfile, setTasteProfile] = useState<TasteSurveyProfile | null>(null);
  const [communityUnreadCount, setCommunityUnreadCount] = useState(0);
  const [platformBanner, setPlatformBanner] = useState<{
    maintenanceMode: boolean;
    maintenanceMessage: string;
    announcements: PlatformAnnouncement[];
    dismissed: boolean;
  } | null>(null);

  const guestMergedForUidRef = useRef<string | null>(null);
  const cloudSelectedInitialPositionUidRef = useRef<string | null>(null);
  const reconcilingRef = useRef(false);

  // Merge local snapshot + cloud reading states cleanly per book
  const effectiveBooks = useMemo(() => {
    const localSnap = readSyncSnapshot(activeUid);
    return books.map((book) => {
      const localState = localSnap.readingStates[book.id];
      const cloudProgress = isVerifiedCloudUser ? cloudState.readingStates[book.id] : undefined;
      const firstPass = mergeReadingProgress(localState ?? book.progress, cloudProgress);
      if (!firstPass.merged) return book;
      if (
        firstPass.merged.chapterId === book.progress.chapterId &&
        firstPass.merged.paragraphIndex === book.progress.paragraphIndex &&
        firstPass.merged.lastReadAt === book.progress.lastReadAt
      ) {
        return book;
      }
      return { ...book, progress: firstPass.merged };
    });
  }, [books, activeUid, isVerifiedCloudUser, cloudState.readingStates]);

  const effectiveSettings = useMemo<UserSettings>(() => {
    if (!isVerifiedCloudUser || !cloudState.cloudLoaded.preferences) {
      return settings;
    }
    const localSnap = readSyncSnapshot(activeUid);
    return mergeUserSettings({
      baseDefaults: DEFAULT_SETTINGS,
      localSettings: localSnap.settings ?? settings,
      localUpdatedAt: localSnap.settingsUpdatedAt,
      localFieldUpdatedAt: localSnap.settingsFieldUpdatedAt,
      dirtyFields: localSnap.dirty.settingsFields,
      cloudSettings: cloudState.settings,
      cloudUpdatedAt: cloudState.cloudTimestamps.preferencesUpdatedAt,
    }).merged;
  }, [
    settings,
    activeUid,
    isVerifiedCloudUser,
    cloudState.cloudLoaded.preferences,
    cloudState.settings,
    cloudState.cloudTimestamps.preferencesUpdatedAt,
  ]);

  const effectiveBookmarks = useMemo(() => {
    const localSnap = readSyncSnapshot(activeUid);
    if (!isVerifiedCloudUser || !cloudState.cloudLoaded.bookmarks || cloudState.bookmarks === null) {
      // Even in guest/offline mode, filter out local tombstones cleanly
      return bookmarks.filter((bm) => !localSnap.deletedBookmarkIds[bm.id]);
    }
    return mergeBookmarks({
      localBookmarks: localSnap.bookmarks.length > 0 ? localSnap.bookmarks : bookmarks,
      cloudBookmarks: cloudState.bookmarks,
      deletedBookmarkIds: localSnap.deletedBookmarkIds,
      dirtyBookmarkIds: localSnap.dirty.bookmarkIds,
    }).merged;
  }, [
    bookmarks,
    activeUid,
    isVerifiedCloudUser,
    cloudState.cloudLoaded.bookmarks,
    cloudState.bookmarks,
  ]);

  const effectiveMilestones = useMemo(() => {
    const localSnap = readSyncSnapshot(activeUid);
    const localStats = localSnap.stats ?? milestones?.stats ?? null;
    if (isVerifiedCloudUser && cloudState.cloudLoaded.preferences) {
      const mergedStats = mergeReadingStats(localStats, cloudState.stats).merged;
      return computeReadingMilestones(mergedStats, effectiveBooks);
    }
    if (localStats && effectiveBooks.length > 0) {
      return computeReadingMilestones(localStats, effectiveBooks);
    }
    return milestones;
  }, [
    milestones,
    activeUid,
    isVerifiedCloudUser,
    cloudState.cloudLoaded.preferences,
    cloudState.stats,
    effectiveBooks,
  ]);

  // Sync theme class on <html>
  // Sync theme class and app-wide accessibility tokens on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', effectiveSettings.theme === 'dark');
    root.classList.toggle('sepia', effectiveSettings.theme === 'sepia');

    const attrs = getHtmlAccessibilityAttributes(
      effectiveSettings.accessibility ?? DEFAULT_ACCESSIBILITY_SETTINGS
    );
    root.setAttribute('data-a11y-contrast', attrs['data-a11y-contrast']);
    root.setAttribute('data-a11y-cvd', attrs['data-a11y-cvd']);
    root.setAttribute('data-a11y-reduced-motion', attrs['data-a11y-reduced-motion']);
    root.setAttribute('data-a11y-reduced-transparency', attrs['data-a11y-reduced-transparency']);
    root.setAttribute('data-a11y-simplified', attrs['data-a11y-simplified']);
    root.setAttribute('data-a11y-touch-targets', attrs['data-a11y-touch-targets']);
    root.style.setProperty('--a11y-ui-scale', attrs['--a11y-ui-scale']);
  }, [effectiveSettings.theme, effectiveSettings.accessibility]);

  // Reset scroll position when navigating between non-reader destinations
  useEffect(() => {
    if (route !== 'reader') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [route]);

  const pushUrlForRoute = useCallback(
    (
      nextRoute: AppRoute,
      options?: {
        libraryTab?: LibraryTabId;
        discoverTab?: DiscoverySortTab;
        profileSection?: ProfileSectionId;
        settingsSection?: SettingsSectionTabId;
        bookId?: string | null;
        chapterId?: string | null;
      }
    ) => {
      if (typeof window === 'undefined') return;
      const targetPath = buildAppPath({
        route: nextRoute,
        libraryTab: options?.libraryTab,
        discoverTab: options?.discoverTab,
        profileSection: options?.profileSection,
        settingsSection: options?.settingsSection,
        bookId: options?.bookId,
        chapterId: options?.chapterId,
      });
      const currentPath = `${window.location.pathname}${window.location.search}`;
      if (currentPath !== targetPath) {
        window.history.pushState(
          {
            route: nextRoute,
            libraryTab: options?.libraryTab,
            discoverTab: options?.discoverTab,
            profileSection: options?.profileSection,
            settingsSection: options?.settingsSection,
            bookId: options?.bookId,
            chapterId: options?.chapterId,
          },
          '',
          targetPath
        );
      }
    },
    []
  );

  // Support browser Back / Forward across real URL destinations
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const parsed = parseCurrentLocation();
      setRoute(parsed.route as AppRoute);
      if (parsed.route === 'library') {
        setLibraryTab((parsed.libraryTab as LibraryTabId | undefined) ?? 'all');
      }
      if (parsed.route === 'discover') {
        setDiscoverTab(parsed.discoverTab ?? 'popular');
      }
      if (parsed.route === 'settings') {
        setSettingsTab(parsed.settingsSection ?? 'reading');
      } else if (parsed.route === 'profile') {
        setProfileSection(parsed.profileSection ?? 'overview');
        setSettingsSectionFocus(null);
      } else {
        setSettingsSectionFocus(null);
      }
      if (parsed.route === 'reader' && parsed.bookId) {
        const targetBook = booksRef.current.find((b) => b.id === parsed.bookId);
        if (targetBook) {
          const validChapter =
            parsed.chapterId && targetBook.chaptersMeta.some((c) => c.id === parsed.chapterId)
              ? parsed.chapterId
              : targetBook.progress.chapterId;
          setActiveBookId(targetBook.id);
          setActiveChapterId(validChapter);
          setResumeParagraphIndex(
            validChapter === targetBook.progress.chapterId ? targetBook.progress.paragraphIndex : 0
          );
        } else {
          requestedReaderTargetRef.current = {
            bookId: parsed.bookId,
            chapterId: parsed.chapterId,
          };
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToRoute = useCallback(
    (nextRoute: AppRoute) => {
      if (nextRoute === 'bookmarks') {
        setLibraryTab('passages');
        setSettingsSectionFocus(null);
        setRoute('library');
        pushUrlForRoute('library', { libraryTab: 'passages' });
        return;
      }
      if (nextRoute === 'history') {
        setLibraryTab('history');
        setSettingsSectionFocus(null);
        setRoute('library');
        pushUrlForRoute('library', { libraryTab: 'history' });
        return;
      }
      if (nextRoute === 'settings') {
        setSettingsSectionFocus(null);
        setRoute('settings');
        pushUrlForRoute('settings', { settingsSection: settingsTab });
        return;
      }
      if (nextRoute === 'profile') {
        setSettingsSectionFocus(null);
        setRoute('profile');
        pushUrlForRoute('profile', { profileSection });
        return;
      }
      setSettingsSectionFocus(null);
      setRoute(nextRoute);
      if (nextRoute === 'library') {
        pushUrlForRoute('library', { libraryTab });
      } else if (nextRoute === 'discover') {
        pushUrlForRoute('discover', { discoverTab });
      } else if (nextRoute === 'reader') {
        pushUrlForRoute('reader', { bookId: activeBookId, chapterId: activeChapterId });
      } else {
        pushUrlForRoute(nextRoute);
      }
    },
    [libraryTab, discoverTab, profileSection, settingsTab, activeBookId, activeChapterId, pushUrlForRoute]
  );

  const navigateToLibraryTab = useCallback(
    (tab: LibraryTabId) => {
      setLibraryTab(tab);
      setSettingsSectionFocus(null);
      setRoute('library');
      pushUrlForRoute('library', { libraryTab: tab });
    },
    [pushUrlForRoute]
  );

  const navigateToSettingsSection = useCallback(
    (section: SettingsSectionId) => {
      const mapped = mapToSettingsSection(section);
      setSettingsSectionFocus(section);
      setSettingsTab(mapped);
      setRoute('settings');
      pushUrlForRoute('settings', { settingsSection: mapped });
    },
    [pushUrlForRoute]
  );

  const loadBooks = useCallback(async () => {
    setBooksLoading(true);
    setBooksError(null);
    try {
      const { books: loaded } = await api.getBooks();
      const localSnap = readSyncSnapshot(activeUid);
      const legacy = readLegacyLastPosition();

      const reconciledBooks = loaded.map((book) => {
        const localProgress = localSnap.readingStates[book.id];
        const merged = mergeReadingProgress(localProgress, book.progress).merged;
        return merged ? { ...book, progress: merged } : book;
      });
      setBooks(reconciledBooks);

      const urlTarget = requestedReaderTargetRef.current;
      if (urlTarget?.bookId) {
        const deepMatch = reconciledBooks.find((b) => b.id === urlTarget.bookId);
        requestedReaderTargetRef.current = null;
        if (deepMatch) {
          const validChapter =
            urlTarget.chapterId && deepMatch.chaptersMeta.some((c) => c.id === urlTarget.chapterId)
              ? urlTarget.chapterId
              : deepMatch.progress.chapterId;
          setActiveBookId(deepMatch.id);
          setActiveChapterId(validChapter);
          setResumeParagraphIndex(
            validChapter === deepMatch.progress.chapterId ? deepMatch.progress.paragraphIndex : 0
          );
          return;
        }
      }

      setActiveBookId((prevBookId) => {
        if (prevBookId && reconciledBooks.some((b) => b.id === prevBookId)) {
          return prevBookId;
        }
        const preferredPos = localSnap.lastPosition ?? legacy;
        const storedMatch = preferredPos
          ? reconciledBooks.find((b) => b.id === preferredPos.bookId)
          : undefined;
        if (storedMatch) {
          const validChapter = storedMatch.chaptersMeta.some(
            (c) => c.id === preferredPos?.chapterId
          )
            ? preferredPos!.chapterId
            : storedMatch.progress.chapterId;
          const storedTime = parseIsoMs(preferredPos?.lastReadAt);
          const progressTime = parseIsoMs(storedMatch.progress.lastReadAt);
          const useProgress = progressTime > storedTime;
          setActiveChapterId(useProgress ? storedMatch.progress.chapterId : validChapter);
          setResumeParagraphIndex(
            useProgress
              ? storedMatch.progress.paragraphIndex
              : preferredPos?.paragraphIndex ?? storedMatch.progress.paragraphIndex ?? 0
          );
          return storedMatch.id;
        }
        const first = reconciledBooks[0];
        if (first) {
          setActiveChapterId(first.progress.chapterId);
          setResumeParagraphIndex(first.progress.paragraphIndex ?? 0);
          return first.id;
        }
        setActiveChapterId(null);
        setResumeParagraphIndex(0);
        return null;
      });
    } catch (err) {
      setBooksError(err instanceof Error ? err.message : 'Failed to load library.');
    } finally {
      setBooksLoading(false);
    }
  }, [activeUid]);

  const loadGlossary = useCallback(async () => {
    setGlossaryLoading(true);
    setGlossaryError(null);
    try {
      const { entries } = await api.getGlossary();
      setGlossary(entries);
    } catch (err) {
      setGlossaryError(err instanceof Error ? err.message : 'Failed to load glossary.');
    } finally {
      setGlossaryLoading(false);
    }
  }, [activeUid]);

  const loadSettings = useCallback(async () => {
    try {
      const { settings: loaded } = await api.getSettings();
      const localSnap = readSyncSnapshot(activeUid);
      if (localSnap.settings && localSnap.dirty.settingsFields.length > 0) {
        const merged = mergeUserSettings({
          baseDefaults: DEFAULT_SETTINGS,
          localSettings: localSnap.settings,
          localUpdatedAt: localSnap.settingsUpdatedAt,
          localFieldUpdatedAt: localSnap.settingsFieldUpdatedAt,
          dirtyFields: localSnap.dirty.settingsFields,
          cloudSettings: loaded,
          cloudUpdatedAt: null,
        }).merged;
        setSettings(merged);
      } else {
        setSettings(loaded);
        updateSyncSnapshot(activeUid, (prev) => ({
          ...prev,
          settings: loaded,
        }));
      }
    } catch {
      // Keep local/default settings if backend is temporarily unreachable
    }
  }, [activeUid]);

  const loadMilestones = useCallback(async () => {
    setMilestonesLoading(true);
    try {
      const { milestones: loaded } = await api.getMilestones();
      const localSnap = readSyncSnapshot(activeUid);
      const mergedStats = mergeReadingStats(localSnap.stats, loaded.stats).merged;
      updateSyncSnapshot(activeUid, (prev) => ({
        ...prev,
        stats: mergedStats,
      }));
      setMilestones({
        ...loaded,
        stats: mergedStats,
      });
    } catch {
      // Keep previous milestones if request fails
    } finally {
      setMilestonesLoading(false);
    }
  }, [activeUid]);

  const loadBookmarks = useCallback(async () => {
    setBookmarksLoading(true);
    try {
      const { bookmarks: loaded } = await api.getBookmarks();
      const localSnap = readSyncSnapshot(activeUid);
      const { merged } = mergeBookmarks({
        localBookmarks: localSnap.bookmarks,
        cloudBookmarks: loaded,
        deletedBookmarkIds: localSnap.deletedBookmarkIds,
        dirtyBookmarkIds: localSnap.dirty.bookmarkIds,
      });
      setBookmarks(merged);
      updateSyncSnapshot(activeUid, (prev) => ({
        ...prev,
        bookmarks: merged,
      }));
    } catch {
      // Keep localStorage bookmarks if backend fails
    } finally {
      setBookmarksLoading(false);
    }
  }, [activeUid]);

  const loadWallet = useCallback(async () => {
    try {
      const res = await api.getWalletAndGoals();
      setWallet(res.wallet);
    } catch {
      // Keep existing wallet state on transient error
    }
  }, []);

  const loadCommunityTags = useCallback(async () => {
    try {
      const res = await api.getCommunityTags();
      setCommunityTags(res.tags);
      setWorkTagAssignments(res.assignments);
    } catch {
      // Keep existing tags on transient fetch failure
    }
  }, []);

  const loadTasteAndCommunityAlerts = useCallback(async () => {
    try {
      const [tasteRes, commRes] = await Promise.all([
        api.getTasteProfile(),
        api.getCommunityOverview(),
      ]);
      setTasteProfile(tasteRes.profile);
      setCommunityUnreadCount(commRes.notifications.filter((n) => !n.read).length);
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    void loadSettings();
    void loadBooks();
    void loadGlossary();
    void loadMilestones();
    void loadBookmarks();
    void loadWallet();
    void loadCommunityTags();
    void loadTasteAndCommunityAlerts();
    void api
      .getPublicPlatformStatus()
      .then((res) =>
        setPlatformBanner({
          maintenanceMode: res.maintenanceMode,
          maintenanceMessage: res.maintenanceMessage,
          announcements: res.announcements,
          dismissed: false,
        })
      )
      .catch(() => {});
  }, [
    loadSettings,
    loadBooks,
    loadGlossary,
    loadMilestones,
    loadBookmarks,
    loadWallet,
    loadCommunityTags,
    loadTasteAndCommunityAlerts,
  ]);

  // Refresh wallet & role entitlements cleanly on auth state transitions
  useEffect(() => {
    void loadWallet();
  }, [user?.uid, isVerifiedCloudUser, loadWallet]);

  // Mutable refs keep rapid setting clicks and reconciliation immune to stale closures
  const effectiveSettingsRef = useRef(effectiveSettings);
  effectiveSettingsRef.current = effectiveSettings;
  const effectiveMilestonesRef = useRef(effectiveMilestones);
  effectiveMilestonesRef.current = effectiveMilestones;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const booksRef = useRef(books);
  booksRef.current = books;
  const routeRef = useRef(route);
  routeRef.current = route;
  const settingsUpdateSeqRef = useRef(0);
  const latestCloudPrefsMsRef = useRef(0);
  const cloudPrefsMs = parseIsoMs(cloudState.cloudTimestamps.preferencesUpdatedAt);
  if (cloudPrefsMs > latestCloudPrefsMsRef.current) {
    latestCloudPrefsMsRef.current = cloudPrefsMs;
  }

  // Reset per-user migration guards on sign-out or account switch
  useEffect(() => {
    if (!user) {
      guestMergedForUidRef.current = null;
      cloudSelectedInitialPositionUidRef.current = null;
      return;
    }
    if (guestMergedForUidRef.current && guestMergedForUidRef.current !== user.uid) {
      guestMergedForUidRef.current = null;
      cloudSelectedInitialPositionUidRef.current = null;
    }
  }, [user]);

  // Absorb guest-created dirty overrides into the newly signed-in user's scoped localSyncStore once
  useEffect(() => {
    if (!isVerifiedCloudUser || !user) return;
    if (guestMergedForUidRef.current === user.uid) return;
    guestMergedForUidRef.current = user.uid;

    const guestOverrides = consumeGuestDirtyOverrides();
    if (!guestOverrides) return;

    updateSyncSnapshot(user.uid, (prev) => {
      const nextReadingStates: Record<string, ReadingProgress> = { ...prev.readingStates };
      const nextDirtyReadingBooks = new Set(prev.dirty.readingBookIds);
      for (const [bookId, prog] of Object.entries(guestOverrides.readingStates)) {
        const res = mergeReadingProgress(prog, nextReadingStates[bookId]);
        if (res.merged) {
          nextReadingStates[bookId] = res.merged;
          nextDirtyReadingBooks.add(bookId);
        }
      }

      const nextDeleted = { ...prev.deletedBookmarkIds, ...guestOverrides.deletedBookmarkIds };
      const nextBookmarksMap = new Map(prev.bookmarks.map((b) => [b.id, b]));
      for (const bm of guestOverrides.bookmarks) {
        if (!nextDeleted[bm.id]) {
          nextBookmarksMap.set(bm.id, bm);
        }
      }

      const nextSettings = guestOverrides.settings
        ? mergeUserSettings({
            baseDefaults: DEFAULT_SETTINGS,
            localSettings: guestOverrides.settings,
            localUpdatedAt: guestOverrides.settingsUpdatedAt,
            localFieldUpdatedAt: guestOverrides.settingsFieldUpdatedAt,
            dirtyFields: guestOverrides.dirtySettingsFields,
            cloudSettings: prev.settings,
            cloudUpdatedAt: prev.settingsUpdatedAt,
          }).merged
        : prev.settings;

      const nextStats = guestOverrides.hasGuestDirtyStats && guestOverrides.stats
        ? mergeReadingStats(guestOverrides.stats, prev.stats).merged
        : prev.stats;

      return {
        ...prev,
        readingStates: nextReadingStates,
        bookmarks: Array.from(nextBookmarksMap.values()),
        deletedBookmarkIds: nextDeleted,
        settings: nextSettings,
        settingsUpdatedAt: guestOverrides.settingsUpdatedAt ?? prev.settingsUpdatedAt,
        settingsFieldUpdatedAt: {
          ...prev.settingsFieldUpdatedAt,
          ...guestOverrides.settingsFieldUpdatedAt,
        },
        stats: nextStats,
        dirty: {
          bookmarkIds: Array.from(
            new Set([...prev.dirty.bookmarkIds, ...guestOverrides.dirtyBookmarkIds])
          ),
          deletedBookmarkIds: Array.from(
            new Set([
              ...prev.dirty.deletedBookmarkIds,
              ...Object.keys(guestOverrides.deletedBookmarkIds),
            ])
          ),
          readingBookIds: Array.from(nextDirtyReadingBooks),
          settingsFields: Array.from(
            new Set([...prev.dirty.settingsFields, ...guestOverrides.dirtySettingsFields])
          ),
          stats: prev.dirty.stats || guestOverrides.hasGuestDirtyStats,
        },
      };
    });
  }, [isVerifiedCloudUser, user]);

  // Full deterministic two-way reconciliation whenever cloud snapshots are ready & online
  useEffect(() => {
    if (!isVerifiedCloudUser || !user || !isOnline || !allCloudStreamsLoaded) return;
    if (cloudState.bookmarks === null) return;
    if (reconcilingRef.current) return;

    reconcilingRef.current = true;
    const uid = user.uid;

    const runReconciliation = async () => {
      try {
        const startSeq = settingsUpdateSeqRef.current;
        const snap = readSyncSnapshot(uid);
        const currentBooks = booksRef.current;

        // 1. Reconcile Bookmarks (creations, updates, semantic duplicates, tombstones)
        const bmResult = mergeBookmarks({
          localBookmarks: snap.bookmarks,
          cloudBookmarks: cloudState.bookmarks ?? [],
          deletedBookmarkIds: snap.deletedBookmarkIds,
          dirtyBookmarkIds: snap.dirty.bookmarkIds,
        });

        const syncedCreatedIds = new Set<string>();
        const syncedUpdatedIds = new Set<string>();
        const syncedDeletedIds = new Set<string>(bmResult.resolvedDeletedIds);

        await Promise.all([
          ...bmResult.toCreateInCloud.map(async (bm) => {
            if (await saveBookmarkToCloud(bm)) syncedCreatedIds.add(bm.id);
          }),
          ...bmResult.toUpdateInCloud.map(async (bm) => {
            if (
              await updateBookmarkInCloud(bm.id, {
                title: bm.title,
                note: bm.note,
                paragraphOffsetRatio: bm.paragraphOffsetRatio,
                scrollY: bm.scrollY,
                scrollRatio: bm.scrollRatio,
              })
            ) {
              syncedUpdatedIds.add(bm.id);
            }
          }),
          ...bmResult.toDeleteInCloud.map(async (id) => {
            if (await deleteBookmarkFromCloud(id)) syncedDeletedIds.add(id);
          }),
        ]);

        // 2. Reconcile Per-Book Reading Progress
        const allBookIds = new Set([
          ...currentBooks.map((b) => b.id),
          ...Object.keys(snap.readingStates),
          ...Object.keys(cloudState.readingStates),
        ]);
        const nextReadingStates: Record<string, ReadingProgress> = {};
        const pushedBookIds = new Set<string>();
        let mostRecentCloudWinner: { bookId: string; progress: ReadingProgress } | null = null;

        await Promise.all(
          Array.from(allBookIds).map(async (bookId) => {
            const book = currentBooks.find((b) => b.id === bookId);
            const localProg =
              snap.readingStates[bookId] ??
              (snap.dirty.readingBookIds.includes(bookId) ? book?.progress : undefined);
            const cloudProg = cloudState.readingStates[bookId];
            const res = mergeReadingProgress(localProg, cloudProg);

            if (res.merged) {
              nextReadingStates[bookId] = res.merged;
              if (res.shouldPushToCloud) {
                if (await saveReadingStateToCloud(bookId, res.merged)) {
                  pushedBookIds.add(bookId);
                }
              } else if (res.winner === 'cloud' && res.shouldUpdateLocal && book) {
                void api
                  .updateProgress(bookId, res.merged.chapterId, res.merged.paragraphIndex)
                  .then(({ book: updated }) => {
                    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
                  })
                  .catch(() => {});
              }

              if (
                res.winner === 'cloud' &&
                (!mostRecentCloudWinner ||
                  parseIsoMs(res.merged.lastReadAt) >
                    parseIsoMs(mostRecentCloudWinner.progress.lastReadAt))
              ) {
                mostRecentCloudWinner = { bookId, progress: res.merged };
              }
            }
          })
        );

        // On initial sign-in on another device, restore active book/chapter if cloud is newer
        if (
          mostRecentCloudWinner &&
          cloudSelectedInitialPositionUidRef.current !== uid &&
          routeRef.current !== 'reader'
        ) {
          cloudSelectedInitialPositionUidRef.current = uid;
          const winner = mostRecentCloudWinner as { bookId: string; progress: ReadingProgress };
          const localPosMs = parseIsoMs(snap.lastPosition?.lastReadAt);
          if (parseIsoMs(winner.progress.lastReadAt) > localPosMs) {
            setActiveBookId(winner.bookId);
            setActiveChapterId(winner.progress.chapterId);
            setResumeParagraphIndex(winner.progress.paragraphIndex);
          }
        } else {
          cloudSelectedInitialPositionUidRef.current = uid;
        }

        // 3. Reconcile User Settings + Milestone Stats (skip applying stale cloud if local edited mid-flight)
        const latestSnap = readSyncSnapshot(uid);
        const baseLocalSettings = latestSnap.settings ?? settingsRef.current;
        const settingsRes = mergeUserSettings({
          baseDefaults: DEFAULT_SETTINGS,
          localSettings: baseLocalSettings,
          localUpdatedAt: latestSnap.settingsUpdatedAt,
          localFieldUpdatedAt: latestSnap.settingsFieldUpdatedAt,
          dirtyFields: latestSnap.dirty.settingsFields,
          cloudSettings: cloudState.settings,
          cloudUpdatedAt: cloudState.cloudTimestamps.preferencesUpdatedAt,
        });

        const baseLocalStats = latestSnap.stats ?? effectiveMilestonesRef.current?.stats ?? null;
        const statsRes = mergeReadingStats(baseLocalStats, cloudState.stats);

        let prefsPushed = false;
        if (
          settingsRes.shouldPushToCloud ||
          statsRes.shouldPushToCloud ||
          cloudState.settings === null
        ) {
          prefsPushed = await savePreferencesToCloud(settingsRes.merged, statsRes.merged);
        }

        if (settingsRes.shouldUpdateLocal && settingsUpdateSeqRef.current === startSeq) {
          effectiveSettingsRef.current = settingsRes.merged;
          setSettings(settingsRes.merged);
          void api.updateSettings(settingsRes.merged).catch(() => {});
        }

        // Persist reconciled snapshot back into user-scoped localStorage
        const nextDeletedMap = { ...snap.deletedBookmarkIds };
        for (const id of syncedDeletedIds) {
          delete nextDeletedMap[id];
        }

        const allowClearPrefsDirty = prefsPushed && settingsUpdateSeqRef.current === startSeq;
        updateSyncSnapshot(uid, (prev) => ({
          ...prev,
          bookmarks: bmResult.merged,
          deletedBookmarkIds: nextDeletedMap,
          readingStates: nextReadingStates,
          lastPosition: mostRecentCloudWinner
            ? {
                bookId: (mostRecentCloudWinner as { bookId: string; progress: ReadingProgress })
                  .bookId,
                chapterId: (mostRecentCloudWinner as { bookId: string; progress: ReadingProgress })
                  .progress.chapterId,
                paragraphIndex: (
                  mostRecentCloudWinner as { bookId: string; progress: ReadingProgress }
                ).progress.paragraphIndex,
                lastReadAt: (
                  mostRecentCloudWinner as { bookId: string; progress: ReadingProgress }
                ).progress.lastReadAt,
              }
            : prev.lastPosition,
          settings: settingsUpdateSeqRef.current === startSeq ? settingsRes.merged : prev.settings,
          stats: statsRes.merged,
          dirty: {
            bookmarkIds: prev.dirty.bookmarkIds.filter(
              (id) => !syncedCreatedIds.has(id) && !syncedUpdatedIds.has(id)
            ),
            deletedBookmarkIds: prev.dirty.deletedBookmarkIds.filter(
              (id) => !syncedDeletedIds.has(id)
            ),
            readingBookIds: prev.dirty.readingBookIds.filter((id) => !pushedBookIds.has(id)),
            settingsFields: allowClearPrefsDirty ? [] : prev.dirty.settingsFields,
            stats: allowClearPrefsDirty ? false : prev.dirty.stats,
          },
        }));

        setBookmarks(bmResult.merged);
      } finally {
        reconcilingRef.current = false;
      }
    };

    void runReconciliation();
  }, [
    isVerifiedCloudUser,
    user,
    isOnline,
    allCloudStreamsLoaded,
    cloudState.bookmarks,
    cloudState.readingStates,
    cloudState.settings,
    cloudState.stats,
    cloudState.cloudTimestamps.preferencesUpdatedAt,
    saveBookmarkToCloud,
    updateBookmarkInCloud,
    deleteBookmarkFromCloud,
    saveReadingStateToCloud,
    savePreferencesToCloud,
  ]);

  // Keep Firestore user profile metadata aligned with current milestone status
  useEffect(() => {
    if (!isVerifiedCloudUser || !isOnline || !profileDocReady || !allCloudStreamsLoaded || !effectiveMilestones) return;
    void syncUserProfileMetadata({
      profileStatusTitle: effectiveMilestones.profileStatus.title,
      profileStatusLevel: effectiveMilestones.profileStatus.level,
      chaptersCompleted: effectiveMilestones.chaptersCompleted,
      currentStreak: effectiveMilestones.stats.currentStreak,
    });
  }, [
    isVerifiedCloudUser,
    isOnline,
    profileDocReady,
    allCloudStreamsLoaded,
    effectiveMilestones?.profileStatus.title,
    effectiveMilestones?.profileStatus.level,
    effectiveMilestones?.chaptersCompleted,
    effectiveMilestones?.stats.currentStreak,
    syncUserProfileMetadata,
  ]);

  const handleUpdateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      const seq = ++settingsUpdateSeqRef.current;
      const changedKeys = Object.keys(patch) as Array<keyof UserSettings>;
      const prev = effectiveSettingsRef.current;
      const nextLocal: UserSettings = {
        ...prev,
        ...patch,
        ...(patch.accessibility
          ? {
              accessibility: mergeAccessibilitySettings({
                ...(prev.accessibility ?? DEFAULT_ACCESSIBILITY_SETTINGS),
                ...patch.accessibility,
              }),
            }
          : {}),
        ...(patch.adultContentGate
          ? {
              adultContentGate: {
                ...(prev.adultContentGate ?? DEFAULT_ADULT_CONTENT_GATE),
                ...patch.adultContentGate,
              },
            }
          : {}),
      };
      effectiveSettingsRef.current = nextLocal;
      setSettings(nextLocal);
      const minTsMs = latestCloudPrefsMsRef.current > 0 ? latestCloudPrefsMsRef.current + 1000 : undefined;
      recordLocalSettingsChange(activeUid, nextLocal, changedKeys, true, minTsMs);

      try {
        const { settings: saved } = await api.updateSettings(patch);
        // Ignore stale HTTP / cloud responses if a newer user click occurred while in-flight
        if (settingsUpdateSeqRef.current !== seq) {
          return;
        }
        const currentLatest = effectiveSettingsRef.current;
        const merged: UserSettings = {
          ...saved,
          ...currentLatest,
          ...patch,
          ...(patch.accessibility
            ? {
                accessibility: mergeAccessibilitySettings({
                  ...(saved.accessibility ?? DEFAULT_ACCESSIBILITY_SETTINGS),
                  ...(currentLatest.accessibility ?? {}),
                  ...patch.accessibility,
                }),
              }
            : {}),
          ...(patch.adultContentGate
            ? {
                adultContentGate: {
                  ...(saved.adultContentGate ?? DEFAULT_ADULT_CONTENT_GATE),
                  ...(currentLatest.adultContentGate ?? {}),
                  ...patch.adultContentGate,
                },
              }
            : {}),
        };
        effectiveSettingsRef.current = merged;
        setSettings(merged);
        recordLocalSettingsChange(activeUid, merged, changedKeys, true, minTsMs);

        if (
          settingsUpdateSeqRef.current === seq &&
          isVerifiedCloudUser &&
          isOnline &&
          effectiveMilestonesRef.current
        ) {
          await savePreferencesToCloud(merged, effectiveMilestonesRef.current.stats);
        }
      } catch {
        // Local snapshot retains dirty settingsFields to retry on reconnect
      }
    },
    [activeUid, isVerifiedCloudUser, isOnline, savePreferencesToCloud]
  );

  const handleSelectChapter = (bookId: string, chapterId: string) => {
    setActiveBookId(bookId);
    setActiveChapterId(chapterId);
    setResumeParagraphIndex(0);
    setRoute('reader');
    pushUrlForRoute('reader', { bookId, chapterId });

    const book = effectiveBooks.find((b) => b.id === bookId);
    const chapterMeta = book?.chaptersMeta.find((c) => c.id === chapterId);
    const optimisticProgress: ReadingProgress = {
      chapterId,
      chapterNumber: chapterMeta?.chapterNumber ?? book?.progress.chapterNumber ?? 1,
      paragraphIndex: 0,
      percentComplete: book?.progress.percentComplete ?? 0,
      lastReadAt: new Date().toISOString(),
    };
    recordLocalReadingProgress(activeUid, bookId, optimisticProgress, true);

    void api
      .updateProgress(bookId, chapterId, 0)
      .then(async ({ book: updated }) => {
        setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        recordLocalReadingProgress(activeUid, updated.id, updated.progress, true);
        if (isVerifiedCloudUser && isOnline) {
          const ok = await saveReadingStateToCloud(updated.id, updated.progress);
          if (ok) {
            updateSyncSnapshot(activeUid, (prev) => ({
              ...prev,
              dirty: {
                ...prev.dirty,
                readingBookIds: prev.dirty.readingBookIds.filter((id) => id !== updated.id),
              },
            }));
          }
        }
        void loadMilestones();
      })
      .catch(() => {});
  };

  const handleResumeBook = useCallback(
    (book: BookSummary) => {
      const localSnap = readSyncSnapshot(activeUid);
      const localState = localSnap.readingStates[book.id];
      const merged = mergeReadingProgress(localState, book.progress).merged ?? book.progress;
      const chapterId = book.chaptersMeta.some((c) => c.id === merged.chapterId)
        ? merged.chapterId
        : book.progress.chapterId;

      setActiveBookId(book.id);
      setActiveChapterId(chapterId);
      setResumeParagraphIndex(merged.paragraphIndex);
      setRoute('reader');
      pushUrlForRoute('reader', { bookId: book.id, chapterId });
    },
    [activeUid, pushUrlForRoute]
  );

  const handleImportedBook = (book: BookSummary) => {
    setBooks((prev) => [book, ...prev.filter((b) => b.id !== book.id)]);
    setActiveBookId(book.id);
    setActiveChapterId(book.progress.chapterId);
    setResumeParagraphIndex(0);
    setRoute('reader');
    pushUrlForRoute('reader', { bookId: book.id, chapterId: book.progress.chapterId });
  };

  const handleOpenBookById = useCallback(
    (bookId: string, chapterNumber?: number | null) => {
      const target = effectiveBooks.find((b) => b.id === bookId);
      if (target) {
        if (typeof chapterNumber === 'number' && chapterNumber > 0) {
          const ch = target.chaptersMeta.find((c) => c.chapterNumber === chapterNumber);
          if (ch) {
            setActiveBookId(target.id);
            setActiveChapterId(ch.id);
            setResumeParagraphIndex(0);
            setRoute('reader');
            pushUrlForRoute('reader', { bookId: target.id, chapterId: ch.id });
            return;
          }
        }
        handleResumeBook(target);
      } else {
        void loadBooks().then(() => navigateToRoute('library'));
      }
    },
    [effectiveBooks, handleResumeBook, loadBooks, navigateToRoute, pushUrlForRoute]
  );

  const handleDeleteBook = async (bookId: string) => {
    await api.deleteBook(bookId);
    const remaining = books.filter((b) => b.id !== bookId);
    setBooks(remaining);
    if (activeBookId === bookId) {
      const fallback = remaining[0];
      setActiveBookId(fallback ? fallback.id : null);
      setActiveChapterId(fallback ? fallback.progress.chapterId : null);
      setResumeParagraphIndex(fallback ? fallback.progress.paragraphIndex : 0);
    }
  };

  const handleProgressUpdated = useCallback(
    (updatedBook: BookSummary) => {
      setBooks((prev) => prev.map((b) => (b.id === updatedBook.id ? updatedBook : b)));
      setResumeParagraphIndex(updatedBook.progress.paragraphIndex);
      recordLocalReadingProgress(activeUid, updatedBook.id, updatedBook.progress, true);

      if (isVerifiedCloudUser && isOnline) {
        void saveReadingStateToCloud(updatedBook.id, updatedBook.progress).then((ok) => {
          if (ok) {
            updateSyncSnapshot(activeUid, (prev) => ({
              ...prev,
              dirty: {
                ...prev.dirty,
                readingBookIds: prev.dirty.readingBookIds.filter((id) => id !== updatedBook.id),
              },
            }));
          }
        });
      }
      void loadMilestones();
    },
    [activeUid, loadMilestones, isVerifiedCloudUser, isOnline, saveReadingStateToCloud]
  );

  const handleCompleteChapter = useCallback(
    async (bookId: string, chapterId: string) => {
      const res = await api.completeChapter(bookId, chapterId);
      const localSnap = readSyncSnapshot(activeUid);
      const mergedStats = mergeReadingStats(localSnap.stats, res.milestones.stats).merged;
      const mergedMilestones = computeReadingMilestones(mergedStats, effectiveBooks);

      setMilestones(mergedMilestones);
      setBooks((prev) => prev.map((b) => (b.id === res.book.id ? res.book : b)));
      recordLocalReadingProgress(activeUid, res.book.id, res.book.progress, true);
      recordLocalStatsChange(activeUid, mergedStats, true);

      if (isVerifiedCloudUser && isOnline) {
        const [stateOk, prefsOk] = await Promise.all([
          saveReadingStateToCloud(res.book.id, res.book.progress),
          savePreferencesToCloud(effectiveSettings, mergedStats),
        ]);
        updateSyncSnapshot(activeUid, (prev) => ({
          ...prev,
          dirty: {
            ...prev.dirty,
            readingBookIds: stateOk
              ? prev.dirty.readingBookIds.filter((id) => id !== res.book.id)
              : prev.dirty.readingBookIds,
            stats: prefsOk ? false : prev.dirty.stats,
          },
        }));
      }
      return {
        newlyUnlockedBadges: res.newlyUnlockedBadges,
        milestones: mergedMilestones,
      };
    },
    [
      activeUid,
      effectiveBooks,
      isVerifiedCloudUser,
      isOnline,
      effectiveSettings,
      saveReadingStateToCloud,
      savePreferencesToCloud,
    ]
  );

  const handleCreateBookmark = useCallback(
    async (payload: {
      bookId: string;
      chapterId: string;
      paragraphIndex: number;
      paragraphOffsetRatio: number;
      scrollY: number;
      scrollRatio: number;
      title?: string;
    }) => {
      const { bookmark } = await api.addBookmark(payload);
      const withTimestamp: Bookmark = {
        ...bookmark,
        updatedAt: bookmark.updatedAt || bookmark.createdAt,
      };
      setBookmarks((prev) => [withTimestamp, ...prev.filter((b) => b.id !== withTimestamp.id)]);
      recordLocalBookmarkSave(activeUid, withTimestamp, true);

      if (isVerifiedCloudUser && isOnline) {
        const ok = await saveBookmarkToCloud(withTimestamp);
        if (ok) {
          updateSyncSnapshot(activeUid, (prev) => ({
            ...prev,
            dirty: {
              ...prev.dirty,
              bookmarkIds: prev.dirty.bookmarkIds.filter((id) => id !== withTimestamp.id),
            },
          }));
        }
      }
      return withTimestamp;
    },
    [activeUid, isVerifiedCloudUser, isOnline, saveBookmarkToCloud]
  );

  const handleRenameBookmark = useCallback(
    async (bookmarkId: string, title: string) => {
      const existing = effectiveBookmarks.find((b) => b.id === bookmarkId);
      const nowIso = new Date().toISOString();
      const optimistic: Bookmark = {
        ...(existing as Bookmark),
        id: bookmarkId,
        title: title.trim(),
        updatedAt: nowIso,
      };

      setBookmarks((prev) => prev.map((b) => (b.id === bookmarkId ? optimistic : b)));
      recordLocalBookmarkSave(activeUid, optimistic, true);

      const { bookmark: serverBm } = await api.updateBookmark(bookmarkId, { title }).catch(() => ({
        bookmark: optimistic,
      }));
      const mergedUpdated: Bookmark = { ...serverBm, updatedAt: nowIso };
      setBookmarks((prev) => prev.map((b) => (b.id === bookmarkId ? mergedUpdated : b)));
      recordLocalBookmarkSave(activeUid, mergedUpdated, true);

      if (isVerifiedCloudUser && isOnline) {
        const ok = await updateBookmarkInCloud(bookmarkId, { title: mergedUpdated.title });
        if (ok) {
          updateSyncSnapshot(activeUid, (prev) => ({
            ...prev,
            dirty: {
              ...prev.dirty,
              bookmarkIds: prev.dirty.bookmarkIds.filter((id) => id !== bookmarkId),
            },
          }));
        }
      }
    },
    [activeUid, effectiveBookmarks, isVerifiedCloudUser, isOnline, updateBookmarkInCloud]
  );

  const handleDeleteBookmark = useCallback(
    async (bookmarkId: string) => {
      setBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
      recordLocalBookmarkDelete(activeUid, bookmarkId, true);

      await api.deleteBookmark(bookmarkId).catch(() => {});

      if (isVerifiedCloudUser && isOnline) {
        const ok = await deleteBookmarkFromCloud(bookmarkId);
        if (ok) {
          updateSyncSnapshot(activeUid, (prev) => {
            const nextDeleted = { ...prev.deletedBookmarkIds };
            delete nextDeleted[bookmarkId];
            return {
              ...prev,
              deletedBookmarkIds: nextDeleted,
              dirty: {
                ...prev.dirty,
                deletedBookmarkIds: prev.dirty.deletedBookmarkIds.filter(
                  (id) => id !== bookmarkId
                ),
              },
            };
          });
        }
      }
    },
    [activeUid, isVerifiedCloudUser, isOnline, deleteBookmarkFromCloud]
  );

  const handleJumpToBookmark = useCallback(
    (bookmark: Bookmark) => {
      setBookmarkJumpTarget(bookmark);
      setActiveBookId(bookmark.bookId);
      setActiveChapterId(bookmark.chapterId);
      setRoute('reader');
      pushUrlForRoute('reader', { bookId: bookmark.bookId, chapterId: bookmark.chapterId });
    },
    [pushUrlForRoute]
  );

  const handleWalletUpdated = useCallback((nextWallet: CoinWallet) => {
    setWallet(nextWallet);
  }, []);

  const openSourceModal = useCallback((mode: SourceModalMode = 'request') => {
    setImportModalMode(mode);
    setImportModalOpen(true);
  }, []);

  const handleOpenDiscoverWithFilter = useCallback(
    (filter: { tagId?: string; category?: BookCategory }) => {
      setDiscoverFilterPreset(filter);
      navigateToRoute('discover');
    },
    [navigateToRoute]
  );

  return (
    <div
      className={`min-h-screen bg-[#FAF8F5] text-[#1C1917] sepia:bg-[#F4ECD8] sepia:text-[#3B2F23] dark:bg-[#0B0D11] dark:text-[#F1F3F5] ${
        route !== 'reader' && !(route === 'community' && keyboardLayout.isKeyboardOpen)
          ? 'pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0'
          : 'pb-0'
      }`}
    >
      <a
        href="#main-content"
        data-testid="skip-to-main-link"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-[#1E3A8A] dark:focus:bg-[#2563EB] focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-xl"
      >
        Skip to main content
      </a>
      {route !== 'reader' && (
        <TopBar
          activeRoute={route}
          activeSettingsSection={settingsSectionFocus}
          theme={effectiveSettings.theme}
          milestones={effectiveMilestones}
          wallet={wallet}
          onNavigate={navigateToRoute}
          onNavigateSettingsSection={navigateToSettingsSection}
          onOpenSearch={() => setSearchModalOpen(true)}
          onChangeTheme={(theme) => void handleUpdateSettings({ theme })}
          onOpenImport={() => openSourceModal('request')}
          onOpenSubmitRequest={() => openSourceModal('request')}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenCopyright={() => setCopyrightModalOpen(true)}
        />
      )}

      {route !== 'reader' &&
        platformBanner &&
        !platformBanner.dismissed &&
        (platformBanner.maintenanceMode || platformBanner.announcements.length > 0) && (
          <div
            role="region"
            aria-label="Platform announcement"
            data-testid="platform-status-banner"
            className="border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#1E3A8A]/8 sepia:bg-[#78350F]/10 dark:bg-[#2563EB]/15 px-4 py-2 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
          >
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <p className="min-w-0 truncate">
                {platformBanner.maintenanceMode ? (
                  <span>
                    <strong>Scheduled Maintenance:</strong> {platformBanner.maintenanceMessage}
                  </span>
                ) : (
                  <span>
                    <strong>{platformBanner.announcements[0].title}:</strong>{' '}
                    {platformBanner.announcements[0].message}
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={() =>
                  setPlatformBanner((prev) => (prev ? { ...prev, dismissed: true } : prev))
                }
                className="shrink-0 text-[11px] font-medium underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

      <div id="main-content" tabIndex={-1} className="outline-none">
      {route === 'home' && (
        <HomeView
          books={effectiveBooks}
          bookmarks={effectiveBookmarks}
          loading={booksLoading}
          error={booksError}
          milestones={effectiveMilestones}
          milestonesLoading={milestonesLoading}
          communityTags={communityTags}
          workTagAssignments={workTagAssignments}
          tasteProfile={tasteProfile}
          settings={effectiveSettings}
          onOpenBook={handleResumeBook}
          onOpenDetail={setSelectedDetailBook}
          onJumpToBookmark={handleJumpToBookmark}
          onOpenDiscover={() => navigateToRoute('discover')}
          onOpenLibrary={() => navigateToLibraryTab('all')}
          onOpenBookmarks={() => navigateToLibraryTab('passages')}
          onOpenHistory={() => navigateToLibraryTab('history')}
          onOpenRequests={() => navigateToRoute('requests')}
          onOpenCommunity={() => navigateToRoute('community')}
          onOpenImport={() => openSourceModal('request')}
          onRetryLoad={() => {
            void loadBooks();
            void loadMilestones();
            void loadBookmarks();
            void loadCommunityTags();
          }}
        />
      )}

      {route === 'discover' && (
        <DiscoverView
          books={effectiveBooks}
          loading={booksLoading}
          initialTab={discoverTab}
          initialTagId={discoverFilterPreset?.tagId ?? null}
          initialCategory={discoverFilterPreset?.category ?? null}
          onConsumeInitialFilter={() => setDiscoverFilterPreset(null)}
          onTabChange={(nextTab) => {
            setDiscoverTab(nextTab);
            pushUrlForRoute('discover', { discoverTab: nextTab });
          }}
          communityTags={communityTags}
          workTagAssignments={workTagAssignments}
          tasteProfile={tasteProfile}
          settings={effectiveSettings}
          onUpdateSettings={handleUpdateSettings}
          onOpenTasteSurvey={() => setTasteModalOpen(true)}
          onOpenAdultGate={() => setAdultGateModalOpen(true)}
          onTagsChanged={loadCommunityTags}
          onOpenBook={handleResumeBook}
          onOpenDetail={setSelectedDetailBook}
          onOpenImport={() => openSourceModal('request')}
        />
      )}

      {route === 'reader' && (
        <ReaderView
          books={effectiveBooks}
          booksLoading={booksLoading}
          activeBookId={activeBookId}
          activeChapterId={activeChapterId}
          resumeParagraphIndex={resumeParagraphIndex}
          bookmarkJumpTarget={bookmarkJumpTarget}
          onClearBookmarkJumpTarget={() => setBookmarkJumpTarget(null)}
          onCreateBookmark={handleCreateBookmark}
          onRenameBookmark={handleRenameBookmark}
          settings={effectiveSettings}
          glossaryEntries={glossary}
          completedChapterKeys={effectiveMilestones?.stats.completedChapterKeys ?? []}
          milestones={effectiveMilestones}
          wallet={wallet}
          censorProfanity={effectiveSettings.censorProfanity !== false}
          onSelectChapter={handleSelectChapter}
          onUpdateSettings={handleUpdateSettings}
          onProgressUpdated={handleProgressUpdated}
          onCompleteChapter={handleCompleteChapter}
          onNavigate={navigateToRoute}
          onOpenImport={() => openSourceModal('request')}
          onOpenLibrary={() => navigateToLibraryTab('all')}
          onOpenSearch={() => setSearchModalOpen(true)}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenDetail={setSelectedDetailBook}
          onGlossaryChanged={loadGlossary}
        />
      )}

      {route === 'library' && (
        <LibraryView
          books={effectiveBooks}
          bookmarks={effectiveBookmarks}
          loading={booksLoading || bookmarksLoading}
          error={booksError}
          activeBookId={activeBookId}
          initialTab={libraryTab}
          communityTags={communityTags}
          workTagAssignments={workTagAssignments}
          onTabChange={(nextTab) => {
            setLibraryTab(nextTab);
            pushUrlForRoute('library', { libraryTab: nextTab });
          }}
          onResumeBook={handleResumeBook}
          onOpenDetail={setSelectedDetailBook}
          onSelectDiscoverFilter={handleOpenDiscoverWithFilter}
          onJumpToBookmark={handleJumpToBookmark}
          onRenameBookmark={handleRenameBookmark}
          onDeleteBookmark={handleDeleteBookmark}
          onOpenImport={() => openSourceModal('request')}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenDiscover={() => navigateToRoute('discover')}
          onDeleteBook={handleDeleteBook}
          onRetryLoad={() => {
            void loadBooks();
            void loadBookmarks();
          }}
        />
      )}

      {route === 'glossary' && (
        <GlossaryView
          books={effectiveBooks}
          entries={glossary}
          loading={glossaryLoading}
          error={glossaryError}
          showGlossaryHints={effectiveSettings.showGlossaryHints}
          onToggleGlossaryHints={(next) =>
            void handleUpdateSettings({ showGlossaryHints: next })
          }
          onRefresh={loadGlossary}
        />
      )}

      {route === 'requests' && (
        <RequestQueueView
          onOpenBookById={handleOpenBookById}
          onWalletUpdated={handleWalletUpdated}
          onOpenSubmitModal={() => openSourceModal('request')}
          externalRequests={latestSubmittedRequests}
        />
      )}

      {route === 'community' && (
        <CommunityView
          books={effectiveBooks}
          wallet={wallet}
          accessibility={effectiveSettings.accessibility}
          censorProfanity={effectiveSettings.censorProfanity !== false}
          onToggleCensorProfanity={(next) => void handleUpdateSettings({ censorProfanity: next })}
          keyboardLayout={keyboardLayout}
          onWalletUpdated={handleWalletUpdated}
          onUnreadCountChange={setCommunityUnreadCount}
          onOpenBook={(bookId, chapterNum) => handleOpenBookById(bookId, chapterNum)}
          onOpenAuth={() => setAuthModalOpen(true)}
        />
      )}

      {route === 'admin' && (
        <AdminStudioView
          onOpenAuth={() => setAuthModalOpen(true)}
          onNavigate={navigateToRoute}
          onBookPublished={handleImportedBook}
        />
      )}

      {route === 'settings' && (
        <SettingsView
          settings={effectiveSettings}
          activeTab={settingsTab}
          onSelectTab={(nextTab) => {
            setSettingsTab(nextTab);
            pushUrlForRoute('settings', { settingsSection: nextTab });
          }}
          focusSection={settingsSectionFocus}
          communityTags={communityTags}
          tasteProfile={tasteProfile}
          onUpdateSettings={handleUpdateSettings}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenTasteSurvey={() => setTasteModalOpen(true)}
          onOpenAdultGate={() => setAdultGateModalOpen(true)}
          onTasteUpdated={setTasteProfile}
        />
      )}

      {route === 'profile' && (
        <ProfileView
          settings={effectiveSettings}
          activeSection={profileSection}
          focusSection={settingsSectionFocus}
          onSelectSection={(nextSection) => {
            setProfileSection(nextSection);
            pushUrlForRoute('profile', { profileSection: nextSection });
          }}
          milestones={effectiveMilestones}
          milestonesLoading={milestonesLoading}
          wallet={wallet}
          communityTags={communityTags}
          tasteProfile={tasteProfile}
          onUpdateSettings={handleUpdateSettings}
          onNavigate={navigateToRoute}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenTasteSurvey={() => setTasteModalOpen(true)}
          onOpenAdultGate={() => setAdultGateModalOpen(true)}
          onTasteUpdated={setTasteProfile}
        />
      )}
      </div>

      {route !== 'reader' && !(route === 'community' && keyboardLayout.isKeyboardOpen) && (
        <MobileBottomNav
          activeRoute={route}
          onNavigate={navigateToRoute}
        />
      )}

      <ImportSourceModal
        isOpen={importModalOpen}
        initialMode={importModalMode}
        onClose={() => setImportModalOpen(false)}
        onImported={handleImportedBook}
        onRequestSubmitted={({ requests }) => {
          setLatestSubmittedRequests(requests);
          navigateToRoute('requests');
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <NovelDetailModal
        book={selectedDetailBook}
        allBooks={effectiveBooks}
        communityTags={communityTags}
        workTagAssignments={workTagAssignments}
        onClose={() => setSelectedDetailBook(null)}
        onStartReading={(b) => {
          setSelectedDetailBook(null);
          handleResumeBook(b);
        }}
        onSelectBook={(b) => setSelectedDetailBook(b)}
        onSelectFilter={(filter) => {
          setSelectedDetailBook(null);
          handleOpenDiscoverWithFilter(filter);
        }}
        onTagsChanged={loadCommunityTags}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <TitleSearchModal
        isOpen={searchModalOpen}
        books={effectiveBooks}
        onClose={() => setSearchModalOpen(false)}
        onSelectBook={handleResumeBook}
      />

      {route !== 'reader' && (
        <footer
          className={`mx-auto max-w-6xl px-4 py-6 sm:px-6 border-t border-[#E5DFD3]/70 sepia:border-[#DFD2B7]/70 dark:border-[#2D3139]/70 flex-wrap items-center justify-between gap-3 text-[11px] text-[#78716C] sepia:text-[#786552] dark:text-[#8E8A82] ${
            route === 'community' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <span>Global Library: International Translation Reader (GL:ITR)</span>
          <button
            type="button"
            onClick={() => setCopyrightModalOpen(true)}
            data-testid="footer-copyright-trigger"
            className="hover:underline cursor-pointer"
          >
            Copyright, DMCA Contact &amp; Safety
          </button>
        </footer>
      )}

      <FloatingChatWidget
        route={route}
        unreadCount={communityUnreadCount}
        books={effectiveBooks}
        activeBookId={activeBookId}
        activeChapterId={activeChapterId}
        wallet={wallet}
        censorProfanity={effectiveSettings.censorProfanity !== false}
        readerBottomBarActive={Boolean(effectiveSettings.accessibility?.ttsEnabled)}
        onOpenBook={(bookId, chapterNum) => handleOpenBookById(bookId, chapterNum)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenFullCommunity={() => navigateToRoute('community')}
      />

      <TasteSurveyModal
        isOpen={tasteModalOpen}
        tags={communityTags}
        tasteProfile={tasteProfile}
        onClose={() => setTasteModalOpen(false)}
        onUpdated={setTasteProfile}
      />

      <AdultContentGateModal
        isOpen={adultGateModalOpen}
        gate={effectiveSettings.adultContentGate ?? DEFAULT_ADULT_CONTENT_GATE}
        onClose={() => setAdultGateModalOpen(false)}
        onUpdated={(next) => {
          settingsUpdateSeqRef.current += 1;
          effectiveSettingsRef.current = next;
          setSettings(next);
          recordLocalSettingsChange(activeUid, next, Object.keys(next) as (keyof UserSettings)[], true);
        }}
      />

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      <CopyrightNoticeModal
        isOpen={copyrightModalOpen}
        onClose={() => setCopyrightModalOpen(false)}
      />
    </div>
  );
}
