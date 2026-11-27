import type {
  AbuseReport,
  AccountDeletionResult,
  AccountStatus,
  AdminOverviewStats,
  AdminPermission,
  AdminRoleId,
  AdminSectionId,
  ApprovedAdminEntry,
  AuditLogEntry,
  BookCategory,
  BookRegion,
  BookSummary,
  Bookmark,
  CatalogBookStatus,
  Chapter,
  ChatBookSharePayload,
  ChatBotId,
  ChatBotPreference,
  ChatGroup,
  ChatGroupVisibility,
  ChatMemberRole,
  ChatMessage,
  ChatNotificationPrefs,
  ChatPrivacySettings,
  CoinWallet,
  CommunityAlternative,
  CommunityTag,
  ContentModerationPolicy,
  CopyrightComplaint,
  CountryOriginRecord,
  CulturalSubgenreRecord,
  DailyGoalId,
  DailyGoalStatus,
  DataRetentionPolicyInfo,
  DatabaseSchema,
  DesignatedAgentConfig,
  DirectMessageItem,
  DirectMessageThread,
  DmPrivacyWho,
  DuplicateBookCandidate,
  GenreDefinition,
  GiftTransactionRecord,
  GlobalSourceRecord,
  GlossaryCategory,
  GlossaryEntry,
  GuildElection,
  GuildMembershipVisibility,
  GuildProposalKind,
  GuildRecord,
  LanguageCode,
  LibraryShelfId,
  LiveChatChannel,
  LiveChatMessage,
  MembershipPlanRecord,
  MilestoneBadge,
  ModerationIncidentRecord,
  ModeratorActivityRecord,
  ModeratorApplication,
  NovelRequest,
  NovelRequestChapterDraft,
  NovelRequestPriority,
  NovelRequestStatus,
  NovelRequestTranslatedChapter,
  PageCommentKind,
  PageCommentRecord,
  PageCommentTargetType,
  PaidCoinTierDescriptor,
  PaymentProviderConfig,
  PaymentProviderId,
  PlatformAnalyticsSummary,
  PlatformAnnouncement,
  PlatformFeatureFlags,
  PlatformSettingsConfig,
  PlatformUserRecord,
  ProviderDescriptor,
  PublicGlobalSource,
  PublicIdentityMode,
  PublicIdentityProfile,
  ReadingMilestonesSummary,
  RecrawlQuotaStatus,
  RefundRecord,
  RegionGroupingRecord,
  RegionalCategoryDefinition,
  RevenueTransactionRecord,
  RightsHolderRecord,
  RoleDefinition,
  RssCheckLogEntry,
  RssReviewQueueItem,
  SimilarBookRecommendation,
  SourceOriginType,
  SourcePermissionMode,
  SourcePermissionStatus,
  TagFamily,
  TagModerationStatus,
  TagReport,
  TagSentimentVote,
  TasteReaction,
  TasteSurveyProfile,
  TranslatedParagraph,
  TranslationJobRecord,
  TranslationProgressInfo,
  TranslationProviderStatus,
  TranslationStyle,
  TropeTagRecord,
  UniversalGenreRecord,
  UserBookCollection,
  UserBookShelfEntry,
  UserNotificationItem,
  UserSettings,
  VirtualGiftId,
  VirtualGiftItem,
  VoteCoinType,
  WalletLedgerEntry,
  WorkFormat,
  WorkTagAssignment,
} from '../../shared/types';
import type { GuildElectionTally } from '../../shared/guildGovernance';

let authTokenProvider: (() => Promise<string | null>) | null = null;

export function setApiAuthTokenProvider(provider: (() => Promise<string | null>) | null) {
  authTokenProvider = provider;
}

export async function getApiAuthToken(): Promise<string | null> {
  if (!authTokenProvider) return null;
  try {
    return await authTokenProvider();
  } catch {
    return null;
  }
}

const CLIENT_ID_STORAGE_KEY = 'glitr_client_id';
let fallbackClientId = `guest-${Math.random().toString(36).slice(2, 10)}`;

export function getClientSessionId(): string {
  if (typeof window === 'undefined') return 'guest-reader';
  try {
    let existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (!existing || !/^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
      existing = `reader-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, existing);
    }
    return existing;
  } catch {
    return fallbackClientId;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  let authHeader: Record<string, string> = {};
  if (authTokenProvider) {
    try {
      const token = await authTokenProvider();
      if (token) {
        authHeader = { Authorization: `Bearer ${token}` };
      }
    } catch {
      // Proceed without token if token fetch fails
    }
  }

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-GLITR-Client-Id': getClientSessionId(),
      ...authHeader,
      ...(options?.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${response.status})`);
  }
  return data as T;
}

export interface ChapterDetailResponse {
  book: {
    id: string;
    title: string;
    author: string;
    sourceLanguage: LanguageCode;
    sourceType: SourceOriginType;
    sourceUrl?: string;
    authorizationNote: string;
    progress: BookSummary['progress'];
    chaptersMeta: BookSummary['chaptersMeta'];
  };
  chapter: Chapter;
  translations: Record<string, TranslatedParagraph>;
  bookmarks: Bookmark[];
  translationStatus?: TranslationProgressInfo;
  recrawlQuota?: RecrawlQuotaStatus;
}

