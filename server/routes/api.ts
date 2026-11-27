import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import {
  formatRecrawlResetCountdown,
  getPaidTierDisplayName,
  isPaidTierEligible,
} from '../../shared/recrawlPolicy';
import { PAID_COIN_TIERS } from '../../shared/requestQueue';
import { isAccountStatusBlockingAccess } from '../../shared/adminRbac';
import {
  DATA_RETENTION_POLICY,
  evaluateSourceIngestionAccess,
} from '../../shared/platformCompliance';
import { parseAuthorizedTextIntoChapters, splitParagraphs } from '../../shared/textParser';
import { validatePublicWebUrl } from '../../shared/webSourceExtractor';
import { backfillBookTaxonomy } from '../../shared/genreTaxonomy';
import { buildBookSharePayload } from '../../shared/guildGovernance';
import { resolvePublicDisplayName } from '../../shared/userIdentity';
import {
  normalizeGlossaryAliases,
  parseImportedGlossaryJson,
  validateGlossaryEntryInput,
} from '../../shared/personalGlossary';
import {
  WORK_FORMATS,
  type AbuseReport,
  type Book,
  type BookCategory,
  type BookRegion,
  type Bookmark,
  type ChatBookSharePayload,
  type ChatBotId,
  type ChatGroupVisibility,
  type ChatMemberRole,
  type ChatNotificationPrefs,
  type DailyGoalId,
  type DmPrivacyWho,
  type GlossaryCategory,
  type GlossaryEntry,
  type GuildElection,
  type GuildMembershipVisibility,
  type GuildProposalKind,
  type LanguageCode,
  type LibraryShelfId,
  type NovelRequestChapterDraft,
  type NovelRequestStatus,
  type NovelRequestTranslatedChapter,
  type PageCommentKind,
  type PageCommentTargetType,
  type PublicIdentityMode,
  type SourceOriginType,
  type TagFamily,
  type TagSentimentVote,
  type TasteReaction,
  type TranslatedParagraph,
  type TranslationStyle,
  type VirtualGiftId,
  type VoteCoinType,
  type WorkFormat,
} from '../../shared/types';
import { repository as defaultRepository, type DataRepository } from '../db/repository';
import {
  optionalFirebaseAuth,
  requireAdminPermission,
  requireFirebaseAuth,
  type ResolvedAdminActor,
  type VerifiedFirebaseUser,
} from '../middleware/firebaseAuth';
import { fetchAndExtractWebSource, WebFetchHttpError } from '../sources/webFetcher';
import {
  ensureChapterAndQueueBook,
  getBookTranslationStatus,
  retranslateChapterOrBook,
} from '../translation/bookTranslator';
import { translationEngine } from '../translation/engine';
import { createAdminRouter, createPublicStaffApplicationHandler } from './adminRoutes';
import {
  broadcastLiveChatMessage,
  broadcastLiveChatMessageUpdate,
} from '../realtime/liveChatServer';
import { buildProjectZipBuffer } from '../utils/projectZip';

function resolveGuestOrUserUid(req: Request): { uid: string; email: string } {
  if (req.firebaseUser?.uid) {
    return {
      uid: req.firebaseUser.uid,
      email: req.firebaseUser.email || req.firebaseUser.uid,
    };
  }
  const rawHeader = req.header('x-glitr-client-id')?.trim();
  const safeId = rawHeader && /^[a-zA-Z0-9_-]{4,64}$/.test(rawHeader) ? rawHeader : 'guest-reader';
  return {
    uid: safeId,
    email: 'guest@glitr.local',
  };
}

async function resolvePublicClientActor(
  repo: DataRepository,
  req: Request
): Promise<{
  uid: string;
  displayName: string;
  email: string;
}> {
  const { uid, email } = resolveGuestOrUserUid(req);
  if (req.firebaseUser?.uid) {
    const identity = await repo.getPublicIdentity(uid, { verifiedUser: req.firebaseUser });
    return {
      uid,
      displayName: resolvePublicDisplayName(identity, uid),
      email,
    };
  }
  const displayName = await repo.resolvePublicActorLabel(uid, null);
  return {
    uid,
    displayName,
    email,
  };
}

async function isStaffViewer(repository: DataRepository, req: Request): Promise<boolean> {
  if (!req.firebaseUser) return false;
  const actor = await repository.resolveAdminActor(req.firebaseUser);
  if (!actor) return false;
  return (
    actor.role === 'owner' ||
    actor.role === 'admin' ||
    actor.permissions.includes('library.manage') ||
    actor.permissions.includes('admin.console.access')
  );
}

async function resolveBookShareInput(
  repository: DataRepository,
  req: Request,
  body: {
    shareBookId?: string | null;
    shareChapterNumber?: number | null;
    shareExcerpt?: string | null;
    shareIsSpoiler?: boolean;
    shareNote?: string;
    bookShare?: ChatBookSharePayload | null;
  }
): Promise<ChatBookSharePayload | null> {
  const targetBookId = body.bookShare?.bookId || body.shareBookId;
  if (!targetBookId) return null;
  const book = await repository.getBook(targetBookId);
  if (!book) throw new Error('Shared book not found.');
  const staff = await isStaffViewer(repository, req);
  if (!repository.canUserViewBook(book, req.firebaseUser?.uid ?? null, staff)) {
    throw new Error('Cannot share a private book that belongs to another user.');
  }
  const summaries = await repository.getBooks(req.firebaseUser?.uid ?? null, staff);
  const summary = summaries.find((s) => s.id === book.id);
  if (!summary) throw new Error('Shared book summary not found.');
  return buildBookSharePayload({
    book: summary,
    chapterNumber: body.bookShare?.chapterNumber ?? body.shareChapterNumber ?? null,
    excerpt: body.bookShare?.excerpt ?? body.shareExcerpt ?? null,
    isSpoiler: body.bookShare?.isSpoiler ?? body.shareIsSpoiler,
    note: body.bookShare?.note ?? body.shareNote,
  });
}

function resolveWalletOwnerKey(req: Request): string {
  if (req.firebaseUser?.uid) {
    return req.firebaseUser.uid;
  }
  return 'guest';
}

export function createApiRouter(repository: DataRepository = defaultRepository) {
const apiRouter = express.Router();

apiRouter.use(optionalFirebaseAuth);

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'gl-itr-api' });
});

apiRouter.get('/auth/session', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const user = req.firebaseUser!;
    const [platformRecord, identity] = await Promise.all([
      repository.upsertSignedInUser(user),
      repository.getPublicIdentity(user.uid, { verifiedUser: user }),
    ]);
    res.json({
      authenticated: true,
      user,
      role: platformRecord.role,
      accountStatus: platformRecord.accountStatus,
      suspensionUntil: platformRecord.suspensionUntil,
      statusReason: platformRecord.statusReason,
      identity,
      publicDisplayName: resolvePublicDisplayName(identity, user.uid),
    });
  } catch {
    res.json({
      authenticated: true,
      user: req.firebaseUser,
    });
  }
});

// --- Website Translation Sources ---
function resolvePersonRateLimitKey(req: Request): string {
  if (req.firebaseUser?.uid) {
    return `uid:${req.firebaseUser.uid}`;
  }
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined) ||
    req.ip ||
    'anonymous';
  return `guest:${rawIp}`;
}

async function resolveActiveAuthenticatedActor(user: VerifiedFirebaseUser) {
  const platformRecord = await repository.upsertSignedInUser(user);
  const blockCheck = isAccountStatusBlockingAccess(platformRecord);
  const adminActor = await repository.resolveAdminActor(user);
  return {
    platformRecord,
    blockCheck,
    adminActor,
  };
}

apiRouter.post('/sources/fetch-url', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const user = req.firebaseUser!;
    const rawUrl = (req.body as { url?: string })?.url;
    if (!rawUrl || typeof rawUrl !== 'string') {
      res.status(400).json({ error: 'A website URL is required.' });
      return;
    }

    const [{ platformRecord, blockCheck, adminActor }, globalSources, allBooks] = await Promise.all([
      resolveActiveAuthenticatedActor(user),
      repository.listGlobalSources(),
      repository.listAdminBooks(true),
    ]);

    const access = evaluateSourceIngestionAccess({
      action: 'fetch-url',
      url: rawUrl,
      actorUid: user.uid,
      actorBlocked: blockCheck.blocked,
      actorBlockedReason: blockCheck.reason,
      isStaffLibraryManager:
        adminActor?.role === 'owner' || Boolean(adminActor?.permissions.includes('library.manage')),
      globalSources,
      books: allBooks,
    });

    if (!access.allowed) {
      await repository.recordAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || user.uid,
        actorRole: platformRecord.role,
        action: 'source.fetch_denied',
        section: 'sources',
        targetType: 'source',
        targetId: access.matchedSource?.id || 'external-url',
        targetLabel: rawUrl.slice(0, 120),
        outcome: 'denied',
        details: access.reason,
      });
      res.status(access.statusCode).json({ error: access.reason || 'Source fetch denied.' });
      return;
    }

    const extracted = await fetchAndExtractWebSource(access.normalizedUrl || rawUrl);
    res.json(extracted);
  } catch (error) {
    if (error instanceof WebFetchHttpError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Failed to fetch website source.',
    });
  }
});

// --- Library & Books ---
apiRouter.get('/books', async (req: Request, res: Response) => {
  try {
    const staff = await isStaffViewer(repository, req);
    const books = await repository.getBooks(req.firebaseUser?.uid ?? null, staff);
    res.json({ books });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load library' });
  }
});

apiRouter.post('/books', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const user = req.firebaseUser!;
    const {
      title,
      author,
      sourceLanguage,
      sourceType,
      sourceUrl,
      category,
      region,
      authorizationNote,
      synopsis,
      rawText,
    } = req.body as {
      title?: string;
      author?: string;
      sourceLanguage?: LanguageCode;
      sourceType?: SourceOriginType;
      sourceUrl?: string;
      category?: BookCategory;
      region?: BookRegion;
      authorizationNote?: string;
      synopsis?: string;
      rawText?: string;
    };

    if (!title?.trim() || !rawText?.trim()) {
      res.status(400).json({ error: 'Book title and authorized text content are required.' });
      return;
    }

    let normalizedSourceUrl: string | undefined;
    if (sourceUrl?.trim()) {
      const check = validatePublicWebUrl(sourceUrl.trim());
      if (check.valid && check.normalizedUrl) {
        normalizedSourceUrl = check.normalizedUrl;
      }
    }

    const bookId = `book-${crypto.randomUUID().slice(0, 8)}`;
    const chapters = parseAuthorizedTextIntoChapters(bookId, rawText.trim(), 'Chapter 1');

    if (chapters.length === 0 || chapters.every((c) => c.paragraphs.length === 0)) {
      res.status(400).json({ error: 'Could not extract readable paragraphs from the provided text.' });
      return;
    }

    if (normalizedSourceUrl && chapters[0]) {
      chapters[0].sourceUrl = normalizedSourceUrl;
    }

    const now = new Date().toISOString();
    const taxonomy = await repository.getTaxonomy();
    const newBook: Book = backfillBookTaxonomy(
      {
        id: bookId,
        title: title.trim(),
        author: author?.trim() || 'User Provided',
        sourceLanguage: sourceLanguage || 'zh',
        originalLanguage: sourceLanguage || 'zh',
        availableTranslationLanguages: ['en'],
        sourceType: sourceType || 'user-paste',
        ...(normalizedSourceUrl ? { sourceUrl: normalizedSourceUrl } : {}),
        submittedByUid: user.uid,
        visibility: 'private',
        workRights: 'private-user',
        completionStatus: 'ongoing',
        category: category || 'Mystery & Archive',
        region: region || 'Global',
        popularityScore: 1,
        publishedDate: now.slice(0, 10),
        isNewRelease: true,
        authorizationNote:
          authorizationNote?.trim() || 'Private user-imported reading material.',
        synopsis: synopsis?.trim() || 'Private imported user reading source.',
        chapters,
        progress: {
          chapterId: chapters[0].id,
          chapterNumber: chapters[0].chapterNumber,
          paragraphIndex: 0,
          percentComplete: 0,
          lastReadAt: now,
        },
        createdAt: now,
        updatedAt: now,
      },
      taxonomy.culturalSubgenres
    );

    await repository.createBook(newBook);
    const translationStatus = await ensureChapterAndQueueBook({
      bookId,
      priorityChapterId: chapters[0].id,
    });
    const staff = await isStaffViewer(repository, req);
    const books = await repository.getBooks(user.uid, staff);
    const createdSummary = books.find((b) => b.id === bookId);
    res.status(201).json({ book: createdSummary, translationStatus });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to import source' });
  }
});

