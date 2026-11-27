import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { mergeAccessibilitySettings } from '../../shared/accessibility';
import {
  assertNoSelfPrivilegeEscalation,
  createDefaultRoleDefinitions,
  filterPlatformUsers,
  isAccountStatusBlockingAccess,
  isStaffRole,
  resolveEffectivePermissions,
  validateAccountStatusTransition,
} from '../../shared/adminRbac';
import {
  buildBotReply,
  canUserSendDirectMessage,
  checkSlowModeAllowed,
  createDefaultBotPreferences,
  createSeedChatGroups,
  createSeedChatMessages,
  DEFAULT_CHAT_NOTIFICATION_PREFS,
  DEFAULT_CHAT_PRIVACY_SETTINGS,
} from '../../shared/communityChat';
import {
  ADULT_CONTENT_POLICY_VERSION,
  applyWorkTagVote,
  createSeedCommunityTags,
  createSeedWorkTagAssignments,
  DEFAULT_ADULT_CONTENT_GATE,
  inferSafeAdultFlag,
} from '../../shared/communityTags';
import {
  createDefaultGenres,
  createDefaultRegionalCategories,
  detectDuplicateBooks,
  mergeBooksNonDestructively,
  slugifyGenre,
} from '../../shared/libraryAdmin';
import { computeReadingMilestones, recordReadingActivity } from '../../shared/milestones';
import {
  appendCommentReply,
  createSeedPageComments,
  toggleThumbsVote,
} from '../../shared/pageComments';
import {
  normalizeGlossaryAliases,
  resolveGlossaryEntriesForActor,
  type GlossaryEntryInput,
  validateGlossaryEntryInput,
} from '../../shared/personalGlossary';
import {
  calculatePriorityScore,
  castNovelVote,
  claimDailyGoalReward,
  convertSilverToGold,
  createDefaultWallet,
  evaluateDailyGoals,
  normalizeWalletForToday,
  sortNovelRequestsByPriority,
} from '../../shared/requestQueue';
import {
  consumeRecrawlAttempt as applyRecrawlAttempt,
  evaluateRecrawlQuota,
} from '../../shared/recrawlPolicy';
import {
  canEnableLivePayments,
  computePlatformAnalytics,
  createDefaultDesignatedAgent,
  createDefaultMembershipPlans,
  createDefaultPaymentProviders,
  createDefaultPlatformSettings,
  evaluateRefundRequest,
  evaluateRepeatInfringerStrike,
} from '../../shared/platformCompliance';
import {
  canIngestFullChapters,
  createDefaultGlobalSources,
  filterNewFeedItems,
  sanitizeSourceForPublicReader,
  type ParsedFeedItem,
} from '../../shared/sourcesRss';
import {
  backfillBookTaxonomy,
  createSeedCountryOrigins,
  createSeedCulturalSubgenres,
  createSeedRegionGroupings,
  createSeedTropeTags,
  createSeedUniversalGenres,
} from '../../shared/genreTaxonomy';
import {
  GUILD_COSMETIC_PRESETS,
  VIRTUAL_GIFT_CATALOG,
  buildBookSharePayload,
  createSeedGuilds,
  evaluateGuildProposal,
  getVirtualGiftById,
  isGuildOfficer,
  tallyGuildElection,
} from '../../shared/guildGovernance';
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
  createSeedLiveChatMessages,
  DEFAULT_LIVE_CHAT_CHANNELS,
  extractDmThreadIdFromChannel,
  toggleLiveReactionMap,
  validateLiveChatText,
} from '../../shared/liveChat';
import {
  inspectContentForModeration,
  mergeModerationPolicy,
} from '../../shared/contentModeration';
import { calculateBookPercentComplete, countWordsOrUnits, splitParagraphs } from '../../shared/textParser';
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
  Book,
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
  CopyrightComplaintStatus,
  CountryOriginRecord,
  CulturalSubgenreRecord,
  DailyGoalId,
  DailyGoalStatus,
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
  GuildChannel,
  GuildElection,
  GuildMember,
  GuildMembershipVisibility,
  GuildMeeting,
  GuildProposal,
  GuildProposalKind,
  GuildRecord,
  GuildRole,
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
  PaymentProviderConfig,
  PaymentProviderId,
  PlatformAnalyticsSummary,
  PlatformSettingsConfig,
  PlatformUserRecord,
  PublicGlobalSource,
  PublicIdentityMode,
  PublicIdentityProfile,
  ReadingMilestonesSummary,
  ReadingStats,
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
  SourceHealthStatus,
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
  WalletLedgerAction,
  WalletLedgerEntry,
  WorkFormat,
  WorkTagAssignment,
} from '../../shared/types';
import {
  BOOTSTRAPPED_OWNER_EMAIL,
  isBootstrappedOwnerEmail,
  type ResolvedAdminActor,
  type VerifiedFirebaseUser,
} from '../middleware/firebaseAuth';
import { createSeedDatabase } from './seed';

const DEFAULT_SEED_COVERS: Record<string, string> = {
  'book-rain-pavilion': 'preset:rain-tiles',
  'book-clocktower-ledger': 'preset:mist-clocktower',
  'book-jade-sword-pavilion': 'preset:pinewind-sword',
  'book-seoul-teahouse': 'preset:winter-teahouse',
  'book-meditations-public': 'preset:classical-meditations',
  'book-glass-observatory': 'preset:glass-observatory',
};

export interface DataRepository {
  getBooks(viewerUid?: string | null, isStaff?: boolean): Promise<BookSummary[]>;
  getBook(bookId: string): Promise<Book | undefined>;
  canUserViewBook(book: Book, viewerUid?: string | null, isStaff?: boolean): boolean;
  createBook(book: Book): Promise<Book>;
  deleteBook(bookId: string): Promise<boolean>;
  getChapter(bookId: string, chapterId: string): Promise<Chapter | undefined>;
  updateProgress(
    bookId: string,
    chapterId: string,
    paragraphIndex: number
  ): Promise<BookSummary | undefined>;
  getBookmarks(bookId?: string): Promise<Bookmark[]>;
  addBookmark(bookmark: Bookmark): Promise<Bookmark>;
  updateBookmark(
    bookmarkId: string,
    patch: { title?: string; note?: string }
  ): Promise<Bookmark | undefined>;
  deleteBookmark(bookmarkId: string): Promise<boolean>;
  getGlossary(bookId?: string | null, actorUid?: string | null): Promise<GlossaryEntry[]>;
  getGlossaryEntryById(id: string, actorUid?: string | null): Promise<GlossaryEntry | undefined>;
  createGlossaryEntry(entry: GlossaryEntry): Promise<GlossaryEntry>;
  updateGlossaryEntry(
    id: string,
    patch: Partial<Omit<GlossaryEntry, 'id' | 'createdAt'>>,
    actorUid?: string | null
  ): Promise<GlossaryEntry | undefined>;
  deleteGlossaryEntry(id: string, actorUid?: string | null): Promise<boolean>;
  importGlossaryEntries(params: {
    actorUid: string;
    items: GlossaryEntryInput[];
  }): Promise<{ importedCount: number; updatedCount: number; entries: GlossaryEntry[] }>;
  getCommunityAlternatives(query?: {
    sourceTerm?: string;
    word?: string;
  }): Promise<CommunityAlternative[]>;
  selectCommunityAlternative(params: {
    alternativeId: string;
    bookId: string | null;
    actorUid?: string | null;
  }): Promise<{ alternative: CommunityAlternative; entry: GlossaryEntry } | undefined>;
  publishAlternativeMeaning(params: {
    sourceTerm: string;
    translation: string;
    bookId: string | null;
    category: GlossaryCategory;
    notes: string;
    sourceLanguage: LanguageCode;
    targetLanguage: LanguageCode;
    makePublic: boolean;
    ownerUid?: string | null;
    caseSensitive?: boolean;
    aliases?: string[];
  }): Promise<{ entry: GlossaryEntry; communityAlternative?: CommunityAlternative }>;
  getSettings(): Promise<UserSettings>;
  updateSettings(patch: Partial<UserSettings>): Promise<UserSettings>;
  getTranslationsForChapter(
    chapterId: string,
    targetLanguage: LanguageCode,
    style: TranslationStyle,
    providerId: string
  ): Promise<Record<string, TranslatedParagraph>>;
  saveTranslations(
    chapterId: string,
    targetLanguage: LanguageCode,
    style: TranslationStyle,
    providerId: string,
    items: TranslatedParagraph[]
  ): Promise<void>;
  invalidateBookTranslations(bookId?: string | null): Promise<void>;
  getMilestones(): Promise<ReadingMilestonesSummary>;
  completeChapter(
    bookId: string,
    chapterId: string
  ): Promise<
    | {
        milestones: ReadingMilestonesSummary;
        newlyUnlockedBadges: MilestoneBadge[];
        book: BookSummary;
      }
    | undefined
  >;
  getNovelRequests(): Promise<NovelRequest[]>;
  getNovelRequest(requestId: string): Promise<NovelRequest | undefined>;
  submitNovelRequest(params: {
    title: string;
    author: string;
    summary: string;
    coverArtUrl: string;
    sourceLanguage: LanguageCode;
    category: BookCategory;
    region: BookRegion;
    workFormat?: WorkFormat;
    submittedByUid: string;
    submittedByName: string;
    sourceUrl?: string;
    sampleRawText?: string;
    sampleChapterTitle?: string;
  }): Promise<NovelRequest>;
  respondToNovelRequestInfo(params: {
    requestId: string;
    responderUid: string;
    responderName: string;
    responderEmail?: string;
    isStaff?: boolean;
    responseNote: string;
    sourceUrl?: string;
    sampleRawText?: string;
    sampleChapterTitle?: string;
  }): Promise<NovelRequest>;
  updateNovelRequestAdmin(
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
  ): Promise<NovelRequest | undefined>;
  publishNovelRequest(
    requestId: string,
    options?: { activeProviderId?: string }
  ): Promise<{ request: NovelRequest; book: BookSummary } | undefined>;
  getWalletAndGoals(
    uid: string,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ wallet: CoinWallet; goals: DailyGoalStatus[] }>;
  getWalletLedger(uid: string, limit?: number): Promise<WalletLedgerEntry[]>;
  claimDailyGoal(
    uid: string,
    goalId: DailyGoalId,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ wallet: CoinWallet; goals: DailyGoalStatus[]; silverAwarded: number }>;
  convertWalletSilverToGold(
    uid: string,
    goldCount: number,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ wallet: CoinWallet; silverSpent: number; goldGained: number }>;
  voteNovelRequest(
    uid: string,
    requestId: string,
    coinType: VoteCoinType,
    amount: number,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ wallet: CoinWallet; request: NovelRequest; priorityDelta: number }>;
  getPublicIdentity(
    uid: string,
    options?: { verifiedUser?: VerifiedFirebaseUser | null }
  ): Promise<PublicIdentityProfile>;
  updatePublicIdentity(params: {
    uid: string;
    username?: string;
    pseudonym?: string;
    epitaph?: string;
    identityMode?: PublicIdentityMode;
    hideRealName?: boolean;
    verifiedUser?: VerifiedFirebaseUser | null;
  }): Promise<PublicIdentityProfile>;
  resolvePublicActorLabel(uid: string, fallbackName?: string | null): Promise<string>;
  isApprovedAdmin(email?: string | null, uid?: string): Promise<boolean>;
  getApprovedAdmins(): Promise<ApprovedAdminEntry[]>;
  addApprovedAdmin(params: {
    email: string;
    displayName?: string;
    addedByEmail: string;
  }): Promise<ApprovedAdminEntry[]>;
  removeApprovedAdmin(email: string): Promise<ApprovedAdminEntry[]>;
  getRecrawlQuota(
    personKey: string,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<RecrawlQuotaStatus>;
  consumeRecrawlAttempt(
    personKey: string,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ allowed: boolean; quota: RecrawlQuotaStatus }>;
  updateChapterFromCrawl(params: {
    bookId: string;
    chapterId: string;
    sourceUrl: string;
    rawText: string;
    title?: string;
  }): Promise<{ book: BookSummary; chapter: Chapter } | undefined>;
  // --- Phase 1 & 2 Administration Console Methods ---
  upsertSignedInUser(user: VerifiedFirebaseUser): Promise<PlatformUserRecord>;
  resolveAdminActor(user: VerifiedFirebaseUser): Promise<ResolvedAdminActor | null>;
  getAdminOverview(): Promise<AdminOverviewStats>;
  listPlatformUsers(filters?: {
    query?: string;
    role?: AdminRoleId | 'all';
    status?: AccountStatus | 'all';
    staffOnly?: boolean;
  }): Promise<PlatformUserRecord[]>;
  getPlatformUser(uidOrEmail: string): Promise<PlatformUserRecord | undefined>;
  moderateUserStatus(params: {
    actor: ResolvedAdminActor;
    targetUid: string;
    nextStatus: AccountStatus;
    reason: string;
    suspensionHours?: number;
    confirmed?: boolean;
  }): Promise<PlatformUserRecord>;
  permanentlyDeleteUser(params: {
    actor: ResolvedAdminActor;
    targetUid: string;
    confirmed: boolean;
    reason?: string;
  }): Promise<AccountDeletionResult>;
  deleteOwnAccount(user: VerifiedFirebaseUser): Promise<AccountDeletionResult>;
  assignUserRoleAndPermissions(params: {
    actor: ResolvedAdminActor;
    targetUid: string;
    role?: AdminRoleId;
    customPermissions?: AdminPermission[];
    revokedPermissions?: AdminPermission[];
  }): Promise<PlatformUserRecord>;
  getRoleDefinitions(): Promise<RoleDefinition[]>;
  updateRoleDefinition(params: {
    actor: ResolvedAdminActor;
    roleId: AdminRoleId;
    defaultPermissions: AdminPermission[];
  }): Promise<RoleDefinition[]>;
  submitModeratorApplication(params: {
    user: VerifiedFirebaseUser;
    requestedRole: 'moderator' | 'publisher' | 'translator';
    statement: string;
    languages: LanguageCode[];
    experience: string;
  }): Promise<ModeratorApplication>;
  listModeratorApplications(status?: ModeratorApplication['status'] | 'all'): Promise<ModeratorApplication[]>;
  reviewModeratorApplication(params: {
    actor: ResolvedAdminActor;
    applicationId: string;
    decision: 'approved' | 'rejected' | 'revoked';
    reviewNotes?: string;
  }): Promise<ModeratorApplication>;
  listModeratorActivity(limit?: number): Promise<ModeratorActivityRecord[]>;
  listAuditLogs(filters?: {
    section?: AdminSectionId | 'auth' | 'public' | 'all';
    outcome?: AuditLogEntry['outcome'] | 'all';
    query?: string;
    limit?: number;
  }): Promise<AuditLogEntry[]>;
  recordAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<AuditLogEntry>;
  // --- Phase 3: Library & Genre Management ---
  listAdminBooks(includeArchived?: boolean): Promise<BookSummary[]>;
  updateBookMetadata(params: {
    actor: ResolvedAdminActor;
    bookId: string;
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
    }>;
  }): Promise<BookSummary>;
  softRemoveBook(params: {
    actor: ResolvedAdminActor;
    bookId: string;
    reason: string;
  }): Promise<BookSummary>;
  restoreAdminBook(params: {
    actor: ResolvedAdminActor;
    bookId: string;
  }): Promise<BookSummary>;
  detectDuplicateBookPairs(): Promise<DuplicateBookCandidate[]>;
  mergeDuplicateBooks(params: {
    actor: ResolvedAdminActor;
    primaryBookId: string;
    duplicateBookId: string;
    confirmed: boolean;
  }): Promise<{
    primaryBook: BookSummary;
    archivedDuplicate: BookSummary;
    appendedChaptersCount: number;
    remappedBookmarksCount: number;
  }>;
  listGenres(): Promise<GenreDefinition[]>;
  createGenre(params: {
    actor: ResolvedAdminActor;
    name: string;
    description?: string;
    localizedNames?: Partial<Record<LanguageCode, string>>;
  }): Promise<GenreDefinition[]>;
  updateGenre(params: {
    actor: ResolvedAdminActor;
    genreId: string;
    patch: Partial<{
      name: string;
      description: string;
      localizedNames: Partial<Record<LanguageCode, string>>;
      isArchived: boolean;
    }>;
  }): Promise<GenreDefinition[]>;
  reorderGenres(actor: ResolvedAdminActor, orderedIds: string[]): Promise<GenreDefinition[]>;
  mergeGenres(params: {
    actor: ResolvedAdminActor;
    sourceGenreId: string;
    targetGenreId: string;
  }): Promise<GenreDefinition[]>;
  removeGenre(actor: ResolvedAdminActor, genreId: string): Promise<GenreDefinition[]>;
  listRegionalCategories(): Promise<RegionalCategoryDefinition[]>;
  createRegionalCategory(params: {
    actor: ResolvedAdminActor;
    name: string;
    type: 'region' | 'language';
    code?: string;
    localizedNames?: Partial<Record<LanguageCode, string>>;
  }): Promise<RegionalCategoryDefinition[]>;
  deleteRegionalCategory(
    actor: ResolvedAdminActor,
    categoryId: string
  ): Promise<RegionalCategoryDefinition[]>;
  // --- Phase 4: Unified Approval Center ---
  reviewNovelRequestAction(params: {
    actor: ResolvedAdminActor;
    requestId: string;
    action: 'approve' | 'reject' | 'request-info' | 'assign-moderator' | 'set-priority' | 'save-notes';
    note?: string;
    priorityLevel?: NovelRequestPriority;
    assignedModeratorUid?: string | null;
  }): Promise<NovelRequest>;
  // --- Phase 5–7: Global Source Directory & RSS Monitoring ---
  listGlobalSources(): Promise<GlobalSourceRecord[]>;
  listPublicGlobalSources(): Promise<PublicGlobalSource[]>;
  upsertGlobalSource(params: {
    actor: ResolvedAdminActor;
    id?: string;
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
  }): Promise<GlobalSourceRecord[]>;
  deleteGlobalSource(actor: ResolvedAdminActor, sourceId: string): Promise<GlobalSourceRecord[]>;
  listRssMonitorState(): Promise<{
    sources: GlobalSourceRecord[];
    logs: RssCheckLogEntry[];
    reviewQueue: RssReviewQueueItem[];
  }>;
  recordRssPollResult(params: {
    sourceId: string;
    ok: boolean;
    responseMs: number;
    parsedItems?: ParsedFeedItem[];
    errorMessage?: string;
    actor?: ResolvedAdminActor;
  }): Promise<{ log: RssCheckLogEntry; newItemsCount: number }>;
  reviewRssQueueItem(params: {
    actor: ResolvedAdminActor;
    itemId: string;
    decision: 'dismiss' | 'queue-for-translation';
  }): Promise<{ item: RssReviewQueueItem; createdRequest?: NovelRequest }>;
  // --- Phase 8: Revenue & Payments ---
  getRevenueOverview(): Promise<{
    providers: PaymentProviderConfig[];
    plans: MembershipPlanRecord[];
    transactions: RevenueTransactionRecord[];
    refunds: RefundRecord[];
  }>;
  updatePaymentProvider(params: {
    actor: ResolvedAdminActor;
    providerId: PaymentProviderId;
    patch: Partial<{
      mode: PaymentProviderConfig['mode'];
      onboardingComplete: boolean;
      webhookVerified: boolean;
      payoutReady: boolean;
      currency: string;
      notes: string;
    }>;
  }): Promise<PaymentProviderConfig[]>;
  upsertMembershipPlan(params: {
    actor: ResolvedAdminActor;
    plan: Partial<MembershipPlanRecord> & { id: string; name: string };
  }): Promise<MembershipPlanRecord[]>;
  issueRefund(params: {
    actor: ResolvedAdminActor;
    transactionId: string;
    reason: string;
    refundMode?: 'sandbox-ledger' | 'external-reference';
    externalRefundRef?: string;
  }): Promise<{ refunds: RefundRecord[]; transactions: RevenueTransactionRecord[] }>;
  // --- Phase 9: Copyright & Safety ---
  getPublicCopyrightContact(): Promise<DesignatedAgentConfig>;
  submitCopyrightComplaint(input: {
    claimantName: string;
    claimantEmail: string;
    rightsHolderOrg?: string;
    targetType: CopyrightComplaint['targetType'];
    targetId: string;
    targetTitle: string;
    workDescription: string;
    infringementDetails: string;
    swornStatement: boolean;
  }): Promise<CopyrightComplaint>;
  getCopyrightWorkspace(): Promise<{
    designatedAgent: DesignatedAgentConfig;
    complaints: CopyrightComplaint[];
    rightsHolders: RightsHolderRecord[];
  }>;
  updateDesignatedAgent(
    actor: ResolvedAdminActor,
    patch: Partial<DesignatedAgentConfig>
  ): Promise<DesignatedAgentConfig>;
  processCopyrightComplaint(params: {
    actor: ResolvedAdminActor;
    complaintId: string;
    action: 'investigate' | 'restrict-target' | 'log-counter-notice' | 'resolve' | 'dismiss';
    note?: string;
    counterNoticeText?: string;
    confirmed?: boolean;
  }): Promise<{
    complaint: CopyrightComplaint;
    complaints: CopyrightComplaint[];
    rightsHolders: RightsHolderRecord[];
  }>;
  upsertRightsHolder(params: {
    actor: ResolvedAdminActor;
    id?: string;
    name: string;
    contactEmail: string;
    organization: string;
    verified: boolean;
    notes: string;
  }): Promise<RightsHolderRecord[]>;
  // --- Phase 10: Analytics, System Health, Backups, Platform Settings & Abuse ---
  getAnalyticsSummary(): Promise<PlatformAnalyticsSummary>;
  getSystemHealthSnapshot(): Promise<{
    uptimeSeconds: number;
    memoryMb: number;
    booksCount: number;
    sourcesCount: number;
    failingSourcesCount: number;
    translationJobs: TranslationJobRecord[];
  }>;
  retryTranslationJob(actor: ResolvedAdminActor, jobId: string): Promise<TranslationJobRecord[]>;
  exportDatabaseSnapshot(actor: ResolvedAdminActor): Promise<DatabaseSchema>;
  restoreDatabaseSnapshot(params: {
    actor: ResolvedAdminActor;
    snapshot: DatabaseSchema;
    confirmed: boolean;
  }): Promise<{ booksCount: number; usersCount: number }>;
  getPlatformSettings(): Promise<PlatformSettingsConfig>;
  updatePlatformSettings(
    actor: ResolvedAdminActor,
    patch: Partial<PlatformSettingsConfig>
  ): Promise<PlatformSettingsConfig>;
  listAbuseReports(): Promise<AbuseReport[]>;
  submitAbuseReport(input: {
    reporterUid: string;
    reporterEmail: string;
    targetType: AbuseReport['targetType'];
    targetId: string;
    reason: string;
    details: string;
  }): Promise<AbuseReport>;
  resolveAbuseReport(params: {
    actor: ResolvedAdminActor;
    reportId: string;
    status: 'reviewing' | 'resolved' | 'dismissed';
    resolutionNote?: string;
  }): Promise<AbuseReport[]>;
  isActorModerationBlocked(uid: string): Promise<{ blocked: boolean; reason?: string }>;
  getModerationWorkspace(): Promise<{
    policy: ContentModerationPolicy;
    incidents: ModerationIncidentRecord[];
    bannedUsers: PlatformUserRecord[];
    bannedActorIds: string[];
  }>;
  unbanModerationActor(params: {
    actor: ResolvedAdminActor;
    targetUid: string;
    reason?: string;
  }): Promise<{ ok: true }>;
  // --- Prompt 4: Community Tags, Red/Blue Sentiment, Taste & Adult Gate ---
  listCommunityTags(includeAllStatuses?: boolean): Promise<CommunityTag[]>;
  listWorkTagAssignments(bookId?: string): Promise<WorkTagAssignment[]>;
  suggestCommunityTag(params: {
    uid: string;
    displayName: string;
    label: string;
    family: TagFamily;
    description: string;
    aliases?: string[];
    isContentWarning?: boolean;
    requestedAdultExplicit?: boolean;
    bookId?: string;
    autoApply?: boolean;
  }): Promise<CommunityTag>;
  suggestAndApplyTagToBook(params: {
    bookId: string;
    uid: string;
    displayName: string;
    label: string;
    family: TagFamily;
    description: string;
    aliases?: string[];
    isContentWarning?: boolean;
    requestedAdultExplicit?: boolean;
  }): Promise<{
    tag: CommunityTag;
    assignments: WorkTagAssignment[];
    tags: CommunityTag[];
  }>;
  applyTagToWork(params: {
    bookId: string;
    tagId: string;
    uid: string;
  }): Promise<WorkTagAssignment[]>;
  voteOnWorkTag(params: {
    bookId: string;
    tagId: string;
    uid: string;
    vote: TagSentimentVote | null;
  }): Promise<WorkTagAssignment>;
  reportWorkTag(params: {
    bookId: string;
    tagId: string;
    uid: string;
    email: string;
    reason: string;
  }): Promise<TagReport>;
  listSimilarBooks(bookId: string): Promise<SimilarBookRecommendation[]>;
  addSimilarBook(params: {
    bookId: string;
    similarBookId: string;
    reason: string;
    uid: string;
    displayName: string;
  }): Promise<SimilarBookRecommendation[]>;
  voteSimilarBook(params: {
    bookId: string;
    recId: string;
    uid: string;
  }): Promise<SimilarBookRecommendation[]>;
  getTasteProfile(uid: string): Promise<TasteSurveyProfile>;
  updateTasteProfile(params: {
    uid: string;
    tagReactions?: Record<string, TasteReaction>;
    categoryReactions?: Record<string, TasteReaction>;
    completed?: boolean;
  }): Promise<TasteSurveyProfile>;
  resetTasteProfile(uid: string): Promise<TasteSurveyProfile>;
  recordAdultGateAttestation(params: {
    selfAttested: boolean;
    showExplicitContent: boolean;
  }): Promise<UserSettings>;
  listAdminTagData(): Promise<{ tags: CommunityTag[]; reports: TagReport[] }>;
  moderateCommunityTag(params: {
    actor: ResolvedAdminActor;
    tagId: string;
    status: TagModerationStatus;
  }): Promise<CommunityTag[]>;
  updateAdminCommunityTag(params: {
    actor: ResolvedAdminActor;
    tagId: string;
    patch: Partial<{
      label: string;
      family: TagFamily;
      description: string;
      aliases: string[];
      localizedNames: Partial<Record<LanguageCode, string>>;
      isContentWarning: boolean;
      isSensitive: boolean;
      isAdultExplicit: boolean;
    }>;
  }): Promise<CommunityTag[]>;
  mergeCommunityTags(params: {
    actor: ResolvedAdminActor;
    sourceTagId: string;
    targetTagId: string;
  }): Promise<CommunityTag[]>;
  resolveTagReport(params: {
    actor: ResolvedAdminActor;
    reportId: string;
    decision: 'resolved' | 'dismissed';
    removeAssignment?: boolean;
  }): Promise<{ reports: TagReport[]; assignments: WorkTagAssignment[] }>;
  // --- Prompt 5: Community Chat, Groups, DMs & Opt-in Bots ---
  getCommunityOverview(uid: string | null): Promise<{
    groups: ChatGroup[];
    dmThreads: DirectMessageThread[];
    privacySettings: ChatPrivacySettings;
    botPrefs: ChatBotPreference[];
    notificationPrefs: ChatNotificationPrefs;
    notifications: UserNotificationItem[];
  }>;
  createChatGroup(params: {
    uid: string;
    displayName: string;
    name: string;
    description: string;
    visibility: ChatGroupVisibility;
    bookId?: string | null;
    slowModeSeconds?: number;
  }): Promise<ChatGroup>;
  joinChatGroup(params: {
    groupId: string;
    uid: string;
    displayName: string;
    note?: string;
    inviteCode?: string;
  }): Promise<{ group: ChatGroup; joined: boolean; pendingRequest: boolean }>;
  leaveChatGroup(groupId: string, uid: string): Promise<ChatGroup>;
  reviewGroupJoinRequest(params: {
    groupId: string;
    requestId: string;
    actorUid: string;
    decision: 'approved' | 'rejected';
  }): Promise<ChatGroup>;
  updateGroupMemberRole(params: {
    groupId: string;
    actorUid: string;
    targetUid: string;
    role: ChatMemberRole | 'kick';
  }): Promise<ChatGroup>;
  listGroupMessages(
    groupId: string,
    viewerUid?: string | null,
    isStaff?: boolean
  ): Promise<ChatMessage[]>;
  sendGroupMessage(params: {
    groupId: string;
    uid: string;
    displayName: string;
    text: string;
    bookId?: string | null;
    chapterNumber?: number | null;
    isSpoilerTagged?: boolean;
    replyToMessageId?: string | null;
    bookShare?: ChatBookSharePayload | null;
  }): Promise<ChatMessage>;
  mutateGroupMessage(params: {
    groupId: string;
    messageId: string;
    uid: string;
    action: 'edit' | 'delete' | 'pin' | 'unpin' | 'react';
    text?: string;
    emoji?: string;
  }): Promise<{ group: ChatGroup; messages: ChatMessage[] }>;
  listDmMessages(threadId: string, uid: string): Promise<DirectMessageItem[]>;
  sendDirectMessage(params: {
    senderUid: string;
    senderName: string;
    recipientUid?: string;
    recipientName?: string;
    threadId?: string;
    text: string;
    bookShare?: ChatBookSharePayload | null;
  }): Promise<{ thread: DirectMessageThread; message: DirectMessageItem }>;
  respondToDmThread(params: {
    threadId: string;
    uid: string;
    action: 'accept' | 'decline' | 'mute' | 'unmute' | 'archive' | 'unarchive';
  }): Promise<{ thread: DirectMessageThread; privacySettings: ChatPrivacySettings }>;
  updateChatPrivacySettings(
    uid: string,
    patch: Partial<{
      whoCanMessageMe: DmPrivacyWho;
      blockUid: string;
      unblockUid: string;
    }>
  ): Promise<ChatPrivacySettings>;
  updateBotPreference(params: {
    uid: string;
    botId: ChatBotId;
    optedIn?: boolean;
    muted?: boolean;
    allowReadTaste?: boolean;
  }): Promise<ChatBotPreference[]>;
  askCommunityBot(params: {
    uid: string;
    botId: ChatBotId;
    prompt: string;
  }): Promise<{ reply: string; notifications: UserNotificationItem[] }>;
  updateChatNotificationPrefs(
    uid: string,
    patch: Partial<ChatNotificationPrefs>
  ): Promise<ChatNotificationPrefs>;
  markUserNotificationsRead(uid: string, notificationId?: string): Promise<UserNotificationItem[]>;
  listLiveChatChannels(): Promise<LiveChatChannel[]>;
  listLiveChatMessages(channelId: string, viewerUid?: string | null): Promise<LiveChatMessage[]>;
  postLiveChatMessage(params: {
    channelId: string;
    uid: string;
    displayName?: string | null;
    text: string;
    replyToMessageId?: string | null;
  }): Promise<LiveChatMessage>;
  toggleLiveChatReaction(params: {
    channelId: string;
    messageId: string;
    uid: string;
    emoji: string;
  }): Promise<LiveChatMessage>;
  listPageComments(params: {
    bookId: string;
    chapterId?: string;
    kind?: PageCommentKind | 'all';
  }): Promise<PageCommentRecord[]>;
  createPageComment(params: {
    bookId: string;
    chapterId: string;
    chapterNumber: number;
    kind: PageCommentKind;
    targetType: PageCommentTargetType;
    paragraphId?: string | null;
    paragraphIndex?: number | null;
    sentenceIndex?: number | null;
    targetExcerpt?: string | null;
    rating?: number | null;
    authorUid: string;
    authorName: string;
    text: string;
  }): Promise<PageCommentRecord>;
  votePageComment(params: {
    bookId: string;
    commentId: string;
    uid: string;
    vote: 'up' | 'down';
  }): Promise<PageCommentRecord>;
  replyToPageComment(params: {
    bookId: string;
    commentId: string;
    authorUid: string;
    authorName: string;
    text: string;
  }): Promise<PageCommentRecord>;
  votePageCommentReply(params: {
    bookId: string;
    commentId: string;
    replyId: string;
    uid: string;
    vote: 'up' | 'down';
  }): Promise<PageCommentRecord>;

  // --- V6: 4-Layer Taxonomy, Library Shelves/Collections, Virtual Gifts & Guilds ---
  getTaxonomy(): Promise<{
    universalGenres: UniversalGenreRecord[];
    culturalSubgenres: CulturalSubgenreRecord[];
    tropeTags: TropeTagRecord[];
    countryOrigins: CountryOriginRecord[];
    regionGroupings: RegionGroupingRecord[];
  }>;
  createUniversalGenre(params: {
    actor: ResolvedAdminActor;
    name: string;
    description: string;
  }): Promise<UniversalGenreRecord[]>;
  createCulturalSubgenre(params: {
    actor: ResolvedAdminActor;
    name: string;
    traditionRegion: string;
    countryCodes: string[];
    description: string;
    universalGenreIds: string[];
  }): Promise<CulturalSubgenreRecord[]>;
  promoteCulturalSubgenre(params: {
    actor: ResolvedAdminActor;
    subgenreId: string;
  }): Promise<CulturalSubgenreRecord[]>;
  createTropeTag(params: {
    actor: ResolvedAdminActor;
    label: string;
    family: TropeTagRecord['family'];
    description: string;
  }): Promise<TropeTagRecord[]>;

  getUserLibraryState(uid: string): Promise<{
    shelves: UserBookShelfEntry[];
    collections: UserBookCollection[];
  }>;
  setBookShelf(params: {
    uid: string;
    bookId: string;
    shelf: LibraryShelfId | null;
  }): Promise<UserBookShelfEntry[]>;
  upsertBookCollection(params: {
    uid: string;
    collectionId?: string;
    name: string;
    description?: string;
    bookIds: string[];
  }): Promise<UserBookCollection[]>;
  deleteBookCollection(uid: string, collectionId: string): Promise<UserBookCollection[]>;

  listGiftCatalog(): Promise<VirtualGiftItem[]>;
  listUserGifts(uid: string): Promise<GiftTransactionRecord[]>;
  sendVirtualGift(params: {
    uid: string;
    senderName: string;
    recipientType: 'user' | 'author' | 'guild';
    recipientId: string;
    recipientName: string;
    giftId: VirtualGiftId;
    message?: string;
    idempotencyKey: string;
    contextGroupId?: string | null;
    contextGuildId?: string | null;
    contextBookId?: string | null;
    verifiedUser?: VerifiedFirebaseUser | null;
  }): Promise<{
    transaction: GiftTransactionRecord;
    wallet: CoinWallet;
    deduplicated: boolean;
  }>;

  listGuilds(viewerUid?: string | null): Promise<GuildRecord[]>;
  getGuild(guildId: string, viewerUid?: string | null): Promise<GuildRecord | undefined>;
  createGuild(params: {
    uid: string;
    displayName: string;
    name: string;
    crest?: string;
    motto?: string;
    description: string;
    visibility: GuildMembershipVisibility;
    focusCountryCodes?: string[];
    focusSubgenreIds?: string[];
  }): Promise<GuildRecord>;
  joinGuild(params: {
    guildId: string;
    uid: string;
    displayName: string;
    note?: string;
    inviteCode?: string;
  }): Promise<{ guild: GuildRecord; joined: boolean; pendingRequest: boolean }>;
  reviewGuildJoinRequest(params: {
    guildId: string;
    requestId: string;
    actorUid: string;
    decision: 'approved' | 'rejected';
  }): Promise<GuildRecord>;
  postGuildChannelMessage(params: {
    guildId: string;
    channelId: string;
    uid: string;
    displayName: string;
    text: string;
    bookShare?: ChatBookSharePayload | null;
  }): Promise<GuildRecord>;
  pinGuildSharedBook(params: {
    guildId: string;
    actorUid: string;
    bookId: string;
    remove?: boolean;
  }): Promise<GuildRecord>;
  startGuildElection(params: {
    guildId: string;
    actorUid: string;
    title: string;
    targetRole: GuildElection['targetRole'];
    kind: GuildElection['kind'];
    quorumPercent?: number;
    candidateUids: string[];
    targetUid?: string | null;
  }): Promise<GuildRecord>;
  castGuildSecretBallot(params: {
    guildId: string;
    electionId: string;
    voterUid: string;
    candidateUid: string;
  }): Promise<GuildRecord>;
  closeGuildElection(params: {
    guildId: string;
    electionId: string;
    actorUid: string;
  }): Promise<{
    guild: GuildRecord;
    tally: ReturnType<typeof tallyGuildElection>;
  }>;
  donateToGuildTreasury(params: {
    guildId: string;
    uid: string;
    displayName: string;
    coinType: 'gold' | 'silver';
    amount: number;
    verifiedUser?: VerifiedFirebaseUser | null;
  }): Promise<{ guild: GuildRecord; wallet: CoinWallet }>;
  createGuildProposal(params: {
    guildId: string;
    uid: string;
    displayName: string;
    kind: GuildProposalKind;
    title: string;
    description: string;
    amountGold?: number;
    amountSilver?: number;
    cosmeticPresetId?: string | null;
    quorumPercent?: number;
  }): Promise<GuildRecord>;
  voteGuildProposal(params: {
    guildId: string;
    proposalId: string;
    uid: string;
    vote: 'yes' | 'no';
  }): Promise<GuildRecord>;
  executeGuildProposal(params: {
    guildId: string;
    proposalId: string;
    actorUid: string;
  }): Promise<GuildRecord>;
  equipGuildCosmetic(params: {
    guildId: string;
    actorUid: string;
    cosmeticPresetId: string | null;
  }): Promise<GuildRecord>;
  createGuildMeeting(params: {
    guildId: string;
    actorUid: string;
    title: string;
    agenda: string;
    bookId?: string | null;
    chapterNumber?: number | null;
    scheduledFor: string;
  }): Promise<GuildRecord>;
  rsvpGuildMeeting(params: {
    guildId: string;
    meetingId: string;
    uid: string;
  }): Promise<GuildRecord>;
}

