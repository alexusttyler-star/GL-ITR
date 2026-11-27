export const LANGUAGE_CODES = [
  'en',
  'zh',
  'ja',
  'ko',
  'es',
  'fr',
  'de',
  'vi',
  'id',
  'ms',
  'th',
  'hi',
  'ta',
  'bn',
  'sa',
  'tl',
  'fa',
  'tr',
  'ar',
  'yo',
  'ha',
  'tw',
  'kk',
  'mn',
  'zu',
  'sn',
  'pl',
  'uk',
  'my',
  'bo',
  'ne',
  'dz',
  'am',
  'so',
  'om',
] as const;

export type LanguageCode = (typeof LANGUAGE_CODES)[number];

export const RTL_LANGUAGE_CODES: ReadonlySet<LanguageCode> = new Set<LanguageCode>(['ar', 'fa']);

export type TranslationStyle = 'natural' | 'literary' | 'literal' | 'concise';

export type ReaderTheme = 'light' | 'sepia' | 'dark';

export type ReadingWidth = 'narrow' | 'standard' | 'wide';

export type ReadingFontFamily = 'serif' | 'sans';

export type ParagraphSpacing = 'compact' | 'comfortable' | 'relaxed';

export type ScrollBehaviorPreference = 'smooth' | 'instant';

export type AutoScrollSpeed = 'off' | 'slow' | 'medium' | 'fast';

export type ReadingFlowStyle =
  | 'vertical'
  | 'infinite-scroll'
  | 'ltr'
  | 'rtl'
  | 'bottom-to-top';

export type ReaderLayoutMode = 'vertical' | 'infinite-scroll' | 'paginated';
export type PageTurnDirection = 'ltr' | 'rtl' | 'bottom-to-top';
export type TextDirectionPreference = 'auto' | 'ltr' | 'rtl';
export type WritingModePreference = 'horizontal-tb' | 'vertical-rl' | 'vertical-lr';

export type AccessibilityPresetId =
  | 'none'
  | 'dyslexia-friendly'
  | 'easy-reading'
  | 'large-print'
  | 'reduced-distraction';

export type AccessibilityContrastMode =
  | 'standard'
  | 'high-contrast-light'
  | 'high-contrast-dark';

export type ColorVisionMode = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';

export type DyslexiaFontChoice =
  | 'default'
  | 'lexend'
  | 'atkinson'
  | 'opendyslexic-fallback'
  | 'clean-sans'
  | 'classic-serif';

export type PageTintOption = 'default' | 'cream' | 'soft-blue' | 'mint' | 'warm-peach';

export type NarrationTouchZoneAction =
  | 'rewind'
  | 'pause-resume'
  | 'stop'
  | 'fast-forward'
  | 'none';

export interface NarrationTouchZonesConfig {
  enabled: boolean;
  left: NarrationTouchZoneAction;
  center: NarrationTouchZoneAction;
  right: NarrationTouchZoneAction;
  bottom: NarrationTouchZoneAction;
}

export type HighlightHoldSensitivity = 'quick' | 'balanced' | 'deliberate';
export type GlossaryTapSensitivity = 'sensitive' | 'balanced' | 'deliberate';
export type ReaderPopupSensitivity = 'sensitive' | 'balanced' | 'deliberate';

export interface HapticTriggersConfig {
  scroll: boolean;
  pageSwipe: boolean;
  highlight: boolean;
}

export type EyeTrackingInputMode = 'pointer-dwell' | 'camera-gaze';
export type EyeTrackingSensitivity = 'gentle' | 'balanced' | 'responsive';
export type EyeTrackingDirectionMode = 'bidirectional' | 'down-only';

export interface EyeTrackingScrollConfig {
  enabled: boolean;
  inputMode: EyeTrackingInputMode;
  directionMode: EyeTrackingDirectionMode;
  sensitivity: EyeTrackingSensitivity;
  dwellMs: number;
  pauseOnTap: boolean;
  pauseOnManualScroll: boolean;
  showEdgeZonesGuide: boolean;
}

export type HapticSpeed = 'relaxed' | 'normal' | 'crisp';

export interface AccessibilitySettings {
  preset: AccessibilityPresetId;
  uiScale: number; // 0.9 .. 1.35
  contrastMode: AccessibilityContrastMode;
  colorVisionMode: ColorVisionMode;
  reducedMotion: boolean;
  reducedTransparency: boolean;
  simplifiedInterface: boolean;
  largeTouchTargets: boolean;
  dyslexiaFont: DyslexiaFontChoice;
  letterSpacingEm: number; // 0 .. 0.14
  wordSpacingEm: number; // 0 .. 0.35
  forceLeftAlign: boolean;
  pageTint: PageTintOption;
  readingRulerEnabled: boolean;
  readingRulerHeightPx: number;
  dimSurroundingParagraphs: boolean;
  magnifierEnabled: boolean;
  magnifierScale: number; // 1.15 .. 2.0
  ariaLiveReading: boolean;
  screenReaderStepBar: boolean;
  ttsEnabled: boolean;
  ttsRate: number; // 0.6 .. 1.8
  ttsPitch: number; // 0.8 .. 1.3
  ttsVolume: number; // 0 .. 1
  ttsCaptionsEnabled: boolean;
  ttsVoiceName: string;
  narrationTouchZones: NarrationTouchZonesConfig;
  hapticsEnabled: boolean;
  hapticPatternMode: 'subtle' | 'morse-rhythm' | 'braille-pulse';
  hapticSpeed: HapticSpeed;
  hapticTriggers: HapticTriggersConfig;
  voiceCommandsEnabled: boolean;
  highlightHoldSensitivity: HighlightHoldSensitivity;
  glossaryTapSensitivity: GlossaryTapSensitivity;
  readerPopupSensitivity: ReaderPopupSensitivity;
  eyeTrackingScroll: EyeTrackingScrollConfig;
}

export interface AdultContentGateState {
  selfAttested: boolean;
  attestedAt: string | null;
  policyVersion: string;
  showExplicitContent: boolean;
}

export type TranslationDisplayMode =
  | 'original'
  | 'side-by-side'
  | 'bilingual'
  | 'original-above'
  | 'translation-above'
  | 'translated';

export type GlossaryCategory =
  | 'character'
  | 'location'
  | 'title'
  | 'rank'
  | 'technique'
  | 'terminology';

export type SourceOriginType =
  | 'authorized-sample'
  | 'user-upload'
  | 'user-paste'
  | 'public-domain'
  | 'web-url';

export const WORK_FORMATS = [
  'webnovel',
  'light-novel',
  'manga',
  'manhwa',
  'manhua',
  'webtoon',
] as const;