apiRouter.delete('/books/:bookId', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const user = req.firebaseUser!;
    const [{ platformRecord, blockCheck, adminActor }, book] = await Promise.all([
      resolveActiveAuthenticatedActor(user),
      repository.getBook(req.params.bookId),
    ]);

    if (blockCheck.blocked) {
      await repository.recordAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || user.uid,
        actorRole: platformRecord.role,
        action: 'book.delete_denied',
        section: 'library',
        targetType: 'book',
        targetId: req.params.bookId,
        outcome: 'denied',
        details: blockCheck.reason,
      });
      res.status(403).json({ error: blockCheck.reason || 'Account is not active.' });
      return;
    }

    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }

    const isLibraryManager =
      adminActor?.role === 'owner' || Boolean(adminActor?.permissions.includes('library.manage'));
    const isUploader = Boolean(book.submittedByUid && book.submittedByUid === user.uid);

    if (!isLibraryManager && !isUploader) {
      await repository.recordAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || user.uid,
        actorRole: platformRecord.role,
        action: 'book.delete_denied',
        section: 'library',
        targetType: 'book',
        targetId: book.id,
        targetLabel: book.title,
        outcome: 'denied',
        details: 'Only the verified uploader or a staff library manager can delete this book.',
      });
      res.status(403).json({
        error: 'Only the verified uploader or a staff library manager can delete this book.',
      });
      return;
    }

    const deleted = await repository.deleteBook(req.params.bookId);
    if (!deleted) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    await repository.recordAuditLog({
      actorUid: user.uid,
      actorEmail: user.email || user.uid,
      actorRole: platformRecord.role,
      action: 'book.deleted',
      section: 'library',
      targetType: 'book',
      targetId: book.id,
      targetLabel: book.title,
      outcome: 'success',
      details: isLibraryManager ? 'Deleted by library manager' : 'Deleted by verified uploader',
    });
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete book' });
  }
});

// --- Chapters & Reading Progress ---
apiRouter.get('/books/:bookId/chapters/:chapterId', async (req: Request, res: Response) => {
  try {
    const book = await repository.getBook(req.params.bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(book, req.firebaseUser?.uid ?? null, staff)) {
      res.status(403).json({ error: 'This private reading source belongs to another account.' });
      return;
    }

    const chapter = book.chapters.find((ch) => ch.id === req.params.chapterId);
    if (!chapter) {
      res.status(404).json({ error: 'Chapter not found.' });
      return;
    }

    const settings = await repository.getSettings();
    const targetLanguage =
      (req.query.targetLanguage as LanguageCode) || settings.preferredTranslationLanguage;
    const style = (req.query.style as TranslationStyle) || settings.translationStyle;
    const providerId = (req.query.providerId as string) || settings.activeProviderId;

    let resolvedProviderId = providerId;
    const providerCatalog = translationEngine.listProviders(settings);
    const chosenDescriptor = providerCatalog.find((p) => p.id === resolvedProviderId);
    if (!chosenDescriptor || !chosenDescriptor.available) {
      resolvedProviderId = 'mock-translator';
    }

    const actor = resolveGuestOrUserUid(req);
    const translationStatus = await ensureChapterAndQueueBook({
      bookId: book.id,
      priorityChapterId: chapter.id,
      targetLanguage,
      style,
      providerId: resolvedProviderId,
      actorUid: actor.uid,
    });

    const translations = await repository.getTranslationsForChapter(
      chapter.id,
      targetLanguage,
      style,
      resolvedProviderId
    );
    const bookmarks = await repository.getBookmarks(book.id);
    const recrawlQuota = await repository.getRecrawlQuota(
      resolvePersonRateLimitKey(req),
      req.firebaseUser
    );

    res.json({
      book: {
        id: book.id,
        title: book.title,
        author: book.author,
        sourceLanguage: book.sourceLanguage,
        sourceType: book.sourceType,
        sourceUrl: book.sourceUrl,
        authorizationNote: book.authorizationNote,
        progress: book.progress,
        chaptersMeta: book.chapters.map((c) => ({
          id: c.id,
          chapterNumber: c.chapterNumber,
          title: c.title,
          wordCount: c.wordCount,
        })),
      },
      chapter,
      translations,
      bookmarks,
      translationStatus,
      recrawlQuota,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load chapter' });
  }
});

apiRouter.get('/books/:bookId/chapters/:chapterId/recrawl-status', async (req: Request, res: Response) => {
  try {
    const book = await repository.getBook(req.params.bookId);
    const chapter = book?.chapters.find((c) => c.id === req.params.chapterId);
    if (!book || !chapter) {
      res.status(404).json({ error: 'Book or chapter not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(book, req.firebaseUser?.uid ?? null, staff)) {
      res.status(403).json({ error: 'This private reading source belongs to another account.' });
      return;
    }
    const quota = await repository.getRecrawlQuota(
      resolvePersonRateLimitKey(req),
      req.firebaseUser
    );
    res.json({
      quota,
      sourceUrl: chapter.sourceUrl || book.sourceUrl || null,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load recrawl status',
    });
  }
});

apiRouter.post('/books/:bookId/chapters/:chapterId/recrawl', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const user = req.firebaseUser!;
    const [{ platformRecord, blockCheck, adminActor }, book, globalSources] = await Promise.all([
      resolveActiveAuthenticatedActor(user),
      repository.getBook(req.params.bookId),
      repository.listGlobalSources(),
    ]);

    const chapter = book?.chapters.find((c) => c.id === req.params.chapterId);
    if (!book || !chapter) {
      res.status(404).json({ error: 'Book or chapter not found.' });
      return;
    }

    const body = (req.body ?? {}) as {
      sourceUrl?: string;
      targetLanguage?: LanguageCode;
      style?: TranslationStyle;
      providerId?: string;
    };

    const candidateUrl = body.sourceUrl?.trim() || chapter.sourceUrl || book.sourceUrl || '';
    if (!candidateUrl) {
      res.status(400).json({
        error: 'Enter the public chapter URL to recrawl this page.',
      });
      return;
    }

    const access = evaluateSourceIngestionAccess({
      action: 'recrawl',
      url: candidateUrl,
      actorUid: user.uid,
      actorBlocked: blockCheck.blocked,
      actorBlockedReason: blockCheck.reason,
      isStaffLibraryManager:
        adminActor?.role === 'owner' || Boolean(adminActor?.permissions.includes('library.manage')),
      globalSources,
      book,
    });

    if (!access.allowed || !access.normalizedUrl) {
      await repository.recordAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || user.uid,
        actorRole: platformRecord.role,
        action: 'source.recrawl_denied',
        section: 'sources',
        targetType: 'book',
        targetId: book.id,
        targetLabel: candidateUrl.slice(0, 120),
        outcome: 'denied',
        details: access.reason,
      });
      res.status(access.statusCode).json({ error: access.reason || 'Chapter recrawl denied.' });
      return;
    }

    const personKey = resolvePersonRateLimitKey(req);
    const attempt = await repository.consumeRecrawlAttempt(personKey, user);
    if (!attempt.allowed) {
      const waitText = formatRecrawlResetCountdown(attempt.quota.resetAt);
      res.status(429).json({
        error: `Recrawl limit reached (${attempt.quota.limit} attempts every ${attempt.quota.windowHours} hours). Next slot opens in ${waitText}.`,
        quota: attempt.quota,
      });
      return;
    }

    const extracted = await fetchAndExtractWebSource(access.normalizedUrl);
    const updated = await repository.updateChapterFromCrawl({
      bookId: book.id,
      chapterId: chapter.id,
      sourceUrl: extracted.sourceUrl,
      rawText: extracted.rawText,
      title: extracted.title || undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'Book or chapter not found after recrawl.' });
      return;
    }

    const settings = await repository.getSettings();
    const targetLanguage = body.targetLanguage || settings.preferredTranslationLanguage;
    const style = body.style || settings.translationStyle;
    let resolvedProviderId = body.providerId || settings.activeProviderId;
    const providerCatalog = translationEngine.listProviders(settings);
    const chosen = providerCatalog.find((p) => p.id === resolvedProviderId);
    if (!chosen || !chosen.available) {
      resolvedProviderId = 'mock-translator';
    }

    await ensureChapterAndQueueBook({
      bookId: book.id,
      priorityChapterId: updated.chapter.id,
      targetLanguage,
      style,
      providerId: resolvedProviderId,
      actorUid: user.uid,
    });

    const translations = await repository.getTranslationsForChapter(
      updated.chapter.id,
      targetLanguage,
      style,
      resolvedProviderId
    );

    res.json({
      book: updated.book,
      chapter: updated.chapter,
      translations,
      quota: attempt.quota,
      message: `Page recrawled (${updated.chapter.paragraphs.length} paragraphs) and refreshed.`,
    });
  } catch (error) {
    if (error instanceof WebFetchHttpError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    res.status(502).json({
      error: error instanceof Error ? error.message : 'Failed to recrawl source page.',
    });
  }
});

apiRouter.post('/books/:bookId/retranslate', async (req: Request, res: Response) => {
  try {
    const book = await repository.getBook(req.params.bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(book, req.firebaseUser?.uid ?? null, staff)) {
      res.status(403).json({ error: 'This private reading source belongs to another account.' });
      return;
    }

    const ownerKey = resolveWalletOwnerKey(req);
    const { wallet } = await repository.getWalletAndGoals(ownerKey, req.firebaseUser);
    if (!isPaidTierEligible(wallet.paidTier, wallet.unlimitedTokens)) {
      res.status(403).json({
        error: `Retranslating a page or entire book requires an active Paid Tier (${getPaidTierDisplayName(wallet.paidTier)} is currently active).`,
        requiresPaidTier: true,
        currentTier: wallet.paidTier,
      });
      return;
    }

    const body = (req.body ?? {}) as {
      scope?: 'chapter' | 'book';
      chapterId?: string;
      targetLanguage?: LanguageCode;
      style?: TranslationStyle;
      providerId?: string;
    };

    const actor = resolveGuestOrUserUid(req);
    const scope = body.scope === 'book' ? 'book' : 'chapter';
    const result = await retranslateChapterOrBook({
      bookId: req.params.bookId,
      scope,
      chapterId: body.chapterId,
      targetLanguage: body.targetLanguage,
      style: body.style,
      providerId: body.providerId,
      actorUid: actor.uid,
    });

    res.json({
      ...result,
      message:
        scope === 'book'
          ? `Retranslated all ${result.chaptersTranslated} chapter(s) with ${result.providerLabel}.`
          : `Retranslated current page with ${result.providerLabel}.`,
    });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Retranslation failed.',
    });
  }
});

apiRouter.get('/books/:bookId/translation-status', async (req: Request, res: Response) => {
  try {
    const book = await repository.getBook(req.params.bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(book, req.firebaseUser?.uid ?? null, staff)) {
      res.status(403).json({ error: 'This private reading source belongs to another account.' });
      return;
    }
    const status = getBookTranslationStatus(book.id) ?? {
      bookId: book.id,
      totalChapters: book.chapters.length,
      translatedChapters: book.chapters.length,
      status: 'complete',
    };
    res.json({ translationStatus: status });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Status check failed' });
  }
});

