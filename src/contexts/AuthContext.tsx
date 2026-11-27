import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type AuthProvider,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AccountDeletionResult,
  AccountStatus,
  AdminPermission,
  AdminRoleId,
  AdminSectionId,
  Bookmark,
  PublicIdentityMode,
  PublicIdentityProfile,
  ReadingProgress,
  ReadingStats,
  UserSettings,
} from '../../shared/types';
import { mergeAccessibilitySettings } from '../../shared/accessibility';
import {
  createDefaultPublicIdentity,
  generateAnonymousHandle,
  looksLikeEmailAddress,
  normalizeUsername,
  resolvePublicDisplayName,
  sanitizeEpitaph,
  sanitizePseudonym,
} from '../../shared/userIdentity';
import {
  appleProvider,
  auth,
  db,
  githubProvider,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { api, setApiAuthTokenProvider } from '../services/api';

export type CloudSyncStatus =
  | 'guest'
  | 'offline'
  | 'syncing'
  | 'synced'
  | 'verification-required'
  | 'error';

export interface CloudUserState {
  bookmarks: Bookmark[] | null;
  readingStates: Record<string, ReadingProgress>;
  settings: Partial<UserSettings> | null;
  stats: ReadingStats | null;
  cloudTimestamps: {
    preferencesUpdatedAt: string | null;
  };
  cloudLoaded: {
    bookmarks: boolean;
    readingStates: boolean;
    preferences: boolean;
  };
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  isOnline: boolean;
  backendVerified: boolean;
  profileDocReady: boolean;
  cloudSyncStatus: CloudSyncStatus;
  cloudState: CloudUserState;
  isAdmin: boolean;
  isOwner: boolean;
  adminRole: AdminRoleId;
  adminPermissions: Array<AdminPermission | '*'>;
  accessibleAdminSections: AdminSectionId[];
  accountStatus: AccountStatus;
  adminChecked: boolean;
  publicIdentity: PublicIdentityProfile;
  publicDisplayName: string;
  updatePublicIdentity: (patch: {
    username?: string;
    pseudonym?: string;
    epitaph?: string;
    identityMode?: PublicIdentityMode;
    hideRealName?: boolean;
  }) => Promise<{ ok: boolean; error?: string; identity?: PublicIdentityProfile }>;
  refreshAdminStatus: () => Promise<void>;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signInWithApple: () => Promise<boolean>;
  signInWithGitHub: () => Promise<boolean>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (displayName: string, email: string, password: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncUserProfileMetadata: (params: {
    profileStatusTitle: string;
    profileStatusLevel: number;
    chaptersCompleted: number;
    currentStreak: number;
  }) => Promise<boolean>;
  saveBookmarkToCloud: (bookmark: Bookmark) => Promise<boolean>;
  updateBookmarkInCloud: (
    bookmarkId: string,
    patch: { title?: string; note?: string; paragraphOffsetRatio?: number; scrollY?: number; scrollRatio?: number }
  ) => Promise<boolean>;
  deleteBookmarkFromCloud: (bookmarkId: string) => Promise<boolean>;
  saveReadingStateToCloud: (bookId: string, progress: ReadingProgress) => Promise<boolean>;
  savePreferencesToCloud: (settings: UserSettings, stats: ReadingStats) => Promise<boolean>;
  deleteOwnAccount: () => Promise<{
    ok: boolean;
    error?: string;
    requiresRecentLogin?: boolean;
    result?: AccountDeletionResult;
  }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const EMPTY_CLOUD_STATE: CloudUserState = {
  bookmarks: null,
  readingStates: {},
  settings: null,
  stats: null,
  cloudTimestamps: {
    preferencesUpdatedAt: null,
  },
  cloudLoaded: {
    bookmarks: false,
    readingStates: false,
    preferences: false,
  },
};

const IDENTITY_STORAGE_PREFIX = 'glitr_public_identity_v1:';

function readCachedIdentity(uid: string): PublicIdentityProfile | null {
  try {
    const raw = window.localStorage.getItem(`${IDENTITY_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as PublicIdentityProfile;
  } catch {
    return null;
  }
}

function writeCachedIdentity(uid: string, identity: PublicIdentityProfile): void {
  try {
    window.localStorage.setItem(`${IDENTITY_STORAGE_PREFIX}${uid}`, JSON.stringify(identity));
  } catch {
    // Ignore storage failures
  }
}

function resolveInitialGuestIdentity(): PublicIdentityProfile {
  if (typeof window !== 'undefined') {
    const cached = readCachedIdentity('guest');
    if (cached) return cached;
  }
  return createDefaultPublicIdentity({ uid: 'guest-reader' });
}

function isOfflineOrTransientError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const code = (err as { code?: string })?.code ?? '';
  return code === 'unavailable' || code === 'deadline-exceeded';
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not yet enabled in the Firebase Console (Authentication → Sign-in method).';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in provider.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

function timestampToIso(value: unknown, fallbackIso: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return fallbackIso;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [backendVerified, setBackendVerified] = useState(false);
  const [profileDocReady, setProfileDocReady] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('guest');
  const [cloudState, setCloudState] = useState<CloudUserState>(EMPTY_CLOUD_STATE);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRoleId>('user');
  const [adminPermissions, setAdminPermissions] = useState<Array<AdminPermission | '*'>>([]);
  const [accessibleAdminSections, setAccessibleAdminSections] = useState<AdminSectionId[]>([]);
  const [accountStatus, setAccountStatus] = useState<AccountStatus>('active');
  const [adminChecked, setAdminChecked] = useState(false);
  const [publicIdentity, setPublicIdentity] = useState<PublicIdentityProfile>(resolveInitialGuestIdentity);

  const refreshAdminStatus = useCallback(async () => {
    try {
      const status = await api.getAdminStatus();
      setIsAdmin(Boolean(status.isAdmin));
      setIsOwner(Boolean(status.isOwner));
      setAdminRole(status.role ?? (status.isOwner ? 'owner' : 'user'));
      setAdminPermissions(status.permissions ?? []);
      setAccessibleAdminSections(status.accessibleSections ?? []);
      setAccountStatus(status.accountStatus ?? 'active');
    } catch {
      setIsAdmin(false);
      setIsOwner(false);
      setAdminRole('user');
      setAdminPermissions([]);
      setAccessibleAdminSections([]);
      setAccountStatus('active');
    } finally {
      setAdminChecked(true);
    }
  }, []);

  const updatePublicIdentity = useCallback(
    async (patch: {
      username?: string;
      pseudonym?: string;
      epitaph?: string;
      identityMode?: PublicIdentityMode;
      hideRealName?: boolean;
    }): Promise<{ ok: boolean; error?: string; identity?: PublicIdentityProfile }> => {
      const scopeUid = user?.uid ?? 'guest';
      try {
        const res = await api.updatePublicIdentity(patch);
        setPublicIdentity(res.identity);
        writeCachedIdentity(scopeUid, res.identity);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('glitr:identity-updated', {
              detail: { uid: scopeUid, identity: res.identity },
            })
          );
        }

        // Keep Firestore public profile doc synced with ONLY the resolved safe public display name
        if (user && user.emailVerified) {
          const safePublicLabel = resolvePublicDisplayName(res.identity, user.uid).slice(0, 120);
          void updateDoc(doc(db, 'users', user.uid), {
            displayName: safePublicLabel,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        return { ok: true, identity: res.identity };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to update public identity.';
        // Still allow guest local fallback only if not a validation/conflict error
        if (!user && !msg.includes('Username') && !msg.includes('claimed')) {
          const nextLocal: PublicIdentityProfile = {
            ...publicIdentity,
            ...(patch.username !== undefined && normalizeUsername(patch.username).length >= 3
              ? { username: normalizeUsername(patch.username) }
              : {}),
            ...(patch.pseudonym !== undefined ? { pseudonym: sanitizePseudonym(patch.pseudonym) } : {}),
            ...(patch.epitaph !== undefined ? { epitaph: sanitizeEpitaph(patch.epitaph) } : {}),
            ...(patch.hideRealName !== undefined ? { hideRealName: patch.hideRealName } : {}),
            ...(patch.identityMode !== undefined ? { identityMode: patch.identityMode } : {}),
            updatedAt: new Date().toISOString(),
          };
          setPublicIdentity(nextLocal);
          writeCachedIdentity('guest', nextLocal);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('glitr:identity-updated', {
                detail: { uid: 'guest', identity: nextLocal },
              })
            );
          }
          return { ok: true, identity: nextLocal };
        }
        return { ok: false, error: msg };
      }
    },
    [user, publicIdentity]
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    setApiAuthTokenProvider(async () => {
      if (!auth.currentUser) return null;
      return auth.currentUser.getIdToken();
    });
    return () => setApiAuthTokenProvider(null);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setBackendVerified(false);
        setProfileDocReady(false);
        setIsAdmin(false);
        setIsOwner(false);
        setAdminRole('user');
        setAdminPermissions([]);
        setAccessibleAdminSections([]);
        setAccountStatus('active');
        setAdminChecked(true);
        setCloudSyncStatus('guest');
        setCloudState(EMPTY_CLOUD_STATE);
        const guestCached = readCachedIdentity('guest');
        setPublicIdentity(guestCached ?? createDefaultPublicIdentity({ uid: 'guest-reader' }));
        void api
          .getPublicIdentity()
          .then((res) => {
            setPublicIdentity(res.identity);
            writeCachedIdentity('guest', res.identity);
          })
          .catch(() => {});
        return;
      }

      // Reset cloudLoaded flags immediately when switching users
      setProfileDocReady(false);
      setCloudState(EMPTY_CLOUD_STATE);
      const cachedUserIdentity = readCachedIdentity(nextUser.uid);
      if (cachedUserIdentity) {
        setPublicIdentity(cachedUserIdentity);
      } else {
        setPublicIdentity(
          createDefaultPublicIdentity({
            uid: nextUser.uid,
            accountDisplayName:
              nextUser.displayName && !looksLikeEmailAddress(nextUser.displayName)
                ? nextUser.displayName
                : null,
          })
        );
      }

      // Verify Firebase ID token on Express backend before processing authenticated requests
      let resolvedPublicLabel: string | null = null;
      try {
        const session = await api.verifyAuthSession();
        setBackendVerified(Boolean(session.authenticated));
        if (session.identity) {
          setPublicIdentity(session.identity);
          writeCachedIdentity(nextUser.uid, session.identity);
          resolvedPublicLabel =
            session.publicDisplayName || resolvePublicDisplayName(session.identity, nextUser.uid);
        }
      } catch {
        setBackendVerified(false);
      }
      if (!resolvedPublicLabel) {
        try {
          const idRes = await api.getPublicIdentity();
          setPublicIdentity(idRes.identity);
          writeCachedIdentity(nextUser.uid, idRes.identity);
          resolvedPublicLabel = idRes.publicDisplayName;
        } catch {
          const fallbackIdentity =
            cachedUserIdentity ?? createDefaultPublicIdentity({ uid: nextUser.uid });
          resolvedPublicLabel = resolvePublicDisplayName(fallbackIdentity, nextUser.uid);
        }
      }

      await refreshAdminStatus();

      if (!nextUser.emailVerified) {
        setCloudSyncStatus('verification-required');
        return;
      }

      // Ensure the auth token carries the latest email_verified claim before Firestore writes
      try {
        await nextUser.getIdToken(true);
      } catch {
        // Proceed with cached token if offline
      }

      setCloudSyncStatus(navigator.onLine ? 'syncing' : 'offline');

      // Upsert user profile & isolated PII info in Firestore
      const userPath = `users/${nextUser.uid}`;
      const privatePath = `users/${nextUser.uid}/private/info`;
      let currentOp: OperationType = OperationType.GET;
      let currentPath = userPath;
      try {
        const userRef = doc(db, 'users', nextUser.uid);
        currentOp = OperationType.GET;
        currentPath = userPath;
        const existingUserSnap = await getDoc(userRef);
        const providerId = (nextUser.providerData[0]?.providerId || 'password').slice(0, 64);
        // Never write the user's legal name or email prefix into public Firestore docs by default
        const displayName = (resolvedPublicLabel || generateAnonymousHandle(nextUser.uid)).slice(0, 120);
        const photoURL = (nextUser.photoURL || '').slice(0, 500);

        const PUBLIC_PROFILE_KEYS = new Set([
          'uid',
          'displayName',
          'photoURL',
          'providerId',
          'profileStatusTitle',
          'profileStatusLevel',
          'chaptersCompleted',
          'currentStreak',
          'createdAt',
          'updatedAt',
        ]);

        const existingUserData = existingUserSnap.exists() ? existingUserSnap.data() : null;
        const hasValidPublicSchema = Boolean(
          existingUserData &&
            existingUserData.uid === nextUser.uid &&
            typeof existingUserData.displayName === 'string' &&
            typeof existingUserData.photoURL === 'string' &&
            typeof existingUserData.providerId === 'string' &&
            existingUserData.providerId.length >= 1 &&
            typeof existingUserData.profileStatusTitle === 'string' &&
            existingUserData.profileStatusTitle.length >= 1 &&
            typeof existingUserData.profileStatusLevel === 'number' &&
            Number.isInteger(existingUserData.profileStatusLevel) &&
            existingUserData.profileStatusLevel >= 1 &&
            existingUserData.profileStatusLevel <= 20 &&
            typeof existingUserData.chaptersCompleted === 'number' &&
            Number.isInteger(existingUserData.chaptersCompleted) &&
            existingUserData.chaptersCompleted >= 0 &&
            typeof existingUserData.currentStreak === 'number' &&
            Number.isInteger(existingUserData.currentStreak) &&
            existingUserData.currentStreak >= 0 &&
            existingUserData.createdAt instanceof Timestamp &&
            Object.keys(existingUserData).every((k) => PUBLIC_PROFILE_KEYS.has(k))
        );

        if (!existingUserSnap.exists()) {
          currentOp = OperationType.CREATE;
          currentPath = userPath;
          await setDoc(userRef, {
            uid: nextUser.uid,
            displayName,
            photoURL,
            providerId,
            profileStatusTitle: 'Newcomer',
            profileStatusLevel: 1,
            chaptersCompleted: 0,
            currentStreak: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (!existingUserSnap.metadata.hasPendingWrites && !hasValidPublicSchema) {
          // Safely migrate legacy profile documents that predate strict schema validation
          currentOp = OperationType.DELETE;
          currentPath = userPath;
          await deleteDoc(userRef);
          currentOp = OperationType.CREATE;
          currentPath = userPath;
          await setDoc(userRef, {
            uid: nextUser.uid,
            displayName,
            photoURL,
            providerId,
            profileStatusTitle: 'Newcomer',
            profileStatusLevel: 1,
            chaptersCompleted: 0,
            currentStreak: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (!existingUserSnap.metadata.hasPendingWrites) {
          currentOp = OperationType.UPDATE;
          currentPath = userPath;
          await updateDoc(userRef, {
            displayName,
            photoURL,
            providerId,
            updatedAt: serverTimestamp(),
          });
        }

        const privateRef = doc(db, 'users', nextUser.uid, 'private', 'info');
        currentOp = OperationType.GET;
        currentPath = privatePath;
        const existingPrivSnap = await getDoc(privateRef);
        const PRIVATE_KEYS = new Set(['uid', 'email', 'emailVerified', 'createdAt', 'updatedAt']);
        const existingPrivData = existingPrivSnap.exists() ? existingPrivSnap.data() : null;
        const hasValidPrivSchema = Boolean(
          existingPrivData &&
            existingPrivData.uid === nextUser.uid &&
            typeof existingPrivData.email === 'string' &&
            typeof existingPrivData.emailVerified === 'boolean' &&
            existingPrivData.createdAt instanceof Timestamp &&
            Object.keys(existingPrivData).every((k) => PRIVATE_KEYS.has(k))
        );

        if (!existingPrivSnap.exists()) {
          currentOp = OperationType.CREATE;
          currentPath = privatePath;
          await setDoc(privateRef, {
            uid: nextUser.uid,
            email: (nextUser.email || '').slice(0, 254),
            emailVerified: nextUser.emailVerified,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (!existingPrivSnap.metadata.hasPendingWrites && !hasValidPrivSchema) {
          currentOp = OperationType.DELETE;
          currentPath = privatePath;
          await deleteDoc(privateRef);
          currentOp = OperationType.CREATE;
          currentPath = privatePath;
          await setDoc(privateRef, {
            uid: nextUser.uid,
            email: (nextUser.email || '').slice(0, 254),
            emailVerified: nextUser.emailVerified,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (!existingPrivSnap.metadata.hasPendingWrites) {
          currentOp = OperationType.UPDATE;
          currentPath = privatePath;
          await updateDoc(privateRef, {
            email: (nextUser.email || '').slice(0, 254),
            emailVerified: nextUser.emailVerified,
            updatedAt: serverTimestamp(),
          });
        }
        setProfileDocReady(true);
      } catch (err) {
        if (isOfflineOrTransientError(err)) {
          setCloudSyncStatus('offline');
        } else {
          setCloudSyncStatus('error');
          console.warn(
            `Profile bootstrap sync deferred (${currentOp} ${currentPath}):`,
            err instanceof Error ? err.message : String(err)
          );
        }
      }
    });

    return () => unsubscribe();
  }, [refreshAdminStatus]);

  // Keep sync status aligned with online/offline transitions
  useEffect(() => {
    if (!user) {
      setCloudSyncStatus('guest');
      return;
    }
    if (!user.emailVerified) {
      setCloudSyncStatus('verification-required');
      return;
    }
    if (!isOnline) {
      setCloudSyncStatus('offline');
      return;
    }
    if (
      cloudState.cloudLoaded.bookmarks &&
      cloudState.cloudLoaded.readingStates &&
      cloudState.cloudLoaded.preferences
    ) {
      setCloudSyncStatus('synced');
    } else {
      setCloudSyncStatus('syncing');
    }
  }, [
    user,
    isOnline,
    cloudState.cloudLoaded.bookmarks,
    cloudState.cloudLoaded.readingStates,
    cloudState.cloudLoaded.preferences,
  ]);

  // Attach real-time Firestore listeners once auth is ready & user is verified
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const uid = user.uid;
    const bookmarksPath = `users/${uid}/bookmarks`;
    const readingStatePath = `users/${uid}/readingState`;
    const prefsPath = `users/${uid}/preferences/main`;

    const bookmarksQuery = query(
      collection(db, bookmarksPath),
      where('uid', '==', uid)
    );
    const unsubBookmarks = onSnapshot(
      bookmarksQuery,
      (snapshot) => {
        const items: Bookmark[] = snapshot.docs.map((d) => {
          const data = d.data();
          const createdAt = timestampToIso(data.createdAt, new Date().toISOString());
          const updatedAt = timestampToIso(data.updatedAt, createdAt);
          return {
            id: String(data.id || d.id),
            bookId: String(data.bookId || ''),
            bookTitle: String(data.bookTitle || ''),
            chapterId: String(data.chapterId || ''),
            chapterNumber: Number(data.chapterNumber || 1),
            chapterTitle: String(data.chapterTitle || ''),
            paragraphId: String(data.paragraphId || ''),
            paragraphIndex: Number(data.paragraphIndex || 0),
            paragraphOffsetRatio: Number(data.paragraphOffsetRatio ?? 0),
            scrollY: Number(data.scrollY ?? 0),
            scrollRatio: Number(data.scrollRatio ?? 0),
            title: String(data.title || ''),
            excerpt: String(data.excerpt || ''),
            note: String(data.note || ''),
            createdAt,
            updatedAt,
          };
        });
        items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setCloudState((prev) => ({
          ...prev,
          bookmarks: items,
          cloudLoaded: { ...prev.cloudLoaded, bookmarks: true },
        }));
      },
      (error) => {
        setCloudSyncStatus(isOfflineOrTransientError(error) ? 'offline' : 'error');
        handleFirestoreError(error, OperationType.LIST, bookmarksPath);
      }
    );

    const readingStateQuery = query(
      collection(db, readingStatePath),
      where('uid', '==', uid)
    );
    const unsubReading = onSnapshot(
      readingStateQuery,
      (snapshot) => {
        const states: Record<string, ReadingProgress> = {};
        for (const d of snapshot.docs) {
          const data = d.data();
          states[String(data.bookId || d.id)] = {
            chapterId: String(data.chapterId || ''),
            chapterNumber: Number(data.chapterNumber || 1),
            paragraphIndex: Number(data.paragraphIndex || 0),
            percentComplete: Number(data.percentComplete || 0),
            lastReadAt: String(data.lastReadAt || new Date(0).toISOString()),
          };
        }
        setCloudState((prev) => ({
          ...prev,
          readingStates: states,
          cloudLoaded: { ...prev.cloudLoaded, readingStates: true },
        }));
      },
      (error) => {
        setCloudSyncStatus(isOfflineOrTransientError(error) ? 'offline' : 'error');
        handleFirestoreError(error, OperationType.LIST, readingStatePath);
      }
    );

    const unsubPrefs = onSnapshot(
      doc(db, 'users', uid, 'preferences', 'main'),
      (snap) => {
        if (!snap.exists()) {
          setCloudState((prev) => ({
            ...prev,
            cloudLoaded: { ...prev.cloudLoaded, preferences: true },
          }));
          return;
        }
        const data = snap.data();
        const loadedSettings: Partial<UserSettings> = {
          preferredReadingLanguage: data.preferredReadingLanguage,
          preferredTranslationLanguage: data.preferredTranslationLanguage,
          translationStyle: data.translationStyle,
          theme: data.theme,
          fontSize: data.fontSize,
          lineHeight: data.lineHeight,
          paragraphSpacing: data.paragraphSpacing,
          scrollBehavior: data.scrollBehavior,
          autoResumeScroll: data.autoResumeScroll,
          autoScrollSpeed: data.autoScrollSpeed,
          readingStyle: data.readingStyle ?? 'vertical',
          readingWidth: data.readingWidth,
          fontFamily: data.fontFamily,
          defaultDisplayMode: data.defaultDisplayMode,
          activeProviderId: data.activeProviderId,
          showGlossaryHints: data.showGlossaryHints,
          ...(data.readerLayoutMode
            ? {
                readerLayoutMode:
                  data.readerLayoutMode === 'scroll'
                    ? data.readingStyle === 'infinite-scroll'
                      ? 'infinite-scroll'
                      : 'vertical'
                    : data.readerLayoutMode,
              }
            : {}),
          ...(data.pageTurnDirection ? { pageTurnDirection: data.pageTurnDirection } : {}),
          ...(data.textDirection ? { textDirection: data.textDirection } : {}),
          writingMode: 'horizontal-tb',
          ...(data.accessibility && typeof data.accessibility === 'object'
            ? { accessibility: mergeAccessibilitySettings(data.accessibility) }
            : {}),
          ...(data.adultContentGate && typeof data.adultContentGate === 'object'
            ? { adultContentGate: data.adultContentGate }
            : {}),
          ...(typeof data.disablePersonalization === 'boolean'
            ? { disablePersonalization: data.disablePersonalization }
            : {}),
          ...(Array.isArray(data.hiddenTagIds) ? { hiddenTagIds: data.hiddenTagIds } : {}),
        };
        const loadedStats: ReadingStats = {
          completedChapterKeys: Array.isArray(data.completedChapterKeys)
            ? data.completedChapterKeys
            : [],
          activeDates: Array.isArray(data.activeDates) ? data.activeDates : [],
          currentStreak: Number(data.currentStreak || 0),
          longestStreak: Number(data.longestStreak || 0),
          lastActiveDate:
            typeof data.lastActiveDate === 'string' && data.lastActiveDate.length > 0
              ? data.lastActiveDate
              : null,
          unlockedBadgeDates:
            data.unlockedBadgeDates && typeof data.unlockedBadgeDates === 'object'
              ? data.unlockedBadgeDates
              : {},
        };
        const preferencesUpdatedAt = timestampToIso(data.updatedAt, '');
        setCloudState((prev) => ({
          ...prev,
          settings: loadedSettings,
          stats: loadedStats,
          cloudTimestamps: {
            ...prev.cloudTimestamps,
            preferencesUpdatedAt: preferencesUpdatedAt || null,
          },
          cloudLoaded: { ...prev.cloudLoaded, preferences: true },
        }));
      },
      (error) => {
        setCloudSyncStatus(isOfflineOrTransientError(error) ? 'offline' : 'error');
        handleFirestoreError(error, OperationType.GET, prefsPath);
      }
    );

    return () => {
      unsubBookmarks();
      unsubReading();
      unsubPrefs();
    };
  }, [authReady, user]);

  const runPopupSignIn = useCallback(async (provider: AuthProvider): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, provider);
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signInWithGoogle = useCallback(
    () => runPopupSignIn(googleProvider),
    [runPopupSignIn]
  );

  const signInWithApple = useCallback(
    () => runPopupSignIn(appleProvider),
    [runPopupSignIn]
  );

  const signInWithGitHub = useCallback(
    () => runPopupSignIn(githubProvider),
    [runPopupSignIn]
  );

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err));
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (displayName: string, email: string, password: string): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanAlias = sanitizePseudonym(displayName);
        if (cleanAlias && !looksLikeEmailAddress(cleanAlias)) {
          await updateProfile(cred.user, { displayName: cleanAlias.slice(0, 120) });
        }
        await sendEmailVerification(cred.user);
        if (cleanAlias && !looksLikeEmailAddress(cleanAlias)) {
          try {
            const res = await api.updatePublicIdentity({
              pseudonym: cleanAlias,
              identityMode: 'pseudonym',
              hideRealName: true,
            });
            setPublicIdentity(res.identity);
            writeCachedIdentity(cred.user.uid, res.identity);
          } catch {
            // Identity API retry occurs on auth verification
          }
        }
        return true;
      } catch (err) {
        setAuthError(formatAuthError(err));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const syncUserProfileMetadata = useCallback(
    async (params: {
      profileStatusTitle: string;
      profileStatusLevel: number;
      chaptersCompleted: number;
      currentStreak: number;
    }): Promise<boolean> => {
      const current = auth.currentUser;
      if (!current || !current.emailVerified) return false;
      const path = `users/${current.uid}`;
      const userRef = doc(db, 'users', current.uid);

      const attemptSync = async (): Promise<boolean> => {
        const snap = await getDoc(userRef);
        if (snap.metadata.hasPendingWrites) {
          return false;
        }
        if (!snap.exists()) {
          const providerId = (current.providerData[0]?.providerId || 'password').slice(0, 64);
          const displayName = resolvePublicDisplayName(publicIdentity, current.uid).slice(0, 120);
          const photoURL = (current.photoURL || '').slice(0, 500);
          await setDoc(userRef, {
            uid: current.uid,
            displayName,
            photoURL,
            providerId,
            profileStatusTitle: 'Newcomer',
            profileStatusLevel: 1,
            chaptersCompleted: 0,
            currentStreak: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return true;
        }

        const existingData = snap.data() || {};
        if (!(existingData.createdAt instanceof Timestamp)) {
          return false;
        }
        const existingChapters =
          typeof existingData.chaptersCompleted === 'number'
            ? Math.max(0, Math.round(existingData.chaptersCompleted))
            : 0;
        const existingLevel =
          typeof existingData.profileStatusLevel === 'number'
            ? Math.max(1, Math.min(20, Math.round(existingData.profileStatusLevel)))
            : 1;
        const targetTitle = params.profileStatusTitle.slice(0, 80) || 'Newcomer';
        const targetLevel = Math.min(
          20,
          Math.min(existingLevel + 5, Math.max(1, Math.round(params.profileStatusLevel)))
        );
        const targetChapters = Math.min(
          100000,
          Math.min(existingChapters + 50, Math.max(existingChapters, Math.round(params.chaptersCompleted)))
        );
        const targetStreak = Math.min(100000, Math.max(0, Math.round(params.currentStreak)));

        if (
          existingData.profileStatusTitle === targetTitle &&
          existingData.profileStatusLevel === targetLevel &&
          existingData.chaptersCompleted === targetChapters &&
          existingData.currentStreak === targetStreak
        ) {
          return true;
        }

        await updateDoc(userRef, {
          profileStatusTitle: targetTitle,
          profileStatusLevel: targetLevel,
          chaptersCompleted: targetChapters,
          currentStreak: targetStreak,
          updatedAt: serverTimestamp(),
        });
        return true;
      };

      try {
        return await attemptSync();
      } catch (err) {
        if (isOfflineOrTransientError(err)) return false;
        const code = (err as { code?: string })?.code ?? '';
        if (code === 'permission-denied') {
          try {
            await current.getIdToken(true);
            return await attemptSync();
          } catch (retryErr) {
            console.warn(
              `Skipped user profile metadata sync (${path}):`,
              retryErr instanceof Error ? retryErr.message : String(retryErr)
            );
            return false;
          }
        }
        console.warn(
          `Skipped user profile metadata sync (${path}):`,
          err instanceof Error ? err.message : String(err)
        );
        return false;
      }
    },
    []
  );

  const saveBookmarkToCloud = useCallback(async (bookmark: Bookmark): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) return false;
    const path = `users/${current.uid}/bookmarks/${bookmark.id}`;
    const docRef = doc(db, 'users', current.uid, 'bookmarks', bookmark.id);
    try {
      const existing = await getDoc(docRef);
      if (existing.exists()) {
        await updateDoc(docRef, {
          title: (bookmark.title || '').slice(0, 200),
          note: (bookmark.note || '').slice(0, 1000),
          paragraphOffsetRatio: Math.min(
            1,
            Math.max(0, Number(bookmark.paragraphOffsetRatio ?? 0))
          ),
          scrollY: Math.max(0, Number(bookmark.scrollY ?? 0)),
          scrollRatio: Math.min(1, Math.max(0, Number(bookmark.scrollRatio ?? 0))),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(docRef, {
          id: bookmark.id,
          uid: current.uid,
          bookId: bookmark.bookId,
          bookTitle: (bookmark.bookTitle || '').slice(0, 200),
          chapterId: bookmark.chapterId,
          chapterNumber: Math.max(1, Math.round(bookmark.chapterNumber || 1)),
          chapterTitle: (bookmark.chapterTitle || '').slice(0, 200),
          paragraphId: (bookmark.paragraphId || '').slice(0, 128),
          paragraphIndex: Math.max(0, Math.round(bookmark.paragraphIndex || 0)),
          paragraphOffsetRatio: Math.min(
            1,
            Math.max(0, Number(bookmark.paragraphOffsetRatio ?? 0))
          ),
          scrollY: Math.max(0, Number(bookmark.scrollY ?? 0)),
          scrollRatio: Math.min(1, Math.max(0, Number(bookmark.scrollRatio ?? 0))),
          title: (bookmark.title || '').slice(0, 200),
          excerpt: (bookmark.excerpt || '').slice(0, 500),
          note: (bookmark.note || '').slice(0, 1000),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return true;
    } catch (err) {
      if (isOfflineOrTransientError(err)) return false;
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }, []);

  const updateBookmarkInCloud = useCallback(
    async (
      bookmarkId: string,
      patch: {
        title?: string;
        note?: string;
        paragraphOffsetRatio?: number;
        scrollY?: number;
        scrollRatio?: number;
      }
    ): Promise<boolean> => {
      const current = auth.currentUser;
      if (!current || !current.emailVerified) return false;
      const path = `users/${current.uid}/bookmarks/${bookmarkId}`;
      try {
        await updateDoc(doc(db, 'users', current.uid, 'bookmarks', bookmarkId), {
          ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 200) } : {}),
          ...(patch.note !== undefined ? { note: patch.note.trim().slice(0, 1000) } : {}),
          ...(patch.paragraphOffsetRatio !== undefined
            ? {
                paragraphOffsetRatio: Math.min(
                  1,
                  Math.max(0, Number(patch.paragraphOffsetRatio))
                ),
              }
            : {}),
          ...(patch.scrollY !== undefined
            ? { scrollY: Math.max(0, Number(patch.scrollY)) }
            : {}),
          ...(patch.scrollRatio !== undefined
            ? { scrollRatio: Math.min(1, Math.max(0, Number(patch.scrollRatio))) }
            : {}),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        if (isOfflineOrTransientError(err)) return false;
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    []
  );

  const deleteBookmarkFromCloud = useCallback(async (bookmarkId: string): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current || !current.emailVerified) return false;
    const path = `users/${current.uid}/bookmarks/${bookmarkId}`;
    try {
      await deleteDoc(doc(db, 'users', current.uid, 'bookmarks', bookmarkId));
      return true;
    } catch (err) {
      if (isOfflineOrTransientError(err)) return false;
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  const saveReadingStateToCloud = useCallback(
    async (bookId: string, progress: ReadingProgress): Promise<boolean> => {
      const current = auth.currentUser;
      if (!current || !current.emailVerified) return false;
      const path = `users/${current.uid}/readingState/${bookId}`;
      try {
        await setDoc(doc(db, 'users', current.uid, 'readingState', bookId), {
          uid: current.uid,
          bookId,
          chapterId: progress.chapterId,
          chapterNumber: Math.max(1, Math.round(progress.chapterNumber || 1)),
          paragraphIndex: Math.max(0, Math.round(progress.paragraphIndex || 0)),
          percentComplete: Math.min(100, Math.max(0, Number(progress.percentComplete || 0))),
          lastReadAt: progress.lastReadAt.slice(0, 64),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        if (isOfflineOrTransientError(err)) return false;
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    []
  );

  const savePreferencesToCloud = useCallback(
    async (settings: UserSettings, stats: ReadingStats): Promise<boolean> => {
      const current = auth.currentUser;
      if (!current || !current.emailVerified) return false;
      const path = `users/${current.uid}/preferences/main`;
      try {
        await setDoc(doc(db, 'users', current.uid, 'preferences', 'main'), {
          uid: current.uid,
          preferredReadingLanguage: settings.preferredReadingLanguage,
          preferredTranslationLanguage: settings.preferredTranslationLanguage,
          translationStyle: settings.translationStyle,
          theme: settings.theme,
          fontSize: Math.min(26, Math.max(15, Math.round(settings.fontSize))),
          lineHeight: Math.min(2.6, Math.max(1.2, Number(settings.lineHeight))),
          paragraphSpacing: settings.paragraphSpacing,
          scrollBehavior: settings.scrollBehavior,
          autoResumeScroll: Boolean(settings.autoResumeScroll),
          autoScrollSpeed: settings.autoScrollSpeed,
          readingStyle: settings.readingStyle || 'vertical',
          readingWidth: settings.readingWidth,
          fontFamily: settings.fontFamily,
          defaultDisplayMode: settings.defaultDisplayMode,
          activeProviderId: settings.activeProviderId.slice(0, 64),
          showGlossaryHints: Boolean(settings.showGlossaryHints),
          completedChapterKeys: stats.completedChapterKeys.slice(0, 500),
          activeDates: stats.activeDates.slice(0, 500),
          currentStreak: Math.max(0, Math.round(stats.currentStreak)),
          longestStreak: Math.max(0, Math.round(stats.longestStreak)),
          lastActiveDate: (stats.lastActiveDate || '').slice(0, 32),
          unlockedBadgeDates: stats.unlockedBadgeDates ?? {},
          ...(settings.readerLayoutMode
            ? {
                readerLayoutMode:
                  settings.readerLayoutMode === 'paginated' ? 'paginated' : 'scroll',
              }
            : {}),
          ...(settings.pageTurnDirection ? { pageTurnDirection: settings.pageTurnDirection } : {}),
          ...(settings.textDirection ? { textDirection: settings.textDirection } : {}),
          writingMode: 'horizontal-tb',
          ...(settings.accessibility
            ? { accessibility: mergeAccessibilitySettings(settings.accessibility) }
            : {}),
          ...(settings.adultContentGate ? { adultContentGate: settings.adultContentGate } : {}),
          ...(typeof settings.disablePersonalization === 'boolean'
            ? { disablePersonalization: settings.disablePersonalization }
            : {}),
          ...(Array.isArray(settings.hiddenTagIds)
            ? { hiddenTagIds: settings.hiddenTagIds.slice(0, 200) }
            : {}),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        if (isOfflineOrTransientError(err)) return false;
        console.warn(
          `Preferences cloud sync skipped (${path}):`,
          err instanceof Error ? err.message : String(err)
        );
        return false;
      }
    },
    []
  );

  const deleteOwnAccount = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
    requiresRecentLogin?: boolean;
    result?: AccountDeletionResult;
  }> => {
    const current = auth.currentUser;
    if (!current) {
      return { ok: false, error: 'You must be signed in to delete your account.' };
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      // Check recent auth timestamp upfront to avoid partial erasure when Firebase requires re-auth
      const tokenRes = await current.getIdTokenResult();
      const authTimeMs = Date.parse(tokenRes.authTime || '');
      if (Number.isFinite(authTimeMs) && Date.now() - authTimeMs > 4.5 * 60 * 1000) {
        return {
          ok: false,
          requiresRecentLogin: true,
          error:
            'For security, deleting your Firebase Authentication login requires a recent sign-in (within ~5 minutes). Please sign out, sign back in, and retry deletion.',
        };
      }

      const idToken = await current.getIdToken();
      const uid = current.uid;

      // 1. Delete user-scoped Firestore subcollections & root profile document
      const subCollections = ['bookmarks', 'readingState'];
      for (const sub of subCollections) {
        try {
          const snap = await getDocs(collection(db, 'users', uid, sub));
          if (!snap.empty) {
            const batch = writeBatch(db);
            snap.docs.forEach((d) => batch.delete(d.ref));
            await batch.commit();
          }
        } catch {
          // Best-effort cleanup if offline or subcollection missing
        }
      }
      const singleDocPaths = [
        doc(db, 'users', uid, 'private', 'info'),
        doc(db, 'users', uid, 'preferences', 'main'),
        doc(db, 'users', uid, 'wallet', 'main'),
        doc(db, 'users', uid),
      ];
      for (const ref of singleDocPaths) {
        try {
          await deleteDoc(ref);
        } catch {
          // Ignore missing docs
        }
      }

      // 2. Delete Firebase Auth login credential
      await deleteUser(current);

      // 3. Erase/anonymize backend platform records using captured verified Bearer token
      const resp = await fetch('/api/account/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ confirmed: true }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        result?: AccountDeletionResult;
        error?: string;
      };
      if (!resp.ok) {
        return {
          ok: true,
          error: payload.error || 'Auth account deleted; backend cleanup logged a warning.',
        };
      }

      return { ok: true, result: payload.result };
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/requires-recent-login') {
        return {
          ok: false,
          requiresRecentLogin: true,
          error:
            'For security, please sign out and sign back in right before permanently deleting your account.',
        };
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Account deletion failed.',
      };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const publicDisplayName = resolvePublicDisplayName(publicIdentity, user?.uid ?? 'guest-reader');

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        authError,
        isOnline,
        backendVerified,
        profileDocReady,
        cloudSyncStatus,
        cloudState,
        isAdmin,
        isOwner,
        adminRole,
        adminPermissions,
        accessibleAdminSections,
        accountStatus,
        adminChecked,
        publicIdentity,
        publicDisplayName,
        updatePublicIdentity,
        refreshAdminStatus,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithApple,
        signInWithGitHub,
        signInWithEmail,
        signUpWithEmail,
        resendVerificationEmail,
        signOutUser,
        syncUserProfileMetadata,
        saveBookmarkToCloud,
        updateBookmarkInCloud,
        deleteBookmarkFromCloud,
        saveReadingStateToCloud,
        savePreferencesToCloud,
        deleteOwnAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