export type WorkFormat = (typeof WORK_FORMATS)[number];

export const WORK_FORMAT_LABELS: Record<WorkFormat, string> = {
  webnovel: 'Webnovel',
  'light-novel': 'Light Novel',
  manga: 'Manga',
  manhwa: 'Manhwa',
  manhua: 'Manhua',
  webtoon: 'Webtoon',
};

export const BOOK_CATEGORIES = [
  'Xianxia & Cultivation',
  'Mystery & Archive',
  'Historical & Philosophy',
  'Slice of Life',
  'Speculative',
  'Action & Adventure',
  'Fantasy & Magic',
  'Isekai & Transmigration',
  'LitRPG & System',
  'Wuxia & Martial Arts',
  'Xuanhuan & Eastern Fantasy',
  'Romance & Romantasy',
  'Villainess & Otome Isekai',
  'BL / Danmei / Yaoi',
  'GL / Baihe / Yuri',
  'Regression, Time Loop & Reincarnation',
  'Tower, Hunter & Dungeon',
  'Urban Fantasy & Modern Supernatural',
  'Sci-Fi & Mecha',
  'Psychological & Thriller',
  'Horror & Supernatural',
  'Comedy & Parody',
  'School Life & Academy',
  'Kingdom Building & Strategy',
  'Tragedy & Dark Fantasy',
  'Harem & Reverse Harem',
  'Josei & Seinen',
  'Shonen & Shojo',
  'Sports & Competition',
  'Drama & Family',
  'Indigenous Tiên Hiệp & Huyền Huyễn',
  'Silat Martial Arts Fantasy (Cerita Silat)',
  'Wicha Sorcery & Lom Pran Cultivation',
  'Tapasya, Siddhis & Astra Hierarchies',
  'Anting-Anting & Babaylan Elementalism',
  'Simurgh Mysticism, Jinn Pact-Binding & Alchemy',
  'Kam Shamanism & Tilsım Combat',
  'Sihr, Ruhaniyat & Jinn-Tribe Hierarchies',
  'Orisha Channeling, Ase & Juju Systems',
  'Tengri Totemism & Bakhsy Steppe Magic',
  'Sangoma Divination & Muti Alchemy',
  'Wiedźmin Mutation & Charakternyk Magic',
  'Weizza Immortality Cultivation',
  'Tummo Inner Fire & Ngagpa Tantric Systems',
  'Debtera Scrolls & Zar Spirit Hierarchies',
] as const;

export type BookCategory = (typeof BOOK_CATEGORIES)[number];

export const BOOK_REGIONS = [
  'East Asia',
  'Southeast Asia',
  'South Asia',
  'Middle East & North Africa',
  'West Africa',
  'Central Asia',
  'Southern Africa',
  'Eastern Europe',
  'Tibet & The Himalayas',
  'Horn of Africa',
  'Europe & Mediterranean',
  'Global',
] as const;

export type BookRegion = (typeof BOOK_REGIONS)[number];

export type ApiConnectionMode = 'mock' | 'server-env' | 'custom-endpoint';

export interface Paragraph {
  id: string;
  index: number;
  text: string;
  isDialogue: boolean;
}

export interface Chapter {
  id: string;
  bookId: string;
  chapterNumber: number;
  title: string;
  sourceUrl?: string;
  paragraphs: Paragraph[];
  wordCount: number;
}

export interface ReadingProgress {
  chapterId: string;
  chapterNumber: number;
  paragraphIndex: number;
  percentComplete: number;
  lastReadAt: string;
}

export type CatalogBookStatus = 'published' | 'archived' | 'removed';

export type WorkRightsType = 'authorized-public' | 'private-user' | 'sample' | 'licensed';
export type BookVisibility = 'public' | 'private';
export type BookCompletionStatus = 'ongoing' | 'completed' | 'hiatus';

export interface Book {
  id: string;
  title: string;
  author: string;
  authorOriginal?: string;
  coverArtUrl?: string;
  sourceLanguage: LanguageCode;
  originalLanguage?: LanguageCode;
  availableTranslationLanguages?: LanguageCode[];
  sourceType: SourceOriginType;
  sourceUrl?: string;
  category: BookCategory;
  region: BookRegion;
  workFormat?: WorkFormat;
  genreIds?: string[];
  universalGenreIds?: string[];
  culturalSubgenreIds?: string[];
  tropeIds?: string[];
  countryOfOriginCode?: string | null;
  completionStatus?: BookCompletionStatus;
  visibility?: BookVisibility;
  workRights?: WorkRightsType;
  popularityScore: number;
  publishedDate: string;
  isNewRelease: boolean;
  isFeatured?: boolean;
  isRecommended?: boolean;
  catalogStatus?: CatalogBookStatus;
  removedAt?: string | null;
  removalReason?: string;
  authorizationNote: string;
  synopsis: string;
  submittedByUid?: string;
  chapters: Chapter[];
  progress: ReadingProgress;
  createdAt: string;
  updatedAt: string;
}