apiRouter.patch('/books/:bookId/progress', async (req: Request, res: Response) => {
  try {
    const existing = await repository.getBook(req.params.bookId);
    if (!existing) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(existing, req.firebaseUser?.uid ?? null, staff)) {
      res.status(403).json({ error: 'This private reading source belongs to another account.' });
      return;
    }
    const { chapterId, paragraphIndex } = req.body as {
      chapterId?: string;
      paragraphIndex?: number;
    };

    if (!chapterId) {
      res.status(400).json({ error: 'chapterId is required.' });
      return;
    }

    const updated = await repository.updateProgress(
      req.params.bookId,
      chapterId,
      typeof paragraphIndex === 'number' ? paragraphIndex : 0
    );

    if (!updated) {
      res.status(404).json({ error: 'Book or chapter not found.' });
      return;
    }

    res.json({ book: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save progress' });
  }
});

// --- Reading Milestones & Streaks ---
apiRouter.get('/milestones', async (_req: Request, res: Response) => {
  try {
    const milestones = await repository.getMilestones();
    res.json({ milestones });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load reading milestones',
    });
  }
});

apiRouter.post('/milestones/complete-chapter', async (req: Request, res: Response) => {
  try {
    const { bookId, chapterId } = (req.body ?? {}) as {
      bookId?: string;
      chapterId?: string;
    };

    if (!bookId || !chapterId) {
      res.status(400).json({ error: 'bookId and chapterId are required.' });
      return;
    }

    const result = await repository.completeChapter(bookId, chapterId);
    if (!result) {
      res.status(404).json({ error: 'Book or chapter not found.' });
      return;
    }

    res.json(result);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to mark chapter complete',
    });
  }
});

// --- Bookmarks ---
apiRouter.get('/bookmarks', async (req: Request, res: Response) => {
  try {
    const bookId = typeof req.query.bookId === 'string' ? req.query.bookId : undefined;
    const bookmarks = await repository.getBookmarks(bookId);
    res.json({ bookmarks });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load bookmarks' });
  }
});

apiRouter.post('/bookmarks', async (req: Request, res: Response) => {
  try {
    const {
      bookId,
      chapterId,
      paragraphIndex,
      paragraphOffsetRatio,
      scrollY,
      scrollRatio,
      title,
      note,
    } = req.body as {
      bookId?: string;
      chapterId?: string;
      paragraphIndex?: number;
      paragraphOffsetRatio?: number;
      scrollY?: number;
      scrollRatio?: number;
      title?: string;
      note?: string;
    };

    if (!bookId || !chapterId || typeof paragraphIndex !== 'number') {
      res.status(400).json({ error: 'bookId, chapterId, and paragraphIndex are required.' });
      return;
    }

    const book = await repository.getBook(bookId);
    const chapter = book?.chapters.find((c) => c.id === chapterId);
    const clampedIdx = chapter
      ? Math.max(0, Math.min(paragraphIndex, Math.max(0, chapter.paragraphs.length - 1)))
      : 0;
    const paragraph = chapter?.paragraphs.find((p) => p.index === clampedIdx) ?? chapter?.paragraphs[clampedIdx];

    if (!book || !chapter || !paragraph) {
      res.status(404).json({ error: 'Target paragraph not found.' });
      return;
    }

    const now = new Date().toISOString();
    const bookmark: Bookmark = {
      id: `bm-${crypto.randomUUID().slice(0, 8)}`,
      bookId,
      bookTitle: book.title,
      chapterId,
      chapterNumber: chapter.chapterNumber,
      chapterTitle: chapter.title,
      paragraphId: paragraph.id,
      paragraphIndex: paragraph.index,
      paragraphOffsetRatio:
        typeof paragraphOffsetRatio === 'number'
          ? Math.min(1, Math.max(0, paragraphOffsetRatio))
          : 0,
      scrollY: typeof scrollY === 'number' ? Math.max(0, scrollY) : 0,
      scrollRatio:
        typeof scrollRatio === 'number' ? Math.min(1, Math.max(0, scrollRatio)) : 0,
      title: title?.trim() || '',
      excerpt: paragraph.text.slice(0, 120),
      note: note?.trim() || '',
      createdAt: now,
    };

    await repository.addBookmark(bookmark);
    res.status(201).json({ bookmark });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to add bookmark' });
  }
});

apiRouter.patch('/bookmarks/:bookmarkId', async (req: Request, res: Response) => {
  try {
    const { title, note } = (req.body ?? {}) as { title?: string; note?: string };
    const updated = await repository.updateBookmark(req.params.bookmarkId, { title, note });
    if (!updated) {
      res.status(404).json({ error: 'Bookmark not found.' });
      return;
    }
    res.json({ bookmark: updated });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update bookmark' });
  }
});

apiRouter.delete('/bookmarks/:bookmarkId', async (req: Request, res: Response) => {
  try {
    const deleted = await repository.deleteBookmark(req.params.bookmarkId);
    if (!deleted) {
      res.status(404).json({ error: 'Bookmark not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete bookmark' });
  }
});

// --- Personal & Community Glossary ---
apiRouter.get('/glossary', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const bookIdParam = req.query.bookId;
    const entries = await repository.getGlossary(
      typeof bookIdParam === 'string' && bookIdParam.length > 0 ? bookIdParam : undefined,
      actor.uid
    );
    res.json({ entries });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load glossary' });
  }
});

apiRouter.get('/glossary/lookup', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const sourceTerm = typeof req.query.sourceTerm === 'string' ? req.query.sourceTerm : undefined;
    const word = typeof req.query.word === 'string' ? req.query.word : undefined;
    const bookId = typeof req.query.bookId === 'string' ? req.query.bookId : undefined;

    const [communityAlternatives, personalEntries] = await Promise.all([
      repository.getCommunityAlternatives({ sourceTerm, word }),
      repository.getGlossary(bookId, actor.uid),
    ]);

    const matchingPersonal = personalEntries.filter((entry) => {
      const s = sourceTerm?.trim().toLowerCase();
      const w = word?.trim().toLowerCase();
      const aliasesLower = (entry.aliases ?? []).map((a) => a.toLowerCase());
      return (
        (s && (entry.sourceTerm.toLowerCase() === s || aliasesLower.includes(s))) ||
        (w &&
          (entry.preferredTranslation.toLowerCase() === w ||
            entry.sourceTerm.toLowerCase() === w ||
            aliasesLower.includes(w)))
      );
    });

    res.json({ communityAlternatives, personalEntries: matchingPersonal });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Lookup failed' });
  }
});

apiRouter.post('/glossary/select-alternative', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const { alternativeId, bookId } = req.body as {
      alternativeId?: string;
      bookId?: string | null;
    };

    if (!alternativeId) {
      res.status(400).json({ error: 'alternativeId is required.' });
      return;
    }

    const result = await repository.selectCommunityAlternative({
      alternativeId,
      bookId: bookId || null,
      actorUid: actor.uid,
    });
    if (!result) {
      res.status(404).json({ error: 'Community alternative not found.' });
      return;
    }
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Selection failed' });
  }
});

apiRouter.post('/glossary/publish', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const {
      sourceTerm,
      translation,
      bookId,
      category,
      notes,
      sourceLanguage,
      targetLanguage,
      makePublic,
    } = req.body as {
      sourceTerm?: string;
      translation?: string;
      bookId?: string | null;
      category?: GlossaryCategory;
      notes?: string;
      sourceLanguage?: LanguageCode;
      targetLanguage?: LanguageCode;
      makePublic?: boolean;
    };

    if (!sourceTerm?.trim() || !translation?.trim()) {
      res.status(400).json({ error: 'Source term and alternative translation are required.' });
      return;
    }

    const result = await repository.publishAlternativeMeaning({
      sourceTerm: sourceTerm.trim(),
      translation: translation.trim(),
      bookId: bookId || null,
      category: category || 'terminology',
      notes: notes?.trim() || '',
      sourceLanguage: sourceLanguage || 'zh',
      targetLanguage: targetLanguage || 'en',
      makePublic: Boolean(makePublic),
      ownerUid: actor.uid,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to publish meaning' });
  }
});

apiRouter.post('/glossary/import', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const body = req.body;
    const { rawJson, entries: rawEntries } = (
      Array.isArray(body) ? { entries: body } : (body ?? {})
    ) as {
      rawJson?: string;
      entries?: unknown[];
    };

    const payloadText =
      typeof rawJson === 'string'
        ? rawJson
        : Array.isArray(rawEntries)
          ? JSON.stringify(rawEntries)
          : '';

    const parsed = parseImportedGlossaryJson(payloadText);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const result = await repository.importGlossaryEntries({
      actorUid: actor.uid,
      items: parsed.items,
    });

    res.status(201).json({
      importedCount: result.importedCount,
      updatedCount: result.updatedCount,
      skippedCount: parsed.skippedCount,
      entries: result.entries,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to import glossary entries' });
  }
});

apiRouter.get('/glossary/:id', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const entry = await repository.getGlossaryEntryById(req.params.id, actor.uid);
    if (!entry) {
      res.status(404).json({ error: 'Glossary entry not found.' });
      return;
    }
    res.json({ entry });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to fetch glossary entry' });
  }
});

apiRouter.post('/glossary', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const body = (req.body ?? {}) as {
      bookId?: string | null;
      sourceTerm?: string;
      preferredTranslation?: string;
      category?: GlossaryCategory;
      sourceLanguage?: LanguageCode;
      targetLanguage?: LanguageCode;
      aliases?: string[] | string;
      notes?: string;
      caseSensitive?: boolean;
      isPublic?: boolean;
    };

    const validated = validateGlossaryEntryInput({
      bookId: body.bookId ?? null,
      sourceTerm: body.sourceTerm ?? '',
      preferredTranslation: body.preferredTranslation ?? '',
      category: body.category,
      sourceLanguage: body.sourceLanguage,
      targetLanguage: body.targetLanguage,
      aliases: body.aliases,
      notes: body.notes,
      caseSensitive: body.caseSensitive,
      isPublic: body.isPublic,
    });

    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const data = validated.data;
    const settings = await repository.getSettings();
    const book = data.bookId ? await repository.getBook(data.bookId) : undefined;
    const resolvedSourceLang = data.sourceLanguage ?? book?.sourceLanguage ?? settings.preferredReadingLanguage;
    const resolvedTargetLang = data.targetLanguage ?? settings.preferredTranslationLanguage;

    const result = await repository.publishAlternativeMeaning({
      bookId: data.bookId,
      sourceTerm: data.sourceTerm,
      translation: data.preferredTranslation,
      category: data.category,
      notes: data.notes,
      sourceLanguage: resolvedSourceLang,
      targetLanguage: resolvedTargetLang,
      makePublic: data.isPublic,
      ownerUid: actor.uid,
      caseSensitive: data.caseSensitive,
      aliases: data.aliases,
    });

    res.status(201).json({ entry: result.entry, communityAlternative: result.communityAlternative });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to create glossary entry' });
  }
});

apiRouter.patch('/glossary/:id', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const {
      sourceTerm,
      preferredTranslation,
      category,
      notes,
      bookId,
      sourceLanguage,
      targetLanguage,
      aliases,
      caseSensitive,
      isPublic,
    } = req.body as Partial<GlossaryEntry>;

    if (sourceTerm !== undefined && !sourceTerm.trim()) {
      res.status(400).json({ error: 'Source term cannot be empty.' });
      return;
    }
    if (preferredTranslation !== undefined && !preferredTranslation.trim()) {
      res.status(400).json({ error: 'Preferred translation cannot be empty.' });
      return;
    }

    const updated = await repository.updateGlossaryEntry(
      req.params.id,
      {
        ...(sourceTerm !== undefined ? { sourceTerm: sourceTerm.trim() } : {}),
        ...(preferredTranslation !== undefined
          ? { preferredTranslation: preferredTranslation.trim() }
          : {}),
        ...(category !== undefined ? { category } : {}),
        ...(notes !== undefined ? { notes: notes.trim() } : {}),
        ...(bookId !== undefined ? { bookId: bookId || null } : {}),
        ...(sourceLanguage !== undefined ? { sourceLanguage } : {}),
        ...(targetLanguage !== undefined ? { targetLanguage } : {}),
        ...(aliases !== undefined ? { aliases: normalizeGlossaryAliases(aliases) } : {}),
        ...(caseSensitive !== undefined ? { caseSensitive: Boolean(caseSensitive) } : {}),
        ...(isPublic !== undefined ? { isPublic: Boolean(isPublic) } : {}),
      },
      actor.uid
    );

    if (!updated) {
      res.status(404).json({ error: 'Glossary entry not found.' });
      return;
    }

    if (isPublic) {
      await repository.publishAlternativeMeaning({
        sourceTerm: updated.sourceTerm,
        translation: updated.preferredTranslation,
        bookId: updated.bookId,
        category: updated.category,
        notes: updated.notes,
        sourceLanguage: updated.sourceLanguage ?? 'zh',
        targetLanguage: updated.targetLanguage ?? 'en',
        makePublic: true,
        ownerUid: actor.uid,
        caseSensitive: updated.caseSensitive,
        aliases: updated.aliases,
      });
    }

    await repository.invalidateBookTranslations(updated.bookId);
    res.json({ entry: updated });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update glossary entry';
    res.status(msg.includes('another account') ? 403 : 500).json({ error: msg });
  }
});