function toSummary(book: Book): BookSummary {
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    authorOriginal: book.authorOriginal,
    coverArtUrl: book.coverArtUrl,
    sourceLanguage: book.sourceLanguage,
    originalLanguage: book.originalLanguage ?? book.sourceLanguage,
    availableTranslationLanguages: book.availableTranslationLanguages ?? ['en'],
    sourceType: book.sourceType,
    sourceUrl: book.sourceUrl,
    submittedByUid: book.submittedByUid,
    category: book.category,
    region: book.region,
    workFormat: book.workFormat ?? 'webnovel',
    genreIds: book.genreIds,
    universalGenreIds: book.universalGenreIds,
    culturalSubgenreIds: book.culturalSubgenreIds,
    tropeIds: book.tropeIds,
    countryOfOriginCode: book.countryOfOriginCode,
    completionStatus: book.completionStatus ?? 'ongoing',
    visibility: book.visibility ?? 'public',
    workRights: book.workRights ?? 'sample',
    popularityScore: book.popularityScore,
    publishedDate: book.publishedDate,
    isNewRelease: book.isNewRelease,
    isFeatured: book.isFeatured,
    isRecommended: book.isRecommended,
    catalogStatus: book.catalogStatus ?? 'published',
    removedAt: book.removedAt ?? null,
    removalReason: book.removalReason,
    authorizationNote: book.authorizationNote,
    synopsis: book.synopsis,
    chapterCount: book.chapters.length,
    totalWords: book.chapters.reduce((sum, ch) => sum + ch.wordCount, 0),
    progress: book.progress,
    chaptersMeta: book.chapters.map((ch) => ({
      id: ch.id,
      chapterNumber: ch.chapterNumber,
      title: ch.title,
      wordCount: ch.wordCount,
    })),
    createdAt: book.createdAt,
    updatedAt: book.updatedAt,
  };
}

function enrichSummariesWithRatings(
  summaries: BookSummary[],
  pageComments: PageCommentRecord[] = []
): BookSummary[] {
  const ratingsByBook = new Map<string, { sum: number; count: number }>();
  for (const comment of pageComments) {
    if (
      comment.kind === 'review' &&
      typeof comment.rating === 'number' &&
      Number.isFinite(comment.rating)
    ) {
      const current = ratingsByBook.get(comment.bookId) ?? { sum: 0, count: 0 };
      current.sum += comment.rating;
      current.count += 1;
      ratingsByBook.set(comment.bookId, current);
    }
  }
  return summaries.map((summary) => {
    const ratingStats = ratingsByBook.get(summary.id);
    return {
      ...summary,
      averageRating:
        ratingStats && ratingStats.count > 0
          ? Number((ratingStats.sum / ratingStats.count).toFixed(1))
          : null,
      ratingCount: ratingStats?.count ?? 0,
    };
  });
}