export interface BookSummary {
  id: string;
  title: string;
  author: string;
  authorOriginal?: string;
  coverArtUrl?: string;
  sourceLanguage: LanguageCode;
  originalLanguage?: LanguageCode;
  availableTranslationLanguages?: LanguageCode[];
  sourceType: SourceOriginType;
  sourceUrl?: string;
  category: BookCategory;
  region: BookRegion;
  workFormat?: WorkFormat;
  genreIds?: string[];
  universalGenreIds?: string[];
  culturalSubgenreIds?: string[];
  tropeIds?: string[];
  countryOfOriginCode?: string | null;
  completionStatus?: BookCompletionStatus;
  visibility?: BookVisibility;
  workRights?: WorkRightsType;
  popularityScore: number;
  averageRating?: number | null;
  ratingCount?: number;
  publishedDate: string;
  isNewRelease: boolean;
  isFeatured?: boolean;
  isRecommended?: boolean;
  catalogStatus?: CatalogBookStatus;
  removedAt?: string | null;
  removalReason?: string;
  authorizationNote: string;
  synopsis: string;
  submittedByUid?: string;
  chapterCount: number;
  totalWords: number;
  progress: ReadingProgress;
  chaptersMeta: Array<{
    id: string;
    chapterNumber: number;
    title: string;
    wordCount: number;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface Bookmark {
  id: string;
  bookId: string;
  bookTitle?: string;
  chapterId: string;
  chapterNumber: number;
  chapterTitle: string;
  paragraphId?: string;
  paragraphIndex: number;
  paragraphOffsetRatio?: number;
  scrollY?: number;
  scrollRatio?: number;
  title?: string;
  excerpt: string;
  note: string;
  createdAt: string;
  updatedAt?: string;
}

export interface GlossaryEntry {
  id: string;
  bookId: string | null; // null = global across all books
  ownerUid?: string | null; // null/undefined = curated starter entry; string = personal saved term owner
  sourceTerm: string;
  preferredTranslation: string;
  category: GlossaryCategory;
  sourceLanguage?: LanguageCode;
  targetLanguage?: LanguageCode;
  aliases?: string[];
  notes: string;
  caseSensitive: boolean;
  isPublic: boolean;
  communityAlternativeId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityAlternative {
  id: string;
  sourceTerm: string;
  translation: string;
  sourceLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  category: GlossaryCategory;
  notes: string;
  usageCount: number;
  publishedBy: string;
  isPublic: boolean;
  createdAt: string;
}

export interface AppliedGlossaryMatch {
  entryId: string;
  sourceTerm: string;
  preferredTranslation: string;
  category: GlossaryCategory;
}

export interface TranslatedParagraph {
  paragraphId: string;
  paragraphIndex: number;
  originalText: string;
  translatedText: string;
  targetLanguage: LanguageCode;
  style: TranslationStyle;
  providerId: string;
  providerLabel: string;
  isMock: boolean;
  appliedGlossaryTerms: AppliedGlossaryMatch[];
  translatedAt: string;
}

export interface UserSettings {
  preferredReadingLanguage: LanguageCode;
  preferredTranslationLanguage: LanguageCode;
  translationStyle: TranslationStyle;
  theme: ReaderTheme;
  fontSize: number; // px, e.g. 15..26
  lineHeight: number; // e.g. 1.4..2.2
  paragraphSpacing: ParagraphSpacing;
  scrollBehavior: ScrollBehaviorPreference;
  autoResumeScroll: boolean;
  autoScrollSpeed: AutoScrollSpeed;
  readingStyle: ReadingFlowStyle;
  readingWidth: ReadingWidth;
  fontFamily: ReadingFontFamily;
  defaultDisplayMode: TranslationDisplayMode;
  activeProviderId: string;
  apiConnectionMode: ApiConnectionMode;
  customApiEndpoint: string;
  customModelName: string;
  customEnvVarName: string;
  fallbackToMockWhenUnconfigured: boolean;
  showGlossaryHints: boolean;
  readerLayoutMode?: ReaderLayoutMode;
  pageTurnDirection?: PageTurnDirection;
  textDirection?: TextDirectionPreference;
  writingMode?: WritingModePreference;
  accessibility?: AccessibilitySettings;
  adultContentGate?: AdultContentGateState;
  disablePersonalization?: boolean;
  hiddenTagIds?: string[];
  censorProfanity?: boolean;
}

export type TranslationProviderStatus =
  | 'adapter-not-implemented'
  | 'secret-missing'
  | 'secret-unverified'
  | 'connection-verified'
  | 'model-unavailable'
  | 'invalid-credential'
  | 'quota-limit'
  | 'network-error'
  | 'live-active'
  | 'mock-active';

export interface ProviderDescriptor {
  id: string;
  name: string;
  vendor: string;
  status: TranslationProviderStatus;
  available: boolean;
  isMock: boolean;
  serverEnvVar: string | null;
  serverKeyConfigured: boolean;
  description: string;
  supportedStyles: TranslationStyle[];
  requiresVerificationNote: string;
  verificationMessage?: string;
  lastVerifiedAt?: string | null;
}

export interface TranslationProgressInfo {
  bookId: string;
  totalChapters: number;
  translatedChapters: number;
  status: 'idle' | 'translating' | 'complete';
}

export interface ReadingStats {
  completedChapterKeys: string[];
  activeDates: string[];
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  unlockedBadgeDates: Record<string, string>;
}

export interface MilestoneBadge {
  id: string;
  title: string;
  description: string;
  category: 'chapters' | 'streak' | 'exploration';
  tier: 'bronze' | 'silver' | 'gold';
  current: number;
  target: number;
  unit: string;
  unlocked: boolean;
  unlockedAt?: string;
}

export interface ProfileStatusInfo {
  title: string;
  level: number;
  subtitle: string;
  nextTitle: string | null;
  points: number;
  nextLevelPoints: number | null;
  progressPercent: number;
}

export interface ReadingMilestonesSummary {
  stats: ReadingStats;
  profileStatus: ProfileStatusInfo;
  chaptersCompleted: number;
  booksStarted: number;
  languagesExplored: number;
  badges: MilestoneBadge[];
  unlockedCount: number;
}

export type NovelRequestStatus =
  | 'queued'
  | 'info-requested'
  | 'approved'
  | 'translating'
  | 'translated-review'
  | 'published'
  | 'declined';

export type NovelRequestPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface NovelRequestActionEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  note?: string;
  createdAt: string;
}

export type VoteCoinType = 'gold' | 'silver';

export type DailyGoalId =
  | 'daily-reading'
  | 'complete-chapter'
  | 'glossary-or-bookmark';

export type PaidTierId = 'free' | 'supporter' | 'scholar' | 'patron';

export interface NovelRequestChapterDraft {
  id: string;
  chapterNumber: number;
  title: string;
  rawText: string;
}

export interface NovelRequestTranslatedParagraph {
  paragraphIndex: number;
  originalText: string;
  translatedText: string;
  isDialogue: boolean;
}

export interface NovelRequestTranslatedChapter {
  chapterNumber: number;
  title: string;
  providerId: string;
  providerLabel: string;
  isMock: boolean;
  paragraphs: NovelRequestTranslatedParagraph[];
  translatedAt: string;
}

export interface NovelRequest {
  id: string;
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
  status: NovelRequestStatus;
  goldVotes: number;
  silverVotes: number;
  priorityScore: number;
  sourceChapters: NovelRequestChapterDraft[];
  translatedChapters: NovelRequestTranslatedChapter[];
  translationTargetLanguage: LanguageCode;
  translationStyle: TranslationStyle;
  sourceUrl?: string | null;
  publishedBookId?: string;
  adminNotes?: string;
  priorityLevel?: NovelRequestPriority;
  assignedModeratorUid?: string | null;
  assignedModeratorEmail?: string | null;
  infoRequestedNote?: string;
  actionHistory?: NovelRequestActionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface DailyGoalStatus {
  id: DailyGoalId;
  title: string;
  description: string;
  rewardSilver: number;
  completed: boolean;
  claimed: boolean;
  progressText: string;
}

export interface CoinWallet {
  uid: string;
  goldCoins: number;
  silverCoins: number;
  lifetimeGoldPurchased: number;
  lifetimeSilverEarned: number;
  totalSilverConverted: number;
  paidTier: PaidTierId;
  unlimitedTokens?: boolean;
  unlimitedReason?: 'owner' | 'admin' | null;
  lastGoalResetDate: string;
  claimedDailyGoals: DailyGoalId[];
  updatedAt: string;
}

export interface PaidCoinTierDescriptor {
  id: Exclude<PaidTierId, 'free'>;
  name: string;
  badgeLabel: string;
  priceDisplay: string;
  goldCoinsIncluded: number;
  bonusSilverCoins: number;
  perks: string[];
  accountSetupStatus: 'separate-account-pending';
  billingNote: string;
}

export interface ApprovedAdminEntry {
  uid?: string;
  email: string;
  displayName: string;
  role: AdminRoleId;
  addedByEmail: string;
  createdAt: string;
}

export type AdminRoleId =
  | 'owner'
  | 'admin'
  | 'moderator'
  | 'publisher'
  | 'translator'
  | 'user';

export type AdminPermission =
  | 'admin.console.access'
  | 'admin.dashboard.view'
  | 'users.view'
  | 'users.moderate'
  | 'users.ban'
  | 'users.delete'
  | 'roles.manage'
  | 'moderators.review'
  | 'library.manage'
  | 'genres.manage'
  | 'approvals.review'
  | 'approvals.translate'
  | 'approvals.publish'
  | 'sources.manage'
  | 'rss.manage'
  | 'revenue.view'
  | 'revenue.manage'
  | 'copyright.manage'
  | 'analytics.view'
  | 'system.health'
  | 'system.settings'
  | 'audit.view'
  | 'bulk.manage';

export type AdminSectionId =
  | 'dashboard'
  | 'users'
  | 'roles'
  | 'library'
  | 'genres'
  | 'approvals'
  | 'sources'
  | 'revenue'
  | 'copyright'
  | 'analytics'
  | 'system-health'
  | 'platform-settings'
  | 'audit-log';

export type AccountStatus = 'active' | 'suspended' | 'banned' | 'soft-deleted';

export interface PlatformUserRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  signInProvider?: string;
  emailVerified: boolean;
  role: AdminRoleId;
  customPermissions: AdminPermission[];
  revokedPermissions: AdminPermission[];
  accountStatus: AccountStatus;
  suspensionUntil: string | null;
  statusReason: string;
  moderationStrikes?: number;
  moderatedByEmail?: string;
  moderatedAt?: string;
  deletedAt: string | null;
  restoredAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastActiveAt: string;
}

export interface RoleDefinition {
  id: AdminRoleId;
  label: string;
  description: string;
  hierarchyRank: number;
  defaultPermissions: AdminPermission[];
  immutable?: boolean;
  updatedAt: string;
}

export type ModeratorApplicationStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export interface ModeratorApplication {
  id: string;
  applicantUid: string;
  applicantEmail: string;
  applicantName: string;
  requestedRole: 'moderator' | 'publisher' | 'translator';
  statement: string;
  languages: LanguageCode[];
  experience: string;
  status: ModeratorApplicationStatus;
  reviewedByUid?: string;
  reviewedByEmail?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
}

export interface ModeratorActivityRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRoleId;
  action: string;
  targetType: 'user' | 'moderator-application' | 'role' | 'request' | 'book' | 'genre' | 'source' | 'copyright' | 'system';
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: AdminRoleId;
  action: string;
  section: AdminSectionId | 'auth' | 'public';
  targetType: string;
  targetId: string;
  targetLabel?: string;
  outcome: 'success' | 'denied' | 'failed';
  details?: string;
  createdAt: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  bannedUsers: number;
  softDeletedUsers: number;
  staffCount: number;
  pendingModeratorApplications: number;
  totalBooks: number;
  totalRequests: number;
  pendingRequests: number;
  auditEntriesCount: number;
}

export interface RecrawlQuotaStatus {
  limit: number;
  windowHours: number;
  used: number;
  remaining: number;
  allowed: boolean;
  unlimited?: boolean;
  resetAt: string | null;
}

export type PublicIdentityMode = 'pseudonym' | 'username' | 'anonymous' | 'account-name';

export interface PublicIdentityProfile {
  uid: string;
  username: string;
  pseudonym: string;
  epitaph: string;
  identityMode: PublicIdentityMode;
  hideRealName: boolean;
  accountDisplayName?: string;
  updatedAt: string;
}

export interface GenreDefinition {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  localizedNames: Partial<Record<LanguageCode, string>>;
  description: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RegionalCategoryDefinition {
  id: string;
  name: string;
  type: 'region' | 'language';
  code?: string;
  sortOrder: number;
  localizedNames: Partial<Record<LanguageCode, string>>;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DuplicateBookCandidate {
  key: string;
  reason: string;
  similarityScore: number;
  primaryBook: BookSummary;
  duplicateBook: BookSummary;
}

export type SourcePermissionMode =
  | 'catalog-only'
  | 'authorized-updates'
  | 'licensed-translation';

export type SourcePermissionStatus =
  | 'pending-review'
  | 'authorized'
  | 'restricted'
  | 'suspended';

export type SourceHealthStatus = 'healthy' | 'degraded' | 'failing' | 'untested';

export interface GlobalSourceRecord {
  id: string;
  name: string;
  canonicalUrl: string;
  continentRegion: string;
  country: string;
  language: LanguageCode;
  writingSystem: string;
  category: BookCategory;
  feedOrApiUrl: string;
  sourceType: 'rss' | 'atom' | 'api' | 'catalog-web';
  rightsHolder: string;
  licenseReference: string;
  permissionStatus: SourcePermissionStatus;
  permissionMode: SourcePermissionMode;
  permittedOperations: string[];
  lastCheckedAt: string | null;
  avgResponseMs: number;
  successRatePct: number;
  totalChecks: number;
  successfulChecks: number;
  retryCount: number;
  updateFrequencyMinutes: number;
  pollIntervalMinutes: number;
  isEnabled: boolean;
  healthStatus: SourceHealthStatus;
  description: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicGlobalSource {
  id: string;
  name: string;
  canonicalUrl: string;
  continentRegion: string;
  country: string;
  language: LanguageCode;
  writingSystem: string;
  category: BookCategory;
  permissionMode: SourcePermissionMode;
  permissionStatus: SourcePermissionStatus;
  healthStatus: SourceHealthStatus;
  avgResponseMs: number;
  successRatePct: number;
  lastCheckedAt: string | null;
  description: string;
  supportsInAppTranslation: boolean;
}

export interface RssCheckLogEntry {
  id: string;
  sourceId: string;
  sourceName: string;
  checkedAt: string;
  ok: boolean;
  responseMs: number;
  detectedCount: number;
  newCount: number;
  duplicateCount: number;
  errorMessage?: string;
}

export interface RssReviewQueueItem {
  id: string;
  sourceId: string;
  sourceName: string;
  permissionMode: SourcePermissionMode;
  guid: string;
  title: string;
  link: string;
  summary: string;
  publishedAt: string;
  detectedAt: string;
  status: 'pending' | 'approved-queued' | 'dismissed';
  queuedRequestId?: string;
}

export type PaymentProviderId = 'stripe' | 'paypal' | 'patreon';

export interface PaymentProviderConfig {
  id: PaymentProviderId;
  label: string;
  mode: 'account-setup-pending' | 'sandbox' | 'live';
  onboardingComplete: boolean;
  webhookVerified: boolean;
  payoutReady: boolean;
  currency: string;
  apiKeyConfigured: boolean;
  webhookSecretConfigured: boolean;
  notes: string;
  updatedAt: string;
}

export interface MembershipPlanRecord {
  id: string;
  name: string;
  badgeLabel: string;
  priceMonthlyUsd: number;
  goldCoinsIncluded: number;
  bonusSilverCoins: number;
  perks: string[];
  isActive: boolean;
  updatedAt: string;
}

export interface RevenueTransactionRecord {
  id: string;
  uid: string;
  userEmail: string;
  providerId: PaymentProviderId;
  planId: string;
  amountUsd: number;
  currency: string;
  status: 'completed' | 'pending' | 'refunded' | 'failed';
  createdAt: string;
}

export type WalletLedgerAction =
  | 'initial-grant'
  | 'grant'
  | 'goal-reward'
  | 'daily-goal-claim'
  | 'silver-to-gold'
  | 'vote-spend'
  | 'novel-vote'
  | 'gift-spend'
  | 'gift-received'
  | 'guild-treasury-donation'
  | 'admin-adjustment'
  | 'erasure-anonymized';

export interface WalletLedgerEntry {
  id: string;
  uid: string;
  action: WalletLedgerAction;
  goldDelta: number;
  silverDelta: number;
  goldBalanceAfter: number;
  silverBalanceAfter: number;
  referenceId?: string;
  summary: string;
  createdAt: string;
}

export interface DataRetentionPolicyInfo {
  policyVersion: string;
  firebaseAuthDeletionScope: string;
  firestoreUserDataScope: string;
  retainedRecordsSummary: string[];
  deletedOrAnonymizedSummary: string[];
  adminDeletionLimitationNotice: string;
}

export interface AccountDeletionResult {
  deletedUid: string;
  scrubbedCollections: string[];
  authAccountDeleted: boolean;
  retainedAuditRecordsNotice: string;
  anonymizedContributions?: number;
  clearedCollections?: string[];
  retainedAuditSummary?: string;
  deletedAt?: string;
}

export interface RefundRecord {
  id: string;
  transactionId: string;
  amountUsd: number;
  reason: string;
  refundMode: 'sandbox-ledger' | 'external-reference';
  externalRefundRef?: string;
  processedByEmail: string;
  createdAt: string;
}

export interface RightsHolderRecord {
  id: string;
  name: string;
  contactEmail: string;
  organization: string;
  verified: boolean;
  strikeCount: number;
  status: 'active' | 'warned' | 'suspended';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type CopyrightComplaintStatus =
  | 'open'
  | 'investigating'
  | 'restricted'
  | 'counter-notice'
  | 'resolved'
  | 'dismissed';

export interface CopyrightComplaint {
  id: string;
  claimantName: string;
  claimantEmail: string;
  rightsHolderOrg: string;
  targetType: 'book' | 'source' | 'request';
  targetId: string;
  targetTitle: string;
  workDescription: string;
  infringementDetails: string;
  swornStatement: boolean;
  status: CopyrightComplaintStatus;
  assignedReviewerEmail?: string;
  resolutionNotes?: string;
  counterNoticeText?: string;
  counterNoticeSubmittedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DesignatedAgentConfig {
  agentName: string;
  organization: string;
  email: string;
  address: string;
  phone: string;
  policySummary: string;
  updatedAt: string;
}

export interface AbuseReport {
  id: string;
  reporterUid: string;
  reporterEmail: string;
  targetType: 'user' | 'request' | 'book' | 'glossary' | 'tag' | 'chat-message' | 'chat-group';
  targetId: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  resolvedByEmail?: string;
  createdAt: string;
  updatedAt: string;
}

// --- Prompt 4: Community Tags, Taste Survey & Red/Blue Sentiment ---

export type TagFamily =
  | 'genre'
  | 'relationship'
  | 'theme'
  | 'political-cultural'
  | 'content-warning'
  | 'fiction-format'
  | 'maturity';

export type TagModerationStatus = 'pending' | 'approved' | 'rejected' | 'retired' | 'merged';

export interface CommunityTag {
  id: string;
  slug: string;
  label: string;
  family: TagFamily;
  description: string;
  aliases: string[];
  localizedNames: Partial<Record<LanguageCode, string>>;
  isAdultExplicit: boolean;
  isContentWarning: boolean;
  isSensitive: boolean;
  status: TagModerationStatus;
  mergedIntoTagId?: string;
  suggestedByUid?: string;
  suggestedByName?: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export type TagSentimentVote = 'blue' | 'red';

export interface TagSentimentSummary {
  blueVotes: number;
  redVotes: number;
  totalVotes: number;
  bluePercent: number;
  redPercent: number;
  wilsonBlueScore: number;
  label: 'Blue Endorsed' | 'Red Disputed' | 'Balanced' | 'Needs More Votes';
  meetsThreshold: boolean;
}

export interface WorkTagAssignment {
  id: string;
  bookId: string;
  tagId: string;
  appliedByUid: string;
  blueVotes: number;
  redVotes: number;
  userVotes: Record<string, TagSentimentVote>;
  reportedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TagReport {
  id: string;
  bookId: string;
  tagId: string;
  reporterUid: string;
  reporterEmail: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolvedByEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export type TasteReaction = 'dislike' | 'like' | 'neutral' | 'strong-dislike' | 'favorite';

export interface TasteSurveyProfile {
  uid: string;
  tagReactions: Record<string, TasteReaction>;
  categoryReactions: Record<string, TasteReaction>;
  completedAt: string | null;
  updatedAt: string;
}

export type CatalogSortBy =
  | 'popular'
  | 'trending'
  | 'new'
  | 'rating'
  | 'chapters'
  | 'recommended';

export type CatalogSortDir = 'desc' | 'asc';

export interface SimilarBookRecommendation {
  id: string;
  bookId: string;
  similarBookId: string;
  reason: string;
  recommendedByUid: string;
  recommendedByName: string;
  upvoterUids: string[];
  createdAt: string;
  updatedAt: string;
}

// --- Prompt 5: Community Chat, Groups, DMs, Spoiler Boundaries & Opt-in Bots ---

export type ChatGroupVisibility = 'public' | 'private' | 'invite-only';
export type ChatMemberRole = 'owner' | 'admin' | 'moderator' | 'member';

export interface ChatGroupMember {
  uid: string;
  displayName: string;
  role: ChatMemberRole;
  joinedAt: string;
}

export interface ChatJoinRequest {
  id: string;
  uid: string;
  displayName: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface ChatGroup {
  id: string;
  name: string;
  description: string;
  visibility: ChatGroupVisibility;
  bookId: string | null;
  bookTitle?: string;
  inviteCode?: string;
  slowModeSeconds: number;
  createdByUid: string;
  members: ChatGroupMember[];
  joinRequests: ChatJoinRequest[];
  pinnedMessageIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatBookSharePayload {
  bookId: string;
  title: string;
  author: string;
  coverArtUrl?: string;
  chapterNumber?: number | null;
  chapterTitle?: string | null;
  excerpt?: string | null;
  isSpoiler: boolean;
  note?: string;
}

export interface ChatMessage {
  id: string;
  groupId: string;
  senderUid: string;
  senderName: string;
  senderRole: ChatMemberRole;
  text: string;
  bookId?: string | null;
  chapterNumber?: number | null;
  isSpoilerTagged?: boolean;
  bookShare?: ChatBookSharePayload | null;
  replyToMessageId?: string | null;
  reactions: Record<string, string[]>; // emoji -> array of uids
  editedAt?: string | null;
  deletedAt?: string | null;
  createdAt: string;
}

export type DmPrivacyWho = 'everyone' | 'mutuals' | 'nobody';

export interface ChatPrivacySettings {
  whoCanMessageMe: DmPrivacyWho;
  blockedUserIds: string[];
  mutedThreadIds: string[];
  archivedThreadIds: string[];
  updatedAt: string;
}

export interface DirectMessageThread {
  id: string;
  participantUids: [string, string];
  participantNames: Record<string, string>;
  status: 'accepted' | 'pending-request' | 'declined';
  requestedByUid: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  createdAt: string;
}

export interface DirectMessageItem {
  id: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  text: string;
  bookShare?: ChatBookSharePayload | null;
  replyToMessageId?: string | null;
  replyToSenderName?: string | null;
  replyToText?: string | null;
  reactions?: Record<string, string[]>;
  createdAt: string;
}

export type LiveChatChannelCategory = 'general' | 'translations' | 'spoilers-free';

export interface LiveChatChannel {
  id: string;
  slug: string;
  name: string;
  topic: string;
  category: LiveChatChannelCategory;
}

export interface LiveChatMessage {
  id: string;
  channelId: string;
  senderUid: string;
  senderName: string;
  senderRole?: string;
  text: string;
  replyToMessageId?: string | null;
  replyToSenderName?: string | null;
  replyToText?: string | null;
  reactions: Record<string, string[]>;
  createdAt: string;
}

export interface LiveChatOnlineUser {
  uid: string;
  displayName: string;
}

export type LiveChatWsClientEvent =
  | { type: 'join'; channelId: string }
  | { type: 'leave'; channelId: string }
  | { type: 'typing'; channelId: string; isTyping: boolean }
  | {
      type: 'message:send';
      channelId: string;
      clientMsgId: string;
      text: string;
      replyToMessageId?: string | null;
    }
  | {
      type: 'message:react';
      channelId: string;
      messageId: string;
      emoji: string;
    };

export type LiveChatWsServerEvent =
  | {
      type: 'joined';
      channelId: string;
      messages: LiveChatMessage[];
      onlineUsers: LiveChatOnlineUser[];
    }
  | {
      type: 'presence';
      channelId: string;
      onlineUsers: LiveChatOnlineUser[];
    }
  | {
      type: 'typing';
      channelId: string;
      uid: string;
      displayName: string;
      isTyping: boolean;
    }
  | {
      type: 'message:new';
      channelId: string;
      message: LiveChatMessage;
      clientMsgId?: string;
    }
  | {
      type: 'message:updated';
      channelId: string;
      message: LiveChatMessage;
    }
  | {
      type: 'error';
      message: string;
    };

export type ChatBotId = 'platform-notifications' | 'recommendation-bot' | 'community-assistant';

export interface ChatBotPreference {
  botId: ChatBotId;
  optedIn: boolean;
  muted: boolean;
  allowReadTaste?: boolean;
  updatedAt: string;
}

export interface ChatNotificationPrefs {
  showUnreadBadge: boolean;
  soundEnabled: boolean;
  previewOnBanner: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export interface UserNotificationItem {
  id: string;
  uid: string;
  botId?: ChatBotId;
  title: string;
  body: string;
  category: 'release' | 'group' | 'dm' | 'bot' | 'moderation' | 'gift';
  read: boolean;
  createdAt: string;
}

export interface PlatformAnnouncement {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'maintenance';
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  createdAt: string;
}

export interface PlatformFeatureFlags {
  novelRequestsEnabled: boolean;
  coinVotingEnabled: boolean;
  autoScrollEnabled: boolean;
  rssAutoPollingEnabled: boolean;
  publicCopyrightIntakeEnabled: boolean;
  moderatorApplicationsEnabled: boolean;
}

export type ProfanityFilterMode = 'censor' | 'block' | 'allow';
export type SlurEnforcementAction = 'auto-ban' | 'auto-suspend' | 'block-only';
export type ModerationSeverity = 'profanity' | 'slur' | 'custom-blocked';

export interface ContentModerationPolicy {
  enabled: boolean;
  profanityMode: ProfanityFilterMode;
  slurAction: SlurEnforcementAction;
  strikeThresholdBeforeBan: number; // e.g. 1 = immediate auto-ban on slur, >1 = warn/suspend then ban
  suspendHoursOnSlur: number;
  customBlockedTerms: string[];
}

export interface ModerationIncidentRecord {
  id: string;
  actorUid: string;
  actorName: string;
  actorEmail?: string;
  surface:
    | 'live-chat'
    | 'group-chat'
    | 'direct-message'
    | 'page-comment'
    | 'guild-chat';
  severity: ModerationSeverity;
  matchedCategory: string;
  actionTaken: 'blocked' | 'warned' | 'auto-suspended' | 'auto-banned';
  excerpt: string;
  createdAt: string;
}

export interface PlatformSettingsConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  featureFlags: PlatformFeatureFlags;
  announcements: PlatformAnnouncement[];
  moderation?: ContentModerationPolicy;
  updatedAt: string;
}

export interface TranslationJobRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  chapterId: string;
  providerId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  attempts: number;
  errorMessage?: string;
  updatedAt: string;
}

export interface PlatformAnalyticsSummary {
  topBooks: Array<{
    id: string;
    title: string;
    author: string;
    popularityScore: number;
    chapterCount: number;
    percentComplete: number;
  }>;
  languageDistribution: Array<{ language: LanguageCode; count: number }>;
  categoryDistribution: Array<{ category: string; count: number }>;
  totalTranslatedParagraphs: number;
  totalGoldCoinsInWallets: number;
  totalSilverCoinsInWallets: number;
  totalRequestGoldVotes: number;
  totalRequestSilverVotes: number;
  moderatorActionCounts: Array<{ actorEmail: string; count: number }>;
}

export type PageCommentKind = 'comment' | 'review';
export type PageCommentTargetType = 'page' | 'paragraph' | 'sentence';
export type PageCommentVote = 'up' | 'down' | 'none';

export interface PageCommentReply {
  id: string;
  authorUid: string;
  authorName: string;
  text: string;
  thumbsUpUids: string[];
  thumbsDownUids: string[];
  createdAt: string;
}

export interface PageCommentRecord {
  id: string;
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
  thumbsUpUids: string[];
  thumbsDownUids: string[];
  replies: PageCommentReply[];
  createdAt: string;
  updatedAt: string;
}

// --- 4-Layer International Genre Taxonomy ---
export interface UniversalGenreRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  order: number;
  localizedNames?: Partial<Record<LanguageCode, string>>;
  isArchived?: boolean;
}

export type CulturalSubgenreEditorialStatus = 'verified' | 'editorial-candidate';

export interface CulturalSubgenreRecord {
  id: string;
  slug: string;
  name: string;
  traditionRegion: string;
  countryCodes: string[];
  description: string;
  editorialStatus: CulturalSubgenreEditorialStatus;
  universalGenreIds: string[];
  legacyCategory?: BookCategory;
  localizedNames?: Partial<Record<LanguageCode, string>>;
  isArchived?: boolean;
}

export interface TropeTagRecord {
  id: string;
  slug: string;
  label: string;
  family: 'trope' | 'relationship' | 'theme' | 'format' | 'content-warning';
  description: string;
  isAdultExplicit: boolean;
  aliases: string[];
}

export interface CountryOriginRecord {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  regionGroupingId: string;
  primaryLanguages: LanguageCode[];
}

export interface RegionGroupingRecord {
  id: string;
  name: string;
  legacyRegion?: BookRegion;
  description: string;
}

// --- Library Shelves & Collections ---
export type LibraryShelfId = 'currently-reading' | 'want-to-read' | 'completed';

export interface UserBookShelfEntry {
  uid: string;
  bookId: string;
  shelf: LibraryShelfId;
  updatedAt: string;
}

export interface UserBookCollection {
  id: string;
  uid: string;
  name: string;
  description: string;
  bookIds: string[];
  createdAt: string;
  updatedAt: string;
}

// --- Virtual Gifts ---
export type VirtualGiftId =
  | 'tea-offering'
  | 'jade-scroll'
  | 'starlight-lantern'
  | 'imperial-seal';

export interface VirtualGiftItem {
  id: VirtualGiftId;
  name: string;
  description: string;
  coinType: 'silver' | 'gold';
  cost: number;
  treasuryContributionPercent: number;
  emoji: string;
}

export interface GiftTransactionRecord {
  id: string;
  idempotencyKey: string;
  senderUid: string;
  senderName: string;
  recipientType: 'user' | 'author' | 'guild';
  recipientId: string;
  recipientName: string;
  giftId: VirtualGiftId;
  giftName: string;
  coinType: 'silver' | 'gold';
  coinCost: number;
  message: string;
  contextGroupId?: string | null;
  contextGuildId?: string | null;
  contextBookId?: string | null;
  createdAt: string;
}

// --- Private Guilds & Democratic Governance ---
export type GuildRole = 'guildmaster' | 'council' | 'administrator' | 'treasurer' | 'member';
export type GuildMembershipVisibility = 'open' | 'application' | 'invite-only';

export interface GuildMember {
  uid: string;
  displayName: string;
  role: GuildRole;
  joinedAt: string;
  standing?: 'active' | 'probation';
}

export interface GuildChannel {
  id: string;
  name: string;
  topic: string;
  kind: 'hall' | 'reading-club' | 'council' | 'announcements';
}

export interface GuildElectionCandidate {
  uid: string;
  displayName: string;
  manifesto: string;
  nominatedAt: string;
}

export interface GuildSecretBallot {
  id: string;
  candidateUid: string;
  castAt: string;
}

export interface GuildElection {
  id: string;
  guildId: string;
  title: string;
  targetRole: 'guildmaster' | 'council' | 'administrator' | 'treasurer';
  kind: 'election' | 'runoff' | 'recall';
  status: 'open' | 'closed' | 'runoff-required';
  quorumPercent: number;
  targetUid?: string | null;
  candidates: GuildElectionCandidate[];
  voterUids: string[];
  ballots: GuildSecretBallot[];
  winnerUid?: string | null;
  startsAt: string;
  closesAt: string;
  closedAt?: string | null;
}

export type GuildProposalKind =
  | 'treasury-spend'
  | 'cosmetic-unlock'
  | 'shelf-feature'
  | 'policy'
  | 'rule-change';

export interface GuildProposal {
  id: string;
  guildId: string;
  kind: GuildProposalKind;
  title: string;
  description: string;
  amountGold?: number;
  amountSilver?: number;
  cosmeticPresetId?: string | null;
  proposedByUid: string;
  proposedByName: string;
  quorumPercent: number;
  yesVoterUids: string[];
  noVoterUids: string[];
  status: 'open' | 'approved' | 'rejected' | 'executed';
  createdAt: string;
  decidedAt?: string | null;
}

export interface GuildTreasuryEntry {
  id: string;
  guildId: string;
  kind: 'donation' | 'gift-share' | 'approved-spend';
  actorUid: string;
  actorName: string;
  goldDelta: number;
  silverDelta: number;
  summary: string;
  proposalId?: string | null;
  createdAt: string;
}

export interface GuildMeeting {
  id: string;
  guildId: string;
  title: string;
  agenda: string;
  bookId?: string | null;
  chapterNumber?: number | null;
  scheduledFor: string;
  createdByUid: string;
  attendeeUids: string[];
  minutesSummary?: string;
}

export interface GuildCosmeticPreset {
  id: string;
  name: string;
  description: string;
  costGold: number;
  costSilver: number;
  accentColorHex: string;
  bannerStyle: 'parchment' | 'indigo-hall' | 'moss-archive' | 'crimson-lantern';
  badgeLabel: string;
}

export interface GuildRecord {
  id: string;
  slug: string;
  name: string;
  crest: string;
  motto: string;
  description: string;
  visibility: GuildMembershipVisibility;
  inviteCode?: string;
  focusCountryCodes: string[];
  focusSubgenreIds: string[];
  members: GuildMember[];
  joinRequests: ChatJoinRequest[];
  channels: GuildChannel[];
  messages: ChatMessage[];
  sharedBookIds: string[];
  treasuryGold: number;
  treasurySilver: number;
  treasuryLedger: GuildTreasuryEntry[];
  unlockedCosmeticIds: string[];
  activeCosmeticId: string | null;
  elections: GuildElection[];
  proposals: GuildProposal[];
  meetings: GuildMeeting[];
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  version: number;
  books: Book[];
  bookmarks: Bookmark[];
  glossary: GlossaryEntry[];
  hiddenStarterGlossaryIdsByUid?: Record<string, string[]>;
  communityAlternatives: CommunityAlternative[];
  translations: Record<string, TranslatedParagraph>; // key: `${chapterId}:${paragraphId}:${targetLang}:${style}:${providerId}`
  settings: UserSettings;
  readingStats?: ReadingStats;
  novelRequests?: NovelRequest[];
  wallets?: Record<string, CoinWallet>;
  walletLedger?: WalletLedgerEntry[];
  approvedAdmins?: ApprovedAdminEntry[];
  recrawlUsage?: Record<string, string[]>;
  platformUsers?: PlatformUserRecord[];
  roleDefinitions?: RoleDefinition[];
  moderatorApplications?: ModeratorApplication[];
  moderatorActivity?: ModeratorActivityRecord[];
  auditLogs?: AuditLogEntry[];
  genres?: GenreDefinition[];
  regionalCategories?: RegionalCategoryDefinition[];
  universalGenres?: UniversalGenreRecord[];
  culturalSubgenres?: CulturalSubgenreRecord[];
  tropeTags?: TropeTagRecord[];
  countryOrigins?: CountryOriginRecord[];
  regionGroupings?: RegionGroupingRecord[];
  userBookShelves?: UserBookShelfEntry[];
  userBookCollections?: UserBookCollection[];
  giftCatalog?: VirtualGiftItem[];
  giftTransactions?: GiftTransactionRecord[];
  giftIdempotencyKeys?: string[];
  guilds?: GuildRecord[];
  globalSources?: GlobalSourceRecord[];
  rssCheckLogs?: RssCheckLogEntry[];
  rssReviewQueue?: RssReviewQueueItem[];
  paymentProviders?: PaymentProviderConfig[];
  membershipPlans?: MembershipPlanRecord[];
  revenueTransactions?: RevenueTransactionRecord[];
  refunds?: RefundRecord[];
  rightsHolders?: RightsHolderRecord[];
  copyrightComplaints?: CopyrightComplaint[];
  designatedAgent?: DesignatedAgentConfig;
  abuseReports?: AbuseReport[];
  platformSettings?: PlatformSettingsConfig;
  translationJobs?: TranslationJobRecord[];
  communityTags?: CommunityTag[];
  workTagAssignments?: WorkTagAssignment[];
  tagReports?: TagReport[];
  tasteSurveys?: Record<string, TasteSurveyProfile>;
  tagVoteTimestamps?: Record<string, string[]>;
  chatGroups?: ChatGroup[];
  chatMessages?: ChatMessage[];
  liveChatMessages?: LiveChatMessage[];
  dmThreads?: DirectMessageThread[];
  dmMessages?: DirectMessageItem[];
  chatPrivacyByUid?: Record<string, ChatPrivacySettings>;
  chatBotPrefsByUid?: Record<string, ChatBotPreference[]>;
  chatNotificationPrefsByUid?: Record<string, ChatNotificationPrefs>;
  userNotifications?: UserNotificationItem[];
  pageComments?: PageCommentRecord[];
  userIdentities?: Record<string, PublicIdentityProfile>;
  similarBookRecs?: SimilarBookRecommendation[];
  moderationIncidents?: ModerationIncidentRecord[];
  moderationBannedActorIds?: string[];
}

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: 'English',
  zh: 'Chinese (Simplified)',
  ja: 'Japanese',
  ko: 'Korean',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  vi: 'Vietnamese (Tiếng Việt)',
  id: 'Indonesian (Bahasa Indonesia)',
  ms: 'Malay (Bahasa Melayu)',
  th: 'Thai (ไทย)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  bn: 'Bengali (বাংলা)',
  sa: 'Sanskrit (संस्कृतम्)',
  tl: 'Filipino / Tagalog',
  fa: 'Persian / Farsi (فارسی)',
  tr: 'Turkish (Türkçe)',
  ar: 'Arabic (العربية)',
  yo: 'Yoruba (Èdè Yorùbá)',
  ha: 'Hausa',
  tw: 'Twi / Akan',
  kk: 'Kazakh (Қазақша)',
  mn: 'Mongolian (Монгол)',
  zu: 'Zulu (isiZulu)',
  sn: 'Shona (chiShona)',
  pl: 'Polish (Polski)',
  uk: 'Ukrainian (Українська)',
  my: 'Burmese (မြန်မာဘာသာ)',
  bo: 'Tibetan (བོད་སྐད)',
  ne: 'Nepali (नेपाली)',
  dz: 'Dzongkha (རྫོང་ཁ)',
  am: 'Amharic (አማርኛ)',
  so: 'Somali (Af-Soomaali)',
  om: 'Oromo (Afaan Oromoo)',
};

export const TRANSLATION_STYLE_LABELS: Record<TranslationStyle, string> = {
  natural: 'Natural Prose',
  literary: 'Literary & Expressive',
  literal: 'Close / Literal',
  concise: 'Concise & Direct',
};

export const GLOSSARY_CATEGORY_LABELS: Record<GlossaryCategory, string> = {
  character: 'Character',
  location: 'Location',
  title: 'Title',
  rank: 'Rank',
  technique: 'Technique',
  terminology: 'Terminology',
};