apiRouter.delete('/glossary/:id', async (req: Request, res: Response) => {
  try {
    const actor = resolveGuestOrUserUid(req);
    const deleted = await repository.deleteGlossaryEntry(req.params.id, actor.uid);
    if (!deleted) {
      res.status(404).json({ error: 'Glossary entry not found.' });
      return;
    }
    await repository.invalidateBookTranslations();
    res.json({ deleted: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to delete glossary entry';
    res.status(msg.includes('another account') ? 403 : 500).json({ error: msg });
  }
});

// --- Settings ---
apiRouter.get('/settings', async (_req: Request, res: Response) => {
  try {
    const settings = await repository.getSettings();
    res.json({ settings });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load settings' });
  }
});

apiRouter.put('/settings', async (req: Request, res: Response) => {
  try {
    const settings = await repository.updateSettings(req.body);
    res.json({ settings });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update settings' });
  }
});

// --- Translation Engine (Decoupled from Reader UI) ---
apiRouter.get('/translation/providers', async (_req: Request, res: Response) => {
  try {
    const settings = await repository.getSettings();
    const providers = translationEngine.listProviders(settings);
    const configuredCloudCount = providers.filter(
      (p) =>
        !p.isMock &&
        (p.status === 'connection-verified' ||
          p.status === 'live-active' ||
          p.status === 'secret-unverified')
    ).length;
    const unavailableCount = providers.filter((p) => !p.available).length;
    res.json({
      providers,
      summary: {
        availableCount: providers.filter((p) => p.available).length,
        unavailableCount,
        configuredCloudCount,
        mockAvailable: providers.some((p) => p.isMock && p.available),
      },
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to inspect providers',
    });
  }
});

apiRouter.post('/translation/test-connection', async (req: Request, res: Response) => {
  try {
    const settings = await repository.getSettings();
    const { providerId } = (req.body ?? {}) as { providerId?: string };
    const result = await translationEngine.testConnection(
      providerId || settings.activeProviderId,
      settings
    );
    res.json(result);
  } catch (error) {
    res.status(500).json({
      ok: false,
      message: error instanceof Error ? error.message : 'Connection test failed.',
    });
  }
});

apiRouter.post('/translate', async (req: Request, res: Response) => {
  try {
    const { bookId, chapterId, paragraphIds, targetLanguage, style, providerId } = req.body as {
      bookId?: string;
      chapterId?: string;
      paragraphIds?: string[];
      targetLanguage?: LanguageCode;
      style?: TranslationStyle;
      providerId?: string;
    };

    if (!bookId || !chapterId) {
      res.status(400).json({ error: 'bookId and chapterId are required.' });
      return;
    }

    const book = await repository.getBook(bookId);
    const chapter = book?.chapters.find((c) => c.id === chapterId);
    if (!book || !chapter) {
      res.status(404).json({ error: 'Book or chapter not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(book, req.firebaseUser?.uid ?? null, staff)) {
      res.status(403).json({ error: 'This private reading source belongs to another account.' });
      return;
    }

    const settings = await repository.getSettings();
    const resolvedTargetLang = targetLanguage || settings.preferredTranslationLanguage;
    const resolvedStyle = style || settings.translationStyle;
    const resolvedProviderId = providerId || settings.activeProviderId;

    const targetParagraphs =
      paragraphIds && paragraphIds.length > 0
        ? chapter.paragraphs.filter((p) => paragraphIds.includes(p.id))
        : chapter.paragraphs;

    if (targetParagraphs.length === 0) {
      res.status(400).json({ error: 'No matching paragraphs found to translate.' });
      return;
    }

    const glossaryEntries = await repository.getGlossary(book.id);

    const engineResponse = await translationEngine.translate(
      {
        bookId: book.id,
        chapterId: chapter.id,
        sourceLanguage: book.sourceLanguage,
        targetLanguage: resolvedTargetLang,
        style: resolvedStyle,
        paragraphs: targetParagraphs,
        glossaryEntries,
      },
      resolvedProviderId,
      settings
    );

    const now = new Date().toISOString();
    const savedItems: TranslatedParagraph[] = engineResponse.items.map((item) => ({
      paragraphId: item.paragraphId,
      paragraphIndex: item.paragraphIndex,
      originalText: item.originalText,
      translatedText: item.translatedText,
      targetLanguage: engineResponse.targetLanguage,
      style: engineResponse.style,
      providerId: engineResponse.providerId,
      providerLabel: engineResponse.providerLabel,
      isMock: engineResponse.isMock,
      appliedGlossaryTerms: item.appliedGlossaryTerms,
      translatedAt: now,
    }));

    await repository.saveTranslations(
      chapter.id,
      engineResponse.targetLanguage,
      engineResponse.style,
      engineResponse.providerId,
      savedItems
    );

    res.json({
      providerId: engineResponse.providerId,
      providerLabel: engineResponse.providerLabel,
      isMock: engineResponse.isMock,
      targetLanguage: engineResponse.targetLanguage,
      style: engineResponse.style,
      translations: savedItems,
    });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Translation failed' });
  }
});

// --- Novel Request Queue & Priority Voting ---
function isValidCoverArtInput(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('preset:')) return trimmed.length <= 80;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= 950_000;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.length <= 1000;
  }
  return false;
}

apiRouter.get('/requests', async (_req: Request, res: Response) => {
  try {
    const requests = await repository.getNovelRequests();
    res.json({ requests });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load novel requests',
    });
  }
});

apiRouter.post('/requests', async (req: Request, res: Response) => {
  try {
    const {
      title,
      author,
      summary,
      coverArtUrl,
      sourceLanguage,
      category,
      region,
      workFormat,
      sourceUrl,
      sampleRawText,
      sampleChapterTitle,
    } = (req.body ?? {}) as {
      title?: string;
      author?: string;
      summary?: string;
      coverArtUrl?: string;
      sourceLanguage?: LanguageCode;
      category?: BookCategory;
      region?: BookRegion;
      workFormat?: WorkFormat;
      sourceUrl?: string;
      sampleRawText?: string;
      sampleChapterTitle?: string;
    };

    if (!title?.trim() || !author?.trim() || !summary?.trim()) {
      res.status(400).json({ error: 'Novel title, author, and summary are required.' });
      return;
    }

    let normalizedSourceUrl: string | undefined;
    if (sourceUrl?.trim()) {
      const urlCheck = validatePublicWebUrl(sourceUrl.trim());
      if (!urlCheck.valid) {
        res.status(400).json({ error: urlCheck.error || 'Invalid source URL.' });
        return;
      }
      normalizedSourceUrl = urlCheck.normalizedUrl;
    }

    const cover = coverArtUrl?.trim() || 'preset:botanical-codex';
    if (!isValidCoverArtInput(cover)) {
      res.status(400).json({
        error:
          'Cover art must be a valid preset, http/https image URL, or uploaded image under 900KB.',
      });
      return;
    }

    const validFormat: WorkFormat =
      workFormat && WORK_FORMATS.includes(workFormat) ? workFormat : 'webnovel';

    const actor = await resolvePublicClientActor(repository, req);
    const requestRecord = await repository.submitNovelRequest({
      title: title.trim(),
      author: author.trim(),
      summary: summary.trim(),
      coverArtUrl: cover,
      sourceLanguage: sourceLanguage || 'zh',
      category: category || 'Mystery & Archive',
      region: region || 'Global',
      workFormat: validFormat,
      submittedByUid: resolveWalletOwnerKey(req),
      submittedByName: actor.displayName,
      sourceUrl: normalizedSourceUrl,
      sampleRawText: sampleRawText?.trim() || undefined,
      sampleChapterTitle: sampleChapterTitle?.trim() || undefined,
    });

    const requests = await repository.getNovelRequests();
    res.status(201).json({ request: requestRecord, requests });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to submit novel request',
    });
  }
});

apiRouter.post('/requests/:requestId/vote', async (req: Request, res: Response) => {
  try {
    const { coinType, amount } = (req.body ?? {}) as {
      coinType?: VoteCoinType;
      amount?: number;
    };

    if (coinType !== 'gold' && coinType !== 'silver') {
      res.status(400).json({ error: 'coinType must be "gold" or "silver".' });
      return;
    }

    const uid = resolveWalletOwnerKey(req);
    const result = await repository.voteNovelRequest(
      uid,
      req.params.requestId,
      coinType,
      typeof amount === 'number' ? amount : 1,
      req.firebaseUser
    );
    const requests = await repository.getNovelRequests();
    res.json({ ...result, requests });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to cast vote',
    });
  }
});

// --- Coin Wallet, Daily Goals & Paid Tier Options ---
apiRouter.get('/wallet', async (req: Request, res: Response) => {
  try {
    const uid = resolveWalletOwnerKey(req);
    const data = await repository.getWalletAndGoals(uid, req.firebaseUser);
    res.json({ ...data, tiers: PAID_COIN_TIERS });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load coin wallet',
    });
  }
});

apiRouter.post('/wallet/claim-goal', async (req: Request, res: Response) => {
  try {
    const { goalId } = (req.body ?? {}) as { goalId?: DailyGoalId };
    if (!goalId) {
      res.status(400).json({ error: 'goalId is required.' });
      return;
    }
    const uid = resolveWalletOwnerKey(req);
    const result = await repository.claimDailyGoal(uid, goalId, req.firebaseUser);
    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to claim daily goal reward',
    });
  }
});

apiRouter.post('/wallet/convert-silver', async (req: Request, res: Response) => {
  try {
    const { goldCount } = (req.body ?? {}) as { goldCount?: number };
    const uid = resolveWalletOwnerKey(req);
    const result = await repository.convertWalletSilverToGold(
      uid,
      typeof goldCount === 'number' ? goldCount : 1,
      req.firebaseUser
    );
    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to convert Silver Coins',
    });
  }
});

apiRouter.get('/wallet/tiers', (_req: Request, res: Response) => {
  res.json({ tiers: PAID_COIN_TIERS });
});

apiRouter.get('/wallet/ledger', async (req: Request, res: Response) => {
  try {
    const uid = resolveWalletOwnerKey(req);
    const limitParam = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const entries = await repository.getWalletLedger(uid, Number.isFinite(limitParam) ? limitParam : 50);
    res.json({ entries });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load coin wallet ledger',
    });
  }
});

// --- Public Identity & Privacy Controls (Username, Pseudonym, Epitaph, Hide Real Name) ---
apiRouter.get('/account/identity', async (req: Request, res: Response) => {
  try {
    const { uid } = resolveGuestOrUserUid(req);
    const identity = await repository.getPublicIdentity(uid, {
      verifiedUser: req.firebaseUser ?? null,
    });
    res.json({
      identity,
      publicDisplayName: resolvePublicDisplayName(identity, uid),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load public identity profile',
    });
  }
});