export const api = {
  verifyAuthSession: () =>
    request<{
      authenticated: boolean;
      user: {
        uid: string;
        email: string | null;
        emailVerified: boolean;
        name: string | null;
        picture: string | null;
        signInProvider: string | null;
      };
      role?: AdminRoleId;
      accountStatus?: AccountStatus;
      identity?: PublicIdentityProfile;
      publicDisplayName?: string;
    }>('/api/auth/session'),

  getPublicIdentity: () =>
    request<{ identity: PublicIdentityProfile; publicDisplayName: string }>('/api/account/identity'),

  updatePublicIdentity: (payload: {
    username?: string;
    pseudonym?: string;
    epitaph?: string;
    identityMode?: PublicIdentityMode;
    hideRealName?: boolean;
  }) =>
    request<{ identity: PublicIdentityProfile; publicDisplayName: string }>(
      '/api/account/identity',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  getBooks: () => request<{ books: BookSummary[] }>('/api/books'),

  fetchWebSource: (url: string) =>
    request<{
      title: string;
      author: string;
      sourceUrl: string;
      detectedLanguage: LanguageCode | null;
      rawText: string;
      paragraphCount: number;
    }>('/api/sources/fetch-url', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  importBook: (payload: {
    title: string;
    author: string;
    sourceLanguage: LanguageCode;
    sourceType: SourceOriginType;
    sourceUrl?: string;
    category?: BookCategory;
    region?: BookRegion;
    authorizationNote: string;
    synopsis: string;
    rawText: string;
  }) =>
    request<{ book: BookSummary }>('/api/books', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteBook: (bookId: string) =>
    request<{ deleted: boolean }>(`/api/books/${encodeURIComponent(bookId)}`, {
      method: 'DELETE',
    }),

  getChapter: (
    bookId: string,
    chapterId: string,
    targetLanguage?: LanguageCode,
    style?: TranslationStyle,
    providerId?: string
  ) => {
    const params = new URLSearchParams();
    if (targetLanguage) params.set('targetLanguage', targetLanguage);
    if (style) params.set('style', style);
    if (providerId) params.set('providerId', providerId);
    const qs = params.toString();
    return request<ChapterDetailResponse>(
      `/api/books/${encodeURIComponent(bookId)}/chapters/${encodeURIComponent(chapterId)}${
        qs ? `?${qs}` : ''
      }`
    );
  },

  getRecrawlStatus: (bookId: string, chapterId: string) =>
    request<{ quota: RecrawlQuotaStatus; sourceUrl: string | null }>(
      `/api/books/${encodeURIComponent(bookId)}/chapters/${encodeURIComponent(chapterId)}/recrawl-status`
    ),

  recrawlChapterPage: (
    bookId: string,
    chapterId: string,
    payload: {
      sourceUrl?: string;
      targetLanguage?: LanguageCode;
      style?: TranslationStyle;
      providerId?: string;
    }
  ) =>
    request<{
      book: BookSummary;
      chapter: Chapter;
      translations: Record<string, TranslatedParagraph>;
      quota: RecrawlQuotaStatus;
      message: string;
    }>(
      `/api/books/${encodeURIComponent(bookId)}/chapters/${encodeURIComponent(chapterId)}/recrawl`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  retranslateBookOrPage: (
    bookId: string,
    payload: {
      scope: 'chapter' | 'book';
      chapterId?: string;
      targetLanguage?: LanguageCode;
      style?: TranslationStyle;
      providerId?: string;
    }
  ) =>
    request<{
      scope: 'chapter' | 'book';
      chaptersTranslated: number;
      targetLanguage: LanguageCode;
      style: TranslationStyle;
      providerId: string;
      providerLabel: string;
      isMock: boolean;
      translations: Record<string, TranslatedParagraph>;
      message: string;
    }>(`/api/books/${encodeURIComponent(bookId)}/retranslate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProgress: (bookId: string, chapterId: string, paragraphIndex: number) =>
    request<{ book: BookSummary }>(`/api/books/${encodeURIComponent(bookId)}/progress`, {
      method: 'PATCH',
      body: JSON.stringify({ chapterId, paragraphIndex }),
    }),

  getMilestones: () =>
    request<{ milestones: ReadingMilestonesSummary }>('/api/milestones'),

  completeChapter: (bookId: string, chapterId: string) =>
    request<{
      milestones: ReadingMilestonesSummary;
      newlyUnlockedBadges: MilestoneBadge[];
      book: BookSummary;
    }>('/api/milestones/complete-chapter', {
      method: 'POST',
      body: JSON.stringify({ bookId, chapterId }),
    }),

  getBookmarks: (bookId?: string) =>
    request<{ bookmarks: Bookmark[] }>(
      bookId ? `/api/bookmarks?bookId=${encodeURIComponent(bookId)}` : '/api/bookmarks'
    ),

  addBookmark: (payload: {
    bookId: string;
    chapterId: string;
    paragraphIndex: number;
    paragraphOffsetRatio?: number;
    scrollY?: number;
    scrollRatio?: number;
    title?: string;
    note?: string;
  }) =>
    request<{ bookmark: Bookmark }>('/api/bookmarks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateBookmark: (bookmarkId: string, patch: { title?: string; note?: string }) =>
    request<{ bookmark: Bookmark }>(`/api/bookmarks/${encodeURIComponent(bookmarkId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteBookmark: (bookmarkId: string) =>
    request<{ deleted: boolean }>(`/api/bookmarks/${encodeURIComponent(bookmarkId)}`, {
      method: 'DELETE',
    }),

  getGlossary: (bookId?: string) =>
    request<{ entries: GlossaryEntry[] }>(
      bookId ? `/api/glossary?bookId=${encodeURIComponent(bookId)}` : '/api/glossary'
    ),

  lookupGlossaryAlternatives: (params: {
    sourceTerm?: string;
    word?: string;
    bookId?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.sourceTerm) qs.set('sourceTerm', params.sourceTerm);
    if (params.word) qs.set('word', params.word);
    if (params.bookId) qs.set('bookId', params.bookId);
    return request<{
      communityAlternatives: CommunityAlternative[];
      personalEntries: GlossaryEntry[];
    }>(`/api/glossary/lookup?${qs.toString()}`);
  },

  selectCommunityAlternative: (payload: {
    alternativeId: string;
    bookId: string | null;
  }) =>
    request<{ alternative: CommunityAlternative; entry: GlossaryEntry }>(
      '/api/glossary/select-alternative',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  publishAlternativeMeaning: (payload: {
    sourceTerm: string;
    translation: string;
    bookId: string | null;
    category: GlossaryCategory;
    notes: string;
    sourceLanguage: LanguageCode;
    targetLanguage: LanguageCode;
    makePublic: boolean;
  }) =>
    request<{ entry: GlossaryEntry; communityAlternative?: CommunityAlternative }>(
      '/api/glossary/publish',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  createGlossaryEntry: (payload: {
    bookId: string | null;
    sourceTerm: string;
    preferredTranslation: string;
    category: GlossaryCategory;
    sourceLanguage?: LanguageCode;
    targetLanguage?: LanguageCode;
    aliases?: string[];
    notes: string;
    caseSensitive: boolean;
    isPublic?: boolean;
  }) =>
    request<{ entry: GlossaryEntry; communityAlternative?: CommunityAlternative }>(
      '/api/glossary',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  updateGlossaryEntry: (
    id: string,
    patch: Partial<{
      bookId: string | null;
      sourceTerm: string;
      preferredTranslation: string;
      category: GlossaryCategory;
      sourceLanguage?: LanguageCode;
      targetLanguage?: LanguageCode;
      aliases?: string[];
      notes: string;
      caseSensitive: boolean;
      isPublic: boolean;
    }>
  ) =>
    request<{ entry: GlossaryEntry }>(`/api/glossary/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  importGlossaryEntries: (payload: { rawJson?: string; entries?: unknown[] }) =>
    request<{
      importedCount: number;
      updatedCount: number;
      skippedCount: number;
      entries: GlossaryEntry[];
    }>('/api/glossary/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteGlossaryEntry: (id: string) =>
    request<{ deleted: boolean }>(`/api/glossary/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getSettings: () => request<{ settings: UserSettings }>('/api/settings'),

  updateSettings: (patch: Partial<UserSettings>) =>
    request<{ settings: UserSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  getProviders: () =>
    request<{
      providers: ProviderDescriptor[];
      summary?: {
        availableCount: number;
        unavailableCount: number;
        configuredCloudCount: number;
        mockAvailable: boolean;
      };
    }>('/api/translation/providers'),

  testProviderConnection: (providerId?: string) =>
    request<{
      ok: boolean;
      status?: TranslationProviderStatus;
      providerId: string;
      providerLabel: string;
      isMock: boolean;
      latencyMs: number;
      message: string;
    }>('/api/translation/test-connection', {
      method: 'POST',
      body: JSON.stringify({ providerId }),
    }),

  getBookTranslationStatus: (bookId: string) =>
    request<{ translationStatus: TranslationProgressInfo }>(
      `/api/books/${encodeURIComponent(bookId)}/translation-status`
    ),

  translateChapterOrParagraphs: (payload: {
    bookId: string;
    chapterId: string;
    paragraphIds?: string[];
    targetLanguage?: LanguageCode;
    style?: TranslationStyle;
    providerId?: string;
  }) =>
    request<{
      providerId: string;
      providerLabel: string;
      isMock: boolean;
      targetLanguage: LanguageCode;
      style: TranslationStyle;
      translations: TranslatedParagraph[];
    }>('/api/translate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- Novel Request Queue & Priority Coin Voting ---
  getNovelRequests: () => request<{ requests: NovelRequest[] }>('/api/requests'),

  submitNovelRequest: (payload: {
    title: string;
    author: string;
    summary: string;
    coverArtUrl?: string;
    sourceLanguage?: LanguageCode;
    category?: BookCategory;
    region?: BookRegion;
    workFormat?: WorkFormat;
    sourceUrl?: string;
    sampleRawText?: string;
    sampleChapterTitle?: string;
  }) =>
    request<{ request: NovelRequest; requests: NovelRequest[] }>('/api/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  respondToNovelRequestInfo: (
    requestId: string,
    payload: {
      responseNote: string;
      sourceUrl?: string;
      sampleRawText?: string;
      sampleChapterTitle?: string;
    }
  ) =>
    request<{ request: NovelRequest; requests: NovelRequest[] }>(
      `/api/requests/${encodeURIComponent(requestId)}/respond-info`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  voteNovelRequest: (requestId: string, coinType: VoteCoinType, amount = 1) =>
    request<{ request: NovelRequest; wallet: CoinWallet; requests: NovelRequest[] }>(
      `/api/requests/${encodeURIComponent(requestId)}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ coinType, amount }),
      }
    ),

  // --- Coin Wallet, Daily Goals & Paid Tier Options ---
  getWalletAndGoals: () =>
    request<{
      wallet: CoinWallet;
      goals: DailyGoalStatus[];
      tiers: PaidCoinTierDescriptor[];
    }>('/api/wallet'),

  claimDailyGoal: (goalId: DailyGoalId) =>
    request<{ wallet: CoinWallet; goals: DailyGoalStatus[]; awardedSilver: number }>(
      '/api/wallet/claim-goal',
      {
        method: 'POST',
        body: JSON.stringify({ goalId }),
      }
    ),

  convertSilverToGold: (goldCount = 1) =>
    request<{
      wallet: CoinWallet;
      convertedSilver: number;
      gainedGold: number;
    }>('/api/wallet/convert-silver', {
      method: 'POST',
      body: JSON.stringify({ goldCount }),
    }),

  getPaidTiers: () => request<{ tiers: PaidCoinTierDescriptor[] }>('/api/wallet/tiers'),

  getWalletLedger: () => request<{ ledger: WalletLedgerEntry[] }>('/api/wallet/ledger'),

  getDataRetentionPolicy: () =>
    request<{ policy: DataRetentionPolicyInfo }>('/api/account/retention-policy'),

  deleteOwnAccount: (payload: { confirmed: boolean }) =>
    request<{ result: AccountDeletionResult }>('/api/account/delete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- Administrator & Moderation Console ---
  getAdminStatus: () =>
    request<{
      authenticated: boolean;
      emailVerified: boolean;
      isAdmin: boolean;
      isOwner: boolean;
      email: string | null;
      role?: AdminRoleId;
      permissions?: Array<AdminPermission | '*'>;
      accessibleSections?: AdminSectionId[];
      accountStatus?: AccountStatus;
      suspensionUntil?: string | null;
      statusReason?: string;
    }>('/api/admin/status'),

  getAdminOverview: () =>
    request<{
      overview: AdminOverviewStats;
      recentActivity: ModeratorActivityRecord[];
    }>('/api/admin/overview'),

  getAdminUsers: (filters?: {
    q?: string;
    role?: AdminRoleId | 'all';
    status?: AccountStatus | 'all';
    staffOnly?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (filters?.q) qs.set('q', filters.q);
    if (filters?.role && filters.role !== 'all') qs.set('role', filters.role);
    if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
    if (filters?.staffOnly) qs.set('staffOnly', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ users: PlatformUserRecord[] }>(`/api/admin/users${suffix}`);
  },

  inviteAdminUser: (payload: { email: string; displayName?: string; role: AdminRoleId }) =>
    request<{ user: PlatformUserRecord; users: PlatformUserRecord[] }>('/api/admin/users/invite', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  moderateUserStatus: (
    uid: string,
    payload: {
      status: AccountStatus;
      reason: string;
      suspensionHours?: number;
      confirmed?: boolean;
    }
  ) =>
    request<{ user: PlatformUserRecord; users: PlatformUserRecord[] }>(
      `/api/admin/users/${encodeURIComponent(uid)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  permanentlyDeleteUser: (uid: string, payload: { confirmed: boolean; reason?: string }) =>
    request<{ deletedUid: string; users: PlatformUserRecord[] }>(
      `/api/admin/users/${encodeURIComponent(uid)}`,
      {
        method: 'DELETE',
        body: JSON.stringify(payload),
      }
    ),

  assignUserRoleAndPermissions: (
    uid: string,
    payload: {
      role?: AdminRoleId;
      customPermissions?: AdminPermission[];
      revokedPermissions?: AdminPermission[];
    }
  ) =>
    request<{ user: PlatformUserRecord; users: PlatformUserRecord[] }>(
      `/api/admin/users/${encodeURIComponent(uid)}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  getAdminRoles: () => request<{ roles: RoleDefinition[] }>('/api/admin/roles'),

  updateRoleTemplate: (roleId: AdminRoleId, defaultPermissions: AdminPermission[]) =>
    request<{ roles: RoleDefinition[] }>(`/api/admin/roles/${encodeURIComponent(roleId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ defaultPermissions }),
    }),

  submitModeratorApplication: (payload: {
    requestedRole: 'moderator' | 'publisher' | 'translator';
    statement: string;
    languages: LanguageCode[];
    experience: string;
  }) =>
    request<{ application: ModeratorApplication }>('/api/moderators/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getModeratorApplications: (status: ModeratorApplication['status'] | 'all' = 'all') =>
    request<{ applications: ModeratorApplication[] }>(
      `/api/admin/moderators/applications?status=${encodeURIComponent(status)}`
    ),

  reviewModeratorApplication: (
    applicationId: string,
    payload: { decision: 'approved' | 'rejected' | 'revoked'; reviewNotes?: string }
  ) =>
    request<{
      application: ModeratorApplication;
      applications: ModeratorApplication[];
      users: PlatformUserRecord[];
    }>(`/api/admin/moderators/applications/${encodeURIComponent(applicationId)}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getModeratorActivity: (limit = 100) =>
    request<{ activity: ModeratorActivityRecord[] }>(
      `/api/admin/moderators/activity?limit=${limit}`
    ),

  getAuditLogs: (filters?: {
    section?: AdminSectionId | 'auth' | 'public' | 'all';
    outcome?: AuditLogEntry['outcome'] | 'all';
    q?: string;
  }) => {
    const qs = new URLSearchParams();
    if (filters?.section && filters.section !== 'all') qs.set('section', filters.section);
    if (filters?.outcome && filters.outcome !== 'all') qs.set('outcome', filters.outcome);
    if (filters?.q) qs.set('q', filters.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ logs: AuditLogEntry[] }>(`/api/admin/audit-logs${suffix}`);
  },

  getApprovedAdmins: () => request<{ admins: ApprovedAdminEntry[] }>('/api/admin/admins'),

  addApprovedAdmin: (payload: { email: string; displayName?: string }) =>
    request<{ admins: ApprovedAdminEntry[] }>('/api/admin/admins', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeApprovedAdmin: (email: string) =>
    request<{ admins: ApprovedAdminEntry[] }>(
      `/api/admin/admins/${encodeURIComponent(email)}`,
      {
        method: 'DELETE',
      }
    ),

  updateRequestAdmin: (
    requestId: string,
    patch: Partial<{
      title: string;
      author: string;
      summary: string;
      coverArtUrl: string;
      sourceLanguage: LanguageCode;
      category: BookCategory;
      region: BookRegion;
      status: NovelRequestStatus;
      sourceChapters: NovelRequestChapterDraft[];
      translatedChapters: NovelRequestTranslatedChapter[];
      translationTargetLanguage: LanguageCode;
      translationStyle: TranslationStyle;
      adminNotes: string;
    }>
  ) =>
    request<{ request: NovelRequest; requests: NovelRequest[] }>(
      `/api/admin/requests/${encodeURIComponent(requestId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  translateNovelRequestAdmin: (
    requestId: string,
    payload: {
      targetLanguage?: LanguageCode;
      style?: TranslationStyle;
      providerId?: string;
      rawText?: string;
      chapterTitle?: string;
    }
  ) =>
    request<{ request: NovelRequest; requests: NovelRequest[] }>(
      `/api/admin/requests/${encodeURIComponent(requestId)}/translate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  publishNovelRequestAdmin: (requestId: string) =>
    request<{ book: BookSummary; request: NovelRequest; requests: NovelRequest[] }>(
      `/api/admin/requests/${encodeURIComponent(requestId)}/publish`,
      {
        method: 'POST',
      }
    ),

  reviewNovelRequestAction: (
    requestId: string,
    payload: {
      action:
        | 'approve'
        | 'reject'
        | 'request-info'
        | 'assign-moderator'
        | 'set-priority'
        | 'save-notes';
      note?: string;
      priorityLevel?: NovelRequestPriority;
      assignedModeratorUid?: string | null;
    }
  ) =>
    request<{ request: NovelRequest; requests: NovelRequest[] }>(
      `/api/admin/requests/${encodeURIComponent(requestId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getAdminBooks: (includeArchived = true) =>
    request<{ books: BookSummary[] }>(
      `/api/admin/books?includeArchived=${includeArchived ? 'true' : 'false'}`
    ),

  updateAdminBookMetadata: (
    bookId: string,
    patch: Partial<{
      title: string;
      author: string;
      synopsis: string;
      sourceLanguage: LanguageCode;
      category: BookCategory;
      region: BookRegion;
      genreIds: string[];
      popularityScore: number;
      isNewRelease: boolean;
      isFeatured: boolean;
      isRecommended: boolean;
      authorizationNote: string;
      catalogStatus: CatalogBookStatus;
    }>
  ) =>
    request<{ book: BookSummary; books: BookSummary[] }>(
      `/api/admin/books/${encodeURIComponent(bookId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  softRemoveAdminBook: (bookId: string, payload: { reason: string; confirmed: boolean }) =>
    request<{ book: BookSummary; books: BookSummary[] }>(
      `/api/admin/books/${encodeURIComponent(bookId)}/remove`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  restoreAdminBook: (bookId: string) =>
    request<{ book: BookSummary; books: BookSummary[] }>(
      `/api/admin/books/${encodeURIComponent(bookId)}/restore`,
      {
        method: 'POST',
      }
    ),

  getDuplicateBooks: () =>
    request<{ duplicates: DuplicateBookCandidate[] }>('/api/admin/books/duplicates'),

  mergeDuplicateBooks: (payload: {
    primaryBookId: string;
    duplicateBookId: string;
    confirmed: boolean;
  }) =>
    request<{
      primaryBook: BookSummary;
      archivedDuplicate: BookSummary;
      appendedChaptersCount: number;
      remappedBookmarksCount: number;
      books: BookSummary[];
      duplicates: DuplicateBookCandidate[];
    }>('/api/admin/books/merge-duplicates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getGenres: () => request<{ genres: GenreDefinition[] }>('/api/admin/genres'),

  createGenre: (payload: {
    name: string;
    description?: string;
    localizedNames?: Partial<Record<LanguageCode, string>>;
  }) =>
    request<{ genres: GenreDefinition[] }>('/api/admin/genres', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateGenre: (
    genreId: string,
    patch: Partial<{
      name: string;
      description: string;
      localizedNames: Partial<Record<LanguageCode, string>>;
      isArchived: boolean;
    }>
  ) =>
    request<{ genres: GenreDefinition[] }>(`/api/admin/genres/${encodeURIComponent(genreId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  reorderGenres: (orderedIds: string[]) =>
    request<{ genres: GenreDefinition[] }>('/api/admin/genres/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    }),

  mergeGenres: (sourceGenreId: string, targetGenreId: string) =>
    request<{ genres: GenreDefinition[] }>('/api/admin/genres/merge', {
      method: 'POST',
      body: JSON.stringify({ sourceGenreId, targetGenreId }),
    }),

  removeGenre: (genreId: string) =>
    request<{ genres: GenreDefinition[] }>(`/api/admin/genres/${encodeURIComponent(genreId)}`, {
      method: 'DELETE',
    }),

  getRegionalCategories: () =>
    request<{ categories: RegionalCategoryDefinition[] }>('/api/admin/regional-categories'),

  createRegionalCategory: (payload: {
    name: string;
    type: 'region' | 'language';
    code?: string;
    localizedNames?: Partial<Record<LanguageCode, string>>;
  }) =>
    request<{ categories: RegionalCategoryDefinition[] }>('/api/admin/regional-categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteRegionalCategory: (categoryId: string) =>
    request<{ categories: RegionalCategoryDefinition[] }>(
      `/api/admin/regional-categories/${encodeURIComponent(categoryId)}`,
      { method: 'DELETE' }
    ),

  // --- Phase 5, 6 & 7: Global Sources & RSS Monitoring ---
  getPublicGlobalSources: (filters?: {
    region?: string;
    language?: string;
    country?: string;
    q?: string;
  }) => {
    const qs = new URLSearchParams();
    if (filters?.region && filters.region !== 'all') qs.set('region', filters.region);
    if (filters?.language && filters.language !== 'all') qs.set('language', filters.language);
    if (filters?.country && filters.country !== 'all') qs.set('country', filters.country);
    if (filters?.q) qs.set('q', filters.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ sources: PublicGlobalSource[] }>(`/api/sources/directory${suffix}`);
  },

  getAdminGlobalSources: () =>
    request<{ sources: GlobalSourceRecord[] }>('/api/admin/sources'),

  saveAdminGlobalSource: (
    payload: Partial<{
      id: string;
      name: string;
      canonicalUrl: string;
      continentRegion: string;
      country: string;
      language: LanguageCode;
      writingSystem: string;
      category: BookCategory;
      feedOrApiUrl: string;
      sourceType: GlobalSourceRecord['sourceType'];
      rightsHolder: string;
      licenseReference: string;
      permissionStatus: SourcePermissionStatus;
      permissionMode: SourcePermissionMode;
      permittedOperations: string[];
      updateFrequencyMinutes: number;
      pollIntervalMinutes: number;
      isEnabled: boolean;
      description: string;
      notes: string;
    }>
  ) =>
    request<{ sources: GlobalSourceRecord[] }>('/api/admin/sources', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteAdminGlobalSource: (sourceId: string) =>
    request<{ sources: GlobalSourceRecord[] }>(
      `/api/admin/sources/${encodeURIComponent(sourceId)}`,
      { method: 'DELETE' }
    ),

  getRssMonitorState: () =>
    request<{
      sources: GlobalSourceRecord[];
      logs: RssCheckLogEntry[];
      reviewQueue: RssReviewQueueItem[];
    }>('/api/admin/rss'),

  pollRssSourceNow: (sourceId: string) =>
    request<{
      log: RssCheckLogEntry;
      newItemsCount: number;
      sources: GlobalSourceRecord[];
      logs: RssCheckLogEntry[];
      reviewQueue: RssReviewQueueItem[];
    }>(`/api/admin/rss/poll/${encodeURIComponent(sourceId)}`, {
      method: 'POST',
    }),

  reviewRssQueueItem: (itemId: string, decision: 'dismiss' | 'queue-for-translation') =>
    request<{
      item: RssReviewQueueItem;
      createdRequest?: NovelRequest;
      sources: GlobalSourceRecord[];
      logs: RssCheckLogEntry[];
      reviewQueue: RssReviewQueueItem[];
    }>(`/api/admin/rss/review/${encodeURIComponent(itemId)}`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),

  // --- Phase 8: Revenue & Payments ---
  getRevenueOverview: () =>
    request<{
      providers: PaymentProviderConfig[];
      plans: MembershipPlanRecord[];
      transactions: RevenueTransactionRecord[];
      refunds: RefundRecord[];
    }>('/api/admin/revenue'),

  updatePaymentProvider: (
    providerId: PaymentProviderId,
    patch: Partial<{
      mode: PaymentProviderConfig['mode'];
      onboardingComplete: boolean;
      webhookVerified: boolean;
      payoutReady: boolean;
      currency: string;
      notes: string;
    }>
  ) =>
    request<{ providers: PaymentProviderConfig[] }>(
      `/api/admin/revenue/providers/${encodeURIComponent(providerId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),

  saveMembershipPlan: (plan: Partial<MembershipPlanRecord> & { id: string; name: string }) =>
    request<{ plans: MembershipPlanRecord[] }>('/api/admin/revenue/plans', {
      method: 'POST',
      body: JSON.stringify(plan),
    }),

  issueRefund: (
    transactionId: string,
    reason: string,
    options?: {
      refundMode?: 'sandbox-ledger' | 'external-reference';
      externalRefundRef?: string;
    }
  ) =>
    request<{ refunds: RefundRecord[]; transactions: RevenueTransactionRecord[] }>(
      '/api/admin/revenue/refunds',
      {
        method: 'POST',
        body: JSON.stringify({
          transactionId,
          reason,
          ...(options?.refundMode ? { refundMode: options.refundMode } : {}),
          ...(options?.externalRefundRef ? { externalRefundRef: options.externalRefundRef } : {}),
        }),
      }
    ),

  // --- Phase 9: Copyright & Safety ---
  getPublicCopyrightContact: () =>
    request<{ contact: DesignatedAgentConfig }>('/api/copyright/contact'),

  submitPublicCopyrightComplaint: (payload: {
    claimantName: string;
    claimantEmail: string;
    rightsHolderOrg?: string;
    targetType: CopyrightComplaint['targetType'];
    targetId: string;
    targetTitle: string;
    workDescription: string;
    infringementDetails: string;
    swornStatement: boolean;
  }) =>
    request<{ complaint: CopyrightComplaint }>('/api/copyright/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCopyrightWorkspace: () =>
    request<{
      designatedAgent: DesignatedAgentConfig;
      complaints: CopyrightComplaint[];
      rightsHolders: RightsHolderRecord[];
    }>('/api/admin/copyright'),

  updateDesignatedAgent: (patch: Partial<DesignatedAgentConfig>) =>
    request<{ designatedAgent: DesignatedAgentConfig }>('/api/admin/copyright/agent', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  saveRightsHolder: (payload: {
    id?: string;
    name: string;
    contactEmail: string;
    organization: string;
    verified: boolean;
    notes: string;
  }) =>
    request<{ rightsHolders: RightsHolderRecord[] }>('/api/admin/copyright/rights-holders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  processCopyrightComplaint: (
    complaintId: string,
    payload: {
      action: 'investigate' | 'restrict-target' | 'log-counter-notice' | 'resolve' | 'dismiss';
      note?: string;
      counterNoticeText?: string;
      confirmed?: boolean;
    }
  ) =>
    request<{
      complaint: CopyrightComplaint;
      complaints: CopyrightComplaint[];
      rightsHolders: RightsHolderRecord[];
    }>(`/api/admin/copyright/complaints/${encodeURIComponent(complaintId)}/process`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- Phase 10: Analytics, System Health, Backups, Platform Settings & Abuse ---
  getAnalyticsSummary: () =>
    request<{ analytics: PlatformAnalyticsSummary }>('/api/admin/analytics'),

  getSystemHealth: () =>
    request<{
      health: {
        uptimeSeconds: number;
        memoryMb: number;
        booksCount: number;
        sourcesCount: number;
        failingSourcesCount: number;
        translationJobs: TranslationJobRecord[];
      };
    }>('/api/admin/system-health'),

  retryTranslationJob: (jobId: string) =>
    request<{ translationJobs: TranslationJobRecord[] }>(
      `/api/admin/system-health/jobs/${encodeURIComponent(jobId)}/retry`,
      { method: 'POST' }
    ),

  exportDatabaseBackup: () =>
    request<{ snapshot: DatabaseSchema }>('/api/admin/system-health/backup'),

  restoreDatabaseBackup: (snapshot: DatabaseSchema, confirmed: boolean) =>
    request<{ booksCount: number; usersCount: number }>('/api/admin/system-health/restore', {
      method: 'POST',
      body: JSON.stringify({ snapshot, confirmed }),
    }),

  getPublicPlatformStatus: () =>
    request<{
      maintenanceMode: boolean;
      maintenanceMessage: string;
      featureFlags: PlatformFeatureFlags;
      announcements: PlatformAnnouncement[];
      moderation?: { enabled: boolean; profanityMode: string };
    }>('/api/platform/status'),

  getAdminPlatformSettings: () =>
    request<{
      platformSettings: PlatformSettingsConfig;
      abuseReports: AbuseReport[];
    }>('/api/admin/platform-settings'),

  updateAdminPlatformSettings: (patch: Partial<PlatformSettingsConfig>) =>
    request<{ platformSettings: PlatformSettingsConfig }>('/api/admin/platform-settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getAdminModeration: () =>
    request<{
      workspace: {
        policy: ContentModerationPolicy;
        incidents: ModerationIncidentRecord[];
        bannedUsers: PlatformUserRecord[];
        bannedActorIds: string[];
      };
    }>('/api/admin/moderation'),

  unbanModerationActor: (uid: string, reason?: string) =>
    request<{
      ok: true;
      workspace: {
        policy: ContentModerationPolicy;
        incidents: ModerationIncidentRecord[];
        bannedUsers: PlatformUserRecord[];
        bannedActorIds: string[];
      };
      users: PlatformUserRecord[];
    }>(`/api/admin/moderation/users/${encodeURIComponent(uid)}/unban`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  submitAbuseReport: (payload: {
    targetType: AbuseReport['targetType'];
    targetId: string;
    reason: string;
    details: string;
  }) =>
    request<{ report: AbuseReport }>('/api/reports/abuse', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resolveAbuseReport: (
    reportId: string,
    payload: { status: 'reviewing' | 'resolved' | 'dismissed'; resolutionNote?: string }
  ) =>
    request<{ abuseReports: AbuseReport[] }>(
      `/api/admin/abuse-reports/${encodeURIComponent(reportId)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  // --- Prompt 4: Community Tags, Red/Blue Sentiment, My Taste & Adult Gate ---
  getCommunityTags: () =>
    request<{ tags: CommunityTag[]; assignments: WorkTagAssignment[] }>('/api/tags'),

  suggestCommunityTag: (payload: {
    label: string;
    family: TagFamily;
    description: string;
    aliases?: string[];
    isContentWarning?: boolean;
    requestedAdultExplicit?: boolean;
    bookId?: string;
  }) =>
    request<{
      tag: CommunityTag;
      tags?: CommunityTag[];
      assignments?: WorkTagAssignment[];
    }>('/api/tags/suggest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  applyTagToWork: (bookId: string, tagId: string) =>
    request<{ assignments: WorkTagAssignment[] }>(
      `/api/works/${encodeURIComponent(bookId)}/tags`,
      {
        method: 'POST',
        body: JSON.stringify({ tagId }),
      }
    ),

  voteOnWorkTag: (bookId: string, tagId: string, vote: TagSentimentVote | null) =>
    request<{ assignment: WorkTagAssignment }>(
      `/api/works/${encodeURIComponent(bookId)}/tags/${encodeURIComponent(tagId)}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ vote }),
      }
    ),

  reportWorkTag: (bookId: string, tagId: string, reason: string) =>
    request<{ report: TagReport }>(
      `/api/works/${encodeURIComponent(bookId)}/tags/${encodeURIComponent(tagId)}/report`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    ),

  getTasteProfile: () => request<{ profile: TasteSurveyProfile }>('/api/taste'),

  updateTasteProfile: (payload: {
    tagReactions?: Record<string, TasteReaction>;
    categoryReactions?: Record<string, TasteReaction>;
    completed?: boolean;
  }) =>
    request<{ profile: TasteSurveyProfile }>('/api/taste', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  resetTasteProfile: () =>
    request<{ profile: TasteSurveyProfile }>('/api/taste', {
      method: 'DELETE',
    }),

  recordAdultGateAttestation: (payload: {
    selfAttested: boolean;
    showExplicitContent: boolean;
  }) =>
    request<{ settings: UserSettings }>('/api/settings/adult-gate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminTags: () =>
    request<{ tags: CommunityTag[]; reports: TagReport[] }>('/api/admin/tags'),

  moderateAdminTag: (tagId: string, status: TagModerationStatus) =>
    request<{ tags: CommunityTag[] }>(
      `/api/admin/tags/${encodeURIComponent(tagId)}/moderate`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      }
    ),

  updateAdminTag: (
    tagId: string,
    patch: Partial<{
      label: string;
      family: TagFamily;
      description: string;
      aliases: string[];
      localizedNames: Partial<Record<LanguageCode, string>>;
      isContentWarning: boolean;
      isSensitive: boolean;
      isAdultExplicit: boolean;
    }>
  ) =>
    request<{ tags: CommunityTag[] }>(`/api/admin/tags/${encodeURIComponent(tagId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  mergeAdminTags: (sourceTagId: string, targetTagId: string) =>
    request<{ tags: CommunityTag[] }>('/api/admin/tags/merge', {
      method: 'POST',
      body: JSON.stringify({ sourceTagId, targetTagId }),
    }),

  resolveAdminTagReport: (
    reportId: string,
    payload: { decision: 'resolved' | 'dismissed'; removeAssignment?: boolean }
  ) =>
    request<{ reports: TagReport[]; assignments: WorkTagAssignment[] }>(
      `/api/admin/tags/reports/${encodeURIComponent(reportId)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  // --- Prompt 5: Community Chat, Groups, DMs & Opt-in Bots ---
  getCommunityOverview: () =>
    request<{
      groups: ChatGroup[];
      dmThreads: DirectMessageThread[];
      privacySettings: ChatPrivacySettings;
      botPrefs: ChatBotPreference[];
      notificationPrefs: ChatNotificationPrefs;
      notifications: UserNotificationItem[];
    }>('/api/community/overview'),

  createChatGroup: (payload: {
    name: string;
    description: string;
    visibility: ChatGroupVisibility;
    bookId?: string | null;
    slowModeSeconds?: number;
  }) =>
    request<{ group: ChatGroup }>('/api/community/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  joinChatGroup: (groupId: string, payload?: { note?: string; inviteCode?: string }) =>
    request<{ group: ChatGroup; joined: boolean; pendingRequest: boolean }>(
      `/api/community/groups/${encodeURIComponent(groupId)}/join`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }
    ),

  leaveChatGroup: (groupId: string) =>
    request<{ group: ChatGroup }>(`/api/community/groups/${encodeURIComponent(groupId)}/leave`, {
      method: 'POST',
    }),

  reviewGroupJoinRequest: (
    groupId: string,
    requestId: string,
    decision: 'approved' | 'rejected'
  ) =>
    request<{ group: ChatGroup }>(
      `/api/community/groups/${encodeURIComponent(groupId)}/requests/${encodeURIComponent(requestId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }
    ),

  updateGroupMemberRole: (
    groupId: string,
    memberUid: string,
    role: ChatMemberRole | 'kick'
  ) =>
    request<{ group: ChatGroup }>(
      `/api/community/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(memberUid)}/role`,
      {
        method: 'POST',
        body: JSON.stringify({ role }),
      }
    ),

  getGroupMessages: (groupId: string) =>
    request<{ messages: ChatMessage[] }>(
      `/api/community/groups/${encodeURIComponent(groupId)}/messages`
    ),

  sendGroupMessage: (
    groupId: string,
    payload: {
      text: string;
      bookId?: string | null;
      chapterNumber?: number | null;
      isSpoilerTagged?: boolean;
      replyToMessageId?: string | null;
      shareBookId?: string | null;
      shareChapterNumber?: number | null;
      shareExcerpt?: string | null;
      shareIsSpoiler?: boolean;
      shareNote?: string;
      bookShare?: ChatBookSharePayload | null;
    }
  ) =>
    request<{ message: ChatMessage }>(
      `/api/community/groups/${encodeURIComponent(groupId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  mutateGroupMessage: (
    groupId: string,
    messageId: string,
    payload: {
      action: 'edit' | 'delete' | 'pin' | 'unpin' | 'react';
      text?: string;
      emoji?: string;
    }
  ) =>
    request<{ group: ChatGroup; messages: ChatMessage[] }>(
      `/api/community/groups/${encodeURIComponent(groupId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  getDmMessages: (threadId: string) =>
    request<{ messages: DirectMessageItem[] }>(
      `/api/community/dms/${encodeURIComponent(threadId)}/messages`
    ),

  sendDirectMessage: (payload: {
    recipientUid?: string;
    recipientName?: string;
    threadId?: string;
    text: string;
    shareBookId?: string | null;
    shareChapterNumber?: number | null;
    shareExcerpt?: string | null;
    shareIsSpoiler?: boolean;
    shareNote?: string;
    bookShare?: ChatBookSharePayload | null;
  }) =>
    request<{ thread: DirectMessageThread; message: DirectMessageItem }>('/api/community/dms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  respondToDmThread: (
    threadId: string,
    action: 'accept' | 'decline' | 'mute' | 'unmute' | 'archive' | 'unarchive'
  ) =>
    request<{ thread: DirectMessageThread; privacySettings: ChatPrivacySettings }>(
      `/api/community/dms/${encodeURIComponent(threadId)}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),

  updateChatPrivacySettings: (
    patch: Partial<{
      whoCanMessageMe: DmPrivacyWho;
      blockUid: string;
      unblockUid: string;
    }>
  ) =>
    request<{ privacySettings: ChatPrivacySettings }>('/api/community/privacy', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  updateBotPreference: (
    botId: ChatBotId,
    payload: { optedIn?: boolean; muted?: boolean; allowReadTaste?: boolean }
  ) =>
    request<{ botPrefs: ChatBotPreference[] }>(
      `/api/community/bots/${encodeURIComponent(botId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),

  askCommunityBot: (botId: string, prompt: string) =>
    request<{ reply: string; notifications: UserNotificationItem[] }>(
      `/api/community/bots/${encodeURIComponent(botId)}/ask`,
      {
        method: 'POST',
        body: JSON.stringify({ prompt }),
      }
    ),

  updateChatNotificationPrefs: (patch: Partial<ChatNotificationPrefs>) =>
    request<{ notificationPrefs: ChatNotificationPrefs }>(
      '/api/community/notifications/prefs',
      {
        method: 'PUT',
        body: JSON.stringify(patch),
      }
    ),

  markNotificationsRead: (notificationId?: string) =>
    request<{ notifications: UserNotificationItem[] }>(
      '/api/community/notifications/mark-read',
      {
        method: 'POST',
        body: JSON.stringify({ notificationId }),
      }
    ),

  getPageComments: (
    bookId: string,
    params?: { chapterId?: string; kind?: PageCommentKind | 'all' }
  ) => {
    const sp = new URLSearchParams();
    if (params?.chapterId) sp.set('chapterId', params.chapterId);
    if (params?.kind && params.kind !== 'all') sp.set('kind', params.kind);
    const qs = sp.toString();
    return request<{ comments: PageCommentRecord[] }>(
      `/api/books/${encodeURIComponent(bookId)}/comments${qs ? `?${qs}` : ''}`
    );
  },

  createPageComment: (
    bookId: string,
    payload: {
      chapterId: string;
      chapterNumber: number;
      kind: PageCommentKind;
      targetType: PageCommentTargetType;
      paragraphId?: string | null;
      paragraphIndex?: number | null;
      sentenceIndex?: number | null;
      targetExcerpt?: string | null;
      rating?: number | null;
      text: string;
    }
  ) =>
    request<{ comment: PageCommentRecord }>(
      `/api/books/${encodeURIComponent(bookId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  votePageComment: (bookId: string, commentId: string, vote: 'up' | 'down') =>
    request<{ comment: PageCommentRecord }>(
      `/api/books/${encodeURIComponent(bookId)}/comments/${encodeURIComponent(commentId)}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ vote }),
      }
    ),

  replyToPageComment: (bookId: string, commentId: string, text: string) =>
    request<{ comment: PageCommentRecord }>(
      `/api/books/${encodeURIComponent(bookId)}/comments/${encodeURIComponent(commentId)}/replies`,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      }
    ),

  votePageCommentReply: (
    bookId: string,
    commentId: string,
    replyId: string,
    vote: 'up' | 'down'
  ) =>
    request<{ comment: PageCommentRecord }>(
      `/api/books/${encodeURIComponent(bookId)}/comments/${encodeURIComponent(commentId)}/replies/${encodeURIComponent(replyId)}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ vote }),
      }
    ),

  // --- V6: 4-Layer Genre Taxonomy ---
  getTaxonomy: () =>
    request<{
      universalGenres: UniversalGenreRecord[];
      culturalSubgenres: CulturalSubgenreRecord[];
      tropeTags: TropeTagRecord[];
      countryOrigins: CountryOriginRecord[];
      regionGroupings: RegionGroupingRecord[];
    }>('/api/taxonomy'),

  // --- V6: Library Shelves & Collections ---
  getLibraryState: () =>
    request<{
      shelves: UserBookShelfEntry[];
      collections: UserBookCollection[];
    }>('/api/library/state'),

  setBookShelf: (bookId: string, shelf: LibraryShelfId | null) =>
    request<{ shelves: UserBookShelfEntry[] }>(
      `/api/library/shelves/${encodeURIComponent(bookId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ shelf }),
      }
    ),

  upsertBookCollection: (payload: {
    collectionId?: string;
    name: string;
    description?: string;
    bookIds: string[];
  }) =>
    request<{ collections: UserBookCollection[] }>('/api/library/collections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteBookCollection: (collectionId: string) =>
    request<{ collections: UserBookCollection[] }>(
      `/api/library/collections/${encodeURIComponent(collectionId)}`,
      { method: 'DELETE' }
    ),

  // --- V6: Virtual Gifts ---
  listGiftCatalog: () =>
    request<{ gifts: VirtualGiftItem[] }>('/api/gifts/catalog'),

  listUserGifts: () =>
    request<{ transactions: GiftTransactionRecord[] }>('/api/gifts'),

  sendVirtualGift: (payload: {
    recipientType: 'user' | 'author' | 'guild';
    recipientId: string;
    recipientName?: string;
    giftId: VirtualGiftId;
    message?: string;
    idempotencyKey: string;
    contextGroupId?: string | null;
    contextGuildId?: string | null;
    contextBookId?: string | null;
  }) =>
    request<{
      transaction: GiftTransactionRecord;
      wallet: CoinWallet;
      deduplicated: boolean;
    }>('/api/gifts/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- V6: Private Guilds & Democratic Governance ---
  listGuilds: () => request<{ guilds: GuildRecord[] }>('/api/guilds'),

  getGuild: (guildId: string) =>
    request<{ guild: GuildRecord }>(`/api/guilds/${encodeURIComponent(guildId)}`),

  createGuild: (payload: {
    name: string;
    crest?: string;
    motto?: string;
    description: string;
    visibility: GuildMembershipVisibility;
    focusCountryCodes?: string[];
    focusSubgenreIds?: string[];
  }) =>
    request<{ guild: GuildRecord }>('/api/guilds', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  joinGuild: (guildId: string, payload?: { note?: string; inviteCode?: string }) =>
    request<{ guild: GuildRecord; joined: boolean; pendingRequest: boolean }>(
      `/api/guilds/${encodeURIComponent(guildId)}/join`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }
    ),

  reviewGuildJoinRequest: (
    guildId: string,
    requestId: string,
    decision: 'approved' | 'rejected'
  ) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/requests/${encodeURIComponent(requestId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }
    ),

  postGuildChannelMessage: (
    guildId: string,
    channelId: string,
    payload: {
      text: string;
      shareBookId?: string | null;
      shareChapterNumber?: number | null;
      shareExcerpt?: string | null;
      shareIsSpoiler?: boolean;
      shareNote?: string;
      bookShare?: ChatBookSharePayload | null;
    }
  ) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/channels/${encodeURIComponent(channelId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  pinGuildSharedBook: (guildId: string, bookId: string, remove?: boolean) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/books`,
      {
        method: 'POST',
        body: JSON.stringify({ bookId, remove }),
      }
    ),

  startGuildElection: (
    guildId: string,
    payload: {
      title: string;
      targetRole: GuildElection['targetRole'];
      kind: GuildElection['kind'];
      quorumPercent?: number;
      candidateUids: string[];
      targetUid?: string | null;
    }
  ) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/elections`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  castGuildSecretBallot: (guildId: string, electionId: string, candidateUid: string) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/elections/${encodeURIComponent(electionId)}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ candidateUid }),
      }
    ),

  closeGuildElection: (guildId: string, electionId: string) =>
    request<{ guild: GuildRecord; tally: GuildElectionTally }>(
      `/api/guilds/${encodeURIComponent(guildId)}/elections/${encodeURIComponent(electionId)}/close`,
      {
        method: 'POST',
      }
    ),

  donateToGuildTreasury: (
    guildId: string,
    coinType: 'gold' | 'silver',
    amount: number
  ) =>
    request<{ guild: GuildRecord; wallet: CoinWallet }>(
      `/api/guilds/${encodeURIComponent(guildId)}/treasury/donate`,
      {
        method: 'POST',
        body: JSON.stringify({ coinType, amount }),
      }
    ),

  createGuildProposal: (
    guildId: string,
    payload: {
      kind: GuildProposalKind;
      title: string;
      description: string;
      amountGold?: number;
      amountSilver?: number;
      cosmeticPresetId?: string | null;
      quorumPercent?: number;
    }
  ) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/proposals`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  voteGuildProposal: (guildId: string, proposalId: string, vote: 'yes' | 'no') =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/proposals/${encodeURIComponent(proposalId)}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ vote }),
      }
    ),

  executeGuildProposal: (guildId: string, proposalId: string) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/proposals/${encodeURIComponent(proposalId)}/execute`,
      {
        method: 'POST',
      }
    ),

  equipGuildCosmetic: (guildId: string, cosmeticPresetId: string | null) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/cosmetics`,
      {
        method: 'POST',
        body: JSON.stringify({ cosmeticPresetId }),
      }
    ),

  createGuildMeeting: (
    guildId: string,
    payload: {
      title: string;
      agenda: string;
      bookId?: string | null;
      chapterNumber?: number | null;
      scheduledFor: string;
    }
  ) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/meetings`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  rsvpGuildMeeting: (guildId: string, meetingId: string) =>
    request<{ guild: GuildRecord }>(
      `/api/guilds/${encodeURIComponent(guildId)}/meetings/${encodeURIComponent(meetingId)}/rsvp`,
      {
        method: 'POST',
      }
    ),

  // --- Similar Novel Recommendations ---
  getSimilarBooks: (bookId: string) =>
    request<{ recommendations: SimilarBookRecommendation[] }>(
      `/api/books/${encodeURIComponent(bookId)}/similar`
    ),

  addSimilarBook: (bookId: string, payload: { similarBookId: string; reason: string }) =>
    request<{ recommendations: SimilarBookRecommendation[] }>(
      `/api/books/${encodeURIComponent(bookId)}/similar`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  voteSimilarBook: (bookId: string, recId: string) =>
    request<{ recommendations: SimilarBookRecommendation[] }>(
      `/api/books/${encodeURIComponent(bookId)}/similar/${encodeURIComponent(recId)}/vote`,
      {
        method: 'POST',
      }
    ),

  // --- Real-Time Live Chat (Discord Channels & Telegram-Style DMs) ---
  getLiveChatChannels: () =>
    request<{ channels: LiveChatChannel[] }>('/api/live-chat/channels'),

  getLiveChatMessages: (channelId: string) =>
    request<{ messages: LiveChatMessage[] }>(
      `/api/live-chat/channels/${encodeURIComponent(channelId)}/messages`
    ),

  postLiveChatMessage: (channelId: string, text: string, replyToMessageId?: string | null) =>
    request<{ message: LiveChatMessage }>(
      `/api/live-chat/channels/${encodeURIComponent(channelId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ text, replyToMessageId: replyToMessageId ?? null }),
      }
    ),

  toggleLiveChatReaction: (channelId: string, messageId: string, emoji: string) =>
    request<{ message: LiveChatMessage }>(
      `/api/live-chat/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}/react`,
      {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      }
    ),
};