export class JsonFileRepository implements DataRepository {
  private readonly filePath: string;
  private cache: DatabaseSchema | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath = path.resolve(process.cwd(), 'data', 'GLITR-reader.json')) {
    this.filePath = filePath;
  }

  private async load(): Promise<DatabaseSchema> {
    if (this.cache) return this.cache;

    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const seeded = createSeedDatabase();
      const culturalSubgenres = parsed.culturalSubgenres?.length
        ? parsed.culturalSubgenres
        : createSeedCulturalSubgenres();
      const rawBooks = parsed.books ?? seeded.books;
      const migratedBooks: Book[] = rawBooks.map((b) =>
        backfillBookTaxonomy(
          {
            ...b,
            coverArtUrl: b.coverArtUrl || DEFAULT_SEED_COVERS[b.id],
            category: b.category ?? 'Mystery & Archive',
            region: b.region ?? 'Global',
            popularityScore: b.popularityScore ?? 500,
            publishedDate:
              b.publishedDate ?? (b.createdAt ? b.createdAt.slice(0, 10) : '2026-11-15'),
            isNewRelease: b.isNewRelease ?? false,
          },
          culturalSubgenres
        )
      );
      const todayDate = new Date().toISOString().slice(0, 10);
      const fallbackStats: ReadingStats = seeded.readingStats ?? {
        completedChapterKeys: [],
        activeDates: [todayDate],
        currentStreak: 1,
        longestStreak: 1,
        lastActiveDate: todayDate,
        unlockedBadgeDates: {},
      };
      const readingStats: ReadingStats = {
        completedChapterKeys:
          parsed.readingStats?.completedChapterKeys ?? fallbackStats.completedChapterKeys,
        activeDates: parsed.readingStats?.activeDates ?? fallbackStats.activeDates,
        currentStreak: parsed.readingStats?.currentStreak ?? fallbackStats.currentStreak,
        longestStreak: parsed.readingStats?.longestStreak ?? fallbackStats.longestStreak,
        lastActiveDate:
          parsed.readingStats?.lastActiveDate !== undefined
            ? parsed.readingStats.lastActiveDate
            : fallbackStats.lastActiveDate,
        unlockedBadgeDates:
          parsed.readingStats?.unlockedBadgeDates ?? fallbackStats.unlockedBadgeDates,
      };
      const approvedAdminsRaw = parsed.approvedAdmins ?? seeded.approvedAdmins ?? [];
      const hasOwner = approvedAdminsRaw.some((a) => isBootstrappedOwnerEmail(a.email));
      const approvedAdmins: ApprovedAdminEntry[] = hasOwner
        ? approvedAdminsRaw
        : [...(seeded.approvedAdmins ?? []), ...approvedAdminsRaw];

      const roleDefinitions = parsed.roleDefinitions?.length
        ? parsed.roleDefinitions
        : createDefaultRoleDefinitions();

      const platformUsers: PlatformUserRecord[] = parsed.platformUsers?.length
        ? parsed.platformUsers
        : seeded.platformUsers ?? [];

      // Keep approvedAdmins and platformUsers owner/staff entries aligned on load
      for (const adminEntry of approvedAdmins) {
        const cleanEmail = adminEntry.email.trim().toLowerCase();
        const existingUser = platformUsers.find(
          (u) => u.email.trim().toLowerCase() === cleanEmail || (adminEntry.uid && u.uid === adminEntry.uid)
        );
        if (!existingUser) {
          const ts = adminEntry.createdAt || new Date().toISOString();
          platformUsers.push({
            uid: adminEntry.uid || `staff-${crypto.createHash('sha1').update(cleanEmail).digest('hex').slice(0, 10)}`,
            email: cleanEmail,
            displayName: adminEntry.displayName || generateAnonymousHandle(cleanEmail),
            emailVerified: true,
            role: isBootstrappedOwnerEmail(cleanEmail) ? 'owner' : adminEntry.role || 'publisher',
            customPermissions: [],
            revokedPermissions: [],
            accountStatus: 'active',
            suspensionUntil: null,
            statusReason: '',
            moderatedByEmail: adminEntry.addedByEmail,
            moderatedAt: ts,
            deletedAt: null,
            restoredAt: null,
            createdAt: ts,
            updatedAt: ts,
            lastActiveAt: ts,
          });
        } else if (isBootstrappedOwnerEmail(cleanEmail)) {
          existingUser.role = 'owner';
          existingUser.accountStatus = 'active';
          existingUser.deletedAt = null;
          existingUser.suspensionUntil = null;
        }
      }

      const defaultGenres = createDefaultGenres();
      const loadedGenres = parsed.genres?.length ? parsed.genres : [];
      const loadedGenreIds = new Set(loadedGenres.map((g) => g.id));
      const mergedGenres = [
        ...loadedGenres,
        ...defaultGenres.filter((g) => !loadedGenreIds.has(g.id)),
      ];

      const defaultRegionalCategories = createDefaultRegionalCategories();
      const loadedReg = parsed.regionalCategories?.length ? parsed.regionalCategories : [];
      const loadedRegIds = new Set(loadedReg.map((c) => c.id));
      const mergedRegionalCategories = [
        ...loadedReg,
        ...defaultRegionalCategories.filter((c) => !loadedRegIds.has(c.id)),
      ];

      const defaultTags = createSeedCommunityTags();
      const loadedTags = parsed.communityTags?.length ? parsed.communityTags : [];
      const loadedTagIds = new Set(loadedTags.map((t) => t.id));
      const mergedCommunityTags = [
        ...loadedTags,
        ...defaultTags.filter((t) => !loadedTagIds.has(t.id)),
      ];

      const defaultUniversalGenres = createSeedUniversalGenres();
      const loadedUniversal = parsed.universalGenres?.length ? parsed.universalGenres : [];
      const loadedUniversalIds = new Set(loadedUniversal.map((ug) => ug.id));
      const mergedUniversalGenres = [
        ...loadedUniversal,
        ...defaultUniversalGenres.filter((ug) => !loadedUniversalIds.has(ug.id)),
      ];

      const defaultTropeTags = createSeedTropeTags();
      const loadedTropes = parsed.tropeTags?.length ? parsed.tropeTags : [];
      const loadedTropeIds = new Set(loadedTropes.map((tr) => tr.id));
      const mergedTropeTags = [
        ...loadedTropes,
        ...defaultTropeTags.filter((tr) => !loadedTropeIds.has(tr.id)),
      ];

      const merged: DatabaseSchema = {
        version: 6,
        books: migratedBooks,
        bookmarks: parsed.bookmarks ?? seeded.bookmarks,
        glossary: (parsed.glossary ?? seeded.glossary).map((g) => ({
          ...g,
          ownerUid: g.ownerUid ?? null,
          aliases: Array.isArray(g.aliases) ? g.aliases : [],
          isPublic: g.isPublic ?? false,
        })),
        hiddenStarterGlossaryIdsByUid: parsed.hiddenStarterGlossaryIdsByUid ?? {},
        communityAlternatives: parsed.communityAlternatives ?? seeded.communityAlternatives,
        translations: parsed.translations ?? {},
        settings: {
          ...seeded.settings,
          ...(parsed.settings ?? {}),
          accessibility: mergeAccessibilitySettings(parsed.settings?.accessibility),
          adultContentGate: {
            ...DEFAULT_ADULT_CONTENT_GATE,
            ...(parsed.settings?.adultContentGate ?? {}),
          },
        },
        readingStats,
        novelRequests: parsed.novelRequests ?? seeded.novelRequests ?? [],
        wallets: parsed.wallets ?? {},
        walletLedger: parsed.walletLedger ?? seeded.walletLedger ?? [],
        approvedAdmins,
        recrawlUsage: parsed.recrawlUsage ?? {},
        platformUsers,
        roleDefinitions,
        moderatorApplications: parsed.moderatorApplications ?? seeded.moderatorApplications ?? [],
        moderatorActivity: parsed.moderatorActivity ?? seeded.moderatorActivity ?? [],
        auditLogs: parsed.auditLogs ?? seeded.auditLogs ?? [],
        genres: mergedGenres,
        regionalCategories: mergedRegionalCategories,
        universalGenres: mergedUniversalGenres,
        culturalSubgenres,
        tropeTags: mergedTropeTags,
        countryOrigins: parsed.countryOrigins?.length
          ? parsed.countryOrigins
          : createSeedCountryOrigins(),
        regionGroupings: parsed.regionGroupings?.length
          ? parsed.regionGroupings
          : createSeedRegionGroupings(),
        userBookShelves: parsed.userBookShelves ?? [],
        userBookCollections: parsed.userBookCollections ?? [],
        giftCatalog: parsed.giftCatalog?.length ? parsed.giftCatalog : VIRTUAL_GIFT_CATALOG,
        giftTransactions: parsed.giftTransactions ?? [],
        giftIdempotencyKeys: parsed.giftIdempotencyKeys ?? [],
        guilds: parsed.guilds?.length ? parsed.guilds : createSeedGuilds(),
        globalSources: parsed.globalSources ?? seeded.globalSources,
        rssCheckLogs: parsed.rssCheckLogs ?? seeded.rssCheckLogs ?? [],
        rssReviewQueue: parsed.rssReviewQueue ?? seeded.rssReviewQueue ?? [],
        paymentProviders: parsed.paymentProviders ?? seeded.paymentProviders,
        membershipPlans: parsed.membershipPlans ?? seeded.membershipPlans,
        revenueTransactions: parsed.revenueTransactions ?? seeded.revenueTransactions ?? [],
        refunds: parsed.refunds ?? seeded.refunds ?? [],
        rightsHolders: parsed.rightsHolders ?? seeded.rightsHolders ?? [],
        copyrightComplaints: parsed.copyrightComplaints ?? seeded.copyrightComplaints ?? [],
        designatedAgent: parsed.designatedAgent ?? seeded.designatedAgent,
        abuseReports: parsed.abuseReports ?? seeded.abuseReports ?? [],
        platformSettings: parsed.platformSettings ?? seeded.platformSettings,
        translationJobs: parsed.translationJobs ?? seeded.translationJobs ?? [],
        communityTags: mergedCommunityTags,
        workTagAssignments: parsed.workTagAssignments ?? createSeedWorkTagAssignments(),
        tagReports: parsed.tagReports ?? [],
        tasteSurveys: parsed.tasteSurveys ?? {},
        tagVoteTimestamps: parsed.tagVoteTimestamps ?? {},
        chatGroups: parsed.chatGroups?.length ? parsed.chatGroups : createSeedChatGroups(),
        chatMessages: parsed.chatMessages?.length ? parsed.chatMessages : createSeedChatMessages(),
        liveChatMessages: parsed.liveChatMessages?.length
          ? parsed.liveChatMessages
          : createSeedLiveChatMessages(),
        dmThreads: parsed.dmThreads ?? [],
        dmMessages: parsed.dmMessages ?? [],
        chatPrivacyByUid: parsed.chatPrivacyByUid ?? {},
        chatBotPrefsByUid: parsed.chatBotPrefsByUid ?? {},
        chatNotificationPrefsByUid: parsed.chatNotificationPrefsByUid ?? {},
        userNotifications: parsed.userNotifications ?? [],
        pageComments: parsed.pageComments?.length ? parsed.pageComments : createSeedPageComments(),
      };
      this.cache = merged;
      return merged;
    } catch {
      const seeded = createSeedDatabase();
      const culturalSubgenres = createSeedCulturalSubgenres();
      seeded.version = 6;
      seeded.books = seeded.books.map((b) => backfillBookTaxonomy(b, culturalSubgenres));
      seeded.universalGenres = createSeedUniversalGenres();
      seeded.culturalSubgenres = culturalSubgenres;
      seeded.tropeTags = createSeedTropeTags();
      seeded.countryOrigins = createSeedCountryOrigins();
      seeded.regionGroupings = createSeedRegionGroupings();
      seeded.userBookShelves = [];
      seeded.userBookCollections = [];
      seeded.giftCatalog = VIRTUAL_GIFT_CATALOG;
      seeded.giftTransactions = [];
      seeded.giftIdempotencyKeys = [];
      seeded.guilds = createSeedGuilds();
      this.cache = seeded;
      await this.persist(seeded);
      return seeded;
    }
  }

  private async persist(data: DatabaseSchema): Promise<void> {
    this.cache = data;
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      await fs.writeFile(this.filePath, JSON.stringify(data, null, 2), 'utf-8');
    });
    await this.writeQueue;
  }

  canUserViewBook(book: Book, viewerUid?: string | null, isStaff = false): boolean {
    if (book.catalogStatus === 'removed' && !isStaff) {
      return false;
    }
    if (book.visibility === 'private') {
      if (isStaff) return true;
      return Boolean(viewerUid && book.submittedByUid && book.submittedByUid === viewerUid);
    }
    return true;
  }

  async getBooks(viewerUid?: string | null, isStaff = false): Promise<BookSummary[]> {
    const db = await this.load();
    const summaries = [...db.books]
      .filter(
        (b) =>
          b.catalogStatus !== 'removed' &&
          b.catalogStatus !== 'archived' &&
          this.canUserViewBook(b, viewerUid, isStaff)
      )
      .sort((a, b) => b.progress.lastReadAt.localeCompare(a.progress.lastReadAt))
      .map(toSummary);
    return enrichSummariesWithRatings(summaries, db.pageComments);
  }

  async getBook(bookId: string): Promise<Book | undefined> {
    const db = await this.load();
    return db.books.find((b) => b.id === bookId);
  }

  async createBook(book: Book): Promise<Book> {
    const db = await this.load();
    db.books.unshift(book);
    await this.persist(db);
    return book;
  }

  async deleteBook(bookId: string): Promise<boolean> {
    const db = await this.load();
    const prevCount = db.books.length;
    db.books = db.books.filter((b) => b.id !== bookId);
    if (db.books.length === prevCount) return false;
    db.bookmarks = db.bookmarks.filter((bm) => bm.bookId !== bookId);
    db.glossary = db.glossary.filter((g) => g.bookId !== bookId);
    for (const key of Object.keys(db.translations)) {
      if (key.startsWith(`${bookId}-`)) {
        delete db.translations[key];
      }
    }
    await this.persist(db);
    return true;
  }

  async getChapter(bookId: string, chapterId: string): Promise<Chapter | undefined> {
    const book = await this.getBook(bookId);
    if (!book) return undefined;
    return book.chapters.find((ch) => ch.id === chapterId);
  }

  private ensureStats(db: DatabaseSchema): ReadingStats {
    if (!db.readingStats) {
      const todayDate = new Date().toISOString().slice(0, 10);
      db.readingStats = {
        completedChapterKeys: [],
        activeDates: [todayDate],
        currentStreak: 1,
        longestStreak: 1,
        lastActiveDate: todayDate,
        unlockedBadgeDates: {},
      };
    }
    return db.readingStats;
  }

  private syncUnlockedBadgeDates(
    db: DatabaseSchema,
    nowIso: string
  ): {
    milestones: ReadingMilestonesSummary;
    newlyUnlockedBadges: MilestoneBadge[];
  } {
    const stats = this.ensureStats(db);
    const summaries = db.books.map(toSummary);
    const dateStr = nowIso.slice(0, 10);
    const initial = computeReadingMilestones(stats, summaries, dateStr);
    const newlyUnlockedBadges: MilestoneBadge[] = [];

    for (const badge of initial.badges) {
      if (badge.unlocked && !stats.unlockedBadgeDates[badge.id]) {
        stats.unlockedBadgeDates[badge.id] = nowIso;
        newlyUnlockedBadges.push({ ...badge, unlockedAt: nowIso });
      }
    }

    const milestones = computeReadingMilestones(stats, summaries, dateStr);
    return { milestones, newlyUnlockedBadges };
  }

  async updateProgress(
    bookId: string,
    chapterId: string,
    paragraphIndex: number
  ): Promise<BookSummary | undefined> {
    const db = await this.load();
    const book = db.books.find((b) => b.id === bookId);
    if (!book) return undefined;
    const chapter = book.chapters.find((ch) => ch.id === chapterId);
    if (!chapter) return undefined;

    const now = new Date().toISOString();
    const clampedIndex = Math.max(
      0,
      Math.min(paragraphIndex, Math.max(0, chapter.paragraphs.length - 1))
    );
    book.progress = {
      chapterId: chapter.id,
      chapterNumber: chapter.chapterNumber,
      paragraphIndex: clampedIndex,
      percentComplete: calculateBookPercentComplete(book.chapters, chapter.id, clampedIndex),
      lastReadAt: now,
    };
    book.updatedAt = now;

    const isAtChapterEnd =
      chapter.paragraphs.length > 0 && clampedIndex >= chapter.paragraphs.length - 1;
    db.readingStats = recordReadingActivity(this.ensureStats(db), {
      dateStr: now.slice(0, 10),
      completedChapterKey: isAtChapterEnd ? `${book.id}:${chapter.id}` : undefined,
      nowIso: now,
    });
    this.syncUnlockedBadgeDates(db, now);

    await this.persist(db);
    return toSummary(book);
  }

  async getMilestones(): Promise<ReadingMilestonesSummary> {
    const db = await this.load();
    const now = new Date().toISOString();
    const { milestones, newlyUnlockedBadges } = this.syncUnlockedBadgeDates(db, now);
    if (newlyUnlockedBadges.length > 0) {
      await this.persist(db);
    }
    return milestones;
  }

  async completeChapter(
    bookId: string,
    chapterId: string
  ): Promise<
    | {
        milestones: ReadingMilestonesSummary;
        newlyUnlockedBadges: MilestoneBadge[];
        book: BookSummary;
      }
    | undefined
  > {
    const db = await this.load();
    const book = db.books.find((b) => b.id === bookId);
    if (!book) return undefined;
    const chapter = book.chapters.find((ch) => ch.id === chapterId);
    if (!chapter) return undefined;

    const now = new Date().toISOString();
    const lastParagraphIndex = Math.max(0, chapter.paragraphs.length - 1);
    const nextPercent = calculateBookPercentComplete(
      book.chapters,
      chapter.id,
      lastParagraphIndex
    );

    if (
      chapter.chapterNumber > book.progress.chapterNumber ||
      (chapter.chapterNumber === book.progress.chapterNumber &&
        lastParagraphIndex >= book.progress.paragraphIndex) ||
      nextPercent >= book.progress.percentComplete
    ) {
      book.progress = {
        chapterId: chapter.id,
        chapterNumber: chapter.chapterNumber,
        paragraphIndex: lastParagraphIndex,
        percentComplete: nextPercent,
        lastReadAt: now,
      };
    } else {
      book.progress = {
        ...book.progress,
        lastReadAt: now,
      };
    }
    book.updatedAt = now;

    db.readingStats = recordReadingActivity(this.ensureStats(db), {
      dateStr: now.slice(0, 10),
      completedChapterKey: `${book.id}:${chapter.id}`,
      nowIso: now,
    });

    const { milestones, newlyUnlockedBadges } = this.syncUnlockedBadgeDates(db, now);
    await this.persist(db);

    return {
      milestones,
      newlyUnlockedBadges,
      book: toSummary(book),
    };
  }

  async getBookmarks(bookId?: string): Promise<Bookmark[]> {
    const db = await this.load();
    const titleMap = new Map(db.books.map((b) => [b.id, b.title]));
    const list = bookId ? db.bookmarks.filter((bm) => bm.bookId === bookId) : db.bookmarks;
    return [...list]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((bm) => ({
        ...bm,
        bookTitle: bm.bookTitle || titleMap.get(bm.bookId) || bm.bookId,
      }));
  }

  async addBookmark(bookmark: Bookmark): Promise<Bookmark> {
    const db = await this.load();
    db.bookmarks.unshift(bookmark);
    await this.persist(db);
    return bookmark;
  }

  async updateBookmark(
    bookmarkId: string,
    patch: { title?: string; note?: string }
  ): Promise<Bookmark | undefined> {
    const db = await this.load();
    const target = db.bookmarks.find((bm) => bm.id === bookmarkId);
    if (!target) return undefined;
    if (patch.title !== undefined) {
      target.title = patch.title.trim();
    }
    if (patch.note !== undefined) {
      target.note = patch.note.trim();
    }
    target.updatedAt = new Date().toISOString();
    await this.persist(db);
    const bookTitle = db.books.find((b) => b.id === target.bookId)?.title;
    return {
      ...target,
      bookTitle: target.bookTitle || bookTitle || target.bookId,
    };
  }

  async deleteBookmark(bookmarkId: string): Promise<boolean> {
    const db = await this.load();
    const prev = db.bookmarks.length;
    db.bookmarks = db.bookmarks.filter((bm) => bm.id !== bookmarkId);
    if (db.bookmarks.length === prev) return false;
    await this.persist(db);
    return true;
  }

  async getGlossary(bookId?: string | null, actorUid?: string | null): Promise<GlossaryEntry[]> {
    const db = await this.load();
    return resolveGlossaryEntriesForActor({
      entries: db.glossary,
      actorUid: actorUid ?? null,
      hiddenStarterIdsByUid: db.hiddenStarterGlossaryIdsByUid,
      bookId,
    });
  }

  async getGlossaryEntryById(
    id: string,
    actorUid?: string | null
  ): Promise<GlossaryEntry | undefined> {
    const db = await this.load();
    const visible = resolveGlossaryEntriesForActor({
      entries: db.glossary,
      actorUid: actorUid ?? null,
      hiddenStarterIdsByUid: db.hiddenStarterGlossaryIdsByUid,
    });
    return visible.find((g) => g.id === id);
  }

  async createGlossaryEntry(entry: GlossaryEntry): Promise<GlossaryEntry> {
    const db = await this.load();
    const normalized: GlossaryEntry = {
      ...entry,
      ownerUid: entry.ownerUid ?? null,
      aliases: normalizeGlossaryAliases(entry.aliases).filter(
        (a) => a.toLowerCase() !== entry.sourceTerm.trim().toLowerCase()
      ),
    };
    const existing = db.glossary.find(
      (g) =>
        (g.ownerUid ?? null) === (normalized.ownerUid ?? null) &&
        g.bookId === normalized.bookId &&
        g.sourceTerm.trim().toLowerCase() === normalized.sourceTerm.trim().toLowerCase()
    );
    if (existing) {
      Object.assign(existing, normalized, {
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      });
      await this.persist(db);
      return existing;
    }
    db.glossary.unshift(normalized);
    await this.persist(db);
    return normalized;
  }

  async updateGlossaryEntry(
    id: string,
    patch: Partial<Omit<GlossaryEntry, 'id' | 'createdAt'>>,
    actorUid?: string | null
  ): Promise<GlossaryEntry | undefined> {
    const db = await this.load();
    const target = db.glossary.find((g) => g.id === id);
    if (!target) return undefined;

    if (actorUid && target.ownerUid && target.ownerUid !== actorUid) {
      throw new Error('You cannot modify a personal glossary term owned by another account.');
    }

    const now = new Date().toISOString();
    const nextSourceTerm =
      patch.sourceTerm !== undefined ? patch.sourceTerm.trim() : target.sourceTerm;
    const nextAliases =
      patch.aliases !== undefined
        ? normalizeGlossaryAliases(patch.aliases).filter(
            (a) => a.toLowerCase() !== nextSourceTerm.toLowerCase()
          )
        : target.aliases ?? [];

    // Fork curated starter entry into an actor-owned personal override so other readers keep defaults
    if (actorUid && !target.ownerUid) {
      db.hiddenStarterGlossaryIdsByUid = db.hiddenStarterGlossaryIdsByUid ?? {};
      const hidden = new Set(db.hiddenStarterGlossaryIdsByUid[actorUid] ?? []);
      hidden.add(target.id);
      db.hiddenStarterGlossaryIdsByUid[actorUid] = Array.from(hidden);

      const personalClone: GlossaryEntry = {
        ...target,
        ...patch,
        id: `gloss-${crypto.randomUUID().slice(0, 8)}`,
        ownerUid: actorUid,
        sourceTerm: nextSourceTerm,
        aliases: nextAliases,
        createdAt: target.createdAt,
        updatedAt: now,
      };
      db.glossary.unshift(personalClone);
      await this.persist(db);
      return personalClone;
    }

    Object.assign(target, patch, {
      sourceTerm: nextSourceTerm,
      aliases: nextAliases,
      updatedAt: now,
    });
    await this.persist(db);
    return target;
  }

  async deleteGlossaryEntry(id: string, actorUid?: string | null): Promise<boolean> {
    const db = await this.load();
    const target = db.glossary.find((g) => g.id === id);
    if (!target) return false;

    if (actorUid && target.ownerUid && target.ownerUid !== actorUid) {
      throw new Error('You cannot delete a personal glossary term owned by another account.');
    }

    if (actorUid && !target.ownerUid) {
      db.hiddenStarterGlossaryIdsByUid = db.hiddenStarterGlossaryIdsByUid ?? {};
      const hidden = new Set(db.hiddenStarterGlossaryIdsByUid[actorUid] ?? []);
      hidden.add(id);
      db.hiddenStarterGlossaryIdsByUid[actorUid] = Array.from(hidden);
      await this.persist(db);
      return true;
    }

    const prev = db.glossary.length;
    db.glossary = db.glossary.filter((g) => g.id !== id);
    if (db.glossary.length === prev) return false;
    await this.persist(db);
    return true;
  }

  async importGlossaryEntries(params: {
    actorUid: string;
    items: GlossaryEntryInput[];
  }): Promise<{ importedCount: number; updatedCount: number; entries: GlossaryEntry[] }> {
    const db = await this.load();
    const now = new Date().toISOString();
    let importedCount = 0;
    let updatedCount = 0;

    for (const raw of params.items) {
      const checked = validateGlossaryEntryInput(raw);
      if (!checked.ok) continue;
      const item = checked.data;
      const existing = db.glossary.find(
        (g) =>
          g.ownerUid === params.actorUid &&
          g.bookId === item.bookId &&
          g.sourceTerm.trim().toLowerCase() === item.sourceTerm.toLowerCase()
      );
      if (existing) {
        Object.assign(existing, item, { updatedAt: now });
        updatedCount += 1;
      } else {
        db.glossary.unshift({
          id: `gloss-${crypto.randomUUID().slice(0, 8)}`,
          ownerUid: params.actorUid,
          ...item,
          createdAt: now,
          updatedAt: now,
        });
        importedCount += 1;
      }
    }

    await this.persist(db);
    await this.invalidateBookTranslations();
    const entries = await this.getGlossary(undefined, params.actorUid);
    return { importedCount, updatedCount, entries };
  }

  async getCommunityAlternatives(query?: {
    sourceTerm?: string;
    word?: string;
  }): Promise<CommunityAlternative[]> {
    const db = await this.load();
    const sourceQ = query?.sourceTerm?.trim().toLowerCase() || '';
    const wordQ = query?.word?.trim().toLowerCase() || '';

    const list = db.communityAlternatives.filter((item) => {
      if (!item.isPublic) return false;
      if (!sourceQ && !wordQ) return true;
      const src = item.sourceTerm.toLowerCase();
      const tr = item.translation.toLowerCase();
      if (sourceQ && (src === sourceQ || src.includes(sourceQ) || sourceQ.includes(src))) {
        return true;
      }
      if (wordQ && (tr === wordQ || src === wordQ || tr.includes(wordQ))) {
        return true;
      }
      return false;
    });

    return [...list].sort((a, b) => b.usageCount - a.usageCount);
  }

  async selectCommunityAlternative(params: {
    alternativeId: string;
    bookId: string | null;
    actorUid?: string | null;
  }): Promise<{ alternative: CommunityAlternative; entry: GlossaryEntry } | undefined> {
    const db = await this.load();
    const alt = db.communityAlternatives.find((c) => c.id === params.alternativeId);
    if (!alt) return undefined;

    alt.usageCount += 1;
    const now = new Date().toISOString();
    const ownerUid = params.actorUid ?? null;

    // Upsert personal glossary entry matching ownerUid + sourceTerm + bookId
    let existing = db.glossary.find(
      (g) =>
        (g.ownerUid ?? null) === ownerUid &&
        g.sourceTerm.toLowerCase() === alt.sourceTerm.toLowerCase() &&
        g.bookId === params.bookId
    );

    if (existing) {
      existing.preferredTranslation = alt.translation;
      existing.communityAlternativeId = alt.id;
      existing.sourceLanguage = alt.sourceLanguage;
      existing.targetLanguage = alt.targetLanguage;
      existing.updatedAt = now;
    } else {
      existing = {
        id: `gloss-${crypto.randomUUID().slice(0, 8)}`,
        bookId: params.bookId,
        ownerUid,
        sourceTerm: alt.sourceTerm,
        preferredTranslation: alt.translation,
        category: alt.category,
        sourceLanguage: alt.sourceLanguage,
        targetLanguage: alt.targetLanguage,
        aliases: [],
        notes: alt.notes,
        caseSensitive: false,
        isPublic: true,
        communityAlternativeId: alt.id,
        createdAt: now,
        updatedAt: now,
      };
      db.glossary.unshift(existing);
    }

    await this.persist(db);
    await this.invalidateBookTranslations(params.bookId);
    return { alternative: alt, entry: existing };
  }

  async publishAlternativeMeaning(params: {
    sourceTerm: string;
    translation: string;
    bookId: string | null;
    category: GlossaryCategory;
    notes: string;
    sourceLanguage: LanguageCode;
    targetLanguage: LanguageCode;
    makePublic: boolean;
    ownerUid?: string | null;
    caseSensitive?: boolean;
    aliases?: string[];
  }): Promise<{ entry: GlossaryEntry; communityAlternative?: CommunityAlternative }> {
    const db = await this.load();
    const now = new Date().toISOString();
    const cleanSource = params.sourceTerm.trim();
    const cleanTrans = params.translation.trim();
    const ownerUid = params.ownerUid ?? null;
    const cleanAliases = normalizeGlossaryAliases(params.aliases).filter(
      (a) => a.toLowerCase() !== cleanSource.toLowerCase()
    );

    let communityAlternative: CommunityAlternative | undefined;
    if (params.makePublic) {
      const existingAlt = db.communityAlternatives.find(
        (c) =>
          c.sourceTerm.toLowerCase() === cleanSource.toLowerCase() &&
          c.translation.toLowerCase() === cleanTrans.toLowerCase()
      );
      if (existingAlt) {
        existingAlt.usageCount += 1;
        existingAlt.isPublic = true;
        communityAlternative = existingAlt;
      } else {
        communityAlternative = {
          id: `comm-${crypto.randomUUID().slice(0, 8)}`,
          sourceTerm: cleanSource,
          translation: cleanTrans,
          sourceLanguage: params.sourceLanguage,
          targetLanguage: params.targetLanguage,
          category: params.category,
          notes: params.notes.trim(),
          usageCount: 1,
          publishedBy: 'You',
          isPublic: true,
          createdAt: now,
        };
        db.communityAlternatives.unshift(communityAlternative);
      }
    }

    let entry = db.glossary.find(
      (g) =>
        (g.ownerUid ?? null) === ownerUid &&
        g.sourceTerm.toLowerCase() === cleanSource.toLowerCase() &&
        g.bookId === params.bookId
    );

    if (entry) {
      entry.preferredTranslation = cleanTrans;
      entry.category = params.category;
      entry.notes = params.notes.trim() || entry.notes;
      entry.sourceLanguage = params.sourceLanguage;
      entry.targetLanguage = params.targetLanguage;
      if (params.aliases !== undefined) {
        entry.aliases = cleanAliases;
      }
      if (params.caseSensitive !== undefined) {
        entry.caseSensitive = params.caseSensitive;
      }
      entry.isPublic = params.makePublic;
      if (communityAlternative) {
        entry.communityAlternativeId = communityAlternative.id;
      }
      entry.updatedAt = now;
    } else {
      entry = {
        id: `gloss-${crypto.randomUUID().slice(0, 8)}`,
        bookId: params.bookId,
        ownerUid,
        sourceTerm: cleanSource,
        preferredTranslation: cleanTrans,
        category: params.category,
        sourceLanguage: params.sourceLanguage,
        targetLanguage: params.targetLanguage,
        aliases: cleanAliases,
        notes: params.notes.trim(),
        caseSensitive: Boolean(params.caseSensitive),
        isPublic: params.makePublic,
        communityAlternativeId: communityAlternative?.id,
        createdAt: now,
        updatedAt: now,
      };
      db.glossary.unshift(entry);
    }

    await this.persist(db);
    await this.invalidateBookTranslations(params.bookId);
    return { entry, communityAlternative };
  }

  async getSettings(): Promise<UserSettings> {
    const db = await this.load();
    return db.settings;
  }

  async updateSettings(patch: Partial<UserSettings>): Promise<UserSettings> {
    const db = await this.load();
    db.settings = {
      ...db.settings,
      ...patch,
      accessibility: patch.accessibility
        ? mergeAccessibilitySettings({
            ...(db.settings.accessibility ?? {}),
            ...patch.accessibility,
            narrationTouchZones: {
              ...(db.settings.accessibility?.narrationTouchZones ??
                mergeAccessibilitySettings().narrationTouchZones),
              ...(patch.accessibility.narrationTouchZones ?? {}),
            },
          })
        : mergeAccessibilitySettings(db.settings.accessibility),
      adultContentGate: patch.adultContentGate
        ? {
            ...DEFAULT_ADULT_CONTENT_GATE,
            ...(db.settings.adultContentGate ?? {}),
            ...patch.adultContentGate,
          }
        : {
            ...DEFAULT_ADULT_CONTENT_GATE,
            ...(db.settings.adultContentGate ?? {}),
          },
    };
    await this.persist(db);
    return db.settings;
  }

  async getTranslationsForChapter(
    chapterId: string,
    targetLanguage: LanguageCode,
    style: TranslationStyle,
    providerId: string
  ): Promise<Record<string, TranslatedParagraph>> {
    const db = await this.load();
    const prefix = `${chapterId}:`;
    const suffix = `:${targetLanguage}:${style}:${providerId}`;
    const result: Record<string, TranslatedParagraph> = {};
    for (const [key, value] of Object.entries(db.translations)) {
      if (key.startsWith(prefix) && key.endsWith(suffix)) {
        result[value.paragraphId] = value;
      }
    }
    return result;
  }

  async saveTranslations(
    chapterId: string,
    targetLanguage: LanguageCode,
    style: TranslationStyle,
    providerId: string,
    items: TranslatedParagraph[]
  ): Promise<void> {
    const db = await this.load();
    for (const item of items) {
      const key = `${chapterId}:${item.paragraphId}:${targetLanguage}:${style}:${providerId}`;
      db.translations[key] = item;
    }
    await this.persist(db);
  }

  async invalidateBookTranslations(bookId?: string | null): Promise<void> {
    const db = await this.load();
    if (!bookId) {
      db.translations = {};
    } else {
      for (const key of Object.keys(db.translations)) {
        if (key.startsWith(`${bookId}-`)) {
          delete db.translations[key];
        }
      }
    }
    await this.persist(db);
  }

  private ensureRequests(db: DatabaseSchema): NovelRequest[] {
    if (!db.novelRequests) {
      db.novelRequests = [];
    }
    return db.novelRequests;
  }

  private ensureWallets(db: DatabaseSchema): Record<string, CoinWallet> {
    if (!db.wallets) {
      db.wallets = {};
    }
    return db.wallets;
  }

  private ensureWalletLedger(db: DatabaseSchema): WalletLedgerEntry[] {
    if (!db.walletLedger) {
      db.walletLedger = [];
    }
    return db.walletLedger;
  }

  private appendWalletLedger(
    db: DatabaseSchema,
    params: {
      uid: string;
      action: WalletLedgerAction;
      silverDelta: number;
      goldDelta: number;
      wallet: CoinWallet;
      referenceId?: string;
      summary: string;
      createdAt?: string;
    }
  ): WalletLedgerEntry {
    const ledger = this.ensureWalletLedger(db);
    const entry: WalletLedgerEntry = {
      id: `wled-${crypto.randomUUID().slice(0, 10)}`,
      uid: params.uid,
      action: params.action,
      silverDelta: params.silverDelta,
      goldDelta: params.goldDelta,
      silverBalanceAfter: params.wallet.silverCoins,
      goldBalanceAfter: params.wallet.goldCoins,
      referenceId: params.referenceId,
      summary: params.summary,
      createdAt: params.createdAt ?? new Date().toISOString(),
    };
    ledger.unshift(entry);
    if (ledger.length > 2000) {
      ledger.length = 2000;
    }
    return entry;
  }

  private ensureAdmins(db: DatabaseSchema): ApprovedAdminEntry[] {
    if (!db.approvedAdmins) {
      db.approvedAdmins = [
        {
          email: BOOTSTRAPPED_OWNER_EMAIL,
          displayName: 'Owner',
          role: 'owner',
          addedByEmail: 'system',
          createdAt: new Date().toISOString(),
        },
      ];
    }
    return db.approvedAdmins;
  }

  private ensureUserIdentities(db: DatabaseSchema): Record<string, PublicIdentityProfile> {
    if (!db.userIdentities) {
      db.userIdentities = {};
    }
    return db.userIdentities;
  }

  private resolveUnlimitedPrivilege(
    db: DatabaseSchema,
    uidOrKey: string,
    verifiedUser?: VerifiedFirebaseUser | null
  ): 'owner' | 'admin' | null {
    const cleanUid = uidOrKey.startsWith('uid:') ? uidOrKey.slice(4) : uidOrKey;
    if (verifiedUser) {
      if (!verifiedUser.emailVerified) return null;
      if (isBootstrappedOwnerEmail(verifiedUser.email)) return 'owner';
      const cleanEmail = verifiedUser.email?.trim().toLowerCase();
      const matched = (db.platformUsers ?? []).find(
        (u) => u.uid === verifiedUser.uid || (cleanEmail && u.email.trim().toLowerCase() === cleanEmail)
      );
      if (matched && matched.accountStatus === 'active' && !matched.deletedAt) {
        if (matched.role === 'owner') return 'owner';
        if (matched.role === 'admin') return 'admin';
      }
      const adminEntry = (db.approvedAdmins ?? []).find(
        (a) =>
          (cleanEmail && a.email.trim().toLowerCase() === cleanEmail) ||
          (a.uid && a.uid === verifiedUser.uid)
      );
      if (adminEntry?.role === 'owner') return 'owner';
      if (adminEntry?.role === 'admin') return 'admin';
      return null;
    }

    if (!cleanUid || cleanUid.startsWith('guest')) return null;
    const matched = (db.platformUsers ?? []).find((u) => u.uid === cleanUid);
    if (matched && matched.accountStatus === 'active' && !matched.deletedAt) {
      if (matched.role === 'owner' && (matched.emailVerified || isBootstrappedOwnerEmail(matched.email))) {
        return 'owner';
      }
      if (matched.role === 'admin' && matched.emailVerified) {
        return 'admin';
      }
    }
    return null;
  }

  private decorateWalletForPrivileges(
    db: DatabaseSchema,
    uid: string,
    wallet: CoinWallet,
    verifiedUser?: VerifiedFirebaseUser | null
  ): CoinWallet {
    const reason = this.resolveUnlimitedPrivilege(db, uid, verifiedUser);
    if (!reason) {
      return {
        ...wallet,
        unlimitedTokens: false,
        unlimitedReason: null,
      };
    }
    return {
      ...wallet,
      goldCoins: Math.max(wallet.goldCoins, 999999),
      silverCoins: Math.max(wallet.silverCoins, 999999),
      paidTier: 'patron',
      unlimitedTokens: true,
      unlimitedReason: reason,
    };
  }

  private resolveIdentityRecordSync(
    db: DatabaseSchema,
    uid: string,
    verifiedUser?: VerifiedFirebaseUser | null
  ): PublicIdentityProfile {
    const map = this.ensureUserIdentities(db);
    const existing = map[uid];
    if (existing) {
      return existing;
    }
    const platformRecord = (db.platformUsers ?? []).find((u) => u.uid === uid);
    const accountName =
      verifiedUser?.name?.trim() ||
      (platformRecord?.displayName && !looksLikeEmailAddress(platformRecord.displayName)
        ? platformRecord.displayName
        : undefined);
    const created = createDefaultPublicIdentity({
      uid,
      accountDisplayName: accountName,
    });
    map[uid] = created;
    return created;
  }

  private resolveStoredActorLabelSync(
    db: DatabaseSchema,
    uid: string,
    storedFallback?: string | null
  ): string {
    const identity = this.ensureUserIdentities(db)[uid];
    if (identity) {
      return resolvePublicDisplayName(identity, uid);
    }
    const isPlatformUser = (db.platformUsers ?? []).some((u) => u.uid === uid);
    if (isPlatformUser) {
      const created = this.resolveIdentityRecordSync(db, uid);
      return resolvePublicDisplayName(created, uid);
    }
    if (storedFallback && !looksLikeEmailAddress(storedFallback)) {
      const safe = sanitizePseudonym(storedFallback);
      if (safe) return safe;
    }
    return generateAnonymousHandle(uid);
  }

  private syncActorNameAcrossRecordsSync(
    db: DatabaseSchema,
    uid: string,
    publicName: string
  ): void {
    for (const group of this.ensureChatGroups(db)) {
      for (const m of group.members) {
        if (m.uid === uid) m.displayName = publicName;
      }
      for (const req of group.joinRequests) {
        if (req.uid === uid) req.displayName = publicName;
      }
    }
    for (const msg of this.ensureChatMessages(db)) {
      if (msg.senderUid === uid) msg.senderName = publicName;
    }
    for (const thread of db.dmThreads ?? []) {
      if (thread.participantUids.includes(uid) && thread.participantNames) {
        thread.participantNames[uid] = publicName;
      }
    }
    for (const dm of db.dmMessages ?? []) {
      if (dm.senderUid === uid) dm.senderName = publicName;
    }
    for (const comment of this.ensurePageComments(db)) {
      if (comment.authorUid === uid) comment.authorName = publicName;
      for (const reply of comment.replies) {
        if (reply.authorUid === uid) reply.authorName = publicName;
      }
    }
    for (const req of this.ensureRequests(db)) {
      if (req.submittedByUid === uid) req.submittedByName = publicName;
    }
    for (const tx of db.giftTransactions ?? []) {
      if (tx.senderUid === uid) tx.senderName = publicName;
      if (tx.recipientType === 'user' && tx.recipientId === uid) {
        tx.recipientName = publicName;
      }
    }
    for (const guild of db.guilds ?? []) {
      for (const m of guild.members) {
        if (m.uid === uid) m.displayName = publicName;
      }
      for (const req of guild.joinRequests) {
        if (req.uid === uid) req.displayName = publicName;
      }
      for (const msg of guild.messages) {
        if (msg.senderUid === uid) msg.senderName = publicName;
      }
      for (const prop of guild.proposals) {
        if (prop.proposedByUid === uid) prop.proposedByName = publicName;
      }
      for (const entry of guild.treasuryLedger) {
        if (entry.actorUid === uid) entry.actorName = publicName;
      }
      for (const el of guild.elections) {
        for (const c of el.candidates) {
          if (c.uid === uid) c.displayName = publicName;
        }
      }
    }
    for (const tag of db.communityTags ?? []) {
      if (tag.suggestedByUid === uid) tag.suggestedByName = publicName;
    }
  }

  private hydratePageCommentSync(
    db: DatabaseSchema,
    comment: PageCommentRecord
  ): PageCommentRecord {
    return {
      ...comment,
      authorName: this.resolveStoredActorLabelSync(db, comment.authorUid, comment.authorName),
      replies: comment.replies.map((reply) => ({
        ...reply,
        authorName: this.resolveStoredActorLabelSync(db, reply.authorUid, reply.authorName),
      })),
    };
  }

  private hydrateChatMessageSync(db: DatabaseSchema, msg: ChatMessage): ChatMessage {
    return {
      ...msg,
      senderName: this.resolveStoredActorLabelSync(db, msg.senderUid, msg.senderName),
    };
  }

  private hydrateDmThreadSync(
    db: DatabaseSchema,
    thread: DirectMessageThread
  ): DirectMessageThread {
    const participantNames: Record<string, string> = {};
    for (const pUid of thread.participantUids) {
      participantNames[pUid] = this.resolveStoredActorLabelSync(
        db,
        pUid,
        thread.participantNames?.[pUid]
      );
    }
    return {
      ...thread,
      participantNames,
    };
  }

  private getOrCreateWallet(db: DatabaseSchema, uid: string, todayStr: string): CoinWallet {
    const wallets = this.ensureWallets(db);
    const existing = wallets[uid];
    if (!existing) {
      const fresh = createDefaultWallet(uid, todayStr);
      wallets[uid] = fresh;
      this.appendWalletLedger(db, {
        uid,
        action: 'initial-grant',
        silverDelta: fresh.silverCoins,
        goldDelta: fresh.goldCoins,
        wallet: fresh,
        summary: `Initialized server wallet (${fresh.silverCoins} Silver, ${fresh.goldCoins} Gold)`,
        createdAt: fresh.updatedAt,
      });
      return fresh;
    }
    const normalized = normalizeWalletForToday(existing, todayStr);
    wallets[uid] = normalized;
    return normalized;
  }

  async getNovelRequests(): Promise<NovelRequest[]> {
    const db = await this.load();
    return sortNovelRequestsByPriority(this.ensureRequests(db)).map((req) => ({
      ...req,
      submittedByName: this.resolveStoredActorLabelSync(
        db,
        req.submittedByUid,
        req.submittedByName
      ),
    }));
  }

  async getNovelRequest(requestId: string): Promise<NovelRequest | undefined> {
    const db = await this.load();
    const req = this.ensureRequests(db).find((r) => r.id === requestId);
    if (!req) return undefined;
    return {
      ...req,
      submittedByName: this.resolveStoredActorLabelSync(
        db,
        req.submittedByUid,
        req.submittedByName
      ),
    };
  }

  async submitNovelRequest(params: {
    title: string;
    author: string;
    summary: string;
    coverArtUrl: string;
    sourceLanguage: LanguageCode;
    category: BookCategory;
    region: BookRegion;
    workFormat?: WorkFormat;
    submittedByUid: string;
    submittedByName: string;
    sourceUrl?: string;
    sampleRawText?: string;
    sampleChapterTitle?: string;
  }): Promise<NovelRequest> {
    const db = await this.load();
    const requests = this.ensureRequests(db);
    const now = new Date().toISOString();
    const reqId = `req-${crypto.randomUUID().slice(0, 8)}`;

    const sourceChapters: NovelRequestChapterDraft[] = params.sampleRawText?.trim()
      ? [
          {
            id: `${reqId}-src-1`,
            chapterNumber: 1,
            title: params.sampleChapterTitle?.trim() || 'Chapter 1',
            rawText: params.sampleRawText.trim(),
          },
        ]
      : [];

    const created: NovelRequest = {
      id: reqId,
      title: params.title.trim(),
      author: params.author.trim(),
      summary: params.summary.trim(),
      coverArtUrl: params.coverArtUrl.trim() || 'preset:botanical-codex',
      sourceLanguage: params.sourceLanguage,
      category: params.category,
      region: params.region,
      workFormat: params.workFormat ?? 'webnovel',
      submittedByUid: params.submittedByUid,
      submittedByName: params.submittedByName.trim() || 'Reader',
      sourceUrl: params.sourceUrl?.trim() || null,
      status: 'queued',
      goldVotes: 0,
      silverVotes: 0,
      priorityScore: calculatePriorityScore(0, 0),
      sourceChapters,
      translatedChapters: [],
      translationTargetLanguage: 'en',
      translationStyle: 'natural',
      createdAt: now,
      updatedAt: now,
    };

    requests.unshift(created);
    await this.persist(db);
    return created;
  }

  async respondToNovelRequestInfo(params: {
    requestId: string;
    responderUid: string;
    responderName: string;
    responderEmail?: string;
    isStaff?: boolean;
    responseNote: string;
    sourceUrl?: string;
    sampleRawText?: string;
    sampleChapterTitle?: string;
  }): Promise<NovelRequest> {
    const db = await this.load();
    const req = this.ensureRequests(db).find((r) => r.id === params.requestId);
    if (!req) throw new Error('Novel request not found.');

    const cleanOwner = req.submittedByUid.startsWith('uid:')
      ? req.submittedByUid.slice(4)
      : req.submittedByUid;
    const cleanResponder = params.responderUid.startsWith('uid:')
      ? params.responderUid.slice(4)
      : params.responderUid;
    if (!params.isStaff && req.submittedByUid !== params.responderUid && cleanOwner !== cleanResponder) {
      throw new Error('Only the original submitter or editorial staff can respond to this request.');
    }
    if (req.status !== 'info-requested') {
      throw new Error('This request is not currently awaiting additional information.');
    }

    const note = params.responseNote.trim();
    if (!note) {
      throw new Error('Response details are required.');
    }

    const nowIso = new Date().toISOString();
    if (params.sourceUrl?.trim()) {
      req.sourceUrl = params.sourceUrl.trim();
    }
    if (params.sampleRawText?.trim()) {
      if (req.sourceChapters.length > 0) {
        req.sourceChapters[0] = {
          ...req.sourceChapters[0],
          title: params.sampleChapterTitle?.trim() || req.sourceChapters[0].title || 'Chapter 1',
          rawText: params.sampleRawText.trim(),
        };
      } else {
        req.sourceChapters.push({
          id: `${req.id}-src-1`,
          chapterNumber: 1,
          title: params.sampleChapterTitle?.trim() || 'Chapter 1',
          rawText: params.sampleRawText.trim(),
        });
      }
    }

    req.status = 'queued';
    req.infoRequestedNote = undefined;
    req.updatedAt = nowIso;
    if (!req.actionHistory) req.actionHistory = [];
    req.actionHistory.unshift({
      id: `reqact-${crypto.randomUUID().slice(0, 8)}`,
      actorUid: cleanResponder,
      actorEmail: params.responderEmail || params.responderName || cleanResponder,
      action: 'requester-responded',
      note,
      createdAt: nowIso,
    });

    await this.persist(db);
    return req;
  }

  async updateNovelRequestAdmin(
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
  ): Promise<NovelRequest | undefined> {
    const db = await this.load();
    const target = this.ensureRequests(db).find((r) => r.id === requestId);
    if (!target) return undefined;

    Object.assign(target, patch, { updatedAt: new Date().toISOString() });
    await this.persist(db);
    return target;
  }

  async publishNovelRequest(
    requestId: string,
    options?: { activeProviderId?: string }
  ): Promise<{ request: NovelRequest; book: BookSummary } | undefined> {
    const db = await this.load();
    const req = this.ensureRequests(db).find((r) => r.id === requestId);
    if (!req) return undefined;
    if (req.translatedChapters.length === 0) {
      throw new Error('Translate at least one chapter with AI before publishing to the Library.');
    }

    const now = new Date().toISOString();
    const bookId = req.publishedBookId || `book-${req.id}`;

    const chapters: Chapter[] = req.translatedChapters.map((trCh, idx) => {
      const chapterNumber = trCh.chapterNumber || idx + 1;
      const chapterId = `${bookId}-ch-${chapterNumber}`;
      const srcDraft = req.sourceChapters.find((s) => s.chapterNumber === chapterNumber);
      const rawParagraphTexts =
        trCh.paragraphs.length > 0
          ? trCh.paragraphs.map((p) => p.originalText)
          : splitParagraphs(srcDraft?.rawText || '', chapterId).map((p) => p.text);

      const paragraphs = rawParagraphTexts.map((text, pIdx) => ({
        id: `${chapterId}-p-${pIdx + 1}`,
        index: pIdx,
        text,
        isDialogue: trCh.paragraphs[pIdx]?.isDialogue ?? /^[「『“"«]/.test(text.trim()),
      }));

      const wordCount = paragraphs.reduce((sum, p) => sum + countWordsOrUnits(p.text), 0);
      return {
        id: chapterId,
        bookId,
        chapterNumber,
        title: trCh.title || `Chapter ${chapterNumber}`,
        paragraphs,
        wordCount,
      };
    });

    const firstChapter = chapters[0];
    const publishedBook: Book = {
      id: bookId,
      title: req.title,
      author: req.author,
      coverArtUrl: req.coverArtUrl,
      sourceLanguage: req.sourceLanguage,
      sourceType: 'authorized-sample',
      category: req.category,
      region: req.region,
      workFormat: req.workFormat ?? 'webnovel',
      popularityScore: Math.max(120, req.priorityScore),
      publishedDate: now.slice(0, 10),
      isNewRelease: true,
      authorizationNote: `Community Requested · AI-Translated & Editorial Published Edition (Submitted by ${req.submittedByName}).`,
      synopsis: req.summary,
      chapters,
      progress: {
        chapterId: firstChapter.id,
        chapterNumber: firstChapter.chapterNumber,
        paragraphIndex: 0,
        percentComplete: 0,
        lastReadAt: now,
      },
      createdAt: now,
      updatedAt: now,
    };

    const existingBookIdx = db.books.findIndex((b) => b.id === bookId);
    if (existingBookIdx >= 0) {
      db.books[existingBookIdx] = publishedBook;
    } else {
      db.books.unshift(publishedBook);
    }

    // Store translated paragraphs into translation cache under both the translating provider and active reader fallback
    for (let cIdx = 0; cIdx < chapters.length; cIdx += 1) {
      const ch = chapters[cIdx];
      const trCh = req.translatedChapters[cIdx];
      if (!trCh) continue;

      const providerKeys = Array.from(
        new Set(
          [trCh.providerId, 'mock-translator', options?.activeProviderId].filter(
            (v): v is string => Boolean(v)
          )
        )
      );

      for (const provId of providerKeys) {
        for (const p of ch.paragraphs) {
          const trPara = trCh.paragraphs[p.index];
          if (!trPara) continue;
          const cacheKey = `${ch.id}:${p.id}:${req.translationTargetLanguage}:${req.translationStyle}:${provId}`;
          db.translations[cacheKey] = {
            paragraphId: p.id,
            paragraphIndex: p.index,
            originalText: p.text,
            translatedText: trPara.translatedText,
            targetLanguage: req.translationTargetLanguage,
            style: req.translationStyle,
            providerId: trCh.providerId,
            providerLabel: trCh.providerLabel,
            isMock: trCh.isMock,
            appliedGlossaryTerms: [],
            translatedAt: trCh.translatedAt || now,
          };
        }
      }
    }

    req.status = 'published';
    req.publishedBookId = bookId;
    req.updatedAt = now;

    // Automatically add the newly published novel to the submitter's personal Library
    if (
      req.submittedByUid &&
      req.submittedByUid !== 'guest' &&
      req.submittedByUid !== 'community-seed'
    ) {
      if (!db.userBookShelves) db.userBookShelves = [];
      const alreadyOnShelf = db.userBookShelves.some(
        (entry) => entry.uid === req.submittedByUid && entry.bookId === bookId
      );
      if (!alreadyOnShelf) {
        db.userBookShelves.unshift({
          uid: req.submittedByUid,
          bookId,
          shelf: 'want-to-read',
          updatedAt: now,
        });
      }

      if (!db.userNotifications) db.userNotifications = [];
      db.userNotifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        uid: req.submittedByUid,
        botId: 'platform-notifications',
        title: 'Submitted Novel Added to Your Library',
        body: `"${req.title}" is now publicly available and has been automatically added to your Library.`,
        category: 'release',
        read: false,
        createdAt: now,
      });
    }

    await this.persist(db);
    return { request: req, book: toSummary(publishedBook) };
  }

  async getWalletAndGoals(
    uid: string,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ wallet: CoinWallet; goals: DailyGoalStatus[] }> {
    const db = await this.load();
    const hadWallet = Boolean(this.ensureWallets(db)[uid]);
    const todayStr = new Date().toISOString().slice(0, 10);
    const baseWallet = this.getOrCreateWallet(db, uid, todayStr);
    const wallet = this.decorateWalletForPrivileges(db, uid, baseWallet, verifiedUser);
    if (!hadWallet) {
      await this.persist(db);
    }
    const stats = this.ensureStats(db);
    const recentProgressDates = db.books.map((b) => b.progress.lastReadAt);
    const goals = evaluateDailyGoals({
      stats,
      bookmarks: db.bookmarks,
      glossary: db.glossary,
      wallet,
      todayStr,
      recentProgressDates,
    });
    return { wallet, goals };
  }

  async getWalletLedger(uid: string, limit = 50): Promise<WalletLedgerEntry[]> {
    const db = await this.load();
    const ledger = this.ensureWalletLedger(db);
    const clamped = Math.max(1, Math.min(200, limit));
    return ledger.filter((entry) => entry.uid === uid).slice(0, clamped);
  }

  async claimDailyGoal(
    uid: string,
    goalId: DailyGoalId,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ wallet: CoinWallet; goals: DailyGoalStatus[]; silverAwarded: number }> {
    const db = await this.load();
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    const wallet = this.getOrCreateWallet(db, uid, todayStr);
    const stats = this.ensureStats(db);
    const recentProgressDates = db.books.map((b) => b.progress.lastReadAt);
    const currentGoals = evaluateDailyGoals({
      stats,
      bookmarks: db.bookmarks,
      glossary: db.glossary,
      wallet,
      todayStr,
      recentProgressDates,
    });

    const claimed = claimDailyGoalReward(wallet, currentGoals, goalId, todayStr, nowIso);
    this.ensureWallets(db)[uid] = claimed.wallet;
    this.appendWalletLedger(db, {
      uid,
      action: 'daily-goal-claim',
      silverDelta: claimed.silverAwarded,
      goldDelta: 0,
      wallet: claimed.wallet,
      referenceId: goalId,
      summary: `Claimed daily goal "${goalId}" (+${claimed.silverAwarded} Silver)`,
      createdAt: nowIso,
    });
    await this.persist(db);

    const decoratedWallet = this.decorateWalletForPrivileges(db, uid, claimed.wallet, verifiedUser);
    const nextGoals = evaluateDailyGoals({
      stats,
      bookmarks: db.bookmarks,
      glossary: db.glossary,
      wallet: decoratedWallet,
      todayStr,
      recentProgressDates,
    });

    return {
      wallet: decoratedWallet,
      goals: nextGoals,
      silverAwarded: claimed.silverAwarded,
    };
  }

  async convertWalletSilverToGold(
    uid: string,
    goldCount: number,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ wallet: CoinWallet; silverSpent: number; goldGained: number }> {
    const db = await this.load();
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    const rawWallet = this.getOrCreateWallet(db, uid, todayStr);
    const unlimitedReason = this.resolveUnlimitedPrivilege(db, uid, verifiedUser);
    const walletForOp = unlimitedReason
      ? { ...rawWallet, unlimitedTokens: true, unlimitedReason }
      : rawWallet;
    const result = convertSilverToGold(walletForOp, goldCount, nowIso);
    this.ensureWallets(db)[uid] = unlimitedReason ? rawWallet : result.wallet;
    this.appendWalletLedger(db, {
      uid,
      action: 'silver-to-gold',
      silverDelta: -result.silverSpent,
      goldDelta: result.goldGained,
      wallet: result.wallet,
      summary: unlimitedReason
        ? `Unlimited privilege conversion (+${result.goldGained} Gold)`
        : `Converted ${result.silverSpent} Silver into ${result.goldGained} Gold`,
      createdAt: nowIso,
    });
    await this.persist(db);
    return {
      ...result,
      wallet: this.decorateWalletForPrivileges(db, uid, this.ensureWallets(db)[uid], verifiedUser),
    };
  }

  async voteNovelRequest(
    uid: string,
    requestId: string,
    coinType: VoteCoinType,
    amount: number,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ wallet: CoinWallet; request: NovelRequest; priorityDelta: number }> {
    const db = await this.load();
    const requests = this.ensureRequests(db);
    const targetIdx = requests.findIndex((r) => r.id === requestId);
    if (targetIdx < 0) {
      throw new Error('Novel request not found.');
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    const rawWallet = this.getOrCreateWallet(db, uid, todayStr);
    const unlimitedReason = this.resolveUnlimitedPrivilege(db, uid, verifiedUser);
    const walletForOp = unlimitedReason
      ? { ...rawWallet, unlimitedTokens: true, unlimitedReason }
      : rawWallet;
    const result = castNovelVote(walletForOp, requests[targetIdx], {
      coinType,
      amount,
      nowIso,
    });

    requests[targetIdx] = result.request;
    this.ensureWallets(db)[uid] = unlimitedReason ? rawWallet : result.wallet;
    this.appendWalletLedger(db, {
      uid,
      action: 'novel-vote',
      silverDelta: unlimitedReason ? 0 : coinType === 'silver' ? -amount : 0,
      goldDelta: unlimitedReason ? 0 : coinType === 'gold' ? -amount : 0,
      wallet: result.wallet,
      referenceId: requestId,
      summary: `Voted ${amount} ${coinType} coin(s) on "${result.request.title}"`,
      createdAt: nowIso,
    });
    await this.persist(db);
    return {
      ...result,
      wallet: this.decorateWalletForPrivileges(db, uid, this.ensureWallets(db)[uid], verifiedUser),
    };
  }

  async getPublicIdentity(
    uid: string,
    options?: { verifiedUser?: VerifiedFirebaseUser | null }
  ): Promise<PublicIdentityProfile> {
    const db = await this.load();
    const hadRecord = Boolean(this.ensureUserIdentities(db)[uid]);
    const identity = this.resolveIdentityRecordSync(db, uid, options?.verifiedUser);
    if (!hadRecord) {
      await this.persist(db);
    }
    return { ...identity };
  }

  async updatePublicIdentity(params: {
    uid: string;
    username?: string;
    pseudonym?: string;
    epitaph?: string;
    identityMode?: PublicIdentityMode;
    hideRealName?: boolean;
    verifiedUser?: VerifiedFirebaseUser | null;
  }): Promise<PublicIdentityProfile> {
    const db = await this.load();
    const identities = this.ensureUserIdentities(db);
    const current = this.resolveIdentityRecordSync(db, params.uid, params.verifiedUser);

    let nextUsername = current.username;
    if (params.username !== undefined) {
      const normalized = normalizeUsername(params.username);
      if (normalized.length < 3) {
        throw new Error('Username must be at least 3 letters or numbers.');
      }
      const conflict = Object.values(identities).find(
        (other) => other.uid !== params.uid && other.username === normalized
      );
      if (conflict) {
        throw new Error(`@${normalized} is already claimed by another reader.`);
      }
      nextUsername = normalized;
    }

    const nextHideRealName =
      params.hideRealName !== undefined ? Boolean(params.hideRealName) : current.hideRealName;
    let nextMode: PublicIdentityMode = params.identityMode ?? current.identityMode;
    if (nextHideRealName && nextMode === 'account-name') {
      nextMode = current.pseudonym ? 'pseudonym' : 'anonymous';
    }

    const updated: PublicIdentityProfile = {
      ...current,
      username: nextUsername,
      pseudonym:
        params.pseudonym !== undefined ? sanitizePseudonym(params.pseudonym) : current.pseudonym,
      epitaph: params.epitaph !== undefined ? sanitizeEpitaph(params.epitaph) : current.epitaph,
      hideRealName: nextHideRealName,
      identityMode: nextMode,
      accountDisplayName:
        params.verifiedUser?.name && !looksLikeEmailAddress(params.verifiedUser.name)
          ? sanitizePseudonym(params.verifiedUser.name)
          : current.accountDisplayName,
      updatedAt: new Date().toISOString(),
    };
    identities[params.uid] = updated;
    const publicDisplayName = resolvePublicDisplayName(updated, params.uid);
    this.syncActorNameAcrossRecordsSync(db, params.uid, publicDisplayName);
    await this.persist(db);
    return { ...updated };
  }

  async resolvePublicActorLabel(uid: string, fallbackName?: string | null): Promise<string> {
    const db = await this.load();
    const identity = this.ensureUserIdentities(db)[uid];
    if (identity) {
      return resolvePublicDisplayName(identity, uid);
    }
    if (fallbackName && !looksLikeEmailAddress(fallbackName)) {
      const safe = sanitizePseudonym(fallbackName);
      if (safe) return safe;
    }
    return generateAnonymousHandle(uid);
  }

  async isApprovedAdmin(email?: string | null, uid?: string): Promise<boolean> {
    if (isBootstrappedOwnerEmail(email)) return true;
    const db = await this.load();
    const admins = this.ensureAdmins(db);
    const normEmail = email?.trim().toLowerCase();
    return admins.some(
      (a) =>
        (normEmail && a.email.trim().toLowerCase() === normEmail) ||
        (uid && a.uid && a.uid === uid)
    );
  }

  async getApprovedAdmins(): Promise<ApprovedAdminEntry[]> {
    const db = await this.load();
    return [...this.ensureAdmins(db)];
  }

  async addApprovedAdmin(params: {
    email: string;
    displayName?: string;
    addedByEmail: string;
  }): Promise<ApprovedAdminEntry[]> {
    const db = await this.load();
    const admins = this.ensureAdmins(db);
    const cleanEmail = params.email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Valid email address is required.');
    }

    const exists = admins.some((a) => a.email.trim().toLowerCase() === cleanEmail);
    if (!exists) {
      admins.push({
        email: cleanEmail,
        displayName: params.displayName?.trim() || generateAnonymousHandle(cleanEmail),
        role: isBootstrappedOwnerEmail(cleanEmail) ? 'owner' : 'publisher',
        addedByEmail: params.addedByEmail,
        createdAt: new Date().toISOString(),
      });
      await this.persist(db);
    }
    return [...admins];
  }

  async removeApprovedAdmin(email: string): Promise<ApprovedAdminEntry[]> {
    const db = await this.load();
    const cleanEmail = email.trim().toLowerCase();
    if (isBootstrappedOwnerEmail(cleanEmail)) {
      throw new Error('The bootstrapped site owner cannot be removed.');
    }
    const admins = this.ensureAdmins(db);
    db.approvedAdmins = admins.filter((a) => a.email.trim().toLowerCase() !== cleanEmail);
    await this.persist(db);
    return [...db.approvedAdmins];
  }

  private ensureRecrawlUsage(db: DatabaseSchema): Record<string, string[]> {
    if (!db.recrawlUsage) {
      db.recrawlUsage = {};
    }
    return db.recrawlUsage;
  }

  async getRecrawlQuota(
    personKey: string,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<RecrawlQuotaStatus> {
    const db = await this.load();
    if (this.resolveUnlimitedPrivilege(db, personKey, verifiedUser)) {
      return {
        limit: 999,
        windowHours: 6,
        used: 0,
        remaining: 999,
        allowed: true,
        unlimited: true,
        resetAt: null,
      };
    }
    const usage = this.ensureRecrawlUsage(db);
    return evaluateRecrawlQuota(usage[personKey]);
  }

  async consumeRecrawlAttempt(
    personKey: string,
    verifiedUser?: VerifiedFirebaseUser | null
  ): Promise<{ allowed: boolean; quota: RecrawlQuotaStatus }> {
    const db = await this.load();
    if (this.resolveUnlimitedPrivilege(db, personKey, verifiedUser)) {
      return {
        allowed: true,
        quota: {
          limit: 999,
          windowHours: 6,
          used: 0,
          remaining: 999,
          allowed: true,
          unlimited: true,
          resetAt: null,
        },
      };
    }
    const usage = this.ensureRecrawlUsage(db);
    const result = applyRecrawlAttempt(usage[personKey]);
    usage[personKey] = result.timestamps;
    if (result.timestamps.length === 0) {
      delete usage[personKey];
    }
    await this.persist(db);
    return { allowed: result.allowed, quota: result.quota };
  }

  async updateChapterFromCrawl(params: {
    bookId: string;
    chapterId: string;
    sourceUrl: string;
    rawText: string;
    title?: string;
  }): Promise<{ book: BookSummary; chapter: Chapter } | undefined> {
    const db = await this.load();
    const book = db.books.find((b) => b.id === params.bookId);
    if (!book) return undefined;
    const chapter = book.chapters.find((c) => c.id === params.chapterId);
    if (!chapter) return undefined;

    const nextParagraphs = splitParagraphs(params.rawText, chapter.id);
    if (nextParagraphs.length === 0) {
      throw new Error('Crawled page contained no readable paragraphs.');
    }

    const now = new Date().toISOString();
    chapter.paragraphs = nextParagraphs;
    chapter.wordCount = nextParagraphs.reduce((sum, p) => sum + countWordsOrUnits(p.text), 0);
    chapter.sourceUrl = params.sourceUrl;
    if (params.title && params.title.trim()) {
      chapter.title = params.title.trim();
    }

    if (!book.sourceUrl) {
      book.sourceUrl = params.sourceUrl;
    }
    book.updatedAt = now;

    if (book.progress.chapterId === chapter.id) {
      const clampedIdx = Math.max(0, Math.min(book.progress.paragraphIndex, nextParagraphs.length - 1));
      book.progress.paragraphIndex = clampedIdx;
      book.progress.percentComplete = calculateBookPercentComplete(book.chapters, chapter.id, clampedIdx);
      book.progress.lastReadAt = now;
    }

    const chapterPrefix = `${chapter.id}:`;
    for (const key of Object.keys(db.translations)) {
      if (key.startsWith(chapterPrefix)) {
        delete db.translations[key];
      }
    }

    await this.persist(db);
    return { book: toSummary(book), chapter };
  }

  // --- Phase 1 & 2 Administration Console Methods ---

  private ensurePlatformUsers(db: DatabaseSchema): PlatformUserRecord[] {
    if (!db.platformUsers) db.platformUsers = [];
    return db.platformUsers;
  }

  private ensureRoleDefinitions(db: DatabaseSchema): RoleDefinition[] {
    if (!db.roleDefinitions || db.roleDefinitions.length === 0) {
      db.roleDefinitions = createDefaultRoleDefinitions();
    }
    return db.roleDefinitions;
  }

  private ensureModeratorApplications(db: DatabaseSchema): ModeratorApplication[] {
    if (!db.moderatorApplications) db.moderatorApplications = [];
    return db.moderatorApplications;
  }

  private ensureModeratorActivity(db: DatabaseSchema): ModeratorActivityRecord[] {
    if (!db.moderatorActivity) db.moderatorActivity = [];
    return db.moderatorActivity;
  }

  private ensureAuditLogs(db: DatabaseSchema): AuditLogEntry[] {
    if (!db.auditLogs) db.auditLogs = [];
    return db.auditLogs;
  }

  private syncUserToApprovedAdmins(db: DatabaseSchema, user: PlatformUserRecord): void {
    const admins = this.ensureAdmins(db);
    const cleanEmail = user.email.trim().toLowerCase();
    const filtered = admins.filter((a) => a.email.trim().toLowerCase() !== cleanEmail);
    const shouldHaveAdminEntry =
      (isStaffRole(user.role) && user.accountStatus === 'active') || isBootstrappedOwnerEmail(cleanEmail);
    if (shouldHaveAdminEntry) {
      filtered.push({
        uid: user.uid,
        email: cleanEmail,
        displayName: user.displayName,
        role: isBootstrappedOwnerEmail(cleanEmail) ? 'owner' : user.role,
        addedByEmail: user.moderatedByEmail || 'system',
        createdAt: user.createdAt,
      });
    }
    db.approvedAdmins = filtered;
  }

  private appendAuditAndActivity(
    db: DatabaseSchema,
    params: {
      actor: ResolvedAdminActor;
      action: string;
      section: AdminSectionId | 'auth' | 'public';
      targetType: ModeratorActivityRecord['targetType'];
      targetId: string;
      targetLabel?: string;
      outcome: 'success' | 'denied' | 'failed';
      summary: string;
      details?: string;
      recordModActivity?: boolean;
    }
  ): void {
    const nowIso = new Date().toISOString();
    const logs = this.ensureAuditLogs(db);
    logs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 10)}`,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: params.action,
      section: params.section,
      targetType: params.targetType,
      targetId: params.targetId,
      targetLabel: params.targetLabel,
      outcome: params.outcome,
      details: params.details,
      createdAt: nowIso,
    });
    if (logs.length > 500) {
      logs.length = 500;
    }

    if (params.recordModActivity !== false && params.outcome === 'success') {
      const activity = this.ensureModeratorActivity(db);
      activity.unshift({
        id: `modact-${crypto.randomUUID().slice(0, 10)}`,
        actorUid: params.actor.uid,
        actorEmail: params.actor.email,
        actorRole: params.actor.role,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        summary: params.summary,
        createdAt: nowIso,
      });
      if (activity.length > 250) {
        activity.length = 250;
      }
    }
  }

  async upsertSignedInUser(user: VerifiedFirebaseUser): Promise<PlatformUserRecord> {
    const db = await this.load();
    const users = this.ensurePlatformUsers(db);
    const nowIso = new Date().toISOString();
    const cleanEmail = (user.email || `${user.uid}@firebase.local`).trim().toLowerCase();
    const isOwner = user.emailVerified && isBootstrappedOwnerEmail(cleanEmail);

    let record =
      users.find((u) => u.uid === user.uid) ??
      users.find((u) => u.email.trim().toLowerCase() === cleanEmail);

    if (!record) {
      const approvedMatch = this.ensureAdmins(db).find(
        (a) => a.email.trim().toLowerCase() === cleanEmail || (a.uid && a.uid === user.uid)
      );
      const assignedRole: AdminRoleId = isOwner
        ? 'owner'
        : approvedMatch?.role ?? 'user';

      record = {
        uid: user.uid,
        email: cleanEmail,
        displayName:
          user.name?.trim() && !looksLikeEmailAddress(user.name)
            ? user.name.trim()
            : generateAnonymousHandle(user.uid),
        photoURL: user.picture ?? undefined,
        signInProvider: user.signInProvider ?? undefined,
        emailVerified: user.emailVerified,
        role: assignedRole,
        customPermissions: [],
        revokedPermissions: [],
        accountStatus: 'active',
        suspensionUntil: null,
        statusReason: isOwner ? 'Bootstrapped platform owner' : '',
        deletedAt: null,
        restoredAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastActiveAt: nowIso,
      };
      users.push(record);
    } else {
      // Migrate synthetic bootstrap/added email UID to live Firebase UID once user signs in
      record.uid = user.uid;
      record.email = cleanEmail;
      if (user.name?.trim() && !looksLikeEmailAddress(user.name)) {
        record.displayName = user.name.trim();
      }
      if (user.picture) record.photoURL = user.picture;
      if (user.signInProvider) record.signInProvider = user.signInProvider;
      record.emailVerified = user.emailVerified;
      record.lastActiveAt = nowIso;
      record.updatedAt = nowIso;
      if (isOwner) {
        record.role = 'owner';
        record.accountStatus = 'active';
        record.suspensionUntil = null;
        record.deletedAt = null;
      }
      // Lift expired temporary suspension automatically
      const check = isAccountStatusBlockingAccess(record);
      if (!check.blocked && record.accountStatus === 'suspended') {
        record.accountStatus = 'active';
        record.suspensionUntil = null;
        record.restoredAt = nowIso;
      }
    }

    const resolvedIdentity = this.resolveIdentityRecordSync(db, user.uid, user);
    this.syncActorNameAcrossRecordsSync(
      db,
      user.uid,
      resolvePublicDisplayName(resolvedIdentity, user.uid)
    );
    this.syncUserToApprovedAdmins(db, record);
    await this.persist(db);
    return { ...record };
  }

  async resolveAdminActor(user: VerifiedFirebaseUser): Promise<ResolvedAdminActor | null> {
    const record = await this.upsertSignedInUser(user);
    const db = await this.load();
    const roleDefs = this.ensureRoleDefinitions(db);
    const permissions = resolveEffectivePermissions(record, roleDefs);
    if (record.role === 'user' && permissions.length === 0) {
      return null;
    }
    return {
      uid: record.uid,
      email: record.email,
      displayName: record.displayName,
      role: record.role,
      permissions,
      accountStatus: record.accountStatus,
      suspensionUntil: record.suspensionUntil,
    };
  }

  async getAdminOverview(): Promise<AdminOverviewStats> {
    const db = await this.load();
    const users = this.ensurePlatformUsers(db);
    let activeUsers = 0;
    let suspendedUsers = 0;
    let bannedUsers = 0;
    let softDeletedUsers = 0;
    let staffCount = 0;

    for (const u of users) {
      const effective = isAccountStatusBlockingAccess(u).effectiveStatus;
      if (effective === 'active') activeUsers += 1;
      else if (effective === 'suspended') suspendedUsers += 1;
      else if (effective === 'banned') bannedUsers += 1;
      else if (effective === 'soft-deleted') softDeletedUsers += 1;
      if (isStaffRole(u.role) && effective === 'active') staffCount += 1;
    }

    const apps = this.ensureModeratorApplications(db);
    const requests = this.ensureRequests(db);
    const logs = this.ensureAuditLogs(db);

    return {
      totalUsers: users.length,
      activeUsers,
      suspendedUsers,
      bannedUsers,
      softDeletedUsers,
      staffCount,
      pendingModeratorApplications: apps.filter((a) => a.status === 'pending').length,
      totalBooks: db.books.length,
      totalRequests: requests.length,
      pendingRequests: requests.filter((r) => r.status === 'queued' || r.status === 'translating').length,
      auditEntriesCount: logs.length,
    };
  }

  async listPlatformUsers(filters?: {
    query?: string;
    role?: AdminRoleId | 'all';
    status?: AccountStatus | 'all';
    staffOnly?: boolean;
  }): Promise<PlatformUserRecord[]> {
    const db = await this.load();
    return filterPlatformUsers(this.ensurePlatformUsers(db), filters ?? {});
  }

  async getPlatformUser(uidOrEmail: string): Promise<PlatformUserRecord | undefined> {
    const db = await this.load();
    const key = uidOrEmail.trim().toLowerCase();
    return this.ensurePlatformUsers(db).find(
      (u) => u.uid.toLowerCase() === key || u.email.trim().toLowerCase() === key
    );
  }

  async moderateUserStatus(params: {
    actor: ResolvedAdminActor;
    targetUid: string;
    nextStatus: AccountStatus;
    reason: string;
    suspensionHours?: number;
    confirmed?: boolean;
  }): Promise<PlatformUserRecord> {
    const db = await this.load();
    const users = this.ensurePlatformUsers(db);
    const target = users.find((u) => u.uid === params.targetUid);
    if (!target) {
      throw new Error('User account not found.');
    }

    const guard = validateAccountStatusTransition({
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      actorPermissions: params.actor.permissions,
      targetUser: target,
      nextStatus: params.nextStatus,
      reason: params.reason,
      confirmed: params.confirmed,
    });

    if (!guard.allowed) {
      this.appendAuditAndActivity(db, {
        actor: params.actor,
        action: `user.status.${params.nextStatus}`,
        section: 'users',
        targetType: 'user',
        targetId: target.uid,
        targetLabel: target.email,
        outcome: 'denied',
        summary: `Denied status change for ${target.email}: ${guard.reason}`,
        details: guard.reason,
        recordModActivity: false,
      });
      await this.persist(db);
      throw new Error(guard.reason);
    }

    const nowIso = new Date().toISOString();
    target.accountStatus = params.nextStatus;
    target.statusReason = params.reason.trim();
    target.moderatedByEmail = params.actor.email;
    target.moderatedAt = nowIso;
    target.updatedAt = nowIso;

    if (params.nextStatus === 'suspended') {
      const hours = Math.max(1, Math.min(24 * 365, params.suspensionHours ?? 72));
      target.suspensionUntil = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    } else {
      target.suspensionUntil = null;
    }

    if (params.nextStatus === 'soft-deleted') {
      target.deletedAt = nowIso;
    } else if (params.nextStatus === 'active') {
      target.deletedAt = null;
      target.restoredAt = nowIso;
      target.moderationStrikes = 0;
      db.moderationBannedActorIds = this.ensureModerationBannedActorIds(db).filter(
        (id) => id !== target.uid
      );
    }

    this.syncUserToApprovedAdmins(db, target);
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: `user.status.${params.nextStatus}`,
      section: 'users',
      targetType: 'user',
      targetId: target.uid,
      targetLabel: target.email,
      outcome: 'success',
      summary: `Set ${target.email} status to ${params.nextStatus} (${params.reason.trim()})`,
      details: target.suspensionUntil ? `Until ${target.suspensionUntil}` : params.reason.trim(),
    });
    await this.persist(db);
    return { ...target };
  }

  private scrubUserPiiFromDatabase(db: DatabaseSchema, targetUid: string, targetEmail: string): string[] {
    const cleanEmail = targetEmail.trim().toLowerCase();
    const erasedRef = `erased:${crypto.createHash('sha1').update(targetUid).digest('hex').slice(0, 10)}`;
    const cleanedCollections: string[] = [];

    const prevUsersLen = this.ensurePlatformUsers(db).length;
    db.platformUsers = this.ensurePlatformUsers(db).filter(
      (u) => u.uid !== targetUid && u.email.trim().toLowerCase() !== cleanEmail
    );
    if (db.platformUsers.length !== prevUsersLen) cleanedCollections.push('platformUsers');

    const prevAdminsLen = this.ensureAdmins(db).length;
    db.approvedAdmins = this.ensureAdmins(db).filter(
      (a) => a.uid !== targetUid && a.email.trim().toLowerCase() !== cleanEmail
    );
    if (db.approvedAdmins.length !== prevAdminsLen) cleanedCollections.push('approvedAdmins');

    if (db.wallets && db.wallets[targetUid]) {
      delete db.wallets[targetUid];
      cleanedCollections.push('wallets');
    }

    if (db.recrawlUsage && db.recrawlUsage[`uid:${targetUid}`]) {
      delete db.recrawlUsage[`uid:${targetUid}`];
      cleanedCollections.push('recrawlUsage');
    }

    const prevAppsLen = this.ensureModeratorApplications(db).length;
    db.moderatorApplications = this.ensureModeratorApplications(db).filter(
      (app) => app.applicantUid !== targetUid && app.applicantEmail.trim().toLowerCase() !== cleanEmail
    );
    if (db.moderatorApplications.length !== prevAppsLen) cleanedCollections.push('moderatorApplications');

    let anonymizedReports = 0;
    for (const report of this.ensureAbuseReports(db)) {
      if (report.reporterUid === targetUid || report.reporterEmail.trim().toLowerCase() === cleanEmail) {
        report.reporterUid = erasedRef;
        report.reporterEmail = 'erased-reader@privacy.local';
        anonymizedReports += 1;
      }
    }
    if (anonymizedReports > 0) cleanedCollections.push('abuseReports(anonymized)');

    let anonymizedRequests = 0;
    for (const req of this.ensureRequests(db)) {
      if (req.submittedByUid === targetUid) {
        req.submittedByUid = erasedRef;
        req.submittedByName = 'Deleted Reader';
        anonymizedRequests += 1;
      }
    }
    if (anonymizedRequests > 0) cleanedCollections.push('novelRequests(anonymized)');

    const ledger = this.ensureWalletLedger(db);
    let anonymizedLedgerEntries = 0;
    for (const entry of ledger) {
      if (entry.uid === targetUid) {
        entry.uid = erasedRef;
        anonymizedLedgerEntries += 1;
      }
    }
    if (anonymizedLedgerEntries > 0) {
      cleanedCollections.push('walletLedger(anonymized)');
    }
    this.appendWalletLedger(db, {
      uid: erasedRef,
      action: 'erasure-anonymized',
      silverDelta: 0,
      goldDelta: 0,
      wallet: createDefaultWallet(erasedRef, new Date().toISOString().slice(0, 10)),
      referenceId: erasedRef,
      summary: `Wallet erased & anonymized (${anonymizedLedgerEntries} historical ledger entries detached)`,
    });

    return cleanedCollections;
  }

  async permanentlyDeleteUser(params: {
    actor: ResolvedAdminActor;
    targetUid: string;
    confirmed: boolean;
    reason?: string;
  }): Promise<AccountDeletionResult> {
    const db = await this.load();
    const users = this.ensurePlatformUsers(db);
    const idx = users.findIndex((u) => u.uid === params.targetUid);
    if (idx < 0) {
      throw new Error('User account not found.');
    }
    const target = users[idx];

    if (target.role === 'owner' || isBootstrappedOwnerEmail(target.email)) {
      throw new Error('The site owner account cannot be deleted.');
    }
    if (params.actor.role !== 'owner' && !params.actor.permissions.includes('users.delete')) {
      throw new Error('Requires users.delete permission.');
    }
    if (!params.confirmed) {
      throw new Error('Explicit destructive confirmation is required for permanent account deletion.');
    }

    const scrubbedCollections = this.scrubUserPiiFromDatabase(db, target.uid, target.email);

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'user.permanent_delete',
      section: 'users',
      targetType: 'user',
      targetId: target.uid,
      targetLabel: target.email,
      outcome: 'success',
      summary: `Permanently deleted account ${target.email} & scrubbed PII (${scrubbedCollections.join(', ')})`,
      details: params.reason?.trim() || 'Confirmed permanent removal',
    });
    await this.persist(db);
    return {
      deletedUid: target.uid,
      scrubbedCollections,
      authAccountDeleted: false,
      retainedAuditRecordsNotice:
        'Immutable audit logs and anonymized transaction ledgers are retained for platform compliance. Because the app runs on Firebase Spark/Starter Tier without Admin IAM credentials, the user must delete their Firebase Authentication credential via Settings > Account > Delete My Account (or re-login is blocked on server status).',
    };
  }

  async deleteOwnAccount(user: VerifiedFirebaseUser): Promise<AccountDeletionResult> {
    const cleanEmail = (user.email || '').trim().toLowerCase();
    if (isBootstrappedOwnerEmail(cleanEmail)) {
      throw new Error('The bootstrapped site owner account cannot be self-deleted without transferring ownership.');
    }

    const db = await this.load();
    const users = this.ensurePlatformUsers(db);
    const existing =
      users.find((u) => u.uid === user.uid) ??
      users.find((u) => cleanEmail && u.email.trim().toLowerCase() === cleanEmail);

    if (existing?.role === 'owner') {
      throw new Error('The site owner account cannot be deleted.');
    }

    const scrubbedCollections = this.scrubUserPiiFromDatabase(
      db,
      user.uid,
      existing?.email || cleanEmail || `${user.uid}@firebase.local`
    );

    const selfActor: ResolvedAdminActor = {
      uid: user.uid,
      email: existing?.email || cleanEmail || user.uid,
      displayName: user.name || existing?.displayName || 'Reader',
      role: existing?.role ?? 'user',
      permissions: [],
      accountStatus: 'active',
      suspensionUntil: null,
    };

    this.appendAuditAndActivity(db, {
      actor: selfActor,
      action: 'user.self_delete',
      section: 'auth',
      targetType: 'user',
      targetId: user.uid,
      targetLabel: selfActor.email,
      outcome: 'success',
      summary: `Reader completed self-service account erasure (${scrubbedCollections.join(', ')})`,
      recordModActivity: false,
    });
    await this.persist(db);

    return {
      deletedUid: user.uid,
      scrubbedCollections,
      authAccountDeleted: true,
      retainedAuditRecordsNotice:
        'Your backend profile, wallet balance, recrawl history, and staff applications were erased, and historical ledger/requests were anonymized. Security audit logs remain preserved in redacted form.',
    };
  }

  async assignUserRoleAndPermissions(params: {
    actor: ResolvedAdminActor;
    targetUid: string;
    role?: AdminRoleId;
    customPermissions?: AdminPermission[];
    revokedPermissions?: AdminPermission[];
  }): Promise<PlatformUserRecord> {
    const db = await this.load();
    const users = this.ensurePlatformUsers(db);
    const target = users.find((u) => u.uid === params.targetUid);
    if (!target) {
      throw new Error('User account not found.');
    }

    const escalationCheck = assertNoSelfPrivilegeEscalation({
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      actorPermissions: params.actor.permissions,
      targetUser: target,
      nextRole: params.role,
      nextCustomPermissions: params.customPermissions,
      nextRevokedPermissions: params.revokedPermissions,
    });

    if (!escalationCheck.allowed) {
      this.appendAuditAndActivity(db, {
        actor: params.actor,
        action: 'role.assign_denied',
        section: 'roles',
        targetType: 'user',
        targetId: target.uid,
        targetLabel: target.email,
        outcome: 'denied',
        summary: `Blocked role/permission change on ${target.email}: ${escalationCheck.reason}`,
        details: escalationCheck.reason,
        recordModActivity: false,
      });
      await this.persist(db);
      throw new Error(escalationCheck.reason);
    }

    const nowIso = new Date().toISOString();
    const prevRole = target.role;
    if (params.role) {
      target.role = params.role;
    }
    if (params.customPermissions !== undefined) {
      target.customPermissions = Array.from(new Set(params.customPermissions));
    }
    if (params.revokedPermissions !== undefined) {
      target.revokedPermissions = Array.from(new Set(params.revokedPermissions));
    }
    target.moderatedByEmail = params.actor.email;
    target.moderatedAt = nowIso;
    target.updatedAt = nowIso;

    this.syncUserToApprovedAdmins(db, target);
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'role.updated',
      section: 'roles',
      targetType: 'user',
      targetId: target.uid,
      targetLabel: target.email,
      outcome: 'success',
      summary: `Updated ${target.email} role (${prevRole} → ${target.role}) and granular permissions`,
      details: `custom=${target.customPermissions.length}, revoked=${target.revokedPermissions.length}`,
    });
    await this.persist(db);
    return { ...target };
  }

  async getRoleDefinitions(): Promise<RoleDefinition[]> {
    const db = await this.load();
    return [...this.ensureRoleDefinitions(db)];
  }

  async updateRoleDefinition(params: {
    actor: ResolvedAdminActor;
    roleId: AdminRoleId;
    defaultPermissions: AdminPermission[];
  }): Promise<RoleDefinition[]> {
    if (params.actor.role !== 'owner') {
      throw new Error('Only the site owner can modify global role templates.');
    }
    if (params.roleId === 'owner') {
      throw new Error('The Owner role template is immutable.');
    }

    const db = await this.load();
    const defs = this.ensureRoleDefinitions(db);
    const targetDef = defs.find((d) => d.id === params.roleId);
    if (!targetDef) {
      throw new Error('Role definition not found.');
    }

    targetDef.defaultPermissions = Array.from(new Set(params.defaultPermissions));
    targetDef.updatedAt = new Date().toISOString();

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'role.template_updated',
      section: 'roles',
      targetType: 'role',
      targetId: targetDef.id,
      targetLabel: targetDef.label,
      outcome: 'success',
      summary: `Updated default permissions for role ${targetDef.label} (${targetDef.defaultPermissions.length} permissions)`,
    });
    await this.persist(db);
    return [...defs];
  }

  async submitModeratorApplication(params: {
    user: VerifiedFirebaseUser;
    requestedRole: 'moderator' | 'publisher' | 'translator';
    statement: string;
    languages: LanguageCode[];
    experience: string;
  }): Promise<ModeratorApplication> {
    if (!params.statement.trim() || params.statement.trim().length < 10) {
      throw new Error('Please provide a brief statement explaining why you are applying (min 10 characters).');
    }
    const signedInRecord = await this.upsertSignedInUser(params.user);
    const db = await this.load();
    const apps = this.ensureModeratorApplications(db);
    const alreadyPending = apps.find(
      (a) => a.applicantUid === signedInRecord.uid && a.status === 'pending'
    );
    if (alreadyPending) {
      throw new Error('You already have a pending moderator/staff application under review.');
    }

    const nowIso = new Date().toISOString();
    const entry: ModeratorApplication = {
      id: `modapp-${crypto.randomUUID().slice(0, 8)}`,
      applicantUid: signedInRecord.uid,
      applicantEmail: signedInRecord.email,
      applicantName: signedInRecord.displayName,
      requestedRole: params.requestedRole,
      statement: params.statement.trim(),
      languages: params.languages.length > 0 ? params.languages : ['en'],
      experience: params.experience.trim(),
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    apps.unshift(entry);
    await this.persist(db);
    return entry;
  }

  async listModeratorApplications(
    status: ModeratorApplication['status'] | 'all' = 'all'
  ): Promise<ModeratorApplication[]> {
    const db = await this.load();
    const apps = this.ensureModeratorApplications(db);
    return apps
      .filter((a) => status === 'all' || a.status === status)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async reviewModeratorApplication(params: {
    actor: ResolvedAdminActor;
    applicationId: string;
    decision: 'approved' | 'rejected' | 'revoked';
    reviewNotes?: string;
  }): Promise<ModeratorApplication> {
    if (params.actor.role !== 'owner' && !params.actor.permissions.includes('moderators.review')) {
      throw new Error('Missing moderators.review permission.');
    }
    const db = await this.load();
    const apps = this.ensureModeratorApplications(db);
    const app = apps.find((a) => a.id === params.applicationId);
    if (!app) {
      throw new Error('Moderator application not found.');
    }

    const users = this.ensurePlatformUsers(db);
    const applicant =
      users.find((u) => u.uid === app.applicantUid) ??
      users.find((u) => u.email.trim().toLowerCase() === app.applicantEmail.trim().toLowerCase());

    const nowIso = new Date().toISOString();
    app.status = params.decision;
    app.reviewedByUid = params.actor.uid;
    app.reviewedByEmail = params.actor.email;
    app.reviewNotes = params.reviewNotes?.trim() || '';
    app.reviewedAt = nowIso;
    app.updatedAt = nowIso;

    if (applicant && applicant.role !== 'owner') {
      if (params.decision === 'approved') {
        applicant.role = app.requestedRole;
        applicant.moderatedByEmail = params.actor.email;
        applicant.moderatedAt = nowIso;
        applicant.updatedAt = nowIso;
        this.syncUserToApprovedAdmins(db, applicant);
      } else if (params.decision === 'revoked') {
        applicant.role = 'user';
        applicant.customPermissions = [];
        applicant.revokedPermissions = [];
        applicant.moderatedByEmail = params.actor.email;
        applicant.moderatedAt = nowIso;
        applicant.updatedAt = nowIso;
        this.syncUserToApprovedAdmins(db, applicant);
      }
    }

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: `moderator.application.${params.decision}`,
      section: 'users',
      targetType: 'moderator-application',
      targetId: app.id,
      targetLabel: app.applicantEmail,
      outcome: 'success',
      summary: `${params.decision.toUpperCase()} ${app.requestedRole} application for ${app.applicantEmail}`,
      details: app.reviewNotes || undefined,
    });
    await this.persist(db);
    return { ...app };
  }

  async listModeratorActivity(limit = 100): Promise<ModeratorActivityRecord[]> {
    const db = await this.load();
    return this.ensureModeratorActivity(db).slice(0, limit);
  }

  async listAuditLogs(filters?: {
    section?: AdminSectionId | 'auth' | 'public' | 'all';
    outcome?: AuditLogEntry['outcome'] | 'all';
    query?: string;
    limit?: number;
  }): Promise<AuditLogEntry[]> {
    const db = await this.load();
    const q = filters?.query?.trim().toLowerCase() ?? '';
    return this.ensureAuditLogs(db)
      .filter((entry) => {
        if (filters?.section && filters.section !== 'all' && entry.section !== filters.section) {
          return false;
        }
        if (filters?.outcome && filters.outcome !== 'all' && entry.outcome !== filters.outcome) {
          return false;
        }
        if (!q) return true;
        return (
          entry.actorEmail.toLowerCase().includes(q) ||
          entry.action.toLowerCase().includes(q) ||
          (entry.targetLabel?.toLowerCase().includes(q) ?? false) ||
          (entry.details?.toLowerCase().includes(q) ?? false)
        );
      })
      .slice(0, filters?.limit ?? 200);
  }

  async recordAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<AuditLogEntry> {
    const db = await this.load();
    const logs = this.ensureAuditLogs(db);
    const created: AuditLogEntry = {
      ...entry,
      id: `audit-${crypto.randomUUID().slice(0, 10)}`,
      createdAt: new Date().toISOString(),
    };
    logs.unshift(created);
    if (logs.length > 500) logs.length = 500;
    await this.persist(db);
    return created;
  }

  // --- Phase 3: Library & Genre Management ---

  private ensureGenres(db: DatabaseSchema): GenreDefinition[] {
    if (!db.genres || db.genres.length === 0) {
      db.genres = createDefaultGenres();
    }
    return db.genres;
  }

  private ensureRegionalCategories(db: DatabaseSchema): RegionalCategoryDefinition[] {
    if (!db.regionalCategories || db.regionalCategories.length === 0) {
      db.regionalCategories = createDefaultRegionalCategories();
    }
    return db.regionalCategories;
  }

  async listAdminBooks(includeArchived = true): Promise<BookSummary[]> {
    const db = await this.load();
    return [...db.books]
      .filter((b) => includeArchived || (b.catalogStatus ?? 'published') === 'published')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(toSummary);
  }

  async updateBookMetadata(params: {
    actor: ResolvedAdminActor;
    bookId: string;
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
    }>;
  }): Promise<BookSummary> {
    const db = await this.load();
    const book = db.books.find((b) => b.id === params.bookId);
    if (!book) throw new Error('Book not found.');

    const { patch } = params;
    if (patch.title !== undefined) book.title = patch.title.trim() || book.title;
    if (patch.author !== undefined) book.author = patch.author.trim() || book.author;
    if (patch.synopsis !== undefined) book.synopsis = patch.synopsis.trim();
    if (patch.sourceLanguage !== undefined) book.sourceLanguage = patch.sourceLanguage;
    if (patch.category !== undefined) book.category = patch.category;
    if (patch.region !== undefined) book.region = patch.region;
    if (patch.genreIds !== undefined) book.genreIds = patch.genreIds;
    if (typeof patch.popularityScore === 'number') book.popularityScore = patch.popularityScore;
    if (typeof patch.isNewRelease === 'boolean') book.isNewRelease = patch.isNewRelease;
    if (typeof patch.isFeatured === 'boolean') book.isFeatured = patch.isFeatured;
    if (typeof patch.isRecommended === 'boolean') book.isRecommended = patch.isRecommended;
    if (patch.authorizationNote !== undefined) book.authorizationNote = patch.authorizationNote.trim();
    if (patch.catalogStatus !== undefined) book.catalogStatus = patch.catalogStatus;
    book.updatedAt = new Date().toISOString();

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'book.metadata_updated',
      section: 'library',
      targetType: 'book',
      targetId: book.id,
      targetLabel: book.title,
      outcome: 'success',
      summary: `Updated metadata for "${book.title}"`,
    });
    await this.persist(db);
    return toSummary(book);
  }

  async softRemoveBook(params: {
    actor: ResolvedAdminActor;
    bookId: string;
    reason: string;
  }): Promise<BookSummary> {
    const db = await this.load();
    const book = db.books.find((b) => b.id === params.bookId);
    if (!book) throw new Error('Book not found.');
    const nowIso = new Date().toISOString();
    book.catalogStatus = 'removed';
    book.removedAt = nowIso;
    book.removalReason = params.reason.trim() || 'Removed by administrator';
    book.updatedAt = nowIso;

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'book.soft_removed',
      section: 'library',
      targetType: 'book',
      targetId: book.id,
      targetLabel: book.title,
      outcome: 'success',
      summary: `Reversibly removed "${book.title}" from public catalog`,
      details: book.removalReason,
    });
    await this.persist(db);
    return toSummary(book);
  }

  async restoreAdminBook(params: {
    actor: ResolvedAdminActor;
    bookId: string;
  }): Promise<BookSummary> {
    const db = await this.load();
    const book = db.books.find((b) => b.id === params.bookId);
    if (!book) throw new Error('Book not found.');
    book.catalogStatus = 'published';
    book.removedAt = null;
    book.removalReason = undefined;
    book.updatedAt = new Date().toISOString();

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'book.restored',
      section: 'library',
      targetType: 'book',
      targetId: book.id,
      targetLabel: book.title,
      outcome: 'success',
      summary: `Restored "${book.title}" to public catalog`,
    });
    await this.persist(db);
    return toSummary(book);
  }

  async detectDuplicateBookPairs(): Promise<DuplicateBookCandidate[]> {
    const db = await this.load();
    const pairs = detectDuplicateBooks(db.books);
    const out: DuplicateBookCandidate[] = [];
    for (const pair of pairs) {
      const primary = db.books.find((b) => b.id === pair.primaryBookId);
      const duplicate = db.books.find((b) => b.id === pair.duplicateBookId);
      if (primary && duplicate) {
        out.push({
          key: pair.key,
          reason: pair.reason,
          similarityScore: pair.similarityScore,
          primaryBook: toSummary(primary),
          duplicateBook: toSummary(duplicate),
        });
      }
    }
    return out;
  }

  async mergeDuplicateBooks(params: {
    actor: ResolvedAdminActor;
    primaryBookId: string;
    duplicateBookId: string;
    confirmed: boolean;
  }): Promise<{
    primaryBook: BookSummary;
    archivedDuplicate: BookSummary;
    appendedChaptersCount: number;
    remappedBookmarksCount: number;
  }> {
    if (!params.confirmed) {
      throw new Error('Explicit confirmation is required before merging duplicate book records.');
    }
    if (params.primaryBookId === params.duplicateBookId) {
      throw new Error('Primary and duplicate books must be distinct.');
    }

    const db = await this.load();
    const primaryIdx = db.books.findIndex((b) => b.id === params.primaryBookId);
    const dupIdx = db.books.findIndex((b) => b.id === params.duplicateBookId);
    if (primaryIdx < 0 || dupIdx < 0) {
      throw new Error('One or both book records were not found.');
    }

    const nowIso = new Date().toISOString();
    const result = mergeBooksNonDestructively({
      primary: db.books[primaryIdx],
      duplicate: db.books[dupIdx],
      bookmarks: db.bookmarks,
      nowIso,
    });

    db.books[primaryIdx] = result.mergedPrimary;
    db.books[dupIdx] = result.updatedDuplicate;
    db.bookmarks = result.remappedBookmarks;

    // Preserve completed chapter stats by re-prefixing keys from duplicate -> primary where needed
    if (db.readingStats?.completedChapterKeys?.length) {
      const nextKeys = new Set<string>();
      for (const k of db.readingStats.completedChapterKeys) {
        if (k.startsWith(`${params.duplicateBookId}:`)) {
          nextKeys.add(`${params.primaryBookId}:${k.slice(params.duplicateBookId.length + 1)}`);
        } else {
          nextKeys.add(k);
        }
      }
      db.readingStats.completedChapterKeys = Array.from(nextKeys);
    }

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'book.duplicate_merged',
      section: 'library',
      targetType: 'book',
      targetId: result.mergedPrimary.id,
      targetLabel: result.mergedPrimary.title,
      outcome: 'success',
      summary: `Merged duplicate "${result.updatedDuplicate.title}" into "${result.mergedPrimary.title}" (+${result.appendedChaptersCount} chapters, ${result.remappedBookmarksCount} bookmarks preserved)`,
    });
    await this.persist(db);
    return {
      primaryBook: toSummary(result.mergedPrimary),
      archivedDuplicate: toSummary(result.updatedDuplicate),
      appendedChaptersCount: result.appendedChaptersCount,
      remappedBookmarksCount: result.remappedBookmarksCount,
    };
  }

  async listGenres(): Promise<GenreDefinition[]> {
    const db = await this.load();
    return [...this.ensureGenres(db)].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async createGenre(params: {
    actor: ResolvedAdminActor;
    name: string;
    description?: string;
    localizedNames?: Partial<Record<LanguageCode, string>>;
  }): Promise<GenreDefinition[]> {
    if (!params.name.trim()) throw new Error('Genre name is required.');
    const db = await this.load();
    const genres = this.ensureGenres(db);
    const nowIso = new Date().toISOString();
    const created: GenreDefinition = {
      id: `genre-${crypto.randomUUID().slice(0, 8)}`,
      name: params.name.trim(),
      slug: slugifyGenre(params.name),
      sortOrder: genres.length,
      localizedNames: params.localizedNames ?? { en: params.name.trim() },
      description: params.description?.trim() ?? '',
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    genres.push(created);

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'genre.created',
      section: 'genres',
      targetType: 'book',
      targetId: created.id,
      targetLabel: created.name,
      outcome: 'success',
      summary: `Created genre "${created.name}"`,
    });
    await this.persist(db);
    return [...genres].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async updateGenre(params: {
    actor: ResolvedAdminActor;
    genreId: string;
    patch: Partial<{
      name: string;
      description: string;
      localizedNames: Partial<Record<LanguageCode, string>>;
      isArchived: boolean;
    }>;
  }): Promise<GenreDefinition[]> {
    const db = await this.load();
    const genres = this.ensureGenres(db);
    const target = genres.find((g) => g.id === params.genreId);
    if (!target) throw new Error('Genre not found.');

    if (params.patch.name !== undefined) {
      target.name = params.patch.name.trim() || target.name;
      target.slug = slugifyGenre(target.name);
    }
    if (params.patch.description !== undefined) target.description = params.patch.description.trim();
    if (params.patch.localizedNames !== undefined) target.localizedNames = params.patch.localizedNames;
    if (typeof params.patch.isArchived === 'boolean') target.isArchived = params.patch.isArchived;
    target.updatedAt = new Date().toISOString();

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'genre.updated',
      section: 'genres',
      targetType: 'book',
      targetId: target.id,
      targetLabel: target.name,
      outcome: 'success',
      summary: `Updated genre "${target.name}"`,
    });
    await this.persist(db);
    return [...genres].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async reorderGenres(actor: ResolvedAdminActor, orderedIds: string[]): Promise<GenreDefinition[]> {
    const db = await this.load();
    const genres = this.ensureGenres(db);
    const rankMap = new Map(orderedIds.map((id, idx) => [id, idx]));
    for (const g of genres) {
      const nextOrder = rankMap.get(g.id);
      if (nextOrder !== undefined) g.sortOrder = nextOrder;
    }
    genres.sort((a, b) => a.sortOrder - b.sortOrder);
    genres.forEach((g, idx) => {
      g.sortOrder = idx;
    });

    this.appendAuditAndActivity(db, {
      actor,
      action: 'genre.reordered',
      section: 'genres',
      targetType: 'book',
      targetId: 'genres',
      outcome: 'success',
      summary: `Reordered ${genres.length} genres`,
    });
    await this.persist(db);
    return [...genres];
  }

  async mergeGenres(params: {
    actor: ResolvedAdminActor;
    sourceGenreId: string;
    targetGenreId: string;
  }): Promise<GenreDefinition[]> {
    if (params.sourceGenreId === params.targetGenreId) {
      throw new Error('Source and target genres must differ.');
    }
    const db = await this.load();
    const genres = this.ensureGenres(db);
    const source = genres.find((g) => g.id === params.sourceGenreId);
    const target = genres.find((g) => g.id === params.targetGenreId);
    if (!source || !target) throw new Error('Genre not found.');

    for (const book of db.books) {
      if (book.genreIds?.includes(source.id)) {
        const nextIds = new Set(book.genreIds.filter((id) => id !== source.id));
        nextIds.add(target.id);
        book.genreIds = Array.from(nextIds);
      }
      if ((book.category as string) === source.name) {
        book.category = target.name as BookCategory;
      }
    }

    db.genres = genres.filter((g) => g.id !== source.id);
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'genre.merged',
      section: 'genres',
      targetType: 'book',
      targetId: target.id,
      targetLabel: `${source.name} → ${target.name}`,
      outcome: 'success',
      summary: `Merged genre "${source.name}" into "${target.name}"`,
    });
    await this.persist(db);
    return [...db.genres].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async removeGenre(actor: ResolvedAdminActor, genreId: string): Promise<GenreDefinition[]> {
    const db = await this.load();
    const genres = this.ensureGenres(db);
    const found = genres.find((g) => g.id === genreId);
    if (!found) throw new Error('Genre not found.');
    db.genres = genres.filter((g) => g.id !== genreId);
    this.appendAuditAndActivity(db, {
      actor,
      action: 'genre.removed',
      section: 'genres',
      targetType: 'book',
      targetId: genreId,
      targetLabel: found.name,
      outcome: 'success',
      summary: `Removed genre "${found.name}"`,
    });
    await this.persist(db);
    return [...db.genres].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async listRegionalCategories(): Promise<RegionalCategoryDefinition[]> {
    const db = await this.load();
    return [...this.ensureRegionalCategories(db)].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async createRegionalCategory(params: {
    actor: ResolvedAdminActor;
    name: string;
    type: 'region' | 'language';
    code?: string;
    localizedNames?: Partial<Record<LanguageCode, string>>;
  }): Promise<RegionalCategoryDefinition[]> {
    if (!params.name.trim()) throw new Error('Category name is required.');
    const db = await this.load();
    const list = this.ensureRegionalCategories(db);
    const nowIso = new Date().toISOString();
    const created: RegionalCategoryDefinition = {
      id: `rcat-${crypto.randomUUID().slice(0, 8)}`,
      name: params.name.trim(),
      type: params.type,
      code: params.code?.trim(),
      sortOrder: list.length,
      localizedNames: params.localizedNames ?? { en: params.name.trim() },
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    list.push(created);

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'regional_category.created',
      section: 'genres',
      targetType: 'book',
      targetId: created.id,
      targetLabel: created.name,
      outcome: 'success',
      summary: `Created ${created.type} category "${created.name}"`,
    });
    await this.persist(db);
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  async deleteRegionalCategory(
    actor: ResolvedAdminActor,
    categoryId: string
  ): Promise<RegionalCategoryDefinition[]> {
    const db = await this.load();
    const list = this.ensureRegionalCategories(db);
    const found = list.find((c) => c.id === categoryId);
    if (!found) throw new Error('Category not found.');
    db.regionalCategories = list.filter((c) => c.id !== categoryId);
    this.appendAuditAndActivity(db, {
      actor,
      action: 'regional_category.removed',
      section: 'genres',
      targetType: 'book',
      targetId: categoryId,
      targetLabel: found.name,
      outcome: 'success',
      summary: `Removed ${found.type} category "${found.name}"`,
    });
    await this.persist(db);
    return [...db.regionalCategories].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  // --- Phase 4: Unified Approval Center ---

  async reviewNovelRequestAction(params: {
    actor: ResolvedAdminActor;
    requestId: string;
    action: 'approve' | 'reject' | 'request-info' | 'assign-moderator' | 'set-priority' | 'save-notes';
    note?: string;
    priorityLevel?: NovelRequestPriority;
    assignedModeratorUid?: string | null;
  }): Promise<NovelRequest> {
    const db = await this.load();
    const req = this.ensureRequests(db).find((r) => r.id === params.requestId);
    if (!req) throw new Error('Novel request not found.');

    const nowIso = new Date().toISOString();
    if (!req.actionHistory) req.actionHistory = [];

    if (params.action === 'approve') {
      req.status = req.translatedChapters.length > 0 ? 'translated-review' : 'approved';
    } else if (params.action === 'reject') {
      req.status = 'declined';
    } else if (params.action === 'request-info') {
      req.status = 'info-requested';
      req.infoRequestedNote = params.note?.trim() || 'Additional source or rights verification requested.';
    } else if (params.action === 'set-priority' && params.priorityLevel) {
      req.priorityLevel = params.priorityLevel;
    } else if (params.action === 'assign-moderator') {
      if (!params.assignedModeratorUid) {
        req.assignedModeratorUid = null;
        req.assignedModeratorEmail = null;
      } else {
        const mod = this.ensurePlatformUsers(db).find((u) => u.uid === params.assignedModeratorUid);
        req.assignedModeratorUid = mod?.uid ?? params.assignedModeratorUid;
        req.assignedModeratorEmail = mod?.email ?? null;
      }
    }

    if (params.note !== undefined && params.action === 'save-notes') {
      req.adminNotes = params.note;
    } else if (params.note?.trim() && params.action !== 'request-info') {
      req.adminNotes = params.note.trim();
    }

    req.updatedAt = nowIso;
    req.actionHistory.unshift({
      id: `reqact-${crypto.randomUUID().slice(0, 8)}`,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      action: params.action,
      note:
        params.note?.trim() ||
        (params.priorityLevel ? `Priority -> ${params.priorityLevel}` : undefined) ||
        (params.assignedModeratorUid ? `Assigned -> ${req.assignedModeratorEmail || params.assignedModeratorUid}` : undefined),
      createdAt: nowIso,
    });

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: `request.${params.action}`,
      section: 'approvals',
      targetType: 'request',
      targetId: req.id,
      targetLabel: req.title,
      outcome: 'success',
      summary: `Approval Center (${params.action}) on "${req.title}"`,
      details: params.note?.trim(),
    });
    await this.persist(db);
    return req;
  }

  // --- Phase 5–7: Global Source Directory & RSS Monitoring ---

  private ensureGlobalSources(db: DatabaseSchema): GlobalSourceRecord[] {
    if (!db.globalSources || db.globalSources.length === 0) {
      db.globalSources = createDefaultGlobalSources();
    }
    return db.globalSources;
  }

  private ensureRssLogs(db: DatabaseSchema): RssCheckLogEntry[] {
    if (!db.rssCheckLogs) db.rssCheckLogs = [];
    return db.rssCheckLogs;
  }

  private ensureRssReviewQueue(db: DatabaseSchema): RssReviewQueueItem[] {
    if (!db.rssReviewQueue) db.rssReviewQueue = [];
    return db.rssReviewQueue;
  }

  private sanitizeRssReviewQueue(
    db: DatabaseSchema,
    queue: RssReviewQueueItem[]
  ): boolean {
    const sourceModes = new Map(
      this.ensureGlobalSources(db).map((source) => [source.id, source.permissionMode])
    );
    let changed = false;
    for (const item of queue) {
      if (item.summary) {
        item.summary = '';
        changed = true;
      }
      const currentMode = sourceModes.get(item.sourceId);
      if (currentMode && item.permissionMode !== currentMode) {
        item.permissionMode = currentMode;
        changed = true;
      }
    }
    return changed;
  }

  async listGlobalSources(): Promise<GlobalSourceRecord[]> {
    const db = await this.load();
    return [...this.ensureGlobalSources(db)];
  }

  async listPublicGlobalSources(): Promise<PublicGlobalSource[]> {
    const db = await this.load();
    return this.ensureGlobalSources(db)
      .filter((s) => s.isEnabled && s.permissionStatus === 'authorized')
      .map(sanitizeSourceForPublicReader);
  }

  async upsertGlobalSource(params: {
    actor: ResolvedAdminActor;
    id?: string;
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
  }): Promise<GlobalSourceRecord[]> {
    if (!params.name.trim() || !params.canonicalUrl.trim()) {
      throw new Error('Source name and canonical website URL are required.');
    }
    if (params.permissionMode === 'licensed-translation' && !params.licenseReference.trim()) {
      throw new Error('Licensed Translation mode requires a documented license or written authorization reference.');
    }

    const db = await this.load();
    const list = this.ensureGlobalSources(db);
    const nowIso = new Date().toISOString();
    const existing = params.id ? list.find((s) => s.id === params.id) : undefined;

    if (existing) {
      Object.assign(existing, {
        name: params.name.trim(),
        canonicalUrl: params.canonicalUrl.trim(),
        continentRegion: params.continentRegion.trim() || 'Global',
        country: params.country.trim() || 'International',
        language: params.language,
        writingSystem: params.writingSystem.trim() || 'Latin',
        category: params.category,
        feedOrApiUrl: params.feedOrApiUrl.trim(),
        sourceType: params.sourceType,
        rightsHolder: params.rightsHolder.trim(),
        licenseReference: params.licenseReference.trim(),
        permissionStatus: params.permissionStatus,
        permissionMode: params.permissionMode,
        permittedOperations: params.permittedOperations,
        updateFrequencyMinutes: Math.max(15, params.updateFrequencyMinutes || 720),
        pollIntervalMinutes: Math.max(15, params.pollIntervalMinutes || 240),
        isEnabled: params.isEnabled,
        description: params.description.trim(),
        notes: params.notes.trim(),
        updatedAt: nowIso,
      });
    } else {
      list.unshift({
        id: `src-${crypto.randomUUID().slice(0, 8)}`,
        name: params.name.trim(),
        canonicalUrl: params.canonicalUrl.trim(),
        continentRegion: params.continentRegion.trim() || 'Global',
        country: params.country.trim() || 'International',
        language: params.language,
        writingSystem: params.writingSystem.trim() || 'Latin',
        category: params.category,
        feedOrApiUrl: params.feedOrApiUrl.trim(),
        sourceType: params.sourceType,
        rightsHolder: params.rightsHolder.trim(),
        licenseReference: params.licenseReference.trim(),
        permissionStatus: params.permissionStatus,
        permissionMode: params.permissionMode,
        permittedOperations: params.permittedOperations,
        lastCheckedAt: null,
        avgResponseMs: 0,
        successRatePct: 100,
        totalChecks: 0,
        successfulChecks: 0,
        retryCount: 0,
        updateFrequencyMinutes: Math.max(15, params.updateFrequencyMinutes || 720),
        pollIntervalMinutes: Math.max(15, params.pollIntervalMinutes || 240),
        isEnabled: params.isEnabled,
        healthStatus: 'untested',
        description: params.description.trim(),
        notes: params.notes.trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: existing ? 'source.updated' : 'source.created',
      section: 'sources',
      targetType: 'source',
      targetId: existing?.id ?? list[0].id,
      targetLabel: params.name.trim(),
      outcome: 'success',
      summary: `${existing ? 'Updated' : 'Added'} global source "${params.name.trim()}" (${params.permissionMode})`,
    });
    await this.persist(db);
    return [...list];
  }

  async deleteGlobalSource(actor: ResolvedAdminActor, sourceId: string): Promise<GlobalSourceRecord[]> {
    const db = await this.load();
    const list = this.ensureGlobalSources(db);
    const found = list.find((s) => s.id === sourceId);
    if (!found) throw new Error('Source record not found.');
    db.globalSources = list.filter((s) => s.id !== sourceId);
    this.appendAuditAndActivity(db, {
      actor,
      action: 'source.deleted',
      section: 'sources',
      targetType: 'source',
      targetId: sourceId,
      targetLabel: found.name,
      outcome: 'success',
      summary: `Removed global source "${found.name}"`,
    });
    await this.persist(db);
    return [...db.globalSources];
  }

  async listRssMonitorState(): Promise<{
    sources: GlobalSourceRecord[];
    logs: RssCheckLogEntry[];
    reviewQueue: RssReviewQueueItem[];
  }> {
    const db = await this.load();
    const sources = this.ensureGlobalSources(db);
    const reviewQueue = this.ensureRssReviewQueue(db);
    if (this.sanitizeRssReviewQueue(db, reviewQueue)) {
      // One-time compatibility cleanup for feed descriptions or chapter-like
      // text stored by earlier parser versions.
      await this.persist(db);
    }
    return {
      sources: [...sources],
      logs: [...this.ensureRssLogs(db)],
      reviewQueue: [...reviewQueue],
    };
  }

  async recordRssPollResult(params: {
    sourceId: string;
    ok: boolean;
    responseMs: number;
    parsedItems?: ParsedFeedItem[];
    errorMessage?: string;
    actor?: ResolvedAdminActor;
  }): Promise<{ log: RssCheckLogEntry; newItemsCount: number }> {
    const db = await this.load();
    const sources = this.ensureGlobalSources(db);
    const source = sources.find((s) => s.id === params.sourceId);
    if (!source) throw new Error('Source record not found.');

    const nowIso = new Date().toISOString();
    source.lastCheckedAt = nowIso;
    source.totalChecks += 1;
    if (params.ok) {
      source.successfulChecks += 1;
      source.retryCount = 0;
      source.avgResponseMs =
        source.totalChecks === 1
          ? params.responseMs
          : Math.round((source.avgResponseMs * (source.totalChecks - 1) + params.responseMs) / source.totalChecks);
    } else {
      source.retryCount += 1;
    }
    source.successRatePct = Math.round((source.successfulChecks / Math.max(1, source.totalChecks)) * 100);
    const health: SourceHealthStatus =
      params.ok && source.successRatePct >= 90
        ? 'healthy'
        : source.retryCount >= 3 || source.successRatePct < 50
          ? 'failing'
          : 'degraded';
    source.healthStatus = health;
    source.updatedAt = nowIso;

    const queue = this.ensureRssReviewQueue(db);
    this.sanitizeRssReviewQueue(db, queue);
    let newCount = 0;
    let duplicateCount = 0;

    if (params.ok && params.parsedItems && params.parsedItems.length > 0) {
      // The RSS queue stores bibliographic fields only, regardless of source
      // mode. Feed summaries and descriptions may contain protected text.
      const sanitizedParsed = params.parsedItems.map((item) => ({ ...item, summary: '' }));
      const filtered = filterNewFeedItems(source, sanitizedParsed, queue, nowIso);
      newCount = filtered.newItems.length;
      duplicateCount = filtered.duplicateCount;
      queue.unshift(...filtered.newItems);
      if (queue.length > 250) queue.length = 250;
    }

    const logs = this.ensureRssLogs(db);
    const logEntry: RssCheckLogEntry = {
      id: `rsslog-${crypto.randomUUID().slice(0, 8)}`,
      sourceId: source.id,
      sourceName: source.name,
      checkedAt: nowIso,
      ok: params.ok,
      responseMs: params.responseMs,
      detectedCount: params.parsedItems?.length ?? 0,
      newCount,
      duplicateCount,
      errorMessage: params.errorMessage,
    };
    logs.unshift(logEntry);
    if (logs.length > 250) logs.length = 250;

    if (params.actor) {
      this.appendAuditAndActivity(db, {
        actor: params.actor,
        action: params.ok ? 'rss.poll_success' : 'rss.poll_failed',
        section: 'sources',
        targetType: 'source',
        targetId: source.id,
        targetLabel: source.name,
        outcome: params.ok ? 'success' : 'failed',
        summary: params.ok
          ? `Polled "${source.name}" (${newCount} new, ${duplicateCount} duplicate)`
          : `RSS poll failed for "${source.name}": ${params.errorMessage || 'Unknown error'}`,
      });
    }

    await this.persist(db);
    return { log: logEntry, newItemsCount: newCount };
  }

  async reviewRssQueueItem(params: {
    actor: ResolvedAdminActor;
    itemId: string;
    decision: 'dismiss' | 'queue-for-translation';
  }): Promise<{ item: RssReviewQueueItem; createdRequest?: NovelRequest }> {
    const db = await this.load();
    const sources = this.ensureGlobalSources(db);
    const queue = this.ensureRssReviewQueue(db);
    this.sanitizeRssReviewQueue(db, queue);
    const item = queue.find((q) => q.id === params.itemId);
    if (!item) throw new Error('RSS review item not found.');

    const source = sources.find((s) => s.id === item.sourceId);

    if (params.decision === 'dismiss') {
      item.status = 'dismissed';
      this.appendAuditAndActivity(db, {
        actor: params.actor,
        action: 'rss.item_dismissed',
        section: 'sources',
        targetType: 'source',
        targetId: item.sourceId,
        targetLabel: item.title,
        outcome: 'success',
        summary: `Dismissed RSS update "${item.title}"`,
      });
      await this.persist(db);
      return { item };
    }

    if (!source) {
      throw new Error('Parent source record no longer exists.');
    }
    const permCheck = canIngestFullChapters(source);
    if (!permCheck.allowed) {
      this.appendAuditAndActivity(db, {
        actor: params.actor,
        action: 'rss.translation_blocked',
        section: 'sources',
        targetType: 'source',
        targetId: source.id,
        targetLabel: item.title,
        outcome: 'denied',
        summary: `Blocked queuing "${item.title}": ${permCheck.reason}`,
      });
      await this.persist(db);
      throw new Error(permCheck.reason);
    }

    const nowIso = new Date().toISOString();
    const reqId = `req-${crypto.randomUUID().slice(0, 8)}`;
    const requests = this.ensureRequests(db);
    const createdReq: NovelRequest = {
      id: reqId,
      title: item.title,
      author: source.rightsHolder || source.name,
      summary: `Catalog link from ${source.name}; full text is not stored by RSS monitoring.`,
      coverArtUrl: 'preset:botanical-codex',
      sourceLanguage: source.language,
      category: source.category,
      region: source.continentRegion.includes('Asia') ? 'East Asia' : 'Global',
      submittedByUid: params.actor.uid,
      submittedByName: `${source.name} (Licensed RSS)`,
      status: 'approved',
      priorityLevel: 'normal',
      goldVotes: 0,
      silverVotes: 0,
      priorityScore: calculatePriorityScore(0, 0),
      sourceChapters: [
        {
          id: `${reqId}-src-1`,
          chapterNumber: 1,
          title: item.title,
          rawText: `Catalog link only: ${item.link || source.canonicalUrl}`,
        },
      ],
      translatedChapters: [],
      translationTargetLanguage: 'en',
      translationStyle: 'natural',
      adminNotes: `Licensed RSS ingestion from ${source.name} (${source.licenseReference}). Canonical: ${item.link}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    requests.unshift(createdReq);
    item.status = 'approved-queued';
    item.queuedRequestId = reqId;

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'rss.queued_for_translation',
      section: 'sources',
      targetType: 'request',
      targetId: reqId,
      targetLabel: item.title,
      outcome: 'success',
      summary: `Queued licensed RSS chapter "${item.title}" to Approval Center`,
    });
    await this.persist(db);
    return { item, createdRequest: createdReq };
  }

  // --- Phase 8: Revenue & Payments ---

  private ensurePaymentProviders(db: DatabaseSchema): PaymentProviderConfig[] {
    if (!db.paymentProviders || db.paymentProviders.length === 0) {
      db.paymentProviders = createDefaultPaymentProviders(process.env);
    } else {
      // Refresh live env-var presence dynamically without persisting secrets
      db.paymentProviders = db.paymentProviders.map((p) => {
        if (p.id === 'stripe') {
          return {
            ...p,
            apiKeyConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
            webhookSecretConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
          };
        }
        if (p.id === 'paypal') {
          return {
            ...p,
            apiKeyConfigured: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET),
            webhookSecretConfigured: Boolean(process.env.PAYPAL_WEBHOOK_ID),
          };
        }
        return {
          ...p,
          apiKeyConfigured: Boolean(process.env.PATREON_CREATOR_TOKEN),
          webhookSecretConfigured: Boolean(process.env.PATREON_WEBHOOK_SECRET),
        };
      });
    }
    return db.paymentProviders;
  }

  private ensureMembershipPlans(db: DatabaseSchema): MembershipPlanRecord[] {
    if (!db.membershipPlans || db.membershipPlans.length === 0) {
      db.membershipPlans = createDefaultMembershipPlans();
    }
    return db.membershipPlans;
  }

  private ensureRevenueTransactions(db: DatabaseSchema): RevenueTransactionRecord[] {
    if (!db.revenueTransactions) db.revenueTransactions = [];
    return db.revenueTransactions;
  }

  private ensureRefunds(db: DatabaseSchema): RefundRecord[] {
    if (!db.refunds) db.refunds = [];
    return db.refunds;
  }

  async getRevenueOverview(): Promise<{
    providers: PaymentProviderConfig[];
    plans: MembershipPlanRecord[];
    transactions: RevenueTransactionRecord[];
    refunds: RefundRecord[];
  }> {
    const db = await this.load();
    return {
      providers: [...this.ensurePaymentProviders(db)],
      plans: [...this.ensureMembershipPlans(db)],
      transactions: [...this.ensureRevenueTransactions(db)],
      refunds: [...this.ensureRefunds(db)],
    };
  }

  async updatePaymentProvider(params: {
    actor: ResolvedAdminActor;
    providerId: PaymentProviderId;
    patch: Partial<{
      mode: PaymentProviderConfig['mode'];
      onboardingComplete: boolean;
      webhookVerified: boolean;
      payoutReady: boolean;
      currency: string;
      notes: string;
    }>;
  }): Promise<PaymentProviderConfig[]> {
    const db = await this.load();
    const providers = this.ensurePaymentProviders(db);
    const target = providers.find((p) => p.id === params.providerId);
    if (!target) throw new Error('Payment provider not found.');

    const candidate: PaymentProviderConfig = {
      ...target,
      ...params.patch,
    };

    if (candidate.mode === 'live') {
      const check = canEnableLivePayments(candidate);
      if (!check.allowed) {
        throw new Error(check.reason || 'Live payment mode requires completed onboarding and verified webhooks.');
      }
    }

    Object.assign(target, params.patch, { updatedAt: new Date().toISOString() });
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'revenue.provider_updated',
      section: 'revenue',
      targetType: 'system',
      targetId: target.id,
      targetLabel: target.label,
      outcome: 'success',
      summary: `Updated ${target.label} (mode: ${target.mode}, onboarding: ${target.onboardingComplete}, webhook: ${target.webhookVerified})`,
    });
    await this.persist(db);
    return [...providers];
  }

  async upsertMembershipPlan(params: {
    actor: ResolvedAdminActor;
    plan: Partial<MembershipPlanRecord> & { id: string; name: string };
  }): Promise<MembershipPlanRecord[]> {
    const db = await this.load();
    const plans = this.ensureMembershipPlans(db);
    const nowIso = new Date().toISOString();
    const existing = plans.find((p) => p.id === params.plan.id);
    if (existing) {
      Object.assign(existing, params.plan, { updatedAt: nowIso });
    } else {
      plans.push({
        id: params.plan.id,
        name: params.plan.name.trim(),
        badgeLabel: params.plan.badgeLabel || params.plan.name,
        priceMonthlyUsd: Number(params.plan.priceMonthlyUsd) || 4.99,
        goldCoinsIncluded: Number(params.plan.goldCoinsIncluded) || 50,
        bonusSilverCoins: Number(params.plan.bonusSilverCoins) || 0,
        perks: params.plan.perks ?? [],
        isActive: params.plan.isActive ?? true,
        updatedAt: nowIso,
      });
    }
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'revenue.plan_updated',
      section: 'revenue',
      targetType: 'system',
      targetId: params.plan.id,
      targetLabel: params.plan.name,
      outcome: 'success',
      summary: `Updated membership plan "${params.plan.name}"`,
    });
    await this.persist(db);
    return [...plans];
  }

  async issueRefund(params: {
    actor: ResolvedAdminActor;
    transactionId: string;
    reason: string;
    refundMode?: 'sandbox-ledger' | 'external-reference';
    externalRefundRef?: string;
  }): Promise<{ refunds: RefundRecord[]; transactions: RevenueTransactionRecord[] }> {
    const db = await this.load();
    const txs = this.ensureRevenueTransactions(db);
    const tx = txs.find((t) => t.id === params.transactionId);
    if (!tx) throw new Error('Transaction not found.');

    const providers = this.ensurePaymentProviders(db);
    const provider = providers.find((p) => p.id === tx.providerId);
    const evalResult = evaluateRefundRequest({
      tx,
      provider,
      reason: params.reason,
      refundMode: params.refundMode,
      externalRefundRef: params.externalRefundRef,
    });
    if (!evalResult.allowed) {
      throw new Error(evalResult.error || 'Refund validation failed.');
    }

    tx.status = 'refunded';
    const refunds = this.ensureRefunds(db);
    const cleanRef = params.externalRefundRef?.trim();
    refunds.unshift({
      id: `refund-${crypto.randomUUID().slice(0, 8)}`,
      transactionId: tx.id,
      amountUsd: tx.amountUsd,
      reason: params.reason.trim(),
      refundMode: evalResult.refundMode,
      ...(cleanRef ? { externalRefundRef: cleanRef } : {}),
      processedByEmail: params.actor.email,
      createdAt: new Date().toISOString(),
    });
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'revenue.refund_issued',
      section: 'revenue',
      targetType: 'system',
      targetId: tx.id,
      outcome: 'success',
      summary: `Issued ${evalResult.refundMode} refund for ${tx.id} ($${tx.amountUsd.toFixed(2)})`,
      details: cleanRef ? `Ref: ${cleanRef} · ${params.reason.trim()}` : params.reason.trim(),
    });
    await this.persist(db);
    return { refunds: [...refunds], transactions: [...txs] };
  }

  // --- Phase 9: Copyright & Safety ---

  private ensureDesignatedAgent(db: DatabaseSchema): DesignatedAgentConfig {
    if (!db.designatedAgent) {
      db.designatedAgent = createDefaultDesignatedAgent();
    }
    return db.designatedAgent;
  }

  private ensureRightsHolders(db: DatabaseSchema): RightsHolderRecord[] {
    if (!db.rightsHolders) db.rightsHolders = [];
    return db.rightsHolders;
  }

  private ensureCopyrightComplaints(db: DatabaseSchema): CopyrightComplaint[] {
    if (!db.copyrightComplaints) db.copyrightComplaints = [];
    return db.copyrightComplaints;
  }

  async getPublicCopyrightContact(): Promise<DesignatedAgentConfig> {
    const db = await this.load();
    return { ...this.ensureDesignatedAgent(db) };
  }

  async submitCopyrightComplaint(input: {
    claimantName: string;
    claimantEmail: string;
    rightsHolderOrg?: string;
    targetType: CopyrightComplaint['targetType'];
    targetId: string;
    targetTitle: string;
    workDescription: string;
    infringementDetails: string;
    swornStatement: boolean;
  }): Promise<CopyrightComplaint> {
    if (!input.claimantName.trim() || !input.claimantEmail.includes('@')) {
      throw new Error('Claimant name and valid email address are required.');
    }
    if (!input.workDescription.trim() || !input.infringementDetails.trim()) {
      throw new Error('Description of the copyrighted work and infringement details are required.');
    }
    if (!input.swornStatement) {
      throw new Error('Good-faith accuracy attestation is required before submitting a copyright notice.');
    }

    const db = await this.load();
    const list = this.ensureCopyrightComplaints(db);
    const nowIso = new Date().toISOString();
    const record: CopyrightComplaint = {
      id: `dmca-${crypto.randomUUID().slice(0, 8)}`,
      claimantName: input.claimantName.trim(),
      claimantEmail: input.claimantEmail.trim(),
      rightsHolderOrg: input.rightsHolderOrg?.trim() || '',
      targetType: input.targetType,
      targetId: input.targetId.trim() || 'unspecified',
      targetTitle: input.targetTitle.trim() || input.targetId,
      workDescription: input.workDescription.trim(),
      infringementDetails: input.infringementDetails.trim(),
      swornStatement: true,
      status: 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    list.unshift(record);
    await this.persist(db);
    return record;
  }

  async getCopyrightWorkspace(): Promise<{
    designatedAgent: DesignatedAgentConfig;
    complaints: CopyrightComplaint[];
    rightsHolders: RightsHolderRecord[];
  }> {
    const db = await this.load();
    return {
      designatedAgent: { ...this.ensureDesignatedAgent(db) },
      complaints: [...this.ensureCopyrightComplaints(db)],
      rightsHolders: [...this.ensureRightsHolders(db)],
    };
  }

  async updateDesignatedAgent(
    actor: ResolvedAdminActor,
    patch: Partial<DesignatedAgentConfig>
  ): Promise<DesignatedAgentConfig> {
    const db = await this.load();
    const current = this.ensureDesignatedAgent(db);
    Object.assign(current, patch, { updatedAt: new Date().toISOString() });
    this.appendAuditAndActivity(db, {
      actor,
      action: 'copyright.agent_updated',
      section: 'copyright',
      targetType: 'copyright',
      targetId: 'designated-agent',
      outcome: 'success',
      summary: `Updated Designated Copyright Agent contact (${current.email})`,
    });
    await this.persist(db);
    return { ...current };
  }

  async processCopyrightComplaint(params: {
    actor: ResolvedAdminActor;
    complaintId: string;
    action: 'investigate' | 'restrict-target' | 'log-counter-notice' | 'resolve' | 'dismiss';
    note?: string;
    counterNoticeText?: string;
    confirmed?: boolean;
  }): Promise<{
    complaint: CopyrightComplaint;
    complaints: CopyrightComplaint[];
    rightsHolders: RightsHolderRecord[];
  }> {
    const db = await this.load();
    const complaints = this.ensureCopyrightComplaints(db);
    const complaint = complaints.find((c) => c.id === params.complaintId);
    if (!complaint) throw new Error('Copyright notice not found.');

    const nowIso = new Date().toISOString();
    complaint.assignedReviewerEmail = params.actor.email;
    if (params.note?.trim()) complaint.resolutionNotes = params.note.trim();

    if (params.action === 'investigate') {
      complaint.status = 'investigating';
    } else if (params.action === 'restrict-target') {
      if (!params.confirmed) {
        throw new Error('Explicit confirmation is required before restricting content or suspending a source.');
      }
      complaint.status = 'restricted';
      if (complaint.targetType === 'book') {
        const b = db.books.find((item) => item.id === complaint.targetId);
        if (b) {
          b.catalogStatus = 'removed';
          b.removedAt = nowIso;
          b.removalReason = `Restricted under Copyright Notice ${complaint.id}`;
          b.updatedAt = nowIso;
        }
      } else if (complaint.targetType === 'source') {
        const s = this.ensureGlobalSources(db).find((item) => item.id === complaint.targetId);
        if (s) {
          s.permissionStatus = 'suspended';
          s.isEnabled = false;
          s.updatedAt = nowIso;
        }
      } else if (complaint.targetType === 'request') {
        const r = this.ensureRequests(db).find((item) => item.id === complaint.targetId);
        if (r) {
          r.status = 'declined';
          r.adminNotes = `Restricted under Copyright Notice ${complaint.id}`;
          r.updatedAt = nowIso;
        }
      }

      // Repeat infringer strike tracking
      const holders = this.ensureRightsHolders(db);
      const holder = holders.find(
        (h) =>
          h.contactEmail.toLowerCase() === complaint.claimantEmail.toLowerCase() ||
          h.name.toLowerCase() === complaint.targetTitle.toLowerCase()
      );
      if (holder) {
        const strike = evaluateRepeatInfringerStrike(holder, 1);
        holder.strikeCount = strike.nextStrikes;
        holder.status = strike.nextStatus;
        holder.updatedAt = nowIso;
      }
    } else if (params.action === 'log-counter-notice') {
      complaint.status = 'counter-notice';
      complaint.counterNoticeText = params.counterNoticeText?.trim() || params.note?.trim() || '';
      complaint.counterNoticeSubmittedAt = nowIso;
    } else if (params.action === 'resolve') {
      complaint.status = 'resolved';
    } else if (params.action === 'dismiss') {
      complaint.status = 'dismissed';
    }

    complaint.updatedAt = nowIso;
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: `copyright.${params.action}`,
      section: 'copyright',
      targetType: 'copyright',
      targetId: complaint.id,
      targetLabel: complaint.targetTitle,
      outcome: 'success',
      summary: `Copyright notice ${complaint.id} (${complaint.targetTitle}) -> ${complaint.status}`,
      details: params.note?.trim(),
    });
    await this.persist(db);
    return {
      complaint,
      complaints: [...complaints],
      rightsHolders: [...this.ensureRightsHolders(db)],
    };
  }

  async upsertRightsHolder(params: {
    actor: ResolvedAdminActor;
    id?: string;
    name: string;
    contactEmail: string;
    organization: string;
    verified: boolean;
    notes: string;
  }): Promise<RightsHolderRecord[]> {
    if (!params.name.trim() || !params.contactEmail.includes('@')) {
      throw new Error('Rights holder name and valid email are required.');
    }
    const db = await this.load();
    const holders = this.ensureRightsHolders(db);
    const nowIso = new Date().toISOString();
    const existing = params.id ? holders.find((h) => h.id === params.id) : undefined;
    if (existing) {
      Object.assign(existing, {
        name: params.name.trim(),
        contactEmail: params.contactEmail.trim(),
        organization: params.organization.trim(),
        verified: params.verified,
        notes: params.notes.trim(),
        updatedAt: nowIso,
      });
    } else {
      holders.unshift({
        id: `rh-${crypto.randomUUID().slice(0, 8)}`,
        name: params.name.trim(),
        contactEmail: params.contactEmail.trim(),
        organization: params.organization.trim(),
        verified: params.verified,
        strikeCount: 0,
        status: 'active',
        notes: params.notes.trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'copyright.rights_holder_saved',
      section: 'copyright',
      targetType: 'copyright',
      targetId: existing?.id ?? holders[0].id,
      targetLabel: params.name.trim(),
      outcome: 'success',
      summary: `Saved rights holder record "${params.name.trim()}"`,
    });
    await this.persist(db);
    return [...holders];
  }

  // --- Phase 10: Analytics, System Health, Backups, Platform Settings & Abuse ---

  async getAnalyticsSummary(): Promise<PlatformAnalyticsSummary> {
    const db = await this.load();
    return computePlatformAnalytics({
      books: db.books,
      requests: this.ensureRequests(db),
      translations: db.translations,
      wallets: this.ensureWallets(db),
      moderatorActivity: this.ensureModeratorActivity(db),
    });
  }

  private ensureTranslationJobs(db: DatabaseSchema): TranslationJobRecord[] {
    if (!db.translationJobs) db.translationJobs = [];
    return db.translationJobs;
  }

  async getSystemHealthSnapshot(): Promise<{
    uptimeSeconds: number;
    memoryMb: number;
    booksCount: number;
    sourcesCount: number;
    failingSourcesCount: number;
    translationJobs: TranslationJobRecord[];
  }> {
    const db = await this.load();
    const sources = this.ensureGlobalSources(db);
    return {
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      booksCount: db.books.length,
      sourcesCount: sources.length,
      failingSourcesCount: sources.filter((s) => s.healthStatus === 'failing').length,
      translationJobs: [...this.ensureTranslationJobs(db)],
    };
  }

  async retryTranslationJob(
    actor: ResolvedAdminActor,
    jobId: string
  ): Promise<TranslationJobRecord[]> {
    const db = await this.load();
    const jobs = this.ensureTranslationJobs(db);
    const job = jobs.find((j) => j.id === jobId);
    if (!job) throw new Error('Translation job not found.');
    job.status = 'queued';
    job.attempts += 1;
    job.errorMessage = undefined;
    job.updatedAt = new Date().toISOString();
    this.appendAuditAndActivity(db, {
      actor,
      action: 'system.translation_job_retried',
      section: 'system-health',
      targetType: 'system',
      targetId: job.id,
      outcome: 'success',
      summary: `Queued retry for translation job ${job.id} (${job.bookTitle})`,
    });
    await this.persist(db);
    return [...jobs];
  }

  async exportDatabaseSnapshot(actor: ResolvedAdminActor): Promise<DatabaseSchema> {
    const db = await this.load();
    this.appendAuditAndActivity(db, {
      actor,
      action: 'system.backup_exported',
      section: 'system-health',
      targetType: 'system',
      targetId: 'database-backup',
      outcome: 'success',
      summary: `Exported verified JSON database backup (${db.books.length} books)`,
    });
    await this.persist(db);
    return JSON.parse(JSON.stringify(db)) as DatabaseSchema;
  }

  async restoreDatabaseSnapshot(params: {
    actor: ResolvedAdminActor;
    snapshot: DatabaseSchema;
    confirmed: boolean;
  }): Promise<{ booksCount: number; usersCount: number }> {
    if (!params.confirmed) {
      throw new Error('Explicit confirmation is required before restoring a database backup.');
    }
    const snap = params.snapshot;
    if (!snap || !Array.isArray(snap.books) || typeof snap.version !== 'number') {
      throw new Error('Invalid backup snapshot format: expected valid DatabaseSchema JSON.');
    }

    const currentDb = await this.load();
    const existingAuditLogs = [...this.ensureAuditLogs(currentDb)];
    const existingWalletLedger = [...this.ensureWalletLedger(currentDb)];
    const existingAuditIds = new Set(existingAuditLogs.map((l) => l.id));
    const existingLedgerIds = new Set(existingWalletLedger.map((e) => e.id));

    const mergedAuditLogs = [
      ...existingAuditLogs,
      ...(snap.auditLogs ?? []).filter((l) => !existingAuditIds.has(l.id)),
    ].slice(0, 500);

    const mergedWalletLedger = [
      ...existingWalletLedger,
      ...(snap.walletLedger ?? []).filter((e) => !existingLedgerIds.has(e.id)),
    ].slice(0, 2000);

    const restored: DatabaseSchema = {
      ...snap,
      auditLogs: mergedAuditLogs,
      walletLedger: mergedWalletLedger,
    };

    this.appendAuditAndActivity(restored, {
      actor: params.actor,
      action: 'system.backup_restored',
      section: 'system-health',
      targetType: 'system',
      targetId: 'database-restore',
      outcome: 'success',
      summary: `Restored database snapshot (${restored.books.length} books; append-only audit & wallet ledgers preserved)`,
    });
    await this.persist(restored);
    return {
      booksCount: restored.books.length,
      usersCount: restored.platformUsers?.length ?? 0,
    };
  }

  private ensurePlatformSettings(db: DatabaseSchema): PlatformSettingsConfig {
    if (!db.platformSettings) {
      db.platformSettings = createDefaultPlatformSettings();
    }
    db.platformSettings.moderation = mergeModerationPolicy(db.platformSettings.moderation);
    return db.platformSettings;
  }

  private ensureModerationIncidents(db: DatabaseSchema): ModerationIncidentRecord[] {
    if (!db.moderationIncidents) db.moderationIncidents = [];
    return db.moderationIncidents;
  }

  private ensureModerationBannedActorIds(db: DatabaseSchema): string[] {
    if (!db.moderationBannedActorIds) db.moderationBannedActorIds = [];
    return db.moderationBannedActorIds;
  }

  private getActorStatusBlockSync(
    db: DatabaseSchema,
    uid: string
  ): { blocked: boolean; reason?: string } {
    if (!uid) return { blocked: false };
    const userRecord = this.ensurePlatformUsers(db).find((u) => u.uid === uid);
    if (userRecord) {
      const check = isAccountStatusBlockingAccess(userRecord);
      if (check.blocked) {
        return {
          blocked: true,
          reason:
            check.reason ||
            userRecord.statusReason ||
            '[ACCOUNT_BANNED] Account posting privileges are restricted.',
        };
      }
    }
    if (this.ensureModerationBannedActorIds(db).includes(uid)) {
      return {
        blocked: true,
        reason:
          '[ACCOUNT_BANNED] Your account or session has been automatically banned for severe community guideline violations.',
      };
    }
    return { blocked: false };
  }

  private async enforceContentModeration(
    db: DatabaseSchema,
    params: {
      uid: string;
      displayName?: string | null;
      text: string;
      surface: ModerationIncidentRecord['surface'];
    }
  ): Promise<void> {
    const actorBlock = this.getActorStatusBlockSync(db, params.uid);
    if (actorBlock.blocked) {
      throw new Error(actorBlock.reason || '[ACCOUNT_BANNED] Account is banned.');
    }

    const policy = mergeModerationPolicy(this.ensurePlatformSettings(db).moderation);
    const inspection = inspectContentForModeration(params.text, policy);
    if (inspection.allowed || !inspection.severity) {
      return;
    }

    const nowIso = new Date().toISOString();
    const userRecord = this.ensurePlatformUsers(db).find((u) => u.uid === params.uid);
    const actorName = this.resolveStoredActorLabelSync(db, params.uid, params.displayName);

    if (inspection.severity === 'profanity') {
      this.ensureModerationIncidents(db).unshift({
        id: `modinc-${crypto.randomUUID().slice(0, 8)}`,
        actorUid: params.uid,
        actorName,
        actorEmail: userRecord?.email,
        surface: params.surface,
        severity: 'profanity',
        matchedCategory: inspection.matchedCategory || 'profanity-filter',
        actionTaken: 'blocked',
        excerpt: inspection.sanitizedExcerpt,
        createdAt: nowIso,
      });
      if (db.moderationIncidents && db.moderationIncidents.length > 300) {
        db.moderationIncidents = db.moderationIncidents.slice(0, 300);
      }
      await this.persist(db);
      throw new Error(
        '[MODERATION_BLOCKED] Message blocked by the community profanity filter.'
      );
    }

    // Slur or admin custom-blocked term -> strike escalation / automatic ban
    const isProtectedOwner = userRecord?.role === 'owner';
    const nextStrikes = (userRecord?.moderationStrikes ?? 0) + 1;
    if (userRecord) {
      userRecord.moderationStrikes = nextStrikes;
    }

    let actionTaken: ModerationIncidentRecord['actionTaken'] = 'blocked';
    if (!isProtectedOwner && policy.slurAction !== 'block-only') {
      if (nextStrikes >= policy.strikeThresholdBeforeBan) {
        actionTaken = policy.slurAction === 'auto-ban' ? 'auto-banned' : 'auto-suspended';
      } else {
        actionTaken = 'warned';
      }
    }

    if (actionTaken === 'auto-banned' && !isProtectedOwner) {
      const bannedIds = this.ensureModerationBannedActorIds(db);
      if (!bannedIds.includes(params.uid)) {
        bannedIds.push(params.uid);
      }
      if (userRecord) {
        userRecord.accountStatus = 'banned';
        userRecord.suspensionUntil = null;
        userRecord.statusReason = `Automated ban: ${inspection.matchedCategory} policy violation`;
        userRecord.moderatedByEmail = 'system-automod';
        userRecord.moderatedAt = nowIso;
        userRecord.updatedAt = nowIso;
        this.syncUserToApprovedAdmins(db, userRecord);
      }
    } else if (actionTaken === 'auto-suspended' && !isProtectedOwner) {
      if (userRecord) {
        userRecord.accountStatus = 'suspended';
        userRecord.suspensionUntil = new Date(
          Date.now() + policy.suspendHoursOnSlur * 3600 * 1000
        ).toISOString();
        userRecord.statusReason = `Automated suspension (${policy.suspendHoursOnSlur}h): ${inspection.matchedCategory} violation`;
        userRecord.moderatedByEmail = 'system-automod';
        userRecord.moderatedAt = nowIso;
        userRecord.updatedAt = nowIso;
        this.syncUserToApprovedAdmins(db, userRecord);
      } else {
        const bannedIds = this.ensureModerationBannedActorIds(db);
        if (!bannedIds.includes(params.uid)) {
          bannedIds.push(params.uid);
        }
      }
    }

    this.ensureModerationIncidents(db).unshift({
      id: `modinc-${crypto.randomUUID().slice(0, 8)}`,
      actorUid: params.uid,
      actorName,
      actorEmail: userRecord?.email,
      surface: params.surface,
      severity: inspection.severity,
      matchedCategory: inspection.matchedCategory || inspection.severity,
      actionTaken,
      excerpt: inspection.sanitizedExcerpt,
      createdAt: nowIso,
    });
    if (db.moderationIncidents && db.moderationIncidents.length > 300) {
      db.moderationIncidents = db.moderationIncidents.slice(0, 300);
    }

    this.ensureAbuseReports(db).unshift({
      id: `abuse-${crypto.randomUUID().slice(0, 8)}`,
      reporterUid: 'system-automod',
      reporterEmail: 'system-automod@glitr.local',
      targetType: 'user',
      targetId: params.uid,
      reason: `Automated ${inspection.severity} detection (${inspection.matchedCategory})`,
      details: `Surface: ${params.surface} · Action: ${actionTaken} · Excerpt: ${inspection.sanitizedExcerpt}`,
      status: actionTaken === 'auto-banned' ? 'resolved' : 'open',
      resolutionNote:
        actionTaken === 'auto-banned'
          ? 'Automatically banned by content moderation engine.'
          : undefined,
      resolvedByEmail: actionTaken === 'auto-banned' ? 'system-automod' : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (!db.auditLogs) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actorUid: 'system-automod',
      actorEmail: 'system-automod@glitr.local',
      actorRole: 'admin',
      action: `moderation.${actionTaken}`,
      section: 'platform-settings',
      targetType: 'user',
      targetId: params.uid,
      targetLabel: userRecord?.email || actorName,
      outcome: 'success',
      details: `${inspection.severity} (${inspection.matchedCategory}) on ${params.surface}`,
      createdAt: nowIso,
    });

    if (userRecord) {
      if (!db.userNotifications) db.userNotifications = [];
      db.userNotifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        uid: params.uid,
        botId: 'platform-notifications',
        category: 'moderation',
        title:
          actionTaken === 'auto-banned'
            ? 'Account Automatically Banned'
            : actionTaken === 'auto-suspended'
              ? 'Account Temporarily Suspended'
              : 'Content Moderation Warning',
        body:
          actionTaken === 'auto-banned'
            ? `Your account was automatically banned due to a ${inspection.severity} violation in ${params.surface}.`
            : `Your message in ${params.surface} violated community hate-speech/moderation policy (${actionTaken}).`,
        read: false,
        createdAt: nowIso,
      });
    }

    await this.persist(db);

    if (actionTaken === 'auto-banned') {
      throw new Error(
        '[ACCOUNT_BANNED] Severe slur or hate-speech violation detected. Your account has been automatically banned.'
      );
    }
    if (actionTaken === 'auto-suspended') {
      throw new Error(
        `[ACCOUNT_BANNED] Severe policy violation detected. Your account has been automatically suspended for ${policy.suspendHoursOnSlur}h.`
      );
    }
    if (actionTaken === 'warned') {
      throw new Error(
        `[MODERATION_BLOCKED] Message blocked for severe slur/blocked-term policy (strike ${nextStrikes}/${policy.strikeThresholdBeforeBan} before automatic ban).`
      );
    }
    throw new Error(
      '[MODERATION_BLOCKED] Message blocked by community safety moderation.'
    );
  }

  async isActorModerationBlocked(uid: string): Promise<{ blocked: boolean; reason?: string }> {
    const db = await this.load();
    return this.getActorStatusBlockSync(db, uid);
  }

  async getModerationWorkspace(): Promise<{
    policy: ContentModerationPolicy;
    incidents: ModerationIncidentRecord[];
    bannedUsers: PlatformUserRecord[];
    bannedActorIds: string[];
  }> {
    const db = await this.load();
    const policy = mergeModerationPolicy(this.ensurePlatformSettings(db).moderation);
    const incidents = [...this.ensureModerationIncidents(db)];
    const bannedUsers = this.ensurePlatformUsers(db)
      .filter((u) => u.accountStatus === 'banned' || u.accountStatus === 'suspended')
      .map((u) => ({ ...u }));
    const bannedActorIds = [...this.ensureModerationBannedActorIds(db)];
    return { policy, incidents, bannedUsers, bannedActorIds };
  }

  async unbanModerationActor(params: {
    actor: ResolvedAdminActor;
    targetUid: string;
    reason?: string;
  }): Promise<{ ok: true }> {
    const db = await this.load();
    const cleanUid = params.targetUid.trim();
    if (!cleanUid) throw new Error('Target user ID is required.');
    const users = this.ensurePlatformUsers(db);
    const target = users.find((u) => u.uid === cleanUid);
    const reason = (params.reason || 'Unbanned via moderation console').trim();
    const nowIso = new Date().toISOString();

    if (target) {
      target.accountStatus = 'active';
      target.suspensionUntil = null;
      target.statusReason = reason;
      target.moderationStrikes = 0;
      target.moderatedByEmail = params.actor.email;
      target.moderatedAt = nowIso;
      target.restoredAt = nowIso;
      target.updatedAt = nowIso;
      this.syncUserToApprovedAdmins(db, target);
    }

    db.moderationBannedActorIds = this.ensureModerationBannedActorIds(db).filter(
      (id) => id !== cleanUid
    );

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'moderation.unban',
      section: 'users',
      targetType: 'user',
      targetId: cleanUid,
      targetLabel: target?.email || cleanUid,
      outcome: 'success',
      summary: `Cleared automated moderation ban for ${target?.email || cleanUid}`,
      details: reason,
    });
    await this.persist(db);
    return { ok: true };
  }

  async getPlatformSettings(): Promise<PlatformSettingsConfig> {
    const db = await this.load();
    return { ...this.ensurePlatformSettings(db) };
  }

  async updatePlatformSettings(
    actor: ResolvedAdminActor,
    patch: Partial<PlatformSettingsConfig>
  ): Promise<PlatformSettingsConfig> {
    const db = await this.load();
    const current = this.ensurePlatformSettings(db);
    if (typeof patch.maintenanceMode === 'boolean') current.maintenanceMode = patch.maintenanceMode;
    if (patch.maintenanceMessage !== undefined) {
      current.maintenanceMessage = patch.maintenanceMessage;
    }
    if (patch.featureFlags) {
      current.featureFlags = { ...current.featureFlags, ...patch.featureFlags };
    }
    if (patch.announcements) {
      current.announcements = patch.announcements;
    }
    if (patch.moderation) {
      current.moderation = mergeModerationPolicy({
        ...current.moderation,
        ...patch.moderation,
      });
    }
    current.updatedAt = new Date().toISOString();

    this.appendAuditAndActivity(db, {
      actor,
      action: 'system.platform_settings_updated',
      section: 'platform-settings',
      targetType: 'system',
      targetId: 'platform-settings',
      outcome: 'success',
      summary: `Updated platform settings (maintenanceMode=${current.maintenanceMode}, announcements=${current.announcements.length})`,
    });
    await this.persist(db);
    return { ...current };
  }

  private ensureAbuseReports(db: DatabaseSchema): AbuseReport[] {
    if (!db.abuseReports) db.abuseReports = [];
    return db.abuseReports;
  }

  async listAbuseReports(): Promise<AbuseReport[]> {
    const db = await this.load();
    return [...this.ensureAbuseReports(db)];
  }

  async submitAbuseReport(input: {
    reporterUid: string;
    reporterEmail: string;
    targetType: AbuseReport['targetType'];
    targetId: string;
    reason: string;
    details: string;
  }): Promise<AbuseReport> {
    if (!input.reason.trim()) throw new Error('Report reason is required.');
    const db = await this.load();
    const list = this.ensureAbuseReports(db);
    const nowIso = new Date().toISOString();
    const report: AbuseReport = {
      id: `abuse-${crypto.randomUUID().slice(0, 8)}`,
      reporterUid: input.reporterUid,
      reporterEmail: input.reporterEmail,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason.trim(),
      details: input.details.trim(),
      status: 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    list.unshift(report);
    await this.persist(db);
    return report;
  }

  async resolveAbuseReport(params: {
    actor: ResolvedAdminActor;
    reportId: string;
    status: 'reviewing' | 'resolved' | 'dismissed';
    resolutionNote?: string;
  }): Promise<AbuseReport[]> {
    const db = await this.load();
    const list = this.ensureAbuseReports(db);
    const report = list.find((r) => r.id === params.reportId);
    if (!report) throw new Error('Abuse report not found.');
    report.status = params.status;
    report.resolutionNote = params.resolutionNote?.trim();
    report.resolvedByEmail = params.actor.email;
    report.updatedAt = new Date().toISOString();

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: `abuse.report_${params.status}`,
      section: 'platform-settings',
      targetType: 'system',
      targetId: report.id,
      outcome: 'success',
      summary: `Marked abuse report ${report.id} (${report.targetType}) as ${params.status}`,
      details: params.resolutionNote?.trim(),
    });
    await this.persist(db);
    return [...list];
  }

  // --- Prompt 4: Community Tags, Red/Blue Voting, Taste & Adult Self-Attestation ---

  private ensureCommunityTags(db: DatabaseSchema): CommunityTag[] {
    if (!db.communityTags || db.communityTags.length === 0) {
      db.communityTags = createSeedCommunityTags();
    }
    return db.communityTags;
  }

  private ensureWorkTagAssignments(db: DatabaseSchema): WorkTagAssignment[] {
    if (!db.workTagAssignments) {
      db.workTagAssignments = createSeedWorkTagAssignments();
    }
    return db.workTagAssignments;
  }

  private ensureTagReports(db: DatabaseSchema): TagReport[] {
    if (!db.tagReports) db.tagReports = [];
    return db.tagReports;
  }

  async listCommunityTags(includeAllStatuses = false): Promise<CommunityTag[]> {
    const db = await this.load();
    const tags = this.ensureCommunityTags(db);
    return includeAllStatuses
      ? [...tags]
      : tags.filter((t) => t.status === 'approved');
  }

  async listWorkTagAssignments(bookId?: string): Promise<WorkTagAssignment[]> {
    const db = await this.load();
    const list = this.ensureWorkTagAssignments(db);
    return bookId ? list.filter((a) => a.bookId === bookId) : [...list];
  }

  async suggestCommunityTag(params: {
    uid: string;
    displayName: string;
    label: string;
    family: TagFamily;
    description: string;
    aliases?: string[];
    isContentWarning?: boolean;
    requestedAdultExplicit?: boolean;
    bookId?: string;
    autoApply?: boolean;
  }): Promise<CommunityTag> {
    const cleanLabel = params.label.trim();
    if (cleanLabel.length < 2 || cleanLabel.length > 48) {
      throw new Error('Tag name must be between 2 and 48 characters.');
    }
    const slug = slugifyGenre(cleanLabel);
    const db = await this.load();
    const tags = this.ensureCommunityTags(db);
    const duplicate = tags.find(
      (t) =>
        t.slug === slug ||
        t.label.toLowerCase() === cleanLabel.toLowerCase() ||
        t.aliases.some((a) => a.toLowerCase() === cleanLabel.toLowerCase())
    );
    if (duplicate) {
      throw new Error(`Tag "${duplicate.label}" already exists (${duplicate.status}).`);
    }

    const nowIso = new Date().toISOString();
    const isAdultExplicit = inferSafeAdultFlag({
      slug,
      label: cleanLabel,
      family: params.family,
      requestedAdultExplicit: params.requestedAdultExplicit,
    });

    const canAutoApprove =
      Boolean(params.bookId || params.autoApply) &&
      !isAdultExplicit &&
      params.family !== 'maturity';

    const tag: CommunityTag = {
      id: `tag-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      label: cleanLabel,
      family: params.family,
      description: params.description.trim() || `User-suggested ${params.family} tag.`,
      aliases: (params.aliases ?? []).map((a) => a.trim()).filter(Boolean),
      localizedNames: { en: cleanLabel },
      isAdultExplicit,
      isContentWarning:
        Boolean(params.isContentWarning) || params.family === 'content-warning',
      isSensitive:
        isAdultExplicit ||
        Boolean(params.isContentWarning) ||
        params.family === 'content-warning' ||
        params.family === 'political-cultural',
      status: canAutoApprove ? 'approved' : 'pending',
      suggestedByUid: params.uid,
      suggestedByName: await this.resolvePublicActorLabel(params.uid, params.displayName),
      usageCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tags.unshift(tag);
    await this.persist(db);
    return tag;
  }

  async suggestAndApplyTagToBook(params: {
    bookId: string;
    uid: string;
    displayName: string;
    label: string;
    family: TagFamily;
    description: string;
    aliases?: string[];
    isContentWarning?: boolean;
    requestedAdultExplicit?: boolean;
  }): Promise<{
    tag: CommunityTag;
    assignments: WorkTagAssignment[];
    tags: CommunityTag[];
  }> {
    const cleanLabel = params.label.trim();
    if (cleanLabel.length < 2 || cleanLabel.length > 48) {
      throw new Error('Tag name must be between 2 and 48 characters.');
    }
    const db = await this.load();
    const book = db.books.find((b) => b.id === params.bookId);
    if (!book) throw new Error('Book not found.');

    const slug = slugifyGenre(cleanLabel);
    const tags = this.ensureCommunityTags(db);
    let targetTag = tags.find(
      (t) =>
        t.slug === slug ||
        t.label.toLowerCase() === cleanLabel.toLowerCase() ||
        t.aliases.some((a) => a.toLowerCase() === cleanLabel.toLowerCase())
    );

    if (targetTag) {
      if (targetTag.status === 'merged' && targetTag.mergedIntoTagId) {
        targetTag = tags.find((t) => t.id === targetTag!.mergedIntoTagId) ?? targetTag;
      }
      if (targetTag.status === 'rejected' || targetTag.status === 'retired') {
        throw new Error(`Tag "${targetTag.label}" is ${targetTag.status}.`);
      }
      const isAdultExplicit = inferSafeAdultFlag({
        slug: targetTag.slug,
        label: targetTag.label,
        family: targetTag.family,
      });
      if (targetTag.status === 'pending' && !isAdultExplicit && targetTag.family !== 'maturity') {
        targetTag.status = 'approved';
        targetTag.updatedAt = new Date().toISOString();
      }
    } else {
      const nowIso = new Date().toISOString();
      const isAdultExplicit = inferSafeAdultFlag({
        slug,
        label: cleanLabel,
        family: params.family,
        requestedAdultExplicit: params.requestedAdultExplicit,
      });
      const canAutoApprove = !isAdultExplicit && params.family !== 'maturity';
      targetTag = {
        id: `tag-${crypto.randomUUID().slice(0, 8)}`,
        slug,
        label: cleanLabel,
        family: params.family,
        description: params.description.trim() || `Reader-tagged ${params.family} descriptor.`,
        aliases: (params.aliases ?? []).map((a) => a.trim()).filter(Boolean),
        localizedNames: { en: cleanLabel },
        isAdultExplicit,
        isContentWarning:
          Boolean(params.isContentWarning) || params.family === 'content-warning',
        isSensitive:
          isAdultExplicit ||
          Boolean(params.isContentWarning) ||
          params.family === 'content-warning' ||
          params.family === 'political-cultural',
        status: canAutoApprove ? 'approved' : 'pending',
        suggestedByUid: params.uid,
        suggestedByName: await this.resolvePublicActorLabel(params.uid, params.displayName),
        usageCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      tags.unshift(targetTag);
    }

    const assignments = this.ensureWorkTagAssignments(db);
    if (targetTag.status === 'approved') {
      const existing = assignments.find(
        (a) => a.bookId === params.bookId && a.tagId === targetTag!.id
      );
      if (!existing) {
        const nowIso = new Date().toISOString();
        assignments.push({
          id: `wta-${crypto.randomUUID().slice(0, 8)}`,
          bookId: params.bookId,
          tagId: targetTag.id,
          appliedByUid: params.uid,
          blueVotes: 1,
          redVotes: 0,
          userVotes: { [params.uid]: 'blue' },
          reportedCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        targetTag.usageCount += 1;
        targetTag.updatedAt = nowIso;
      }
    }

    await this.persist(db);
    return {
      tag: targetTag,
      assignments: [...assignments],
      tags: tags.filter((t) => t.status === 'approved'),
    };
  }

  async applyTagToWork(params: {
    bookId: string;
    tagId: string;
    uid: string;
  }): Promise<WorkTagAssignment[]> {
    const db = await this.load();
    const book = db.books.find((b) => b.id === params.bookId);
    if (!book) throw new Error('Book not found.');
    const tags = this.ensureCommunityTags(db);
    let tag = tags.find((t) => t.id === params.tagId);
    if (tag?.status === 'merged' && tag.mergedIntoTagId) {
      tag = tags.find((t) => t.id === tag!.mergedIntoTagId);
    }
    if (!tag || tag.status !== 'approved') {
      throw new Error('Only approved community tags can be applied to works.');
    }

    const assignments = this.ensureWorkTagAssignments(db);
    const existing = assignments.find(
      (a) => a.bookId === params.bookId && a.tagId === tag!.id
    );
    if (!existing) {
      const nowIso = new Date().toISOString();
      assignments.push({
        id: `wta-${crypto.randomUUID().slice(0, 8)}`,
        bookId: params.bookId,
        tagId: tag.id,
        appliedByUid: params.uid,
        blueVotes: 1,
        redVotes: 0,
        userVotes: { [params.uid]: 'blue' },
        reportedCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      tag.usageCount += 1;
      tag.updatedAt = nowIso;
      await this.persist(db);
    }
    return assignments.filter((a) => a.bookId === params.bookId);
  }

  async voteOnWorkTag(params: {
    bookId: string;
    tagId: string;
    uid: string;
    vote: TagSentimentVote | null;
  }): Promise<WorkTagAssignment> {
    const db = await this.load();
    if (!db.tagVoteTimestamps) db.tagVoteTimestamps = {};
    const nowMs = Date.now();
    const windowStart = nowMs - 60_000;
    const recent = (db.tagVoteTimestamps[params.uid] ?? []).filter(
      (iso) => Date.parse(iso) >= windowStart
    );
    if (recent.length >= 20) {
      throw new Error('Tag vote rate limit reached (max 20 votes per minute).');
    }

    const assignments = this.ensureWorkTagAssignments(db);
    const idx = assignments.findIndex(
      (a) => a.bookId === params.bookId && a.tagId === params.tagId
    );
    if (idx < 0) throw new Error('Tag assignment not found on this work.');

    const updated = applyWorkTagVote(assignments[idx], params.uid, params.vote);
    assignments[idx] = updated;
    recent.push(new Date(nowMs).toISOString());
    db.tagVoteTimestamps[params.uid] = recent;
    await this.persist(db);
    return updated;
  }

  async reportWorkTag(params: {
    bookId: string;
    tagId: string;
    uid: string;
    email: string;
    reason: string;
  }): Promise<TagReport> {
    if (!params.reason.trim()) throw new Error('Report reason is required.');
    const db = await this.load();
    const reports = this.ensureTagReports(db);
    const assignments = this.ensureWorkTagAssignments(db);
    const target = assignments.find(
      (a) => a.bookId === params.bookId && a.tagId === params.tagId
    );
    if (target) {
      target.reportedCount += 1;
      target.updatedAt = new Date().toISOString();
    }
    const nowIso = new Date().toISOString();
    const report: TagReport = {
      id: `tagrep-${crypto.randomUUID().slice(0, 8)}`,
      bookId: params.bookId,
      tagId: params.tagId,
      reporterUid: params.uid,
      reporterEmail: params.email,
      reason: params.reason.trim(),
      status: 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    reports.unshift(report);
    this.ensureAbuseReports(db).unshift({
      id: `abuse-${crypto.randomUUID().slice(0, 8)}`,
      reporterUid: params.uid,
      reporterEmail: params.email,
      targetType: 'tag',
      targetId: `${params.bookId}:${params.tagId}`,
      reason: params.reason.trim(),
      details: `Reported community tag ${params.tagId} on book ${params.bookId}`,
      status: 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    await this.persist(db);
    return report;
  }

  async getTasteProfile(uid: string): Promise<TasteSurveyProfile> {
    const db = await this.load();
    if (!db.tasteSurveys) db.tasteSurveys = {};
    return (
      db.tasteSurveys[uid] ?? {
        uid,
        tagReactions: {},
        categoryReactions: {},
        completedAt: null,
        updatedAt: new Date().toISOString(),
      }
    );
  }

  async updateTasteProfile(params: {
    uid: string;
    tagReactions?: Record<string, TasteReaction>;
    categoryReactions?: Record<string, TasteReaction>;
    completed?: boolean;
  }): Promise<TasteSurveyProfile> {
    const db = await this.load();
    if (!db.tasteSurveys) db.tasteSurveys = {};
    const existing = await this.getTasteProfile(params.uid);
    const nowIso = new Date().toISOString();
    const updated: TasteSurveyProfile = {
      uid: params.uid,
      tagReactions: params.tagReactions
        ? { ...existing.tagReactions, ...params.tagReactions }
        : existing.tagReactions,
      categoryReactions: params.categoryReactions
        ? { ...existing.categoryReactions, ...params.categoryReactions }
        : existing.categoryReactions,
      completedAt: params.completed ? nowIso : existing.completedAt,
      updatedAt: nowIso,
    };
    db.tasteSurveys[params.uid] = updated;
    await this.persist(db);
    return updated;
  }

  async resetTasteProfile(uid: string): Promise<TasteSurveyProfile> {
    const db = await this.load();
    if (!db.tasteSurveys) db.tasteSurveys = {};
    const empty: TasteSurveyProfile = {
      uid,
      tagReactions: {},
      categoryReactions: {},
      completedAt: null,
      updatedAt: new Date().toISOString(),
    };
    db.tasteSurveys[uid] = empty;
    await this.persist(db);
    return empty;
  }

  async recordAdultGateAttestation(params: {
    selfAttested: boolean;
    showExplicitContent: boolean;
  }): Promise<UserSettings> {
    const nowIso = new Date().toISOString();
    return this.updateSettings({
      adultContentGate: {
        selfAttested: params.selfAttested,
        attestedAt: params.selfAttested ? nowIso : null,
        policyVersion: ADULT_CONTENT_POLICY_VERSION,
        showExplicitContent: params.selfAttested ? params.showExplicitContent : false,
      },
    });
  }

  async listAdminTagData(): Promise<{ tags: CommunityTag[]; reports: TagReport[] }> {
    const db = await this.load();
    return {
      tags: [...this.ensureCommunityTags(db)],
      reports: [...this.ensureTagReports(db)],
    };
  }

  async moderateCommunityTag(params: {
    actor: ResolvedAdminActor;
    tagId: string;
    status: TagModerationStatus;
  }): Promise<CommunityTag[]> {
    const db = await this.load();
    const tags = this.ensureCommunityTags(db);
    const tag = tags.find((t) => t.id === params.tagId);
    if (!tag) throw new Error('Tag not found.');
    tag.status = params.status;
    tag.updatedAt = new Date().toISOString();
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: `tag.moderated.${params.status}`,
      section: 'genres',
      targetType: 'genre',
      targetId: tag.id,
      targetLabel: tag.label,
      outcome: 'success',
      summary: `Set community tag "${tag.label}" status to ${params.status}`,
    });
    await this.persist(db);
    return [...tags];
  }

  async updateAdminCommunityTag(params: {
    actor: ResolvedAdminActor;
    tagId: string;
    patch: Partial<{
      label: string;
      family: TagFamily;
      description: string;
      aliases: string[];
      localizedNames: Partial<Record<LanguageCode, string>>;
      isContentWarning: boolean;
      isSensitive: boolean;
      isAdultExplicit: boolean;
    }>;
  }): Promise<CommunityTag[]> {
    const db = await this.load();
    const tags = this.ensureCommunityTags(db);
    const tag = tags.find((t) => t.id === params.tagId);
    if (!tag) throw new Error('Tag not found.');

    if (params.patch.label?.trim()) {
      tag.label = params.patch.label.trim();
      tag.slug = slugifyGenre(tag.label);
    }
    if (params.patch.family) tag.family = params.patch.family;
    if (params.patch.description !== undefined) tag.description = params.patch.description.trim();
    if (params.patch.aliases) tag.aliases = params.patch.aliases.map((a) => a.trim()).filter(Boolean);
    if (params.patch.localizedNames) {
      tag.localizedNames = { ...tag.localizedNames, ...params.patch.localizedNames };
    }
    if (typeof params.patch.isContentWarning === 'boolean') {
      tag.isContentWarning = params.patch.isContentWarning;
    }
    if (typeof params.patch.isSensitive === 'boolean') {
      tag.isSensitive = params.patch.isSensitive;
    }
    if (typeof params.patch.isAdultExplicit === 'boolean') {
      tag.isAdultExplicit = inferSafeAdultFlag({
        slug: tag.slug,
        label: tag.label,
        family: tag.family,
        requestedAdultExplicit: params.patch.isAdultExplicit,
      });
    }
    tag.updatedAt = new Date().toISOString();

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'tag.updated',
      section: 'genres',
      targetType: 'genre',
      targetId: tag.id,
      targetLabel: tag.label,
      outcome: 'success',
      summary: `Edited community tag "${tag.label}" (${tag.family})`,
    });
    await this.persist(db);
    return [...tags];
  }

  async mergeCommunityTags(params: {
    actor: ResolvedAdminActor;
    sourceTagId: string;
    targetTagId: string;
  }): Promise<CommunityTag[]> {
    if (params.sourceTagId === params.targetTagId) {
      throw new Error('Source and target tags must be different.');
    }
    const db = await this.load();
    const tags = this.ensureCommunityTags(db);
    const source = tags.find((t) => t.id === params.sourceTagId);
    const target = tags.find((t) => t.id === params.targetTagId);
    if (!source || !target) throw new Error('Source or target tag not found.');

    const assignments = this.ensureWorkTagAssignments(db);
    for (const a of assignments) {
      if (a.tagId === source.id) {
        const duplicateTarget = assignments.find(
          (existing) => existing.bookId === a.bookId && existing.tagId === target.id
        );
        if (!duplicateTarget) {
          a.tagId = target.id;
        }
      }
    }
    // Remove duplicate assignments that had both tags on same book
    db.workTagAssignments = assignments.filter((a) => a.tagId !== source.id);

    if (!target.aliases.includes(source.label)) {
      target.aliases.push(source.label);
    }
    target.usageCount = db.workTagAssignments.filter((a) => a.tagId === target.id).length;
    target.updatedAt = new Date().toISOString();

    source.status = 'merged';
    source.mergedIntoTagId = target.id;
    source.updatedAt = new Date().toISOString();

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'tag.merged',
      section: 'genres',
      targetType: 'genre',
      targetId: target.id,
      targetLabel: `${source.label} -> ${target.label}`,
      outcome: 'success',
      summary: `Merged tag "${source.label}" into "${target.label}"`,
    });
    await this.persist(db);
    return [...tags];
  }

  async resolveTagReport(params: {
    actor: ResolvedAdminActor;
    reportId: string;
    decision: 'resolved' | 'dismissed';
    removeAssignment?: boolean;
  }): Promise<{ reports: TagReport[]; assignments: WorkTagAssignment[] }> {
    const db = await this.load();
    const reports = this.ensureTagReports(db);
    const report = reports.find((r) => r.id === params.reportId);
    if (!report) throw new Error('Tag report not found.');
    report.status = params.decision;
    report.resolvedByEmail = params.actor.email;
    report.updatedAt = new Date().toISOString();

    let assignments = this.ensureWorkTagAssignments(db);
    if (params.removeAssignment) {
      assignments = assignments.filter(
        (a) => !(a.bookId === report.bookId && a.tagId === report.tagId)
      );
      db.workTagAssignments = assignments;
    }

    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: `tag.report_${params.decision}`,
      section: 'genres',
      targetType: 'genre',
      targetId: report.id,
      outcome: 'success',
      summary: `Marked tag report ${report.id} as ${params.decision}${params.removeAssignment ? ' and removed assignment' : ''}`,
    });
    await this.persist(db);
    return { reports: [...reports], assignments: [...assignments] };
  }

  // --- Prompt 5: Community Chat, Groups, DMs & Opt-in Bots ---

  private ensureChatGroups(db: DatabaseSchema): ChatGroup[] {
    if (!db.chatGroups || db.chatGroups.length === 0) {
      db.chatGroups = createSeedChatGroups();
    }
    return db.chatGroups;
  }

  private ensureChatMessages(db: DatabaseSchema): ChatMessage[] {
    if (!db.chatMessages) db.chatMessages = createSeedChatMessages();
    return db.chatMessages;
  }

  private getOrInitChatPrivacy(db: DatabaseSchema, uid: string): ChatPrivacySettings {
    if (!db.chatPrivacyByUid) db.chatPrivacyByUid = {};
    if (!db.chatPrivacyByUid[uid]) {
      db.chatPrivacyByUid[uid] = { ...DEFAULT_CHAT_PRIVACY_SETTINGS, blockedUserIds: [], mutedThreadIds: [], archivedThreadIds: [] };
    }
    return db.chatPrivacyByUid[uid];
  }

  private getOrInitBotPrefs(db: DatabaseSchema, uid: string): ChatBotPreference[] {
    if (!db.chatBotPrefsByUid) db.chatBotPrefsByUid = {};
    if (!db.chatBotPrefsByUid[uid]) {
      db.chatBotPrefsByUid[uid] = createDefaultBotPreferences();
    }
    return db.chatBotPrefsByUid[uid];
  }

  private getOrInitNotificationPrefs(db: DatabaseSchema, uid: string): ChatNotificationPrefs {
    if (!db.chatNotificationPrefsByUid) db.chatNotificationPrefsByUid = {};
    if (!db.chatNotificationPrefsByUid[uid]) {
      db.chatNotificationPrefsByUid[uid] = { ...DEFAULT_CHAT_NOTIFICATION_PREFS };
    }
    return db.chatNotificationPrefsByUid[uid];
  }

  private sanitizeGroupForActor(
    group: ChatGroup,
    viewerUid: string | null,
    db?: DatabaseSchema
  ): ChatGroup {
    const actor = viewerUid ? group.members.find((m) => m.uid === viewerUid) : undefined;
    const isMod = Boolean(actor && ['owner', 'admin', 'moderator'].includes(actor.role));
    const hydratedGroup: ChatGroup = db
      ? {
          ...group,
          members: group.members.map((m) => ({
            ...m,
            displayName: this.resolveStoredActorLabelSync(db, m.uid, m.displayName),
          })),
          joinRequests: group.joinRequests.map((req) => ({
            ...req,
            displayName: this.resolveStoredActorLabelSync(db, req.uid, req.displayName),
          })),
        }
      : group;
    if (isMod || !hydratedGroup.inviteCode) {
      return hydratedGroup;
    }
    const { inviteCode: _stripped, ...rest } = hydratedGroup;
    return rest;
  }

  async getCommunityOverview(uid: string | null) {
    const db = await this.load();
    const groups = this.ensureChatGroups(db)
      .filter((g) => g.visibility === 'public' || (uid && g.members.some((m) => m.uid === uid)))
      .map((g) => this.sanitizeGroupForActor(g, uid, db));

    if (!uid) {
      return {
        groups,
        dmThreads: [],
        privacySettings: { ...DEFAULT_CHAT_PRIVACY_SETTINGS },
        botPrefs: createDefaultBotPreferences(),
        notificationPrefs: { ...DEFAULT_CHAT_NOTIFICATION_PREFS },
        notifications: [],
      };
    }

    const dmThreads = (db.dmThreads ?? [])
      .filter((t) => t.participantUids.includes(uid))
      .map((t) => this.hydrateDmThreadSync(db, t));
    const privacySettings = this.getOrInitChatPrivacy(db, uid);
    const botPrefs = this.getOrInitBotPrefs(db, uid);
    const notificationPrefs = this.getOrInitNotificationPrefs(db, uid);
    const notifications = (db.userNotifications ?? []).filter((n) => n.uid === uid);

    return {
      groups,
      dmThreads,
      privacySettings,
      botPrefs,
      notificationPrefs,
      notifications,
    };
  }

  async createChatGroup(params: {
    uid: string;
    displayName: string;
    name: string;
    description: string;
    visibility: ChatGroupVisibility;
    bookId?: string | null;
    slowModeSeconds?: number;
  }): Promise<ChatGroup> {
    if (params.name.trim().length < 2) throw new Error('Group name is required.');
    const db = await this.load();
    const groups = this.ensureChatGroups(db);
    const linkedBook = params.bookId
      ? db.books.find((b) => b.id === params.bookId)
      : undefined;
    const nowIso = new Date().toISOString();
    const group: ChatGroup = {
      id: `grp-${crypto.randomUUID().slice(0, 8)}`,
      name: params.name.trim(),
      description: params.description.trim() || 'Community reading group.',
      visibility: params.visibility,
      bookId: linkedBook?.id ?? null,
      bookTitle: linkedBook?.title,
      inviteCode:
        params.visibility === 'invite-only'
          ? crypto.randomUUID().slice(0, 6).toUpperCase()
          : undefined,
      slowModeSeconds: Math.max(0, Math.min(300, params.slowModeSeconds ?? 0)),
      createdByUid: params.uid,
      members: [
        {
          uid: params.uid,
          displayName: params.displayName,
          role: 'owner',
          joinedAt: nowIso,
        },
      ],
      joinRequests: [],
      pinnedMessageIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    groups.unshift(group);
    await this.persist(db);
    return group;
  }

  async joinChatGroup(params: {
    groupId: string;
    uid: string;
    displayName: string;
    note?: string;
    inviteCode?: string;
  }): Promise<{ group: ChatGroup; joined: boolean; pendingRequest: boolean }> {
    const db = await this.load();
    const groups = this.ensureChatGroups(db);
    const group = groups.find((g) => g.id === params.groupId);
    if (!group) throw new Error('Chat group not found.');
    if (group.members.some((m) => m.uid === params.uid)) {
      return {
        group: this.sanitizeGroupForActor(group, params.uid),
        joined: true,
        pendingRequest: false,
      };
    }

    const nowIso = new Date().toISOString();
    if (group.visibility === 'invite-only') {
      if (!params.inviteCode || params.inviteCode.trim().toUpperCase() !== group.inviteCode) {
        throw new Error('Valid invite code required for invite-only group.');
      }
      group.members.push({
        uid: params.uid,
        displayName: params.displayName,
        role: 'member',
        joinedAt: nowIso,
      });
      group.updatedAt = nowIso;
      await this.persist(db);
      return {
        group: this.sanitizeGroupForActor(group, params.uid),
        joined: true,
        pendingRequest: false,
      };
    }

    if (group.visibility === 'private') {
      const existingReq = group.joinRequests.find(
        (r) => r.uid === params.uid && r.status === 'pending'
      );
      if (!existingReq) {
        group.joinRequests.push({
          id: `jreq-${crypto.randomUUID().slice(0, 8)}`,
          uid: params.uid,
          displayName: params.displayName,
          note: params.note?.trim() ?? '',
          status: 'pending',
          createdAt: nowIso,
        });
        group.updatedAt = nowIso;
        await this.persist(db);
      }
      return {
        group: this.sanitizeGroupForActor(group, params.uid),
        joined: false,
        pendingRequest: true,
      };
    }

    group.members.push({
      uid: params.uid,
      displayName: params.displayName,
      role: 'member',
      joinedAt: nowIso,
    });
    group.updatedAt = nowIso;
    await this.persist(db);
    return {
      group: this.sanitizeGroupForActor(group, params.uid),
      joined: true,
      pendingRequest: false,
    };
  }

  async leaveChatGroup(groupId: string, uid: string): Promise<ChatGroup> {
    const db = await this.load();
    const group = this.ensureChatGroups(db).find((g) => g.id === groupId);
    if (!group) throw new Error('Chat group not found.');
    group.members = group.members.filter((m) => m.uid !== uid);
    group.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGroupForActor(group, uid);
  }

  async reviewGroupJoinRequest(params: {
    groupId: string;
    requestId: string;
    actorUid: string;
    decision: 'approved' | 'rejected';
  }): Promise<ChatGroup> {
    const db = await this.load();
    const group = this.ensureChatGroups(db).find((g) => g.id === params.groupId);
    if (!group) throw new Error('Chat group not found.');
    const actor = group.members.find((m) => m.uid === params.actorUid);
    if (!actor || !['owner', 'admin', 'moderator'].includes(actor.role)) {
      throw new Error('Only group moderators, admins, or owners can review join requests.');
    }
    const req = group.joinRequests.find((r) => r.id === params.requestId);
    if (!req) throw new Error('Join request not found.');
    req.status = params.decision;
    if (
      params.decision === 'approved' &&
      !group.members.some((m) => m.uid === req.uid)
    ) {
      group.members.push({
        uid: req.uid,
        displayName: req.displayName,
        role: 'member',
        joinedAt: new Date().toISOString(),
      });
    }
    group.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGroupForActor(group, params.actorUid);
  }

  async updateGroupMemberRole(params: {
    groupId: string;
    actorUid: string;
    targetUid: string;
    role: ChatMemberRole | 'kick';
  }): Promise<ChatGroup> {
    const db = await this.load();
    const group = this.ensureChatGroups(db).find((g) => g.id === params.groupId);
    if (!group) throw new Error('Chat group not found.');
    const actor = group.members.find((m) => m.uid === params.actorUid);
    if (!actor || !['owner', 'admin'].includes(actor.role)) {
      throw new Error('Only group owners or admins can manage member roles.');
    }
    if (params.role === 'kick') {
      group.members = group.members.filter((m) => m.uid !== params.targetUid);
    } else {
      const target = group.members.find((m) => m.uid === params.targetUid);
      if (!target) throw new Error('Member not found.');
      if (target.role === 'owner' && actor.role !== 'owner') {
        throw new Error('Cannot alter the group owner role.');
      }
      target.role = params.role;
    }
    group.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGroupForActor(group, params.actorUid);
  }

  async listGroupMessages(
    groupId: string,
    viewerUid?: string | null,
    isStaff = false
  ): Promise<ChatMessage[]> {
    const db = await this.load();
    const group = this.ensureChatGroups(db).find((g) => g.id === groupId);
    if (!group) throw new Error('Chat group not found.');
    if (group.visibility !== 'public') {
      if (!viewerUid) {
        throw new Error('Authentication required for private group messages.');
      }
      const isMember = group.members.some((m) => m.uid === viewerUid);
      if (!isMember && !isStaff) {
        throw new Error('Join this group before viewing messages.');
      }
    }
    return this.ensureChatMessages(db)
      .filter((m) => m.groupId === groupId)
      .map((m) => this.hydrateChatMessageSync(db, m));
  }

  async sendGroupMessage(params: {
    groupId: string;
    uid: string;
    displayName: string;
    text: string;
    bookId?: string | null;
    chapterNumber?: number | null;
    isSpoilerTagged?: boolean;
    replyToMessageId?: string | null;
    bookShare?: ChatBookSharePayload | null;
  }): Promise<ChatMessage> {
    const cleanText = params.text.trim();
    if ((!cleanText && !params.bookShare) || cleanText.length > 2000) {
      throw new Error('Message must be between 1 and 2000 characters.');
    }
    const db = await this.load();
    await this.enforceContentModeration(db, {
      uid: params.uid,
      displayName: params.displayName,
      text: cleanText,
      surface: 'group-chat',
    });
    const publicActorName = this.resolveStoredActorLabelSync(db, params.uid, params.displayName);
    const group = this.ensureChatGroups(db).find((g) => g.id === params.groupId);
    if (!group) throw new Error('Chat group not found.');

    let member = group.members.find((m) => m.uid === params.uid);
    if (!member) {
      if (group.visibility === 'public') {
        member = {
          uid: params.uid,
          displayName: publicActorName,
          role: 'member',
          joinedAt: new Date().toISOString(),
        };
        group.members.push(member);
      } else {
        throw new Error('Join this group before posting.');
      }
    } else {
      member.displayName = publicActorName;
    }

    const messages = this.ensureChatMessages(db);
    const lastUserMsg = [...messages]
      .reverse()
      .find((m) => m.groupId === group.id && m.senderUid === params.uid && !m.deletedAt);
    const slowCheck = checkSlowModeAllowed({
      slowModeSeconds: group.slowModeSeconds,
      lastSentIso: lastUserMsg?.createdAt,
    });
    if (!slowCheck.allowed && !['owner', 'admin', 'moderator'].includes(member.role)) {
      throw new Error(`Slow mode active: wait ${slowCheck.waitSeconds}s before posting again.`);
    }

    const msg: ChatMessage = {
      id: `chatmsg-${crypto.randomUUID().slice(0, 8)}`,
      groupId: group.id,
      senderUid: params.uid,
      senderName: publicActorName,
      senderRole: member.role,
      text: cleanText || `Shared "${params.bookShare?.title}"`,
      bookId: params.bookShare?.bookId ?? params.bookId ?? group.bookId,
      chapterNumber: params.bookShare?.chapterNumber ?? params.chapterNumber ?? null,
      isSpoilerTagged: Boolean(params.isSpoilerTagged || params.bookShare?.isSpoiler),
      replyToMessageId: params.replyToMessageId ?? null,
      bookShare: params.bookShare ?? null,
      reactions: {},
      createdAt: new Date().toISOString(),
    };
    messages.push(msg);
    await this.persist(db);
    return msg;
  }

  async mutateGroupMessage(params: {
    groupId: string;
    messageId: string;
    uid: string;
    action: 'edit' | 'delete' | 'pin' | 'unpin' | 'react';
    text?: string;
    emoji?: string;
  }): Promise<{ group: ChatGroup; messages: ChatMessage[] }> {
    const db = await this.load();
    const statusBlock = this.getActorStatusBlockSync(db, params.uid);
    if (statusBlock.blocked) {
      throw new Error(statusBlock.reason || '[ACCOUNT_BANNED] Account is banned.');
    }
    const group = this.ensureChatGroups(db).find((g) => g.id === params.groupId);
    if (!group) throw new Error('Chat group not found.');
    const actor = group.members.find((m) => m.uid === params.uid);
    if (group.visibility !== 'public' && !actor) {
      throw new Error('Join this group before interacting with messages.');
    }
    const messages = this.ensureChatMessages(db);
    const msg = messages.find((m) => m.id === params.messageId && m.groupId === group.id);
    if (!msg) throw new Error('Message not found.');

    const isMod = Boolean(actor && ['owner', 'admin', 'moderator'].includes(actor.role));

    if (params.action === 'edit') {
      if (msg.senderUid !== params.uid) throw new Error('Only the author can edit this message.');
      if (!params.text?.trim()) throw new Error('Message text cannot be empty.');
      await this.enforceContentModeration(db, {
        uid: params.uid,
        displayName: actor?.displayName,
        text: params.text.trim(),
        surface: 'group-chat',
      });
      msg.text = params.text.trim();
      msg.editedAt = new Date().toISOString();
    } else if (params.action === 'delete') {
      if (msg.senderUid !== params.uid && !isMod) {
        throw new Error('Permission denied deleting message.');
      }
      msg.deletedAt = new Date().toISOString();
      msg.text = '[Message removed]';
    } else if (params.action === 'pin') {
      if (!isMod) throw new Error('Only moderators/admins can pin messages.');
      if (!group.pinnedMessageIds.includes(msg.id)) {
        group.pinnedMessageIds.unshift(msg.id);
      }
    } else if (params.action === 'unpin') {
      if (!isMod) throw new Error('Only moderators/admins can unpin messages.');
      group.pinnedMessageIds = group.pinnedMessageIds.filter((id) => id !== msg.id);
    } else if (params.action === 'react') {
      const emoji = (params.emoji || '👍').slice(0, 8);
      const current = msg.reactions[emoji] ?? [];
      if (current.includes(params.uid)) {
        msg.reactions[emoji] = current.filter((u) => u !== params.uid);
      } else {
        msg.reactions[emoji] = [...current, params.uid];
      }
    }

    await this.persist(db);
    return {
      group: this.sanitizeGroupForActor(group, params.uid, db),
      messages: messages
        .filter((m) => m.groupId === group.id)
        .map((m) => this.hydrateChatMessageSync(db, m)),
    };
  }

  private ensureLiveChatMessages(db: DatabaseSchema): LiveChatMessage[] {
    if (!db.liveChatMessages) {
      db.liveChatMessages = createSeedLiveChatMessages();
    }
    return db.liveChatMessages;
  }

  async listLiveChatChannels(): Promise<LiveChatChannel[]> {
    return DEFAULT_LIVE_CHAT_CHANNELS;
  }

  async listLiveChatMessages(
    channelId: string,
    viewerUid?: string | null
  ): Promise<LiveChatMessage[]> {
    const db = await this.load();
    const dmThreadId = extractDmThreadIdFromChannel(channelId);
    if (dmThreadId) {
      if (!viewerUid) return [];
      const thread = (db.dmThreads ?? []).find((t) => t.id === dmThreadId);
      if (!thread || !thread.participantUids.includes(viewerUid)) {
        throw new Error('Direct message thread not found.');
      }
      return (db.dmMessages ?? [])
        .filter((m) => m.threadId === dmThreadId)
        .map((m) => ({
          id: m.id,
          channelId,
          senderUid: m.senderUid,
          senderName: this.resolveStoredActorLabelSync(db, m.senderUid, m.senderName),
          text: m.text,
          replyToMessageId: m.replyToMessageId ?? null,
          replyToSenderName: m.replyToSenderName ?? null,
          replyToText: m.replyToText ?? null,
          reactions: m.reactions ?? {},
          createdAt: m.createdAt,
        }));
    }

    const validChannel = DEFAULT_LIVE_CHAT_CHANNELS.some((c) => c.id === channelId);
    if (!validChannel) {
      throw new Error('Live chat channel not found.');
    }

    return this.ensureLiveChatMessages(db)
      .filter((m) => m.channelId === channelId)
      .slice(-150)
      .map((m) => ({
        ...m,
        senderName: this.resolveStoredActorLabelSync(db, m.senderUid, m.senderName),
      }));
  }

  async postLiveChatMessage(params: {
    channelId: string;
    uid: string;
    displayName?: string | null;
    text: string;
    replyToMessageId?: string | null;
  }): Promise<LiveChatMessage> {
    const validated = validateLiveChatText(params.text);
    if (!validated.ok) {
      throw new Error(validated.error);
    }

    const db = await this.load();
    const senderName = this.resolveStoredActorLabelSync(db, params.uid, params.displayName);
    const dmThreadId = extractDmThreadIdFromChannel(params.channelId);

    if (dmThreadId) {
      const result = await this.sendDirectMessage({
        senderUid: params.uid,
        senderName,
        threadId: dmThreadId,
        text: validated.text,
        replyToMessageId: params.replyToMessageId ?? null,
      });
      return {
        id: result.message.id,
        channelId: params.channelId,
        senderUid: result.message.senderUid,
        senderName: result.message.senderName,
        text: result.message.text,
        replyToMessageId: result.message.replyToMessageId ?? null,
        replyToSenderName: result.message.replyToSenderName ?? null,
        replyToText: result.message.replyToText ?? null,
        reactions: result.message.reactions ?? {},
        createdAt: result.message.createdAt,
      };
    }

    const validChannel = DEFAULT_LIVE_CHAT_CHANNELS.some((c) => c.id === params.channelId);
    if (!validChannel) {
      throw new Error('Live chat channel not found.');
    }

    await this.enforceContentModeration(db, {
      uid: params.uid,
      displayName: senderName,
      text: validated.text,
      surface: 'live-chat',
    });

    const liveMessages = this.ensureLiveChatMessages(db);
    const quoted = params.replyToMessageId
      ? liveMessages.find(
          (m) => m.id === params.replyToMessageId && m.channelId === params.channelId
        )
      : undefined;

    const message: LiveChatMessage = {
      id: `livemsg-${crypto.randomUUID().slice(0, 10)}`,
      channelId: params.channelId,
      senderUid: params.uid,
      senderName,
      senderRole: 'member',
      text: validated.text,
      replyToMessageId: quoted?.id ?? null,
      replyToSenderName: quoted
        ? this.resolveStoredActorLabelSync(db, quoted.senderUid, quoted.senderName)
        : null,
      replyToText: quoted ? quoted.text.slice(0, 120) : null,
      reactions: {},
      createdAt: new Date().toISOString(),
    };
    liveMessages.push(message);
    if (liveMessages.length > 600) {
      db.liveChatMessages = liveMessages.slice(-600);
    }
    await this.persist(db);
    return message;
  }

  async toggleLiveChatReaction(params: {
    channelId: string;
    messageId: string;
    uid: string;
    emoji: string;
  }): Promise<LiveChatMessage> {
    const db = await this.load();
    const statusBlock = this.getActorStatusBlockSync(db, params.uid);
    if (statusBlock.blocked) {
      throw new Error(statusBlock.reason || '[ACCOUNT_BANNED] Account is banned.');
    }
    const dmThreadId = extractDmThreadIdFromChannel(params.channelId);
    if (dmThreadId) {
      const thread = (db.dmThreads ?? []).find((t) => t.id === dmThreadId);
      if (!thread || !thread.participantUids.includes(params.uid)) {
        throw new Error('Direct message thread not found.');
      }
      const dmMsg = (db.dmMessages ?? []).find(
        (m) => m.id === params.messageId && m.threadId === dmThreadId
      );
      if (!dmMsg) {
        throw new Error('Direct message not found.');
      }
      dmMsg.reactions = toggleLiveReactionMap(dmMsg.reactions ?? {}, params.emoji, params.uid);
      await this.persist(db);
      return {
        id: dmMsg.id,
        channelId: params.channelId,
        senderUid: dmMsg.senderUid,
        senderName: this.resolveStoredActorLabelSync(db, dmMsg.senderUid, dmMsg.senderName),
        text: dmMsg.text,
        replyToMessageId: dmMsg.replyToMessageId ?? null,
        replyToSenderName: dmMsg.replyToSenderName ?? null,
        replyToText: dmMsg.replyToText ?? null,
        reactions: dmMsg.reactions,
        createdAt: dmMsg.createdAt,
      };
    }

    const liveMessages = this.ensureLiveChatMessages(db);
    const msg = liveMessages.find(
      (m) => m.id === params.messageId && m.channelId === params.channelId
    );
    if (!msg) {
      throw new Error('Live chat message not found.');
    }
    msg.reactions = toggleLiveReactionMap(msg.reactions, params.emoji, params.uid);
    await this.persist(db);
    return {
      ...msg,
      senderName: this.resolveStoredActorLabelSync(db, msg.senderUid, msg.senderName),
    };
  }

  async listDmMessages(threadId: string, uid: string): Promise<DirectMessageItem[]> {
    const db = await this.load();
    const thread = (db.dmThreads ?? []).find((t) => t.id === threadId);
    if (!thread || !thread.participantUids.includes(uid)) {
      throw new Error('Direct message thread not found.');
    }
    return (db.dmMessages ?? [])
      .filter((m) => m.threadId === threadId)
      .map((m) => ({
        ...m,
        senderName: this.resolveStoredActorLabelSync(db, m.senderUid, m.senderName),
      }));
  }

  async sendDirectMessage(params: {
    senderUid: string;
    senderName: string;
    recipientUid?: string;
    recipientName?: string;
    threadId?: string;
    text: string;
    bookShare?: ChatBookSharePayload | null;
    replyToMessageId?: string | null;
  }): Promise<{ thread: DirectMessageThread; message: DirectMessageItem }> {
    const cleanText = params.text.trim();
    if ((!cleanText && !params.bookShare) || cleanText.length > 2000) {
      throw new Error('Direct message must be between 1 and 2000 characters.');
    }
    const db = await this.load();
    await this.enforceContentModeration(db, {
      uid: params.senderUid,
      displayName: params.senderName,
      text: cleanText,
      surface: 'direct-message',
    });
    if (!db.dmThreads) db.dmThreads = [];
    if (!db.dmMessages) db.dmMessages = [];
    const publicSenderName = this.resolveStoredActorLabelSync(
      db,
      params.senderUid,
      params.senderName
    );

    let thread = params.threadId
      ? db.dmThreads.find((t) => t.id === params.threadId)
      : undefined;

    const targetUid =
      thread?.participantUids.find((u) => u !== params.senderUid) ??
      params.recipientUid ??
      '';
    if (!targetUid) throw new Error('Recipient is required.');

    const senderPrivacy = this.getOrInitChatPrivacy(db, params.senderUid);
    const recipientPrivacy = this.getOrInitChatPrivacy(db, targetUid);
    const shareMutualGroup = this.ensureChatGroups(db).some(
      (g) =>
        g.members.some((m) => m.uid === params.senderUid) &&
        g.members.some((m) => m.uid === targetUid)
    );
    const check = canUserSendDirectMessage({
      senderUid: params.senderUid,
      recipientUid: targetUid,
      senderPrivacy,
      recipientPrivacy,
      shareMutualGroup,
    });
    if (!check.allowed) {
      throw new Error(check.reason || 'Direct messaging blocked by recipient privacy settings.');
    }

    const displayMessage = cleanText || `Shared "${params.bookShare?.title}"`;
    const nowIso = new Date().toISOString();
    if (!thread) {
      thread = db.dmThreads.find(
        (t) =>
          t.participantUids.includes(params.senderUid) &&
          t.participantUids.includes(targetUid)
      );
    }

    const publicRecipientName = this.resolveStoredActorLabelSync(
      db,
      targetUid,
      params.recipientName
    );

    if (!thread) {
      thread = {
        id: `dm-${crypto.randomUUID().slice(0, 8)}`,
        participantUids: [params.senderUid, targetUid],
        participantNames: {
          [params.senderUid]: publicSenderName,
          [targetUid]: publicRecipientName,
        },
        status: check.startsAsRequest ? 'pending-request' : 'accepted',
        requestedByUid: params.senderUid,
        lastMessageAt: nowIso,
        lastMessagePreview: displayMessage.slice(0, 90),
        createdAt: nowIso,
      };
      db.dmThreads.unshift(thread);
    } else {
      if (thread.status === 'declined') {
        throw new Error('This direct message request was declined.');
      }
      thread.participantNames[params.senderUid] = publicSenderName;
      thread.lastMessageAt = nowIso;
      thread.lastMessagePreview = displayMessage.slice(0, 90);
    }

    const quotedDm = params.replyToMessageId
      ? db.dmMessages.find(
          (m) => m.id === params.replyToMessageId && m.threadId === thread.id
        )
      : undefined;

    const message: DirectMessageItem = {
      id: `dmmsg-${crypto.randomUUID().slice(0, 8)}`,
      threadId: thread.id,
      senderUid: params.senderUid,
      senderName: publicSenderName,
      text: displayMessage,
      bookShare: params.bookShare ?? null,
      replyToMessageId: quotedDm?.id ?? null,
      replyToSenderName: quotedDm
        ? this.resolveStoredActorLabelSync(db, quotedDm.senderUid, quotedDm.senderName)
        : null,
      replyToText: quotedDm ? quotedDm.text.slice(0, 120) : null,
      reactions: {},
      createdAt: nowIso,
    };
    db.dmMessages.push(message);
    await this.persist(db);
    return { thread: this.hydrateDmThreadSync(db, thread), message };
  }

  async respondToDmThread(params: {
    threadId: string;
    uid: string;
    action: 'accept' | 'decline' | 'mute' | 'unmute' | 'archive' | 'unarchive';
  }): Promise<{ thread: DirectMessageThread; privacySettings: ChatPrivacySettings }> {
    const db = await this.load();
    const thread = (db.dmThreads ?? []).find((t) => t.id === params.threadId);
    if (!thread || !thread.participantUids.includes(params.uid)) {
      throw new Error('Thread not found.');
    }
    const privacy = this.getOrInitChatPrivacy(db, params.uid);
    if (params.action === 'accept') thread.status = 'accepted';
    if (params.action === 'decline') thread.status = 'declined';
    if (params.action === 'mute' && !privacy.mutedThreadIds.includes(thread.id)) {
      privacy.mutedThreadIds.push(thread.id);
    }
    if (params.action === 'unmute') {
      privacy.mutedThreadIds = privacy.mutedThreadIds.filter((id) => id !== thread.id);
    }
    if (params.action === 'archive' && !privacy.archivedThreadIds.includes(thread.id)) {
      privacy.archivedThreadIds.push(thread.id);
    }
    if (params.action === 'unarchive') {
      privacy.archivedThreadIds = privacy.archivedThreadIds.filter((id) => id !== thread.id);
    }
    privacy.updatedAt = new Date().toISOString();
    await this.persist(db);
    return { thread, privacySettings: privacy };
  }

  async updateChatPrivacySettings(
    uid: string,
    patch: Partial<{
      whoCanMessageMe: DmPrivacyWho;
      blockUid: string;
      unblockUid: string;
    }>
  ): Promise<ChatPrivacySettings> {
    const db = await this.load();
    const privacy = this.getOrInitChatPrivacy(db, uid);
    if (patch.whoCanMessageMe) {
      privacy.whoCanMessageMe = patch.whoCanMessageMe;
    }
    if (patch.blockUid && !privacy.blockedUserIds.includes(patch.blockUid)) {
      privacy.blockedUserIds.push(patch.blockUid);
    }
    if (patch.unblockUid) {
      privacy.blockedUserIds = privacy.blockedUserIds.filter((id) => id !== patch.unblockUid);
    }
    privacy.updatedAt = new Date().toISOString();
    await this.persist(db);
    return privacy;
  }

  async updateBotPreference(params: {
    uid: string;
    botId: ChatBotId;
    optedIn?: boolean;
    muted?: boolean;
    allowReadTaste?: boolean;
  }): Promise<ChatBotPreference[]> {
    const db = await this.load();
    const prefs = this.getOrInitBotPrefs(db, params.uid);
    const target = prefs.find((b) => b.botId === params.botId);
    if (!target) throw new Error('Unknown bot ID.');
    if (typeof params.optedIn === 'boolean') target.optedIn = params.optedIn;
    if (typeof params.muted === 'boolean') target.muted = params.muted;
    if (typeof params.allowReadTaste === 'boolean') {
      target.allowReadTaste = params.allowReadTaste;
    }
    target.updatedAt = new Date().toISOString();
    await this.persist(db);
    return [...prefs];
  }

  async askCommunityBot(params: {
    uid: string;
    botId: ChatBotId;
    prompt: string;
  }): Promise<{ reply: string; notifications: UserNotificationItem[] }> {
    const db = await this.load();
    const prefs = this.getOrInitBotPrefs(db, params.uid);
    const target = prefs.find((b) => b.botId === params.botId);
    if (!target) throw new Error('Unknown bot ID.');

    const tasteProfile = db.tasteSurveys?.[params.uid] ?? null;
    const reply = buildBotReply({
      botId: params.botId,
      prompt: params.prompt,
      botPref: target,
      books: db.books.map(toSummary),
      tags: this.ensureCommunityTags(db),
      tasteProfile,
    });

    if (!db.userNotifications) db.userNotifications = [];
    if (target.optedIn && !target.muted) {
      db.userNotifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        uid: params.uid,
        botId: params.botId,
        title: `${params.botId} reply`,
        body: reply,
        category: 'bot',
        read: false,
        createdAt: new Date().toISOString(),
      });
      await this.persist(db);
    }

    return {
      reply,
      notifications: db.userNotifications.filter((n) => n.uid === params.uid),
    };
  }

  async updateChatNotificationPrefs(
    uid: string,
    patch: Partial<ChatNotificationPrefs>
  ): Promise<ChatNotificationPrefs> {
    const db = await this.load();
    const current = this.getOrInitNotificationPrefs(db, uid);
    db.chatNotificationPrefsByUid![uid] = {
      ...current,
      ...patch,
    };
    await this.persist(db);
    return db.chatNotificationPrefsByUid![uid];
  }

  async markUserNotificationsRead(
    uid: string,
    notificationId?: string
  ): Promise<UserNotificationItem[]> {
    const db = await this.load();
    if (!db.userNotifications) db.userNotifications = [];
    for (const item of db.userNotifications) {
      if (item.uid === uid && (!notificationId || item.id === notificationId)) {
        item.read = true;
      }
    }
    await this.persist(db);
    return db.userNotifications.filter((n) => n.uid === uid);
  }

  private ensurePageComments(db: DatabaseSchema): PageCommentRecord[] {
    if (!db.pageComments) {
      db.pageComments = createSeedPageComments();
    }
    return db.pageComments;
  }

  async listPageComments(params: {
    bookId: string;
    chapterId?: string;
    kind?: PageCommentKind | 'all';
  }): Promise<PageCommentRecord[]> {
    const db = await this.load();
    const list = this.ensurePageComments(db).filter((c) => {
      if (c.bookId !== params.bookId) return false;
      if (params.chapterId && c.chapterId !== params.chapterId) return false;
      if (params.kind && params.kind !== 'all' && c.kind !== params.kind) return false;
      return true;
    });
    return [...list]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => this.hydratePageCommentSync(db, c));
  }

  async createPageComment(params: {
    bookId: string;
    chapterId: string;
    chapterNumber: number;
    kind: PageCommentKind;
    targetType: PageCommentTargetType;
    paragraphId?: string | null;
    paragraphIndex?: number | null;
    sentenceIndex?: number | null;
    targetExcerpt?: string | null;
    rating?: number | null;
    authorUid: string;
    authorName: string;
    text: string;
  }): Promise<PageCommentRecord> {
    const cleanText = params.text.trim();
    if (!cleanText || cleanText.length > 2000) {
      throw new Error('Comment text must be between 1 and 2000 characters.');
    }
    const db = await this.load();
    await this.enforceContentModeration(db, {
      uid: params.authorUid,
      displayName: params.authorName,
      text: cleanText,
      surface: 'page-comment',
    });
    const book = db.books.find((b) => b.id === params.bookId);
    if (!book) throw new Error('Book not found.');
    const chapter = book.chapters.find((c) => c.id === params.chapterId);
    if (!chapter) throw new Error('Chapter not found.');

    const cleanRating =
      params.kind === 'review' && typeof params.rating === 'number'
        ? Math.max(1, Math.min(5, Math.round(params.rating)))
        : null;

    const publicAuthorName = this.resolveStoredActorLabelSync(
      db,
      params.authorUid,
      params.authorName
    );
    const nowIso = new Date().toISOString();
    const record: PageCommentRecord = {
      id: `pcomment-${crypto.randomUUID().slice(0, 8)}`,
      bookId: book.id,
      chapterId: chapter.id,
      chapterNumber: params.chapterNumber || chapter.chapterNumber,
      kind: params.kind,
      targetType: params.targetType,
      paragraphId: params.paragraphId ?? null,
      paragraphIndex: typeof params.paragraphIndex === 'number' ? params.paragraphIndex : null,
      sentenceIndex: typeof params.sentenceIndex === 'number' ? params.sentenceIndex : null,
      targetExcerpt: params.targetExcerpt ? params.targetExcerpt.trim().slice(0, 280) : null,
      rating: cleanRating,
      authorUid: params.authorUid,
      authorName: publicAuthorName,
      text: cleanText,
      thumbsUpUids: [],
      thumbsDownUids: [],
      replies: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const list = this.ensurePageComments(db);
    list.unshift(record);
    await this.persist(db);
    return this.hydratePageCommentSync(db, record);
  }

  async votePageComment(params: {
    bookId: string;
    commentId: string;
    uid: string;
    vote: 'up' | 'down';
  }): Promise<PageCommentRecord> {
    const db = await this.load();
    const list = this.ensurePageComments(db);
    const comment = list.find((c) => c.id === params.commentId && c.bookId === params.bookId);
    if (!comment) throw new Error('Page comment not found.');

    const next = toggleThumbsVote(comment.thumbsUpUids, comment.thumbsDownUids, params.uid, params.vote);
    comment.thumbsUpUids = next.thumbsUpUids;
    comment.thumbsDownUids = next.thumbsDownUids;
    comment.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.hydratePageCommentSync(db, comment);
  }

  async replyToPageComment(params: {
    bookId: string;
    commentId: string;
    authorUid: string;
    authorName: string;
    text: string;
  }): Promise<PageCommentRecord> {
    const cleanText = params.text.trim();
    if (!cleanText || cleanText.length > 1200) {
      throw new Error('Reply must be between 1 and 1200 characters.');
    }
    const db = await this.load();
    await this.enforceContentModeration(db, {
      uid: params.authorUid,
      displayName: params.authorName,
      text: cleanText,
      surface: 'page-comment',
    });
    const list = this.ensurePageComments(db);
    const idx = list.findIndex((c) => c.id === params.commentId && c.bookId === params.bookId);
    if (idx === -1) throw new Error('Page comment not found.');

    const publicAuthorName = this.resolveStoredActorLabelSync(
      db,
      params.authorUid,
      params.authorName
    );
    const nowIso = new Date().toISOString();
    const updated = appendCommentReply(
      list[idx],
      {
        id: `preply-${crypto.randomUUID().slice(0, 8)}`,
        authorUid: params.authorUid,
        authorName: publicAuthorName,
        text: cleanText,
        thumbsUpUids: [],
        thumbsDownUids: [],
        createdAt: nowIso,
      },
      nowIso
    );
    list[idx] = updated;
    await this.persist(db);
    return this.hydratePageCommentSync(db, updated);
  }

  async votePageCommentReply(params: {
    bookId: string;
    commentId: string;
    replyId: string;
    uid: string;
    vote: 'up' | 'down';
  }): Promise<PageCommentRecord> {
    const db = await this.load();
    const list = this.ensurePageComments(db);
    const comment = list.find((c) => c.id === params.commentId && c.bookId === params.bookId);
    if (!comment) throw new Error('Page comment not found.');
    const reply = comment.replies.find((r) => r.id === params.replyId);
    if (!reply) throw new Error('Reply not found.');

    const next = toggleThumbsVote(reply.thumbsUpUids, reply.thumbsDownUids, params.uid, params.vote);
    reply.thumbsUpUids = next.thumbsUpUids;
    reply.thumbsDownUids = next.thumbsDownUids;
    comment.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.hydratePageCommentSync(db, comment);
  }

  // --- V6: 4-Layer Genre Taxonomy ---

  async getTaxonomy() {
    const db = await this.load();
    return {
      universalGenres: [...(db.universalGenres ?? createSeedUniversalGenres())],
      culturalSubgenres: [...(db.culturalSubgenres ?? createSeedCulturalSubgenres())],
      tropeTags: [...(db.tropeTags ?? createSeedTropeTags())],
      countryOrigins: [...(db.countryOrigins ?? createSeedCountryOrigins())],
      regionGroupings: [...(db.regionGroupings ?? createSeedRegionGroupings())],
    };
  }

  async createUniversalGenre(params: {
    actor: ResolvedAdminActor;
    name: string;
    description: string;
  }): Promise<UniversalGenreRecord[]> {
    const clean = params.name.trim();
    if (!clean) throw new Error('Universal genre name is required.');
    const db = await this.load();
    if (!db.universalGenres) db.universalGenres = createSeedUniversalGenres();
    const slug = slugifyGenre(clean);
    if (db.universalGenres.some((g) => g.slug === slug)) {
      throw new Error(`Universal genre "${clean}" already exists.`);
    }
    const created: UniversalGenreRecord = {
      id: `ugenre-${slug}`,
      slug,
      name: clean,
      description: params.description.trim() || `${clean} universal genre`,
      order: db.universalGenres.length + 1,
    };
    db.universalGenres.push(created);
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'taxonomy.universal_created',
      section: 'genres',
      targetType: 'genre',
      targetId: created.id,
      targetLabel: created.name,
      outcome: 'success',
      summary: `Created universal genre "${created.name}"`,
    });
    await this.persist(db);
    return [...db.universalGenres];
  }

  async createCulturalSubgenre(params: {
    actor: ResolvedAdminActor;
    name: string;
    traditionRegion: string;
    countryCodes: string[];
    description: string;
    universalGenreIds: string[];
  }): Promise<CulturalSubgenreRecord[]> {
    const clean = params.name.trim();
    if (!clean) throw new Error('Cultural subgenre name is required.');
    const db = await this.load();
    if (!db.culturalSubgenres) db.culturalSubgenres = createSeedCulturalSubgenres();
    const slug = slugifyGenre(clean);
    if (db.culturalSubgenres.some((g) => g.slug === slug)) {
      throw new Error(`Cultural subgenre "${clean}" already exists.`);
    }
    const created: CulturalSubgenreRecord = {
      id: `subgenre-${slug}`,
      slug,
      name: clean,
      traditionRegion: params.traditionRegion.trim() || 'Global',
      countryCodes: params.countryCodes,
      description: params.description.trim() || `${clean} tradition`,
      editorialStatus: 'editorial-candidate',
      universalGenreIds: params.universalGenreIds,
    };
    db.culturalSubgenres.push(created);
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'taxonomy.subgenre_created',
      section: 'genres',
      targetType: 'genre',
      targetId: created.id,
      targetLabel: created.name,
      outcome: 'success',
      summary: `Created cultural subgenre candidate "${created.name}"`,
    });
    await this.persist(db);
    return [...db.culturalSubgenres];
  }

  async promoteCulturalSubgenre(params: {
    actor: ResolvedAdminActor;
    subgenreId: string;
  }): Promise<CulturalSubgenreRecord[]> {
    const db = await this.load();
    if (!db.culturalSubgenres) db.culturalSubgenres = createSeedCulturalSubgenres();
    const target = db.culturalSubgenres.find((sg) => sg.id === params.subgenreId);
    if (!target) throw new Error('Cultural subgenre not found.');
    target.editorialStatus = 'verified';
    this.appendAuditAndActivity(db, {
      actor: params.actor,
      action: 'taxonomy.subgenre_verified',
      section: 'genres',
      targetType: 'genre',
      targetId: target.id,
      targetLabel: target.name,
      outcome: 'success',
      summary: `Promoted cultural subgenre "${target.name}" to verified`,
    });
    await this.persist(db);
    return [...db.culturalSubgenres];
  }

  async createTropeTag(params: {
    actor: ResolvedAdminActor;
    label: string;
    family: TropeTagRecord['family'];
    description: string;
  }): Promise<TropeTagRecord[]> {
    const clean = params.label.trim();
    if (!clean) throw new Error('Trope label is required.');
    const db = await this.load();
    if (!db.tropeTags) db.tropeTags = createSeedTropeTags();
    const slug = slugifyGenre(clean);
    if (db.tropeTags.some((t) => t.slug === slug)) {
      throw new Error(`Trope "${clean}" already exists.`);
    }
    const created: TropeTagRecord = {
      id: `trope-${slug}`,
      slug,
      label: clean,
      family: params.family,
      description: params.description.trim() || `${clean} trope`,
      isAdultExplicit: false,
      aliases: [],
    };
    db.tropeTags.push(created);
    await this.persist(db);
    return [...db.tropeTags];
  }

  // --- V6: Library Shelves & Custom Collections ---

  async getUserLibraryState(uid: string): Promise<{
    shelves: UserBookShelfEntry[];
    collections: UserBookCollection[];
  }> {
    const db = await this.load();
    return {
      shelves: (db.userBookShelves ?? []).filter((s) => s.uid === uid),
      collections: (db.userBookCollections ?? []).filter((c) => c.uid === uid),
    };
  }

  async setBookShelf(params: {
    uid: string;
    bookId: string;
    shelf: LibraryShelfId | null;
  }): Promise<UserBookShelfEntry[]> {
    const db = await this.load();
    const book = db.books.find((b) => b.id === params.bookId);
    if (!book) throw new Error('Book not found.');
    if (!db.userBookShelves) db.userBookShelves = [];
    db.userBookShelves = db.userBookShelves.filter(
      (s) => !(s.uid === params.uid && s.bookId === params.bookId)
    );
    if (params.shelf) {
      db.userBookShelves.unshift({
        uid: params.uid,
        bookId: params.bookId,
        shelf: params.shelf,
        updatedAt: new Date().toISOString(),
      });
    }
    await this.persist(db);
    return db.userBookShelves.filter((s) => s.uid === params.uid);
  }

  async upsertBookCollection(params: {
    uid: string;
    collectionId?: string;
    name: string;
    description?: string;
    bookIds: string[];
  }): Promise<UserBookCollection[]> {
    const cleanName = params.name.trim();
    if (cleanName.length < 1 || cleanName.length > 80) {
      throw new Error('Collection name must be between 1 and 80 characters.');
    }
    const db = await this.load();
    if (!db.userBookCollections) db.userBookCollections = [];
    const nowIso = new Date().toISOString();
    const validBookIds = Array.from(
      new Set(params.bookIds.filter((id) => db.books.some((b) => b.id === id)))
    );

    if (params.collectionId) {
      const existing = db.userBookCollections.find(
        (c) => c.id === params.collectionId && c.uid === params.uid
      );
      if (!existing) throw new Error('Collection not found.');
      existing.name = cleanName;
      existing.description = params.description?.trim() ?? existing.description;
      existing.bookIds = validBookIds;
      existing.updatedAt = nowIso;
    } else {
      db.userBookCollections.unshift({
        id: `col-${crypto.randomUUID().slice(0, 8)}`,
        uid: params.uid,
        name: cleanName,
        description: params.description?.trim() || '',
        bookIds: validBookIds,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    await this.persist(db);
    return db.userBookCollections.filter((c) => c.uid === params.uid);
  }

  async deleteBookCollection(uid: string, collectionId: string): Promise<UserBookCollection[]> {
    const db = await this.load();
    if (!db.userBookCollections) db.userBookCollections = [];
    db.userBookCollections = db.userBookCollections.filter(
      (c) => !(c.id === collectionId && c.uid === uid)
    );
    await this.persist(db);
    return db.userBookCollections.filter((c) => c.uid === uid);
  }

  // --- V6: Virtual Gifts (Atomic Idempotent Ledger) ---

  async listGiftCatalog(): Promise<VirtualGiftItem[]> {
    const db = await this.load();
    return [...(db.giftCatalog ?? VIRTUAL_GIFT_CATALOG)];
  }

  async listUserGifts(uid: string): Promise<GiftTransactionRecord[]> {
    const db = await this.load();
    return (db.giftTransactions ?? [])
      .filter((g) => g.senderUid === uid || g.recipientId === uid)
      .map((g) => ({
        ...g,
        senderName: this.resolveStoredActorLabelSync(db, g.senderUid, g.senderName),
        recipientName:
          g.recipientType === 'user'
            ? this.resolveStoredActorLabelSync(db, g.recipientId, g.recipientName)
            : g.recipientName,
      }));
  }

  async sendVirtualGift(params: {
    uid: string;
    senderName: string;
    recipientType: 'user' | 'author' | 'guild';
    recipientId: string;
    recipientName: string;
    giftId: VirtualGiftId;
    message?: string;
    idempotencyKey: string;
    contextGroupId?: string | null;
    contextGuildId?: string | null;
    contextBookId?: string | null;
    verifiedUser?: VerifiedFirebaseUser | null;
  }): Promise<{
    transaction: GiftTransactionRecord;
    wallet: CoinWallet;
    deduplicated: boolean;
  }> {
    const key = params.idempotencyKey.trim();
    if (!key) throw new Error('idempotencyKey is required for gift transactions.');
    const gift = getVirtualGiftById(params.giftId);
    if (!gift) throw new Error('Unknown virtual gift.');

    const db = await this.load();
    if (!db.giftIdempotencyKeys) db.giftIdempotencyKeys = [];
    if (!db.giftTransactions) db.giftTransactions = [];
    const publicSenderName = this.resolveStoredActorLabelSync(db, params.uid, params.senderName);
    const publicRecipientName =
      params.recipientType === 'user'
        ? this.resolveStoredActorLabelSync(db, params.recipientId, params.recipientName)
        : params.recipientName;

    const todayStr = new Date().toISOString().slice(0, 10);
    const unlimitedReason = this.resolveUnlimitedPrivilege(db, params.uid, params.verifiedUser);
    const existingTx = db.giftTransactions.find((tx) => tx.idempotencyKey === key);
    if (existingTx || db.giftIdempotencyKeys.includes(key)) {
      const senderWallet = this.getOrCreateWallet(db, params.uid, todayStr);
      if (existingTx) {
        return {
          transaction: {
            ...existingTx,
            senderName: this.resolveStoredActorLabelSync(db, existingTx.senderUid, existingTx.senderName),
          },
          wallet: this.decorateWalletForPrivileges(db, params.uid, senderWallet, params.verifiedUser),
          deduplicated: true,
        };
      }
      throw new Error('Duplicate gift request already processed.');
    }

    if (params.recipientType === 'user' && params.recipientId === params.uid) {
      throw new Error('Cannot send a gift to yourself.');
    }

    const senderWallet = this.getOrCreateWallet(db, params.uid, todayStr);
    if (!unlimitedReason && gift.coinType === 'gold' && senderWallet.goldCoins < gift.cost) {
      throw new Error(`Insufficient Golden Coins (need ${gift.cost}).`);
    }
    if (!unlimitedReason && gift.coinType === 'silver' && senderWallet.silverCoins < gift.cost) {
      throw new Error(`Insufficient Silver Coins (need ${gift.cost}).`);
    }

    const nowIso = new Date().toISOString();
    let targetGuild: GuildRecord | undefined;
    if (params.recipientType === 'guild') {
      targetGuild = (db.guilds ?? []).find((g) => g.id === params.recipientId);
      if (!targetGuild) throw new Error('Recipient guild not found.');
    }

    // Deduct sender balance atomically before persisting unless unlimited owner/admin
    if (!unlimitedReason) {
      if (gift.coinType === 'gold') {
        senderWallet.goldCoins -= gift.cost;
      } else {
        senderWallet.silverCoins -= gift.cost;
      }
      senderWallet.updatedAt = nowIso;
      this.ensureWallets(db)[params.uid] = senderWallet;
    }

    this.appendWalletLedger(db, {
      uid: params.uid,
      action: 'gift-spend',
      silverDelta: unlimitedReason ? 0 : gift.coinType === 'silver' ? -gift.cost : 0,
      goldDelta: unlimitedReason ? 0 : gift.coinType === 'gold' ? -gift.cost : 0,
      wallet: this.decorateWalletForPrivileges(db, params.uid, senderWallet, params.verifiedUser),
      referenceId: params.recipientId,
      summary: `Sent ${gift.name} to ${publicRecipientName}`,
      createdAt: nowIso,
    });

    if (params.recipientType === 'guild' && targetGuild) {
      const goldGain = gift.coinType === 'gold' ? gift.cost : 0;
      const silverGain = gift.coinType === 'silver' ? gift.cost : 0;
      targetGuild.treasuryGold += goldGain;
      targetGuild.treasurySilver += silverGain;
      targetGuild.treasuryLedger.unshift({
        id: `gtreasury-${crypto.randomUUID().slice(0, 8)}`,
        guildId: targetGuild.id,
        kind: 'gift-share',
        actorUid: params.uid,
        actorName: publicSenderName,
        goldDelta: goldGain,
        silverDelta: silverGain,
        summary: `Gift ${gift.name} from ${publicSenderName}`,
        createdAt: nowIso,
      });
      targetGuild.updatedAt = nowIso;
    } else if (params.recipientType === 'user') {
      const recipientWallet = this.getOrCreateWallet(db, params.recipientId, todayStr);
      if (gift.coinType === 'gold') {
        recipientWallet.goldCoins += gift.cost;
      } else {
        recipientWallet.silverCoins += gift.cost;
      }
      recipientWallet.updatedAt = nowIso;
      this.ensureWallets(db)[params.recipientId] = recipientWallet;
      this.appendWalletLedger(db, {
        uid: params.recipientId,
        action: 'gift-received',
        silverDelta: gift.coinType === 'silver' ? gift.cost : 0,
        goldDelta: gift.coinType === 'gold' ? gift.cost : 0,
        wallet: recipientWallet,
        referenceId: params.uid,
        summary: `Received ${gift.name} from ${publicSenderName}`,
        createdAt: nowIso,
      });

      if (!db.userNotifications) db.userNotifications = [];
      db.userNotifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        uid: params.recipientId,
        botId: 'platform-notifications',
        title: `Virtual Gift Received: ${gift.name}`,
        body: `${publicSenderName} sent you ${gift.emoji} ${gift.name}${
          params.message?.trim() ? `: "${params.message.trim()}"` : '.'
        }`,
        category: 'gift',
        read: false,
        createdAt: nowIso,
      });
    }

    const transaction: GiftTransactionRecord = {
      id: `gift-${crypto.randomUUID().slice(0, 8)}`,
      idempotencyKey: key,
      senderUid: params.uid,
      senderName: publicSenderName,
      recipientType: params.recipientType,
      recipientId: params.recipientId,
      recipientName: publicRecipientName,
      giftId: gift.id,
      giftName: gift.name,
      coinType: gift.coinType,
      coinCost: gift.cost,
      message: params.message?.trim().slice(0, 240) || '',
      contextGroupId: params.contextGroupId ?? null,
      contextGuildId: params.contextGuildId ?? null,
      contextBookId: params.contextBookId ?? null,
      createdAt: nowIso,
    };
    db.giftTransactions.unshift(transaction);
    db.giftIdempotencyKeys.unshift(key);
    if (db.giftIdempotencyKeys.length > 2000) {
      db.giftIdempotencyKeys.length = 2000;
    }

    await this.persist(db);
    return {
      transaction,
      wallet: this.decorateWalletForPrivileges(db, params.uid, senderWallet, params.verifiedUser),
      deduplicated: false,
    };
  }

  // --- V6: Private Guilds & Democratic Governance ---

  private sanitizeGuildForViewer(
    guild: GuildRecord,
    viewerUid?: string | null,
    db?: DatabaseSchema
  ): GuildRecord {
    const member = viewerUid ? guild.members.find((m) => m.uid === viewerUid) : undefined;
    const isOfficer = isGuildOfficer(member);
    const elections = guild.elections.map((el) => ({
      ...el,
      candidates: db
        ? el.candidates.map((c) => ({
            ...c,
            displayName: this.resolveStoredActorLabelSync(db, c.uid, c.displayName),
          }))
        : el.candidates,
      ballots: el.ballots.map((b) => ({
        id: b.id,
        candidateUid: b.candidateUid,
        castAt: b.castAt,
      })),
    }));
    const hydrated: GuildRecord = db
      ? {
          ...guild,
          members: guild.members.map((m) => ({
            ...m,
            displayName: this.resolveStoredActorLabelSync(db, m.uid, m.displayName),
          })),
          joinRequests: guild.joinRequests.map((req) => ({
            ...req,
            displayName: this.resolveStoredActorLabelSync(db, req.uid, req.displayName),
          })),
          messages: guild.messages.map((msg) => this.hydrateChatMessageSync(db, msg)),
          proposals: guild.proposals.map((prop) => ({
            ...prop,
            proposedByName: this.resolveStoredActorLabelSync(db, prop.proposedByUid, prop.proposedByName),
          })),
          treasuryLedger: guild.treasuryLedger.map((entry) => ({
            ...entry,
            actorName: this.resolveStoredActorLabelSync(db, entry.actorUid, entry.actorName),
          })),
          elections,
        }
      : { ...guild, elections };
    if (isOfficer || !hydrated.inviteCode) {
      return hydrated;
    }
    const { inviteCode: _stripped, ...rest } = hydrated;
    return rest;
  }

  private ensureGuilds(db: DatabaseSchema): GuildRecord[] {
    if (!db.guilds || db.guilds.length === 0) {
      db.guilds = createSeedGuilds();
    }
    return db.guilds;
  }

  async listGuilds(viewerUid?: string | null): Promise<GuildRecord[]> {
    const db = await this.load();
    return this.ensureGuilds(db)
      .filter((g) => g.visibility !== 'invite-only' || (viewerUid && g.members.some((m) => m.uid === viewerUid)))
      .map((g) => this.sanitizeGuildForViewer(g, viewerUid, db));
  }

  async getGuild(guildId: string, viewerUid?: string | null): Promise<GuildRecord | undefined> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === guildId);
    if (!guild) return undefined;
    if (guild.visibility === 'invite-only' && (!viewerUid || !guild.members.some((m) => m.uid === viewerUid))) {
      return undefined;
    }
    return this.sanitizeGuildForViewer(guild, viewerUid, db);
  }

  async createGuild(params: {
    uid: string;
    displayName: string;
    name: string;
    crest?: string;
    motto?: string;
    description: string;
    visibility: GuildMembershipVisibility;
    focusCountryCodes?: string[];
    focusSubgenreIds?: string[];
  }): Promise<GuildRecord> {
    const cleanName = params.name.trim();
    if (cleanName.length < 3 || cleanName.length > 64) {
      throw new Error('Guild name must be between 3 and 64 characters.');
    }
    const db = await this.load();
    const guilds = this.ensureGuilds(db);
    const nowIso = new Date().toISOString();
    const guildId = `guild-${crypto.randomUUID().slice(0, 8)}`;
    const guild: GuildRecord = {
      id: guildId,
      slug: slugifyGenre(cleanName),
      name: cleanName,
      crest: params.crest?.trim() || '📜',
      motto: params.motto?.trim() || 'Shared reading, equal voices.',
      description: params.description.trim() || 'A reader guild on GL:ITR.',
      visibility: params.visibility,
      inviteCode:
        params.visibility === 'invite-only'
          ? crypto.randomUUID().slice(0, 6).toUpperCase()
          : undefined,
      focusCountryCodes: params.focusCountryCodes ?? [],
      focusSubgenreIds: params.focusSubgenreIds ?? [],
      members: [
        {
          uid: params.uid,
          displayName: params.displayName,
          role: 'guildmaster',
          joinedAt: nowIso,
          standing: 'active',
        },
      ],
      joinRequests: [],
      channels: [
        { id: 'hall', name: 'Guild Hall', topic: 'Main guild discussion room.', kind: 'hall' },
        { id: 'council', name: 'Council Chamber', topic: 'Elections & treasury proposals.', kind: 'council' },
      ],
      messages: [],
      sharedBookIds: [],
      treasuryGold: 0,
      treasurySilver: 0,
      treasuryLedger: [],
      unlockedCosmeticIds: [],
      activeCosmeticId: null,
      elections: [],
      proposals: [],
      meetings: [],
      createdByUid: params.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    guilds.unshift(guild);
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.uid);
  }

  async joinGuild(params: {
    guildId: string;
    uid: string;
    displayName: string;
    note?: string;
    inviteCode?: string;
  }): Promise<{ guild: GuildRecord; joined: boolean; pendingRequest: boolean }> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    if (guild.members.some((m) => m.uid === params.uid)) {
      return {
        guild: this.sanitizeGuildForViewer(guild, params.uid),
        joined: true,
        pendingRequest: false,
      };
    }

    const nowIso = new Date().toISOString();
    if (guild.visibility === 'invite-only') {
      if (!params.inviteCode || params.inviteCode.trim().toUpperCase() !== guild.inviteCode) {
        throw new Error('Valid guild invite code required.');
      }
      guild.members.push({
        uid: params.uid,
        displayName: params.displayName,
        role: 'member',
        joinedAt: nowIso,
        standing: 'active',
      });
      guild.updatedAt = nowIso;
      await this.persist(db);
      return { guild: this.sanitizeGuildForViewer(guild, params.uid), joined: true, pendingRequest: false };
    }

    if (guild.visibility === 'application') {
      if (!guild.joinRequests.some((r) => r.uid === params.uid && r.status === 'pending')) {
        guild.joinRequests.push({
          id: `greq-${crypto.randomUUID().slice(0, 8)}`,
          uid: params.uid,
          displayName: params.displayName,
          note: params.note?.trim() ?? '',
          status: 'pending',
          createdAt: nowIso,
        });
        guild.updatedAt = nowIso;
        await this.persist(db);
      }
      return { guild: this.sanitizeGuildForViewer(guild, params.uid), joined: false, pendingRequest: true };
    }

    guild.members.push({
      uid: params.uid,
      displayName: params.displayName,
      role: 'member',
      joinedAt: nowIso,
      standing: 'active',
    });
    guild.updatedAt = nowIso;
    await this.persist(db);
    return { guild: this.sanitizeGuildForViewer(guild, params.uid), joined: true, pendingRequest: false };
  }

  async reviewGuildJoinRequest(params: {
    guildId: string;
    requestId: string;
    actorUid: string;
    decision: 'approved' | 'rejected';
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    const actor = guild.members.find((m) => m.uid === params.actorUid);
    if (!isGuildOfficer(actor)) {
      throw new Error('Only elected guild officers can review applications.');
    }
    const req = guild.joinRequests.find((r) => r.id === params.requestId);
    if (!req) throw new Error('Application not found.');
    req.status = params.decision;
    if (params.decision === 'approved' && !guild.members.some((m) => m.uid === req.uid)) {
      guild.members.push({
        uid: req.uid,
        displayName: req.displayName,
        role: 'member',
        joinedAt: new Date().toISOString(),
        standing: 'active',
      });
    }
    guild.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.actorUid);
  }

  async postGuildChannelMessage(params: {
    guildId: string;
    channelId: string;
    uid: string;
    displayName: string;
    text: string;
    bookShare?: ChatBookSharePayload | null;
  }): Promise<GuildRecord> {
    const cleanText = params.text.trim();
    if ((!cleanText && !params.bookShare) || cleanText.length > 2000) {
      throw new Error('Message must be between 1 and 2000 characters.');
    }
    const db = await this.load();
    await this.enforceContentModeration(db, {
      uid: params.uid,
      displayName: params.displayName,
      text: cleanText,
      surface: 'guild-chat',
    });
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    const member = guild.members.find((m) => m.uid === params.uid);
    if (!member) throw new Error('Join this guild before posting.');
    if (!guild.channels.some((c) => c.id === params.channelId)) {
      throw new Error('Guild channel not found.');
    }

    guild.messages.push({
      id: `guildmsg-${crypto.randomUUID().slice(0, 8)}`,
      groupId: `${guild.id}:${params.channelId}`,
      senderUid: params.uid,
      senderName: params.displayName,
      senderRole: member.role === 'guildmaster' ? 'owner' : member.role === 'council' || member.role === 'administrator' ? 'admin' : 'member',
      text: cleanText || `Shared "${params.bookShare?.title}"`,
      bookId: params.bookShare?.bookId ?? null,
      chapterNumber: params.bookShare?.chapterNumber ?? null,
      isSpoilerTagged: Boolean(params.bookShare?.isSpoiler),
      bookShare: params.bookShare ?? null,
      reactions: {},
      createdAt: new Date().toISOString(),
    });
    guild.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.uid);
  }

  async pinGuildSharedBook(params: {
    guildId: string;
    actorUid: string;
    bookId: string;
    remove?: boolean;
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    const actor = guild.members.find((m) => m.uid === params.actorUid);
    if (!actor) throw new Error('Only guild members can update the guild reading shelf.');
    if (!db.books.some((b) => b.id === params.bookId)) throw new Error('Book not found.');
    if (params.remove) {
      guild.sharedBookIds = guild.sharedBookIds.filter((id) => id !== params.bookId);
    } else if (!guild.sharedBookIds.includes(params.bookId)) {
      guild.sharedBookIds.unshift(params.bookId);
    }
    guild.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.actorUid);
  }

  async startGuildElection(params: {
    guildId: string;
    actorUid: string;
    title: string;
    targetRole: GuildElection['targetRole'];
    kind: GuildElection['kind'];
    quorumPercent?: number;
    candidateUids: string[];
    targetUid?: string | null;
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    if (!guild.members.some((m) => m.uid === params.actorUid)) {
      throw new Error('Only guild members can initiate elections or recalls.');
    }
    const nowIso = new Date().toISOString();
    const candidates = params.candidateUids
      .map((cid) => guild.members.find((m) => m.uid === cid))
      .filter((m): m is GuildMember => Boolean(m))
      .map((m) => ({
        uid: m.uid,
        displayName: m.displayName,
        manifesto: `Member since ${m.joinedAt.slice(0, 10)}`,
        nominatedAt: nowIso,
      }));
    if (candidates.length === 0) {
      throw new Error('At least one guild member candidate is required.');
    }
    const election: GuildElection = {
      id: `gelect-${crypto.randomUUID().slice(0, 8)}`,
      guildId: guild.id,
      title: params.title.trim() || `${params.targetRole} Election`,
      targetRole: params.targetRole,
      kind: params.kind,
      status: 'open',
      quorumPercent: Math.max(10, Math.min(100, params.quorumPercent ?? 40)),
      targetUid: params.targetUid ?? null,
      candidates,
      voterUids: [],
      ballots: [],
      startsAt: nowIso,
      closesAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    };
    guild.elections.unshift(election);
    guild.updatedAt = nowIso;
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.actorUid);
  }

  async castGuildSecretBallot(params: {
    guildId: string;
    electionId: string;
    voterUid: string;
    candidateUid: string;
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    if (!guild.members.some((m) => m.uid === params.voterUid)) {
      throw new Error('Only active guild members can vote in guild elections.');
    }
    const election = guild.elections.find((e) => e.id === params.electionId);
    if (!election || election.status !== 'open') {
      throw new Error('This election is no longer open for ballots.');
    }
    if (election.voterUids.includes(params.voterUid)) {
      throw new Error('One member, one vote: you have already cast your secret ballot.');
    }
    if (!election.candidates.some((c) => c.uid === params.candidateUid)) {
      throw new Error('Selected candidate is not on the ballot.');
    }

    election.voterUids.push(params.voterUid);
    // Store detached secret ballot without voterUid
    election.ballots.push({
      id: `ballot-${crypto.randomUUID().slice(0, 8)}`,
      candidateUid: params.candidateUid,
      castAt: new Date().toISOString(),
    });
    guild.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.voterUid);
  }

  async closeGuildElection(params: {
    guildId: string;
    electionId: string;
    actorUid: string;
  }): Promise<{ guild: GuildRecord; tally: ReturnType<typeof tallyGuildElection> }> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    const actor = guild.members.find((m) => m.uid === params.actorUid);
    if (!isGuildOfficer(actor)) {
      throw new Error('Only guild officers can close and tally an election.');
    }
    const election = guild.elections.find((e) => e.id === params.electionId);
    if (!election) throw new Error('Election not found.');

    const tally = tallyGuildElection({
      election,
      eligibleMemberCount: guild.members.length,
    });
    const nowIso = new Date().toISOString();
    if (tally.outcome === 'runoff-required') {
      election.status = 'runoff-required';
    } else {
      election.status = 'closed';
      election.closedAt = nowIso;
      if (tally.outcome === 'winner' && tally.winnerUid) {
        election.winnerUid = tally.winnerUid;
        if (election.kind === 'recall' && election.targetUid) {
          const recalled = guild.members.find((m) => m.uid === election.targetUid);
          if (recalled && recalled.uid === tally.winnerUid) {
            recalled.role = 'member';
          }
        } else {
          if (election.targetRole === 'guildmaster') {
            for (const m of guild.members) {
              if (m.role === 'guildmaster' && m.uid !== tally.winnerUid) {
                m.role = 'council';
              }
            }
          }
          const winner = guild.members.find((m) => m.uid === tally.winnerUid);
          if (winner) winner.role = election.targetRole;
        }
      }
    }
    guild.updatedAt = nowIso;
    await this.persist(db);
    return {
      guild: this.sanitizeGuildForViewer(guild, params.actorUid),
      tally,
    };
  }

  async donateToGuildTreasury(params: {
    guildId: string;
    uid: string;
    displayName: string;
    coinType: 'gold' | 'silver';
    amount: number;
    verifiedUser?: VerifiedFirebaseUser | null;
  }): Promise<{ guild: GuildRecord; wallet: CoinWallet }> {
    const cleanAmount = Math.max(1, Math.floor(params.amount));
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    const todayStr = new Date().toISOString().slice(0, 10);
    const wallet = this.getOrCreateWallet(db, params.uid, todayStr);
    const unlimitedReason = this.resolveUnlimitedPrivilege(db, params.uid, params.verifiedUser);
    if (!unlimitedReason && params.coinType === 'gold' && wallet.goldCoins < cleanAmount) {
      throw new Error('Insufficient Golden Coins for guild donation.');
    }
    if (!unlimitedReason && params.coinType === 'silver' && wallet.silverCoins < cleanAmount) {
      throw new Error('Insufficient Silver Coins for guild donation.');
    }
    const nowIso = new Date().toISOString();
    if (params.coinType === 'gold') {
      if (!unlimitedReason) wallet.goldCoins -= cleanAmount;
      guild.treasuryGold += cleanAmount;
    } else {
      if (!unlimitedReason) wallet.silverCoins -= cleanAmount;
      guild.treasurySilver += cleanAmount;
    }
    wallet.updatedAt = nowIso;
    this.ensureWallets(db)[params.uid] = wallet;
    const decorated = this.decorateWalletForPrivileges(db, params.uid, wallet, params.verifiedUser);
    this.appendWalletLedger(db, {
      uid: params.uid,
      action: 'guild-treasury-donation',
      silverDelta: unlimitedReason ? 0 : params.coinType === 'silver' ? -cleanAmount : 0,
      goldDelta: unlimitedReason ? 0 : params.coinType === 'gold' ? -cleanAmount : 0,
      wallet: decorated,
      referenceId: guild.id,
      summary: `Donated ${cleanAmount} ${params.coinType} to ${guild.name} Treasury`,
      createdAt: nowIso,
    });
    guild.treasuryLedger.unshift({
      id: `gtreasury-${crypto.randomUUID().slice(0, 8)}`,
      guildId: guild.id,
      kind: 'donation',
      actorUid: params.uid,
      actorName: params.displayName,
      goldDelta: params.coinType === 'gold' ? cleanAmount : 0,
      silverDelta: params.coinType === 'silver' ? cleanAmount : 0,
      summary: `Member donation from ${params.displayName}`,
      createdAt: nowIso,
    });
    guild.updatedAt = nowIso;
    await this.persist(db);
    return { guild: this.sanitizeGuildForViewer(guild, params.uid), wallet: decorated };
  }

  async createGuildProposal(params: {
    guildId: string;
    uid: string;
    displayName: string;
    kind: GuildProposalKind;
    title: string;
    description: string;
    amountGold?: number;
    amountSilver?: number;
    cosmeticPresetId?: string | null;
    quorumPercent?: number;
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    if (!guild.members.some((m) => m.uid === params.uid)) {
      throw new Error('Only guild members can submit treasury or governance proposals.');
    }
    const lowerCombined = `${params.title} ${params.description}`.toLowerCase();
    if (
      lowerCombined.includes('withdraw') ||
      lowerCombined.includes('payout to') ||
      lowerCombined.includes('personal wallet')
    ) {
      throw new Error(
        'Guild Treasury policy prohibits personal coin withdrawals. Treasury funds may only unlock shared guild spaces, cosmetics, or events.'
      );
    }
    let amountGold = Math.max(0, Math.floor(params.amountGold ?? 0));
    let amountSilver = Math.max(0, Math.floor(params.amountSilver ?? 0));
    if (params.kind === 'cosmetic-unlock' && params.cosmeticPresetId) {
      const preset = GUILD_COSMETIC_PRESETS.find((c) => c.id === params.cosmeticPresetId);
      if (!preset) throw new Error('Unknown guild cosmetic preset.');
      amountGold = preset.costGold;
      amountSilver = preset.costSilver;
    }

    const nowIso = new Date().toISOString();
    const proposal: GuildProposal = {
      id: `gprop-${crypto.randomUUID().slice(0, 8)}`,
      guildId: guild.id,
      kind: params.kind,
      title: params.title.trim() || 'Guild Proposal',
      description: params.description.trim() || 'Shared guild governance proposal.',
      amountGold,
      amountSilver,
      cosmeticPresetId: params.cosmeticPresetId ?? null,
      proposedByUid: params.uid,
      proposedByName: params.displayName,
      quorumPercent: Math.max(20, Math.min(100, params.quorumPercent ?? 40)),
      yesVoterUids: [params.uid],
      noVoterUids: [],
      status: 'open',
      createdAt: nowIso,
    };
    guild.proposals.unshift(proposal);
    guild.updatedAt = nowIso;
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.uid);
  }

  async voteGuildProposal(params: {
    guildId: string;
    proposalId: string;
    uid: string;
    vote: 'yes' | 'no';
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    if (!guild.members.some((m) => m.uid === params.uid)) {
      throw new Error('Only guild members can vote on proposals.');
    }
    const proposal = guild.proposals.find((p) => p.id === params.proposalId);
    if (!proposal || proposal.status !== 'open') {
      throw new Error('Proposal is not open for voting.');
    }
    proposal.yesVoterUids = proposal.yesVoterUids.filter((u) => u !== params.uid);
    proposal.noVoterUids = proposal.noVoterUids.filter((u) => u !== params.uid);
    if (params.vote === 'yes') {
      proposal.yesVoterUids.push(params.uid);
    } else {
      proposal.noVoterUids.push(params.uid);
    }
    guild.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.uid);
  }

  async executeGuildProposal(params: {
    guildId: string;
    proposalId: string;
    actorUid: string;
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    const actor = guild.members.find((m) => m.uid === params.actorUid);
    if (!isGuildOfficer(actor)) {
      throw new Error('Only guild officers can execute approved treasury proposals.');
    }
    const proposal = guild.proposals.find((p) => p.id === params.proposalId);
    if (!proposal || proposal.status !== 'open') {
      throw new Error('Proposal is not open for execution.');
    }
    const check = evaluateGuildProposal({
      proposal,
      eligibleMemberCount: guild.members.length,
    });
    if (!check.quorumMet) {
      throw new Error(
        `Quorum not met (${check.totalVotes}/${check.quorumNeeded} votes cast).`
      );
    }
    const nowIso = new Date().toISOString();
    if (!check.approved) {
      proposal.status = 'rejected';
      proposal.decidedAt = nowIso;
      guild.updatedAt = nowIso;
      await this.persist(db);
      return this.sanitizeGuildForViewer(guild, params.actorUid);
    }

    const goldCost = proposal.amountGold ?? 0;
    const silverCost = proposal.amountSilver ?? 0;
    if (guild.treasuryGold < goldCost || guild.treasurySilver < silverCost) {
      throw new Error('Guild Treasury has insufficient balance to execute this unlock.');
    }

    if (goldCost > 0 || silverCost > 0) {
      guild.treasuryGold -= goldCost;
      guild.treasurySilver -= silverCost;
      guild.treasuryLedger.unshift({
        id: `gtreasury-${crypto.randomUUID().slice(0, 8)}`,
        guildId: guild.id,
        kind: 'approved-spend',
        actorUid: params.actorUid,
        actorName: actor?.displayName || 'Officer',
        goldDelta: -goldCost,
        silverDelta: -silverCost,
        summary: `Approved spend: ${proposal.title}`,
        proposalId: proposal.id,
        createdAt: nowIso,
      });
    }

    if (proposal.kind === 'cosmetic-unlock' && proposal.cosmeticPresetId) {
      if (!guild.unlockedCosmeticIds.includes(proposal.cosmeticPresetId)) {
        guild.unlockedCosmeticIds.push(proposal.cosmeticPresetId);
      }
      guild.activeCosmeticId = proposal.cosmeticPresetId;
    }

    proposal.status = 'executed';
    proposal.decidedAt = nowIso;
    guild.updatedAt = nowIso;
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.actorUid);
  }

  async equipGuildCosmetic(params: {
    guildId: string;
    actorUid: string;
    cosmeticPresetId: string | null;
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    const actor = guild.members.find((m) => m.uid === params.actorUid);
    if (!isGuildOfficer(actor)) {
      throw new Error('Only guild officers can switch equipped hall cosmetics.');
    }
    if (
      params.cosmeticPresetId &&
      !guild.unlockedCosmeticIds.includes(params.cosmeticPresetId)
    ) {
      throw new Error('Cosmetic must be unlocked via a treasury proposal first.');
    }
    guild.activeCosmeticId = params.cosmeticPresetId;
    guild.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.actorUid);
  }

  async createGuildMeeting(params: {
    guildId: string;
    actorUid: string;
    title: string;
    agenda: string;
    bookId?: string | null;
    chapterNumber?: number | null;
    scheduledFor: string;
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    if (!guild.members.some((m) => m.uid === params.actorUid)) {
      throw new Error('Only guild members can schedule reading meetings.');
    }
    const meeting: GuildMeeting = {
      id: `gmeet-${crypto.randomUUID().slice(0, 8)}`,
      guildId: guild.id,
      title: params.title.trim() || 'Guild Reading Meeting',
      agenda: params.agenda.trim() || 'Shared chapter discussion',
      bookId: params.bookId ?? null,
      chapterNumber: params.chapterNumber ?? null,
      scheduledFor: params.scheduledFor || new Date(Date.now() + 86_400_000).toISOString(),
      createdByUid: params.actorUid,
      attendeeUids: [params.actorUid],
    };
    guild.meetings.unshift(meeting);
    guild.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.actorUid);
  }

  async rsvpGuildMeeting(params: {
    guildId: string;
    meetingId: string;
    uid: string;
  }): Promise<GuildRecord> {
    const db = await this.load();
    const guild = this.ensureGuilds(db).find((g) => g.id === params.guildId);
    if (!guild) throw new Error('Guild not found.');
    if (!guild.members.some((m) => m.uid === params.uid)) {
      throw new Error('Only guild members can RSVP to guild meetings.');
    }
    const meeting = guild.meetings.find((m) => m.id === params.meetingId);
    if (!meeting) throw new Error('Meeting not found.');
    if (meeting.attendeeUids.includes(params.uid)) {
      meeting.attendeeUids = meeting.attendeeUids.filter((u) => u !== params.uid);
    } else {
      meeting.attendeeUids.push(params.uid);
    }
    guild.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.sanitizeGuildForViewer(guild, params.uid);
  }

  private ensureSimilarBookRecs(db: DatabaseSchema): SimilarBookRecommendation[] {
    if (!db.similarBookRecs) db.similarBookRecs = [];
    return db.similarBookRecs;
  }

  async listSimilarBooks(bookId: string): Promise<SimilarBookRecommendation[]> {
    const db = await this.load();
    const list = this.ensureSimilarBookRecs(db).filter((item) => item.bookId === bookId);
    const enriched = await Promise.all(
      list.map(async (item) => ({
        ...item,
        recommendedByName: await this.resolvePublicActorLabel(
          item.recommendedByUid,
          item.recommendedByName
        ),
      }))
    );
    return enriched.sort(
      (a, b) =>
        b.upvoterUids.length - a.upvoterUids.length ||
        b.updatedAt.localeCompare(a.updatedAt)
    );
  }

  async addSimilarBook(params: {
    bookId: string;
    similarBookId: string;
    reason: string;
    uid: string;
    displayName: string;
  }): Promise<SimilarBookRecommendation[]> {
    if (params.bookId === params.similarBookId) {
      throw new Error('A novel cannot be recommended as similar to itself.');
    }
    const db = await this.load();
    const book = db.books.find((b) => b.id === params.bookId);
    const target = db.books.find((b) => b.id === params.similarBookId);
    if (!book || !target) {
      throw new Error('Book not found.');
    }
    const recs = this.ensureSimilarBookRecs(db);
    const safeName = await this.resolvePublicActorLabel(params.uid, params.displayName);
    const nowIso = new Date().toISOString();
    const existing = recs.find(
      (r) => r.bookId === params.bookId && r.similarBookId === params.similarBookId
    );
    if (existing) {
      if (!existing.upvoterUids.includes(params.uid)) {
        existing.upvoterUids.push(params.uid);
      }
      if (params.reason.trim()) {
        existing.reason = params.reason.trim();
      }
      existing.updatedAt = nowIso;
    } else {
      recs.unshift({
        id: `sim-${crypto.randomUUID().slice(0, 8)}`,
        bookId: params.bookId,
        similarBookId: params.similarBookId,
        reason:
          params.reason.trim() ||
          `Recommended for readers who enjoy ${book.category} and similar pacing.`,
        recommendedByUid: params.uid,
        recommendedByName: safeName,
        upvoterUids: [params.uid],
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    await this.persist(db);
    return this.listSimilarBooks(params.bookId);
  }

  async voteSimilarBook(params: {
    bookId: string;
    recId: string;
    uid: string;
  }): Promise<SimilarBookRecommendation[]> {
    const db = await this.load();
    const recs = this.ensureSimilarBookRecs(db);
    const target = recs.find((r) => r.id === params.recId && r.bookId === params.bookId);
    if (!target) throw new Error('Similar novel recommendation not found.');
    if (target.upvoterUids.includes(params.uid)) {
      target.upvoterUids = target.upvoterUids.filter((u) => u !== params.uid);
    } else {
      target.upvoterUids.push(params.uid);
    }
    target.updatedAt = new Date().toISOString();
    await this.persist(db);
    return this.listSimilarBooks(params.bookId);
  }
}

export const repository: DataRepository = new JsonFileRepository();