apiRouter.put('/account/identity', async (req: Request, res: Response) => {
  try {
    const { uid } = resolveGuestOrUserUid(req);
    const body = (req.body ?? {}) as {
      username?: string;
      pseudonym?: string;
      epitaph?: string;
      identityMode?: PublicIdentityMode;
      hideRealName?: boolean;
    };
    const identity = await repository.updatePublicIdentity({
      uid,
      username: body.username,
      pseudonym: body.pseudonym,
      epitaph: body.epitaph,
      identityMode: body.identityMode,
      hideRealName: body.hideRealName,
      verifiedUser: req.firebaseUser ?? null,
    });
    res.json({
      identity,
      publicDisplayName: resolvePublicDisplayName(identity, uid),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to update public identity profile';
    const status = /already claimed/i.test(message) ? 409 : 400;
    res.status(status).json({ error: message });
  }
});

// --- Privacy Retention Disclosure & Self-Service Account Erasure ---
apiRouter.get('/account/retention-policy', (_req: Request, res: Response) => {
  res.json({ policy: DATA_RETENTION_POLICY });
});

apiRouter.post('/account/delete', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const { confirmed } = (req.body ?? {}) as { confirmed?: boolean };
    if (!confirmed) {
      res.status(400).json({
        error: 'Explicit confirmation is required before deleting your account.',
      });
      return;
    }
    const result = await repository.deleteOwnAccount(req.firebaseUser!);
    res.json(result);
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to complete account deletion.',
    });
  }
});

// --- Moderator Applications (Verified Readers) ---
apiRouter.post('/moderators/apply', ...createPublicStaffApplicationHandler(repository));

// --- Administrator & Moderation Console ---
const resolveActorForApi = async (user: VerifiedFirebaseUser): Promise<ResolvedAdminActor | null> =>
  repository.resolveAdminActor(user);

const requireApprovalsReview = requireAdminPermission(resolveActorForApi, 'approvals.review');
const requireApprovalsTranslate = requireAdminPermission(resolveActorForApi, 'approvals.translate');
const requireApprovalsPublish = requireAdminPermission(resolveActorForApi, 'approvals.publish');
const requireRolesManage = requireAdminPermission(resolveActorForApi, 'roles.manage');

apiRouter.use('/admin', createAdminRouter(repository));

apiRouter.get('/admin/admins', requireRolesManage, async (_req: Request, res: Response) => {
  try {
    const admins = await repository.getApprovedAdmins();
    res.json({ admins });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load approved admins',
    });
  }
});

apiRouter.post('/admin/admins', requireRolesManage, async (req: Request, res: Response) => {
  try {
    const { email, displayName } = (req.body ?? {}) as {
      email?: string;
      displayName?: string;
    };
    if (!email?.trim()) {
      res.status(400).json({ error: 'Collaborator email is required.' });
      return;
    }
    const admins = await repository.addApprovedAdmin({
      email,
      displayName,
      addedByEmail: req.firebaseUser?.email || 'owner',
    });
    await repository.recordAuditLog({
      actorUid: req.adminActor?.uid || req.firebaseUser?.uid || 'owner',
      actorEmail: req.adminActor?.email || req.firebaseUser?.email || 'owner',
      actorRole: req.adminActor?.role || 'owner',
      action: 'admin.collaborator_added',
      section: 'roles',
      targetType: 'user',
      targetId: email.trim().toLowerCase(),
      targetLabel: email.trim().toLowerCase(),
      outcome: 'success',
    });
    res.status(201).json({ admins });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to add approved admin',
    });
  }
});

apiRouter.delete(
  '/admin/admins/:email',
  requireRolesManage,
  async (req: Request, res: Response) => {
    try {
      const admins = await repository.removeApprovedAdmin(req.params.email);
      await repository.recordAuditLog({
        actorUid: req.adminActor?.uid || req.firebaseUser?.uid || 'owner',
        actorEmail: req.adminActor?.email || req.firebaseUser?.email || 'owner',
        actorRole: req.adminActor?.role || 'owner',
        action: 'admin.collaborator_removed',
        section: 'roles',
        targetType: 'user',
        targetId: req.params.email.trim().toLowerCase(),
        targetLabel: req.params.email.trim().toLowerCase(),
        outcome: 'success',
      });
      res.json({ admins });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to remove admin',
      });
    }
  }
);

apiRouter.patch(
  '/admin/requests/:requestId',
  requireApprovalsReview,
  async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<{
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
      }>;

      if (body.coverArtUrl && !isValidCoverArtInput(body.coverArtUrl)) {
        res.status(400).json({ error: 'Invalid coverArtUrl.' });
        return;
      }

      const updated = await repository.updateNovelRequestAdmin(req.params.requestId, body);
      if (!updated) {
        res.status(404).json({ error: 'Novel request not found.' });
        return;
      }
      await repository.recordAuditLog({
        actorUid: req.adminActor?.uid || req.firebaseUser?.uid || 'staff',
        actorEmail: req.adminActor?.email || req.firebaseUser?.email || 'staff',
        actorRole: req.adminActor?.role || 'moderator',
        action: 'request.admin_updated',
        section: 'approvals',
        targetType: 'request',
        targetId: updated.id,
        targetLabel: updated.title,
        outcome: 'success',
        details: `status=${updated.status}`,
      });
      const requests = await repository.getNovelRequests();
      res.json({ request: updated, requests });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to update novel request',
      });
    }
  }
);

apiRouter.post(
  '/admin/requests/:requestId/translate',
  requireApprovalsTranslate,
  async (req: Request, res: Response) => {
    try {
      const existing = await repository.getNovelRequest(req.params.requestId);
      if (!existing) {
        res.status(404).json({ error: 'Novel request not found.' });
        return;
      }

      const {
        targetLanguage,
        style,
        providerId,
        rawText,
        chapterTitle,
      } = (req.body ?? {}) as {
        targetLanguage?: LanguageCode;
        style?: TranslationStyle;
        providerId?: string;
        rawText?: string;
        chapterTitle?: string;
      };

      let sourceChapters = existing.sourceChapters;
      if (rawText?.trim()) {
        const parsed = parseAuthorizedTextIntoChapters(
          existing.id,
          rawText.trim(),
          chapterTitle?.trim() || 'Chapter 1'
        );
        sourceChapters = parsed.map((c) => ({
          id: c.id,
          chapterNumber: c.chapterNumber,
          title: c.title,
          rawText: c.paragraphs.map((p) => p.text).join('\n\n'),
        }));
      }

      if (!sourceChapters || sourceChapters.length === 0) {
        res.status(400).json({
          error: 'Add source chapter text before running AI translation.',
        });
        return;
      }

      const settings = await repository.getSettings();
      const resolvedTargetLang = targetLanguage || existing.translationTargetLanguage || 'en';
      const resolvedStyle = style || existing.translationStyle || 'natural';
      const catalog = translationEngine.listProviders(settings);
      const geminiProvider = catalog.find((p) => p.id === 'gemini-4-hydrogen');
      const requestedProvider =
        providerId ||
        (geminiProvider?.available ? 'gemini-4-hydrogen' : settings.activeProviderId) ||
        'mock-translator';

      const glossaryEntries = await repository.getGlossary(null);
      const translatedChapters: NovelRequestTranslatedChapter[] = [];
      const now = new Date().toISOString();

      for (const srcCh of sourceChapters) {
        const chId = srcCh.id || `${existing.id}-src-${srcCh.chapterNumber}`;
        const paragraphs = splitParagraphs(srcCh.rawText, chId);
        if (paragraphs.length === 0) continue;

        const response = await translationEngine.translate(
          {
            bookId: existing.id,
            chapterId: chId,
            sourceLanguage: existing.sourceLanguage,
            targetLanguage: resolvedTargetLang,
            style: resolvedStyle,
            paragraphs,
            glossaryEntries,
          },
          requestedProvider,
          { ...settings, fallbackToMockWhenUnconfigured: true }
        );

        translatedChapters.push({
          chapterNumber: srcCh.chapterNumber,
          title: srcCh.title,
          providerId: response.providerId,
          providerLabel: response.providerLabel,
          isMock: response.isMock,
          translatedAt: now,
          paragraphs: response.items.map((item, idx) => ({
            paragraphIndex: item.paragraphIndex,
            originalText: item.originalText,
            translatedText: item.translatedText,
            isDialogue: paragraphs[idx]?.isDialogue ?? false,
          })),
        });
      }

      if (translatedChapters.length === 0) {
        res.status(400).json({ error: 'No readable paragraphs were found to translate.' });
        return;
      }

      const updated = await repository.updateNovelRequestAdmin(existing.id, {
        sourceChapters,
        translatedChapters,
        translationTargetLanguage: resolvedTargetLang,
        translationStyle: resolvedStyle,
        status: 'translated-review',
      });

      await repository.recordAuditLog({
        actorUid: req.adminActor?.uid || req.firebaseUser?.uid || 'staff',
        actorEmail: req.adminActor?.email || req.firebaseUser?.email || 'staff',
        actorRole: req.adminActor?.role || 'translator',
        action: 'request.translated',
        section: 'approvals',
        targetType: 'request',
        targetId: existing.id,
        targetLabel: existing.title,
        outcome: 'success',
        details: `${translatedChapters.length} chapter(s) translated to ${resolvedTargetLang}`,
      });

      const requests = await repository.getNovelRequests();
      res.json({ request: updated, requests });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'AI translation of request failed',
      });
    }
  }
);

apiRouter.post(
  '/admin/requests/:requestId/publish',
  requireApprovalsPublish,
  async (req: Request, res: Response) => {
    try {
      const settings = await repository.getSettings();
      const result = await repository.publishNovelRequest(req.params.requestId, {
        activeProviderId: settings.activeProviderId,
      });
      if (!result) {
        res.status(404).json({ error: 'Novel request not found.' });
        return;
      }
      await repository.recordAuditLog({
        actorUid: req.adminActor?.uid || req.firebaseUser?.uid || 'staff',
        actorEmail: req.adminActor?.email || req.firebaseUser?.email || 'staff',
        actorRole: req.adminActor?.role || 'publisher',
        action: 'request.published_to_library',
        section: 'approvals',
        targetType: 'book',
        targetId: result.book.id,
        targetLabel: result.book.title,
        outcome: 'success',
        details: `Published from request ${result.request.id}`,
      });
      const requests = await repository.getNovelRequests();
      res.json({ ...result, requests });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Failed to publish novel to library',
      });
    }
  }
);

apiRouter.use(createPublicSourcesAndComplianceRouter(repository));

apiRouter.get('/project-export.zip', async (_req: Request, res: Response) => {
  try {
    const { buffer } = await buildProjectZipBuffer(process.cwd());
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="gl-itr-project-export.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', String(buffer.byteLength));
    res.send(buffer);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to build project zip archive',
    });
  }
});

// --- Prompt 4: Community Tags, Red/Blue Sentiment, My Taste & Adult Gate ---
apiRouter.get('/tags', async (_req: Request, res: Response) => {
  try {
    const [allTags, assignments] = await Promise.all([
      repository.listCommunityTags(false),
      repository.listWorkTagAssignments(),
    ]);
    res.json({ tags: allTags, assignments });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load community tags' });
  }
});

apiRouter.post('/tags/suggest', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      label?: string;
      family?: TagFamily;
      description?: string;
      aliases?: string[];
      isContentWarning?: boolean;
      requestedAdultExplicit?: boolean;
      bookId?: string;
    };
    if (body.bookId) {
      const result = await repository.suggestAndApplyTagToBook({
        bookId: body.bookId,
        uid: actor.uid,
        displayName: actor.displayName,
        label: body.label || '',
        family: body.family || 'theme',
        description: body.description || '',
        aliases: Array.isArray(body.aliases) ? body.aliases : [],
        isContentWarning: Boolean(body.isContentWarning),
        requestedAdultExplicit: Boolean(body.requestedAdultExplicit),
      });
      res.status(201).json(result);
      return;
    }
    const tag = await repository.suggestCommunityTag({
      uid: actor.uid,
      displayName: actor.displayName,
      label: body.label || '',
      family: body.family || 'theme',
      description: body.description || '',
      aliases: Array.isArray(body.aliases) ? body.aliases : [],
      isContentWarning: Boolean(body.isContentWarning),
      requestedAdultExplicit: Boolean(body.requestedAdultExplicit),
    });
    res.status(201).json({ tag });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to suggest tag' });
  }
});

apiRouter.post('/works/:bookId/tags', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { tagId } = (req.body ?? {}) as { tagId?: string };
    if (!tagId) {
      res.status(400).json({ error: 'tagId is required.' });
      return;
    }
    const assignments = await repository.applyTagToWork({
      bookId: req.params.bookId,
      tagId,
      uid: actor.uid,
    });
    res.status(201).json({ assignments });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to apply tag to work';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/works/:bookId/tags/:tagId/vote', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { vote } = (req.body ?? {}) as { vote?: TagSentimentVote | null };
    if (vote !== 'blue' && vote !== 'red' && vote !== null) {
      res.status(400).json({ error: 'vote must be "blue", "red", or null.' });
      return;
    }
    const assignment = await repository.voteOnWorkTag({
      bookId: req.params.bookId,
      tagId: req.params.tagId,
      uid: actor.uid,
      vote,
    });
    res.json({ assignment });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to record tag vote';
    const status = msg.includes('rate limit') ? 429 : msg.includes('not found') ? 404 : 400;
    res.status(status).json({ error: msg });
  }
});

apiRouter.post('/works/:bookId/tags/:tagId/report', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { reason } = (req.body ?? {}) as { reason?: string };
    const report = await repository.reportWorkTag({
      bookId: req.params.bookId,
      tagId: req.params.tagId,
      uid: actor.uid,
      email: actor.email,
      reason: reason || '',
    });
    res.status(201).json({ report });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to report tag' });
  }
});

apiRouter.get('/taste', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const profile = await repository.getTasteProfile(actor.uid);
    res.json({ profile });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load taste profile' });
  }
});

apiRouter.put('/taste', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      tagReactions?: Record<string, TasteReaction>;
      categoryReactions?: Record<string, TasteReaction>;
      completed?: boolean;
    };
    const profile = await repository.updateTasteProfile({
      uid: actor.uid,
      tagReactions: body.tagReactions,
      categoryReactions: body.categoryReactions,
      completed: body.completed,
    });
    res.json({ profile });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to save taste profile' });
  }
});

apiRouter.delete('/taste', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const profile = await repository.resetTasteProfile(actor.uid);
    res.json({ profile });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to reset taste profile' });
  }
});

apiRouter.post('/settings/adult-gate', async (req: Request, res: Response) => {
  try {
    const { selfAttested, showExplicitContent } = (req.body ?? {}) as {
      selfAttested?: boolean;
      showExplicitContent?: boolean;
    };
    const settings = await repository.recordAdultGateAttestation({
      selfAttested: Boolean(selfAttested),
      showExplicitContent: Boolean(showExplicitContent),
    });
    res.json({ settings });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update adult gate settings' });
  }
});

// --- Prompt 5: Community Chat, Groups, DMs & Opt-in Bots ---
apiRouter.get('/community/overview', async (req: Request, res: Response) => {
  try {
    const overview = await repository.getCommunityOverview(req.firebaseUser?.uid ?? null);
    res.json(overview);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load community overview' });
  }
});

apiRouter.post('/community/groups', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      name?: string;
      description?: string;
      visibility?: ChatGroupVisibility;
      bookId?: string | null;
      slowModeSeconds?: number;
    };
    const group = await repository.createChatGroup({
      uid: actor.uid,
      displayName: actor.displayName,
      name: body.name || '',
      description: body.description || '',
      visibility: body.visibility || 'public',
      bookId: body.bookId ?? null,
      slowModeSeconds: body.slowModeSeconds ?? 0,
    });
    res.status(201).json({ group });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create group' });
  }
});

apiRouter.post('/community/groups/:groupId/join', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as { note?: string; inviteCode?: string };
    const result = await repository.joinChatGroup({
      groupId: req.params.groupId,
      uid: actor.uid,
      displayName: actor.displayName,
      note: body.note,
      inviteCode: body.inviteCode,
    });
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to join group';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/community/groups/:groupId/leave', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const group = await repository.leaveChatGroup(req.params.groupId, actor.uid);
    res.json({ group });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to leave group';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/community/groups/:groupId/requests/:requestId', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { decision } = (req.body ?? {}) as { decision?: 'approved' | 'rejected' };
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'decision must be "approved" or "rejected".' });
      return;
    }
    const group = await repository.reviewGroupJoinRequest({
      groupId: req.params.groupId,
      requestId: req.params.requestId,
      actorUid: actor.uid,
      decision,
    });
    res.json({ group });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to review join request';
    res.status(msg.includes('Only group') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/community/groups/:groupId/members/:memberUid/role', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { role } = (req.body ?? {}) as { role?: ChatMemberRole | 'kick' };
    if (!role) {
      res.status(400).json({ error: 'role is required.' });
      return;
    }
    const group = await repository.updateGroupMemberRole({
      groupId: req.params.groupId,
      actorUid: actor.uid,
      targetUid: req.params.memberUid,
      role,
    });
    res.json({ group });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update member role';
    res.status(msg.includes('Only group') || msg.includes('Cannot') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.get('/community/groups/:groupId/messages', async (req: Request, res: Response) => {
  try {
    const staff = await isStaffViewer(repository, req);
    const messages = await repository.listGroupMessages(
      req.params.groupId,
      req.firebaseUser?.uid ?? null,
      staff
    );
    res.json({ messages });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load messages';
    const status = msg.includes('Authentication required')
      ? 401
      : msg.includes('Join this group')
        ? 403
        : msg.includes('not found')
          ? 404
          : 500;
    res.status(status).json({ error: msg });
  }
});

apiRouter.post('/community/groups/:groupId/messages', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      text?: string;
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
    };
    const bookShare = await resolveBookShareInput(repository, req, body);
    const message = await repository.sendGroupMessage({
      groupId: req.params.groupId,
      uid: actor.uid,
      displayName: actor.displayName,
      text: body.text || '',
      bookId: body.bookId ?? null,
      chapterNumber: body.chapterNumber ?? null,
      isSpoilerTagged: Boolean(body.isSpoilerTagged),
      replyToMessageId: body.replyToMessageId ?? null,
      bookShare,
    });
    res.status(201).json({ message });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to send message';
    const isForbidden =
      msg.includes('[MODERATION_BLOCKED]') ||
      msg.includes('[ACCOUNT_BANNED]') ||
      msg.includes('Join this group') ||
      msg.includes('Cannot share a private book');
    const status = msg.includes('Slow mode')
      ? 429
      : isForbidden
        ? 403
        : msg.includes('not found')
          ? 404
          : 400;
    res.status(status).json({ error: msg });
  }
});

apiRouter.patch('/community/groups/:groupId/messages/:messageId', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      action?: 'edit' | 'delete' | 'pin' | 'unpin' | 'react';
      text?: string;
      emoji?: string;
    };
    if (!body.action) {
      res.status(400).json({ error: 'action is required.' });
      return;
    }
    const result = await repository.mutateGroupMessage({
      groupId: req.params.groupId,
      messageId: req.params.messageId,
      uid: actor.uid,
      action: body.action,
      text: body.text,
      emoji: body.emoji,
    });
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update message';
    const status =
      msg.includes('[MODERATION_BLOCKED]') ||
      msg.includes('[ACCOUNT_BANNED]') ||
      msg.includes('Only') ||
      msg.includes('Permission') ||
      msg.includes('Join this group')
        ? 403
        : msg.includes('not found')
          ? 404
          : 400;
    res.status(status).json({ error: msg });
  }
});

apiRouter.get('/community/dms/:threadId/messages', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const messages = await repository.listDmMessages(req.params.threadId, actor.uid);
    res.json({ messages });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load direct messages';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/community/dms', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      recipientUid?: string;
      recipientName?: string;
      threadId?: string;
      text?: string;
      shareBookId?: string | null;
      shareChapterNumber?: number | null;
      shareExcerpt?: string | null;
      shareIsSpoiler?: boolean;
      shareNote?: string;
      bookShare?: ChatBookSharePayload | null;
    };
    const bookShare = await resolveBookShareInput(repository, req, body);
    const result = await repository.sendDirectMessage({
      senderUid: actor.uid,
      senderName: actor.displayName,
      recipientUid: body.recipientUid,
      recipientName: body.recipientName,
      threadId: body.threadId,
      text: body.text || '',
      bookShare,
    });
    broadcastLiveChatMessage(`dm:${result.thread.id}`, {
      id: result.message.id,
      channelId: `dm:${result.thread.id}`,
      senderUid: result.message.senderUid,
      senderName: result.message.senderName,
      text: result.message.text,
      reactions: {},
      createdAt: result.message.createdAt,
    });
    res.status(201).json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to send direct message';
    const isForbidden =
      msg.includes('[MODERATION_BLOCKED]') ||
      msg.includes('[ACCOUNT_BANNED]') ||
      msg.includes('blocked') ||
      msg.includes('declined') ||
      msg.includes('not accept') ||
      msg.includes('disabled') ||
      msg.includes('only accepts') ||
      msg.includes('Cannot share a private book');
    res.status(isForbidden ? 403 : 400).json({ error: msg });
  }
});

apiRouter.post('/community/dms/:threadId/respond', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { action } = (req.body ?? {}) as {
      action?: 'accept' | 'decline' | 'mute' | 'unmute' | 'archive' | 'unarchive';
    };
    if (!action) {
      res.status(400).json({ error: 'action is required.' });
      return;
    }
    const result = await repository.respondToDmThread({
      threadId: req.params.threadId,
      uid: actor.uid,
      action,
    });
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update DM thread';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.put('/community/privacy', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as Partial<{
      whoCanMessageMe: DmPrivacyWho;
      blockUid: string;
      unblockUid: string;
    }>;
    const privacySettings = await repository.updateChatPrivacySettings(actor.uid, body);
    res.json({ privacySettings });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update privacy settings' });
  }
});

apiRouter.put('/community/bots/:botId', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      optedIn?: boolean;
      muted?: boolean;
      allowReadTaste?: boolean;
    };
    const botPrefs = await repository.updateBotPreference({
      uid: actor.uid,
      botId: req.params.botId as ChatBotId,
      optedIn: body.optedIn,
      muted: body.muted,
      allowReadTaste: body.allowReadTaste,
    });
    res.json({ botPrefs });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update bot preferences' });
  }
});

apiRouter.post('/community/bots/:botId/ask', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { prompt } = (req.body ?? {}) as { prompt?: string };
    const result = await repository.askCommunityBot({
      uid: actor.uid,
      botId: req.params.botId as ChatBotId,
      prompt: prompt || '',
    });
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to ask bot' });
  }
});

apiRouter.put('/community/notifications/prefs', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const patch = (req.body ?? {}) as Partial<ChatNotificationPrefs>;
    const notificationPrefs = await repository.updateChatNotificationPrefs(actor.uid, patch);
    res.json({ notificationPrefs });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update notification settings' });
  }
});

apiRouter.post('/community/notifications/mark-read', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { notificationId } = (req.body ?? {}) as { notificationId?: string };
    const notifications = await repository.markUserNotificationsRead(actor.uid, notificationId);
    res.json({ notifications });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to mark notifications read' });
  }
});

// --- Real-Time Live Chat (Discord Channels & Telegram-Style DMs) ---
apiRouter.get('/live-chat/channels', async (_req: Request, res: Response) => {
  try {
    const channels = await repository.listLiveChatChannels();
    res.json({ channels });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load live channels' });
  }
});

apiRouter.get('/live-chat/channels/:channelId/messages', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const messages = await repository.listLiveChatMessages(req.params.channelId, actor.uid);
    res.json({ messages });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load live messages';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/live-chat/channels/:channelId/messages', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { text, replyToMessageId } = (req.body ?? {}) as {
      text?: string;
      replyToMessageId?: string | null;
    };
    if (req.params.channelId.startsWith('dm:') && !req.firebaseUser) {
      res.status(401).json({ error: 'Sign in required for direct messages.' });
      return;
    }
    const message = await repository.postLiveChatMessage({
      channelId: req.params.channelId,
      uid: actor.uid,
      displayName: actor.displayName,
      text: text || '',
      replyToMessageId: replyToMessageId ?? null,
    });
    broadcastLiveChatMessage(req.params.channelId, message);
    res.status(201).json({ message });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to post live chat message';
    const status =
      msg.includes('[MODERATION_BLOCKED]') || msg.includes('[ACCOUNT_BANNED]')
        ? 403
        : msg.includes('not found')
          ? 404
          : 400;
    res.status(status).json({ error: msg });
  }
});

apiRouter.post('/live-chat/channels/:channelId/messages/:messageId/react', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { emoji } = (req.body ?? {}) as { emoji?: string };
    const message = await repository.toggleLiveChatReaction({
      channelId: req.params.channelId,
      messageId: req.params.messageId,
      uid: actor.uid,
      emoji: emoji || '👍',
    });
    broadcastLiveChatMessageUpdate(req.params.channelId, message);
    res.json({ message });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update reaction';
    const status =
      msg.includes('[MODERATION_BLOCKED]') || msg.includes('[ACCOUNT_BANNED]')
        ? 403
        : msg.includes('not found')
          ? 404
          : 400;
    res.status(status).json({ error: msg });
  }
});

// --- V6: 4-Layer Genre Taxonomy ---
apiRouter.get('/taxonomy', async (_req: Request, res: Response) => {
  try {
    const taxonomy = await repository.getTaxonomy();
    res.json(taxonomy);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load genre taxonomy',
    });
  }
});

// --- V6: Library Shelves & Custom Collections ---
apiRouter.get('/library/state', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const state = await repository.getUserLibraryState(req.firebaseUser!.uid);
    res.json(state);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load user library state',
    });
  }
});

apiRouter.put('/library/shelves/:bookId', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const { shelf } = (req.body ?? {}) as { shelf?: LibraryShelfId | null };
    const book = await repository.getBook(req.params.bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(book, req.firebaseUser!.uid, staff)) {
      res.status(403).json({ error: 'This private reading source belongs to another account.' });
      return;
    }
    const shelves = await repository.setBookShelf({
      uid: req.firebaseUser!.uid,
      bookId: req.params.bookId,
      shelf: shelf ?? null,
    });
    res.json({ shelves });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to update shelf',
    });
  }
});

apiRouter.post('/library/collections', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      collectionId?: string;
      name?: string;
      description?: string;
      bookIds?: string[];
    };
    const collections = await repository.upsertBookCollection({
      uid: req.firebaseUser!.uid,
      collectionId: body.collectionId,
      name: body.name || '',
      description: body.description,
      bookIds: Array.isArray(body.bookIds) ? body.bookIds : [],
    });
    res.status(201).json({ collections });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to save collection',
    });
  }
});

apiRouter.delete('/library/collections/:collectionId', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const collections = await repository.deleteBookCollection(
      req.firebaseUser!.uid,
      req.params.collectionId
    );
    res.json({ collections });
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Failed to delete collection',
    });
  }
});

// --- V6: Virtual Gifts ---
apiRouter.get('/gifts/catalog', async (_req: Request, res: Response) => {
  try {
    const gifts = await repository.listGiftCatalog();
    res.json({ gifts });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load gifts catalog' });
  }
});

apiRouter.get('/gifts', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const transactions = await repository.listUserGifts(req.firebaseUser!.uid);
    res.json({ transactions });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load gift history' });
  }
});

apiRouter.post('/gifts/send', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      recipientType?: 'user' | 'author' | 'guild';
      recipientId?: string;
      recipientName?: string;
      giftId?: VirtualGiftId;
      message?: string;
      idempotencyKey?: string;
      contextGroupId?: string | null;
      contextGuildId?: string | null;
      contextBookId?: string | null;
    };
    if (!body.recipientId || !body.giftId || !body.idempotencyKey) {
      res.status(400).json({ error: 'recipientId, giftId, and idempotencyKey are required.' });
      return;
    }
    const result = await repository.sendVirtualGift({
      uid: actor.uid,
      senderName: actor.displayName,
      recipientType:
        body.recipientType === 'guild' || body.recipientType === 'author'
          ? body.recipientType
          : 'user',
      recipientId: body.recipientId,
      recipientName: body.recipientName || body.recipientId,
      giftId: body.giftId,
      message: body.message,
      idempotencyKey: body.idempotencyKey,
      contextGroupId: body.contextGroupId ?? null,
      contextGuildId: body.contextGuildId ?? null,
      contextBookId: body.contextBookId ?? null,
      verifiedUser: req.firebaseUser ?? null,
    });
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to send virtual gift';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

// --- V6: Private Guilds & Democratic Governance ---
apiRouter.get('/guilds', async (req: Request, res: Response) => {
  try {
    const guilds = await repository.listGuilds(req.firebaseUser?.uid ?? null);
    res.json({ guilds });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load guilds' });
  }
});

apiRouter.get('/guilds/:guildId', async (req: Request, res: Response) => {
  try {
    const guild = await repository.getGuild(req.params.guildId, req.firebaseUser?.uid ?? null);
    if (!guild) {
      res.status(404).json({ error: 'Guild not found.' });
      return;
    }
    res.json({ guild });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load guild' });
  }
});

apiRouter.post('/guilds', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      name?: string;
      crest?: string;
      motto?: string;
      description?: string;
      visibility?: GuildMembershipVisibility;
      focusCountryCodes?: string[];
      focusSubgenreIds?: string[];
    };
    const guild = await repository.createGuild({
      uid: actor.uid,
      displayName: actor.displayName,
      name: body.name || '',
      crest: body.crest,
      motto: body.motto,
      description: body.description || '',
      visibility: body.visibility || 'open',
      focusCountryCodes: body.focusCountryCodes,
      focusSubgenreIds: body.focusSubgenreIds,
    });
    res.status(201).json({ guild });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create guild' });
  }
});

apiRouter.post('/guilds/:guildId/join', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as { note?: string; inviteCode?: string };
    const result = await repository.joinGuild({
      guildId: req.params.guildId,
      uid: actor.uid,
      displayName: actor.displayName,
      note: body.note,
      inviteCode: body.inviteCode,
    });
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to join guild';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/requests/:requestId', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const { decision } = (req.body ?? {}) as { decision?: 'approved' | 'rejected' };
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'decision must be "approved" or "rejected".' });
      return;
    }
    const guild = await repository.reviewGuildJoinRequest({
      guildId: req.params.guildId,
      requestId: req.params.requestId,
      actorUid: req.firebaseUser!.uid,
      decision,
    });
    res.json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to review guild request';
    res.status(msg.includes('Only elected') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/channels/:channelId/messages', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      text?: string;
      shareBookId?: string | null;
      shareChapterNumber?: number | null;
      shareExcerpt?: string | null;
      shareIsSpoiler?: boolean;
      shareNote?: string;
      bookShare?: ChatBookSharePayload | null;
    };
    const bookShare = await resolveBookShareInput(repository, req, body);
    const guild = await repository.postGuildChannelMessage({
      guildId: req.params.guildId,
      channelId: req.params.channelId,
      uid: actor.uid,
      displayName: actor.displayName,
      text: body.text || '',
      bookShare,
    });
    res.status(201).json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to post guild message';
    const status =
      msg.includes('[MODERATION_BLOCKED]') ||
      msg.includes('[ACCOUNT_BANNED]') ||
      msg.includes('Join this guild')
        ? 403
        : msg.includes('not found')
          ? 404
          : 400;
    res.status(status).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/books', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const { bookId, remove } = (req.body ?? {}) as { bookId?: string; remove?: boolean };
    if (!bookId) {
      res.status(400).json({ error: 'bookId is required.' });
      return;
    }
    const book = await repository.getBook(bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(book, req.firebaseUser!.uid, staff)) {
      res.status(403).json({ error: 'Cannot pin a private book that belongs to another account.' });
      return;
    }
    const guild = await repository.pinGuildSharedBook({
      guildId: req.params.guildId,
      actorUid: req.firebaseUser!.uid,
      bookId,
      remove: Boolean(remove),
    });
    res.json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update guild shared shelf';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/elections', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      title?: string;
      targetRole?: GuildElection['targetRole'];
      kind?: GuildElection['kind'];
      quorumPercent?: number;
      candidateUids?: string[];
      targetUid?: string | null;
    };
    const guild = await repository.startGuildElection({
      guildId: req.params.guildId,
      actorUid: req.firebaseUser!.uid,
      title: body.title || 'Guild Officer Election',
      targetRole: body.targetRole || 'council',
      kind: body.kind || 'election',
      quorumPercent: body.quorumPercent,
      candidateUids: Array.isArray(body.candidateUids) ? body.candidateUids : [],
      targetUid: body.targetUid ?? null,
    });
    res.status(201).json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to start guild election';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/elections/:electionId/vote', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const { candidateUid } = (req.body ?? {}) as { candidateUid?: string };
    if (!candidateUid) {
      res.status(400).json({ error: 'candidateUid is required.' });
      return;
    }
    const guild = await repository.castGuildSecretBallot({
      guildId: req.params.guildId,
      electionId: req.params.electionId,
      voterUid: req.firebaseUser!.uid,
      candidateUid,
    });
    res.json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to cast ballot';
    res.status(msg.includes('Only active') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/elections/:electionId/close', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const result = await repository.closeGuildElection({
      guildId: req.params.guildId,
      electionId: req.params.electionId,
      actorUid: req.firebaseUser!.uid,
    });
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to close election';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/treasury/donate', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { coinType, amount } = (req.body ?? {}) as {
      coinType?: 'gold' | 'silver';
      amount?: number;
    };
    if (coinType !== 'gold' && coinType !== 'silver') {
      res.status(400).json({ error: 'coinType must be "gold" or "silver".' });
      return;
    }
    const result = await repository.donateToGuildTreasury({
      guildId: req.params.guildId,
      uid: actor.uid,
      displayName: actor.displayName,
      coinType,
      amount: typeof amount === 'number' ? amount : 1,
      verifiedUser: req.firebaseUser ?? null,
    });
    res.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to donate to guild treasury';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/proposals', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      kind?: GuildProposalKind;
      title?: string;
      description?: string;
      amountGold?: number;
      amountSilver?: number;
      cosmeticPresetId?: string | null;
      quorumPercent?: number;
    };
    const guild = await repository.createGuildProposal({
      guildId: req.params.guildId,
      uid: actor.uid,
      displayName: actor.displayName,
      kind: body.kind || 'cosmetic-unlock',
      title: body.title || '',
      description: body.description || '',
      amountGold: body.amountGold,
      amountSilver: body.amountSilver,
      cosmeticPresetId: body.cosmeticPresetId ?? null,
      quorumPercent: body.quorumPercent,
    });
    res.status(201).json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to create proposal';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/proposals/:proposalId/vote', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const { vote } = (req.body ?? {}) as { vote?: 'yes' | 'no' };
    if (vote !== 'yes' && vote !== 'no') {
      res.status(400).json({ error: 'vote must be "yes" or "no".' });
      return;
    }
    const guild = await repository.voteGuildProposal({
      guildId: req.params.guildId,
      proposalId: req.params.proposalId,
      uid: req.firebaseUser!.uid,
      vote,
    });
    res.json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to vote on proposal';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/proposals/:proposalId/execute', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const guild = await repository.executeGuildProposal({
      guildId: req.params.guildId,
      proposalId: req.params.proposalId,
      actorUid: req.firebaseUser!.uid,
    });
    res.json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to execute proposal';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/cosmetics', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const { cosmeticPresetId } = (req.body ?? {}) as { cosmeticPresetId?: string | null };
    const guild = await repository.equipGuildCosmetic({
      guildId: req.params.guildId,
      actorUid: req.firebaseUser!.uid,
      cosmeticPresetId: cosmeticPresetId ?? null,
    });
    res.json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to switch guild cosmetic';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/meetings', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as {
      title?: string;
      agenda?: string;
      bookId?: string | null;
      chapterNumber?: number | null;
      scheduledFor?: string;
    };
    const guild = await repository.createGuildMeeting({
      guildId: req.params.guildId,
      actorUid: req.firebaseUser!.uid,
      title: body.title || '',
      agenda: body.agenda || '',
      bookId: body.bookId ?? null,
      chapterNumber: body.chapterNumber ?? null,
      scheduledFor: body.scheduledFor || new Date(Date.now() + 86_400_000).toISOString(),
    });
    res.status(201).json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to schedule guild meeting';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/guilds/:guildId/meetings/:meetingId/rsvp', requireFirebaseAuth, async (req: Request, res: Response) => {
  try {
    const guild = await repository.rsvpGuildMeeting({
      guildId: req.params.guildId,
      meetingId: req.params.meetingId,
      uid: req.firebaseUser!.uid,
    });
    res.json({ guild });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update RSVP';
    res.status(msg.includes('Only guild') ? 403 : msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

// --- Page Comments, Sentence/Paragraph Annotations & Page Reviews ---
apiRouter.get('/books/:bookId/comments', async (req: Request, res: Response) => {
  try {
    const book = await repository.getBook(req.params.bookId);
    if (book) {
      const staff = await isStaffViewer(repository, req);
      if (!repository.canUserViewBook(book, req.firebaseUser?.uid ?? null, staff)) {
        res.status(403).json({ error: 'This private reading source belongs to another account.' });
        return;
      }
    }
    const chapterId = typeof req.query.chapterId === 'string' ? req.query.chapterId : undefined;
    const rawKind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
    const kind: PageCommentKind | 'all' =
      rawKind === 'comment' || rawKind === 'review' ? rawKind : 'all';
    const comments = await repository.listPageComments({
      bookId: req.params.bookId,
      chapterId,
      kind,
    });
    res.json({ comments });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load page comments',
    });
  }
});

apiRouter.post('/books/:bookId/comments', async (req: Request, res: Response) => {
  try {
    const book = await repository.getBook(req.params.bookId);
    if (!book) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const staff = await isStaffViewer(repository, req);
    if (!repository.canUserViewBook(book, req.firebaseUser?.uid ?? null, staff)) {
      res.status(403).json({ error: 'This private reading source belongs to another account.' });
      return;
    }
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      chapterId?: string;
      chapterNumber?: number;
      kind?: PageCommentKind;
      targetType?: PageCommentTargetType;
      paragraphId?: string | null;
      paragraphIndex?: number | null;
      sentenceIndex?: number | null;
      targetExcerpt?: string | null;
      rating?: number | null;
      text?: string;
    };
    const comment = await repository.createPageComment({
      bookId: req.params.bookId,
      chapterId: body.chapterId || '',
      chapterNumber: body.chapterNumber ?? 1,
      kind: body.kind === 'review' ? 'review' : 'comment',
      targetType:
        body.targetType === 'paragraph' || body.targetType === 'sentence'
          ? body.targetType
          : 'page',
      paragraphId: body.paragraphId ?? null,
      paragraphIndex: body.paragraphIndex ?? null,
      sentenceIndex: body.sentenceIndex ?? null,
      targetExcerpt: body.targetExcerpt ?? null,
      rating: body.rating ?? null,
      authorUid: actor.uid,
      authorName: actor.displayName,
      text: body.text || '',
    });
    res.status(201).json({ comment });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to create page comment';
    const status =
      msg.includes('[MODERATION_BLOCKED]') || msg.includes('[ACCOUNT_BANNED]')
        ? 403
        : msg.includes('not found')
          ? 404
          : 400;
    res.status(status).json({ error: msg });
  }
});

apiRouter.post('/books/:bookId/comments/:commentId/vote', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { vote } = (req.body ?? {}) as { vote?: 'up' | 'down' };
    if (vote !== 'up' && vote !== 'down') {
      res.status(400).json({ error: 'vote must be "up" or "down".' });
      return;
    }
    const comment = await repository.votePageComment({
      bookId: req.params.bookId,
      commentId: req.params.commentId,
      uid: actor.uid,
      vote,
    });
    res.json({ comment });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to vote on comment';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post('/books/:bookId/comments/:commentId/replies', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const { text } = (req.body ?? {}) as { text?: string };
    const comment = await repository.replyToPageComment({
      bookId: req.params.bookId,
      commentId: req.params.commentId,
      authorUid: actor.uid,
      authorName: actor.displayName,
      text: text || '',
    });
    res.status(201).json({ comment });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to post reply';
    const status =
      msg.includes('[MODERATION_BLOCKED]') || msg.includes('[ACCOUNT_BANNED]')
        ? 403
        : msg.includes('not found')
          ? 404
          : 400;
    res.status(status).json({ error: msg });
  }
});

apiRouter.post(
  '/books/:bookId/comments/:commentId/replies/:replyId/vote',
  async (req: Request, res: Response) => {
    try {
      const actor = await resolvePublicClientActor(repository, req);
      const { vote } = (req.body ?? {}) as { vote?: 'up' | 'down' };
      if (vote !== 'up' && vote !== 'down') {
        res.status(400).json({ error: 'vote must be "up" or "down".' });
        return;
      }
      const comment = await repository.votePageCommentReply({
        bookId: req.params.bookId,
        commentId: req.params.commentId,
        replyId: req.params.replyId,
        uid: actor.uid,
        vote,
      });
      res.json({ comment });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to vote on reply';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  }
);

// --- Similar Novel Recommendations (User Curated) ---
apiRouter.get('/books/:bookId/similar', async (req: Request, res: Response) => {
  try {
    const recommendations = await repository.listSimilarBooks(req.params.bookId);
    res.json({ recommendations });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load similar novels',
    });
  }
});

apiRouter.post('/books/:bookId/similar', async (req: Request, res: Response) => {
  try {
    const actor = await resolvePublicClientActor(repository, req);
    const body = (req.body ?? {}) as {
      similarBookId?: string;
      reason?: string;
    };
    if (!body.similarBookId) {
      res.status(400).json({ error: 'similarBookId is required.' });
      return;
    }
    const recommendations = await repository.addSimilarBook({
      bookId: req.params.bookId,
      similarBookId: body.similarBookId,
      reason: body.reason || '',
      uid: actor.uid,
      displayName: actor.displayName,
    });
    res.status(201).json({ recommendations });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to recommend similar novel';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

apiRouter.post(
  '/books/:bookId/similar/:recId/vote',
  async (req: Request, res: Response) => {
    try {
      const actor = await resolvePublicClientActor(repository, req);
      const recommendations = await repository.voteSimilarBook({
        bookId: req.params.bookId,
        recId: req.params.recId,
        uid: actor.uid,
      });
      res.json({ recommendations });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to vote on recommendation';
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  }
);

return apiRouter;
}

export const apiRouter = createApiRouter(defaultRepository);

export function createPublicSourcesAndComplianceRouter(repo: DataRepository) {
  const router = express.Router();

  // --- Phase 7: Public Global Source Directory (Sanitized) ---
  router.get('/sources/directory', async (req: Request, res: Response) => {
    try {
      let sources = await repo.listPublicGlobalSources();
      const region = typeof req.query.region === 'string' ? req.query.region.trim().toLowerCase() : '';
      const language = typeof req.query.language === 'string' ? req.query.language.trim().toLowerCase() : '';
      const country = typeof req.query.country === 'string' ? req.query.country.trim().toLowerCase() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      sources = sources.filter((s) => {
        if (region && region !== 'all' && !s.continentRegion.toLowerCase().includes(region)) return false;
        if (language && language !== 'all' && s.language.toLowerCase() !== language) return false;
        if (country && country !== 'all' && !s.country.toLowerCase().includes(country)) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.country.toLowerCase().includes(q) ||
          s.continentRegion.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
        );
      });
      res.json({ sources });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load public sources' });
    }
  });

  // --- Phase 9: Public Copyright Designated Agent Contact & Notice Submission ---
  router.get('/copyright/contact', async (_req: Request, res: Response) => {
    try {
      const contact = await repo.getPublicCopyrightContact();
      res.json({ contact });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load copyright contact' });
    }
  });

  router.post('/copyright/complaints', async (req: Request, res: Response) => {
    try {
      const settings = await repo.getPlatformSettings();
      if (!settings.featureFlags.publicCopyrightIntakeEnabled) {
        res.status(403).json({ error: 'Public copyright web form is temporarily disabled; contact designated email.' });
        return;
      }
      const body = (req.body ?? {}) as {
        claimantName?: string;
        claimantEmail?: string;
        rightsHolderOrg?: string;
        targetType?: 'book' | 'source' | 'request';
        targetId?: string;
        targetTitle?: string;
        workDescription?: string;
        infringementDetails?: string;
        swornStatement?: boolean;
      };
      const complaint = await repo.submitCopyrightComplaint({
        claimantName: body.claimantName || '',
        claimantEmail: body.claimantEmail || '',
        rightsHolderOrg: body.rightsHolderOrg,
        targetType: body.targetType || 'book',
        targetId: body.targetId || 'unspecified',
        targetTitle: body.targetTitle || '',
        workDescription: body.workDescription || '',
        infringementDetails: body.infringementDetails || '',
        swornStatement: Boolean(body.swornStatement),
      });
      res.status(201).json({ complaint });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to submit copyright notice' });
    }
  });

  // --- Phase 10: Public Platform Status & Abuse Intake ---
  router.get('/platform/status', async (_req: Request, res: Response) => {
    try {
      const settings = await repo.getPlatformSettings();
      const nowMs = Date.now();
      const activeAnnouncements = settings.announcements.filter((a) => {
        if (!a.isActive) return false;
        const startOk = !a.startsAt || Date.parse(a.startsAt) <= nowMs;
        const endOk = !a.endsAt || Date.parse(a.endsAt) >= nowMs;
        return startOk && endOk;
      });
      res.json({
        maintenanceMode: settings.maintenanceMode,
        maintenanceMessage: settings.maintenanceMessage,
        featureFlags: settings.featureFlags,
        announcements: activeAnnouncements,
        moderation: settings.moderation
          ? {
              enabled: settings.moderation.enabled,
              profanityMode: settings.moderation.profanityMode,
            }
          : { enabled: true, profanityMode: 'censor' },
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load platform status' });
    }
  });

  router.post('/reports/abuse', async (req: Request, res: Response) => {
    try {
      const actor = await resolvePublicClientActor(repo, req);
      const body = (req.body ?? {}) as {
        targetType?: AbuseReport['targetType'];
        targetId?: string;
        reason?: string;
        details?: string;
      };
      const allowedTargetTypes: AbuseReport['targetType'][] = [
        'user',
        'request',
        'book',
        'glossary',
        'tag',
        'chat-message',
        'chat-group',
      ];
      const targetType =
        body.targetType && allowedTargetTypes.includes(body.targetType)
          ? body.targetType
          : 'book';
      const report = await repo.submitAbuseReport({
        reporterUid: actor.uid,
        reporterEmail: req.firebaseUser?.email || actor.email || 'anonymous-reader',
        targetType,
        targetId: body.targetId || 'unspecified',
        reason: body.reason || '',
        details: body.details || '',
      });
      res.status(201).json({ report });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to submit abuse report' });
    }
  });

  // --- Phase 4: Requester clarification response loop ---
  router.post('/requests/:requestId/respond-info', async (req: Request, res: Response) => {
    try {
      const { responseNote, sourceUrl, sampleRawText, sampleChapterTitle } = (req.body ?? {}) as {
        responseNote?: string;
        sourceUrl?: string;
        sampleRawText?: string;
        sampleChapterTitle?: string;
      };

      if (!responseNote?.trim()) {
        res.status(400).json({ error: 'Response explanation is required.' });
        return;
      }

      let normalizedSourceUrl: string | undefined;
      if (sourceUrl?.trim()) {
        const urlCheck = validatePublicWebUrl(sourceUrl.trim());
        if (!urlCheck.valid) {
          res.status(400).json({ error: urlCheck.error || 'Invalid source URL.' });
          return;
        }
        normalizedSourceUrl = urlCheck.normalizedUrl;
      }

      const actor = await resolvePublicClientActor(repo, req);
      const staff = await isStaffViewer(repo, req);
      const updated = await repo.respondToNovelRequestInfo({
        requestId: req.params.requestId,
        responderUid: resolveWalletOwnerKey(req),
        responderName: actor.displayName,
        responderEmail: actor.email,
        isStaff: staff,
        responseNote: responseNote.trim(),
        sourceUrl: normalizedSourceUrl,
        sampleRawText: sampleRawText?.trim() || undefined,
        sampleChapterTitle: sampleChapterTitle?.trim() || undefined,
      });

      const requests = await repo.getNovelRequests();
      res.json({ request: updated, requests });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to submit response.';
      const status = msg.includes('Only the original submitter')
        ? 403
        : msg.includes('not found')
          ? 404
          : 400;
      res.status(status).json({ error: msg });
    }
  });

  return router;
}


