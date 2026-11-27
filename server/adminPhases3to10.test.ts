import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express, { type NextFunction, type Request, type Response } from 'express';
import { JsonFileRepository } from './db/repository';
import type { VerifiedFirebaseUser } from './middleware/firebaseAuth';
import { createAdminRouter } from './routes/adminRoutes';
import { createPublicSourcesAndComplianceRouter } from './routes/api';

function mockAuthFromHeader(req: Request, _res: Response, next: NextFunction) {
  const raw = req.headers['x-test-user'];
  if (typeof raw === 'string' && raw.trim()) {
    req.firebaseUser = JSON.parse(raw) as VerifiedFirebaseUser;
  }
  next();
}

async function createTestServer() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-p3to10-test-'));
  const dbPath = path.join(dir, 'db.json');
  const repo = new JsonFileRepository(dbPath);
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(mockAuthFromHeader);
  app.use('/api', createPublicSourcesAndComplianceRouter(repo));
  app.use('/api/admin', createAdminRouter(repo));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  return {
    repo,
    dbPath,
    baseUrl,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await fs.rm(dir, { recursive: true, force: true });
    },
  };
}

async function reqJson(
  baseUrl: string,
  urlPath: string,
  options: { method?: string; user?: VerifiedFirebaseUser | null; body?: unknown }
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.user) {
    headers['x-test-user'] = JSON.stringify(options.user);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const OWNER_USER: VerifiedFirebaseUser = {
  uid: 'owner-uid',
  email: 'Alexus.T.Tyler@gmail.com',
  emailVerified: true,
  name: 'Alexus Tyler',
  picture: null,
  signInProvider: 'password',
};

const REGULAR_USER: VerifiedFirebaseUser = {
  uid: 'reader-uid-1',
  email: 'reader1@example.org',
  emailVerified: true,
  name: 'Reader One',
  picture: null,
  signInProvider: 'password',
};

const OWNER_ACTOR = {
  uid: OWNER_USER.uid,
  email: OWNER_USER.email!,
  displayName: OWNER_USER.name!,
  role: 'owner' as const,
  permissions: [],
  accountStatus: 'active' as const,
  suspensionUntil: null,
};

test('Phases 3–4 Admin APIs: permission checks, library edits/soft-remove/restore, duplicate merge, genres, and approvals', async () => {
  const ctx = await createTestServer();
  try {
    // Reject unauthorized requests to Phase 3-10 endpoints
    const unauthLibrary = await reqJson(ctx.baseUrl, '/api/admin/books', {});
    assert.equal(unauthLibrary.status, 401);
    const regularGenres = await reqJson(ctx.baseUrl, '/api/admin/genres', { user: REGULAR_USER });
    assert.equal(regularGenres.status, 403);

    // Seed two books with same canonical URL so duplicate detector picks them up
    const now = new Date().toISOString();
    await ctx.repo.createBook({
      id: 'book-dup-a',
      title: 'Jade Observatory',
      author: 'Shen',
      sourceLanguage: 'zh',
      sourceType: 'authorized-sample',
      sourceUrl: 'https://example.org/jade-observatory',
      category: 'Mystery & Archive',
      region: 'East Asia',
      popularityScore: 40,
      publishedDate: '2026-11-10',
      isNewRelease: true,
      authorizationNote: 'Authorized',
      synopsis: 'Short synopsis',
      chapters: [
        {
          id: 'book-dup-a-ch-1',
          bookId: 'book-dup-a',
          chapterNumber: 1,
          title: 'Chapter 1',
          paragraphs: [{ id: 'p-1', index: 0, text: 'First chapter line.', isDialogue: false }],
          wordCount: 3,
        },
      ],
      progress: {
        chapterId: 'book-dup-a-ch-1',
        chapterNumber: 1,
        paragraphIndex: 0,
        percentComplete: 10,
        lastReadAt: '2026-11-10T10:00:00.000Z',
      },
      createdAt: '2026-11-10T10:00:00.000Z',
      updatedAt: now,
    });

    await ctx.repo.createBook({
      id: 'book-dup-b',
      title: 'Jade Observatory (Alternate)',
      author: 'Shen',
      sourceLanguage: 'zh',
      sourceType: 'authorized-sample',
      sourceUrl: 'https://www.example.org/jade-observatory/',
      category: 'Mystery & Archive',
      region: 'East Asia',
      popularityScore: 90,
      publishedDate: '2026-11-11',
      isNewRelease: true,
      authorizationNote: 'Authorized',
      synopsis: 'Expanded canonical synopsis with full edition context.',
      chapters: [
        {
          id: 'book-dup-b-ch-1',
          bookId: 'book-dup-b',
          chapterNumber: 1,
          title: 'Chapter 1',
          paragraphs: [{ id: 'pb-1', index: 0, text: 'First chapter line.', isDialogue: false }],
          wordCount: 3,
        },
        {
          id: 'book-dup-b-ch-2',
          bookId: 'book-dup-b',
          chapterNumber: 2,
          title: 'Chapter 2 Exclusive',
          paragraphs: [{ id: 'pb-2', index: 0, text: 'Second chapter exclusive line.', isDialogue: false }],
          wordCount: 4,
        },
      ],
      progress: {
        chapterId: 'book-dup-b-ch-2',
        chapterNumber: 2,
        paragraphIndex: 0,
        percentComplete: 75,
        lastReadAt: '2026-11-15T10:00:00.000Z',
      },
      createdAt: '2026-11-11T10:00:00.000Z',
      updatedAt: now,
    });

    // Add a bookmark referencing book-dup-a before merging into book-dup-b
    await ctx.repo.addBookmark({
      id: 'bm-dup-1',
      bookId: 'book-dup-a',
      bookTitle: 'Jade Observatory',
      chapterId: 'book-dup-a-ch-1',
      chapterNumber: 1,
      chapterTitle: 'Chapter 1',
      paragraphIndex: 0,
      excerpt: 'First chapter line.',
      note: 'Important clue',
      createdAt: now,
    });

    // Metadata edit
    const editRes = await reqJson(ctx.baseUrl, '/api/admin/books/book-dup-b', {
      method: 'PATCH',
      user: OWNER_USER,
      body: { isFeatured: true, popularityScore: 150 },
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.data.book.isFeatured, true);

    // Detect duplicates & merge
    const dupRes = await reqJson(ctx.baseUrl, '/api/admin/books/duplicates', { user: OWNER_USER });
    assert.equal(dupRes.status, 200);
    assert.ok(dupRes.data.duplicates.some((d: { primaryBook: { id: string } }) => d.primaryBook.id === 'book-dup-b'));

    const mergeRes = await reqJson(ctx.baseUrl, '/api/admin/books/merge-duplicates', {
      method: 'POST',
      user: OWNER_USER,
      body: { primaryBookId: 'book-dup-b', duplicateBookId: 'book-dup-a', confirmed: true },
    });
    assert.equal(mergeRes.status, 200);
    assert.equal(mergeRes.data.remappedBookmarksCount, 1);
    const bookmarksAfterMerge = await ctx.repo.getBookmarks('book-dup-b');
    assert.equal(bookmarksAfterMerge.length, 1);

    // Soft remove requires confirmation -> succeeds -> restore
    const unconfirmedRemove = await reqJson(ctx.baseUrl, '/api/admin/books/book-dup-b/remove', {
      method: 'POST',
      user: OWNER_USER,
      body: { reason: 'Test', confirmed: false },
    });
    assert.equal(unconfirmedRemove.status, 400);

    const removeRes = await reqJson(ctx.baseUrl, '/api/admin/books/book-dup-b/remove', {
      method: 'POST',
      user: OWNER_USER,
      body: { reason: 'Editorial hold', confirmed: true },
    });
    assert.equal(removeRes.status, 200);
    assert.equal(removeRes.data.book.catalogStatus, 'removed');

    const restoreRes = await reqJson(ctx.baseUrl, '/api/admin/books/book-dup-b/restore', {
      method: 'POST',
      user: OWNER_USER,
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.data.book.catalogStatus, 'published');

    // Genres create, reorder, merge & regional category
    const gCreate = await reqJson(ctx.baseUrl, '/api/admin/genres', {
      method: 'POST',
      user: OWNER_USER,
      body: { name: 'Wuxia Classic', localizedNames: { en: 'Wuxia Classic', zh: '传统武侠' } },
    });
    assert.equal(gCreate.status, 201);
    const createdGenreId = gCreate.data.genres.find((g: { name: string }) => g.name === 'Wuxia Classic').id;

    const allIds = gCreate.data.genres.map((g: { id: string }) => g.id);
    const reversedIds = [...allIds].reverse();
    const gReorder = await reqJson(ctx.baseUrl, '/api/admin/genres/reorder', {
      method: 'POST',
      user: OWNER_USER,
      body: { orderedIds: reversedIds },
    });
    assert.equal(gReorder.status, 200);
    assert.equal(gReorder.data.genres[0].id, reversedIds[0]);

    const gMerge = await reqJson(ctx.baseUrl, '/api/admin/genres/merge', {
      method: 'POST',
      user: OWNER_USER,
      body: { sourceGenreId: createdGenreId, targetGenreId: 'genre-xianxia' },
    });
    assert.equal(gMerge.status, 200);
    assert.equal(gMerge.data.genres.some((g: { id: string }) => g.id === createdGenreId), false);

    // Phase 4: Approval Center review actions + actionHistory
    const reqCreated = await ctx.repo.submitNovelRequest({
      title: 'Silver Heron Letters',
      author: 'Qiu',
      summary: 'Archival letters across coastal towns.',
      coverArtUrl: 'preset:botanical-codex',
      sourceLanguage: 'zh',
      category: 'Historical & Philosophy',
      region: 'East Asia',
      submittedByUid: REGULAR_USER.uid,
      submittedByName: REGULAR_USER.name!,
    });

    const infoRes = await reqJson(ctx.baseUrl, `/api/admin/requests/${reqCreated.id}/review`, {
      method: 'POST',
      user: OWNER_USER,
      body: { action: 'request-info', note: 'Please attach public-domain confirmation link.' },
    });
    assert.equal(infoRes.status, 200);
    assert.equal(infoRes.data.request.status, 'info-requested');

    // Unrelated user cannot submit requester clarification
    const forbiddenRespond = await reqJson(ctx.baseUrl, `/api/requests/${reqCreated.id}/respond-info`, {
      method: 'POST',
      user: {
        uid: 'other-user-uid',
        email: 'other@glitr.test',
        emailVerified: true,
        name: 'Other Reader',
        picture: null,
        signInProvider: 'password',
      },
      body: { responseNote: 'Trying to hijack submission' },
    });
    assert.equal(forbiddenRespond.status, 403);

    // Original requester responds with clarification + updated sourceUrl -> returns to queued
    const ownerRespond = await reqJson(ctx.baseUrl, `/api/requests/${reqCreated.id}/respond-info`, {
      method: 'POST',
      user: REGULAR_USER,
      body: {
        responseNote: 'Attached original public-domain folio archive link.',
        sourceUrl: 'https://open-archive.example.org/silver-heron',
      },
    });
    assert.equal(ownerRespond.status, 200);
    assert.equal(ownerRespond.data.request.status, 'queued');
    assert.equal(ownerRespond.data.request.infoRequestedNote, undefined);
    assert.equal(ownerRespond.data.request.sourceUrl, 'https://open-archive.example.org/silver-heron');
    assert.equal(ownerRespond.data.request.actionHistory[0].action, 'requester-responded');

    const prioRes = await reqJson(ctx.baseUrl, `/api/admin/requests/${reqCreated.id}/review`, {
      method: 'POST',
      user: OWNER_USER,
      body: { action: 'set-priority', priorityLevel: 'urgent' },
    });
    assert.equal(prioRes.status, 200);
    assert.equal(prioRes.data.request.priorityLevel, 'urgent');

    const approveReqRes = await reqJson(ctx.baseUrl, `/api/admin/requests/${reqCreated.id}/review`, {
      method: 'POST',
      user: OWNER_USER,
      body: { action: 'approve', note: 'Verified source.' },
    });
    assert.equal(approveReqRes.status, 200);
    assert.equal(approveReqRes.data.request.status, 'approved');
    assert.equal(approveReqRes.data.request.actionHistory.length, 4);
  } finally {
    await ctx.close();
  }
});

test('Phases 5–7 APIs: Global Source Directory, RSS licensing guard (403 on catalog-only), and public sanitized directory', async () => {
  const ctx = await createTestServer();
  try {
    // 1. Add a catalog-only source and a licensed-translation source
    const addCatalogRes = await reqJson(ctx.baseUrl, '/api/admin/sources', {
      method: 'POST',
      user: OWNER_USER,
      body: {
        name: 'Commercial Catalog Index',
        canonicalUrl: 'https://commercial-index.example.org',
        continentRegion: 'East Asia',
        country: 'Japan',
        language: 'ja',
        writingSystem: 'Kanji / Kana',
        category: 'Mystery & Archive',
        feedOrApiUrl: 'https://commercial-index.example.org/rss',
        sourceType: 'rss',
        rightsHolder: 'Commercial House',
        licenseReference: 'Metadata Link Agreement',
        permissionStatus: 'authorized',
        permissionMode: 'catalog-only',
        notes: 'CONFIDENTIAL ADMIN NOTE',
      },
    });
    assert.equal(addCatalogRes.status, 200);
    const catalogSrc = addCatalogRes.data.sources.find(
      (s: { name: string }) => s.name === 'Commercial Catalog Index'
    );

    const addLicensedRes = await reqJson(ctx.baseUrl, '/api/admin/sources', {
      method: 'POST',
      user: OWNER_USER,
      body: {
        name: 'Open Classic Library',
        canonicalUrl: 'https://open-classic.example.org',
        continentRegion: 'Europe & Mediterranean',
        country: 'France',
        language: 'fr',
        writingSystem: 'Latin',
        category: 'Historical & Philosophy',
        feedOrApiUrl: 'https://open-classic.example.org/feed.xml',
        sourceType: 'rss',
        rightsHolder: 'Public Domain Heritage',
        licenseReference: 'PD-FR-2026-LICENSE',
        permissionStatus: 'authorized',
        permissionMode: 'licensed-translation',
      },
    });
    assert.equal(addLicensedRes.status, 200);
    const licensedSrc = addLicensedRes.data.sources.find(
      (s: { name: string }) => s.name === 'Open Classic Library'
    );

    // Simulate RSS poll results on both sources
    await ctx.repo.recordRssPollResult({
      sourceId: catalogSrc.id,
      ok: true,
      responseMs: 120,
      parsedItems: [
        {
          guid: 'cat-item-1',
          title: 'Copyrighted Title Update',
          link: 'https://commercial-index.example.org/title-1',
          summary: 'Should remain stripped to metadata link',
          publishedAt: '2026-11-17T10:00:00.000Z',
        },
      ],
      actor: OWNER_ACTOR,
    });

    await ctx.repo.recordRssPollResult({
      sourceId: licensedSrc.id,
      ok: true,
      responseMs: 150,
      parsedItems: [
        {
          guid: 'lic-item-1',
          title: 'Public Domain Folio III',
          link: 'https://open-classic.example.org/folio-3',
          summary: 'Authorized public domain text excerpt ready for translation queue.',
          publishedAt: '2026-11-17T11:00:00.000Z',
        },
      ],
      actor: OWNER_ACTOR,
    });

    const rssStateRes = await reqJson(ctx.baseUrl, '/api/admin/rss', { user: OWNER_USER });
    assert.equal(rssStateRes.status, 200);
    const catQueueItem = rssStateRes.data.reviewQueue.find(
      (q: { sourceId: string }) => q.sourceId === catalogSrc.id
    );
    const licQueueItem = rssStateRes.data.reviewQueue.find(
      (q: { sourceId: string }) => q.sourceId === licensedSrc.id
    );
    assert.equal(catQueueItem.summary, '');
    assert.equal(licQueueItem.summary, '');

    // Queueing catalog-only item for translation MUST fail with 403
    const blockedQueue = await reqJson(ctx.baseUrl, `/api/admin/rss/review/${catQueueItem.id}`, {
      method: 'POST',
      user: OWNER_USER,
      body: { decision: 'queue-for-translation' },
    });
    assert.equal(blockedQueue.status, 403);

    // Queueing licensed item for translation MUST succeed and create request in Approval Center
    const allowedQueue = await reqJson(ctx.baseUrl, `/api/admin/rss/review/${licQueueItem.id}`, {
      method: 'POST',
      user: OWNER_USER,
      body: { decision: 'queue-for-translation' },
    });
    assert.equal(allowedQueue.status, 200);
    assert.equal(allowedQueue.data.createdRequest.title, 'Public Domain Folio III');
    assert.equal(
      allowedQueue.data.createdRequest.sourceChapters[0].rawText,
      'Catalog link only: https://open-classic.example.org/folio-3'
    );
    assert.doesNotMatch(
      allowedQueue.data.createdRequest.summary,
      /Authorized public domain text excerpt ready for translation queue/
    );

    // Public reader directory returns sanitized records without notes/licenseReference/feedOrApiUrl
    const publicDirRes = await reqJson(ctx.baseUrl, '/api/sources/directory?language=fr', {});
    assert.equal(publicDirRes.status, 200);
    assert.equal(publicDirRes.data.sources.length, 1);
    const pubSrc = publicDirRes.data.sources[0];
    assert.equal(pubSrc.name, 'Open Classic Library');
    assert.equal('notes' in pubSrc, false);
    assert.equal('licenseReference' in pubSrc, false);
    assert.equal('feedOrApiUrl' in pubSrc, false);
    assert.equal(pubSrc.supportsInAppTranslation, true);
  } finally {
    await ctx.close();
  }
});

test('Phases 8–10 APIs: live payment gating & refund, copyright DMCA takedown, analytics, backup/restore, platform settings & abuse', async () => {
  const ctx = await createTestServer();
  const prevStripeKey = process.env.STRIPE_SECRET_KEY;
  const prevStripeWebhook = process.env.STRIPE_WEBHOOK_SECRET;
  try {
    // Phase 8: live payment blocked before server keys, onboarding, webhook & payout readiness
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const liveBlockedNoKeys = await reqJson(ctx.baseUrl, '/api/admin/revenue/providers/stripe', {
      method: 'PATCH',
      user: OWNER_USER,
      body: { mode: 'live', onboardingComplete: true, webhookVerified: true, payoutReady: true },
    });
    assert.equal(liveBlockedNoKeys.status, 400);

    // With server env keys present + all readiness flags verified, live mode is allowed
    process.env.STRIPE_SECRET_KEY = 'sk_test_mock_key';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_mock_secret';
    const liveReady = await reqJson(ctx.baseUrl, '/api/admin/revenue/providers/stripe', {
      method: 'PATCH',
      user: OWNER_USER,
      body: { mode: 'live', onboardingComplete: true, webhookVerified: true, payoutReady: true },
    });
    assert.equal(liveReady.status, 200);
    assert.equal(
      liveReady.data.providers.find((p: { id: string }) => p.id === 'stripe').mode,
      'live'
    );

    // Seed completed transactions cleanly via repository snapshot restore
    const dbSnap = await ctx.repo.exportDatabaseSnapshot(OWNER_ACTOR);
    dbSnap.revenueTransactions = [
      {
        id: 'tx-refund-test',
        uid: REGULAR_USER.uid,
        userEmail: REGULAR_USER.email!,
        providerId: 'stripe',
        planId: 'scholar',
        amountUsd: 14.99,
        currency: 'USD',
        status: 'completed',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'tx-sandbox-test',
        uid: REGULAR_USER.uid,
        userEmail: REGULAR_USER.email!,
        providerId: 'paypal',
        planId: 'patron',
        amountUsd: 4.99,
        currency: 'USD',
        status: 'completed',
        createdAt: new Date().toISOString(),
      },
    ];
    await ctx.repo.restoreDatabaseSnapshot({
      actor: OWNER_ACTOR,
      snapshot: dbSnap,
      confirmed: true,
    });

    // Live-mode Stripe refund without externalRefundRef must be rejected
    const liveRefundMissingRef = await reqJson(ctx.baseUrl, '/api/admin/revenue/refunds', {
      method: 'POST',
      user: OWNER_USER,
      body: { transactionId: 'tx-refund-test', reason: 'Duplicate charge refunded' },
    });
    assert.equal(liveRefundMissingRef.status, 400);

    // Supplying reconciled external gateway reference succeeds
    const refundRes = await reqJson(ctx.baseUrl, '/api/admin/revenue/refunds', {
      method: 'POST',
      user: OWNER_USER,
      body: {
        transactionId: 'tx-refund-test',
        reason: 'Duplicate charge refunded',
        refundMode: 'external-reference',
        externalRefundRef: 're_3Q8x9z2eZvKYlo2C',
      },
    });
    assert.equal(refundRes.status, 200);
    assert.equal(refundRes.data.refunds.length, 1);
    assert.equal(refundRes.data.refunds[0].refundMode, 'external-reference');
    assert.equal(refundRes.data.refunds[0].externalRefundRef, 're_3Q8x9z2eZvKYlo2C');
    assert.equal(
      refundRes.data.transactions.find((t: { id: string }) => t.id === 'tx-refund-test').status,
      'refunded'
    );

    // Sandbox-mode PayPal allows explicit sandbox-ledger reconciliation without external reference
    const sandboxRefundRes = await reqJson(ctx.baseUrl, '/api/admin/revenue/refunds', {
      method: 'POST',
      user: OWNER_USER,
      body: {
        transactionId: 'tx-sandbox-test',
        reason: 'Sandbox test adjustment',
        refundMode: 'sandbox-ledger',
      },
    });
    assert.equal(sandboxRefundRes.status, 200);
    assert.equal(sandboxRefundRes.data.refunds[0].refundMode, 'sandbox-ledger');

    // Phase 9: Public copyright contact + complaint intake -> admin confirmed takedown
    const contactRes = await reqJson(ctx.baseUrl, '/api/copyright/contact', {});
    assert.equal(contactRes.status, 200);
    assert.ok(contactRes.data.contact.email);

    const books = await ctx.repo.getBooks();
    const targetBookId = books[0].id;
    const complaintRes = await reqJson(ctx.baseUrl, '/api/copyright/complaints', {
      method: 'POST',
      body: {
        claimantName: 'Rights Counsel',
        claimantEmail: 'counsel@publisher.org',
        rightsHolderOrg: 'Publisher Group',
        targetType: 'book',
        targetId: targetBookId,
        targetTitle: books[0].title,
        workDescription: 'Original Literary Edition',
        infringementDetails: 'Unauthorized excerpt hosted.',
        swornStatement: true,
      },
    });
    assert.equal(complaintRes.status, 201);
    const complaintId = complaintRes.data.complaint.id;

    // Restrict requires confirmed: true
    const restrictUnconfirmed = await reqJson(
      ctx.baseUrl,
      `/api/admin/copyright/complaints/${complaintId}/process`,
      {
        method: 'POST',
        user: OWNER_USER,
        body: { action: 'restrict-target', confirmed: false },
      }
    );
    assert.equal(restrictUnconfirmed.status, 400);

    const restrictConfirmed = await reqJson(
      ctx.baseUrl,
      `/api/admin/copyright/complaints/${complaintId}/process`,
      {
        method: 'POST',
        user: OWNER_USER,
        body: { action: 'restrict-target', note: 'Restricted pending counter-notice', confirmed: true },
      }
    );
    assert.equal(restrictConfirmed.status, 200);
    assert.equal(restrictConfirmed.data.complaint.status, 'restricted');

    // Target book is now removed from public getBooks()
    const publicBooksAfterRestrict = await ctx.repo.getBooks();
    assert.equal(publicBooksAfterRestrict.some((b) => b.id === targetBookId), false);

    // Phase 10: Analytics, System Health, Backup export & confirmed Restore, Platform Settings & Abuse
    const analyticsRes = await reqJson(ctx.baseUrl, '/api/admin/analytics', { user: OWNER_USER });
    assert.equal(analyticsRes.status, 200);
    assert.ok(Array.isArray(analyticsRes.data.analytics.topBooks));

    const healthRes = await reqJson(ctx.baseUrl, '/api/admin/system-health', { user: OWNER_USER });
    assert.equal(healthRes.status, 200);
    assert.equal(typeof healthRes.data.health.uptimeSeconds, 'number');

    const backupRes = await reqJson(ctx.baseUrl, '/api/admin/system-health/backup', {
      user: OWNER_USER,
    });
    assert.equal(backupRes.status, 200);
    const exportedSnapshot = backupRes.data.snapshot;

    const restoreUnconfirmed = await reqJson(ctx.baseUrl, '/api/admin/system-health/restore', {
      method: 'POST',
      user: OWNER_USER,
      body: { snapshot: exportedSnapshot, confirmed: false },
    });
    assert.equal(restoreUnconfirmed.status, 400);

    const restoreConfirmed = await reqJson(ctx.baseUrl, '/api/admin/system-health/restore', {
      method: 'POST',
      user: OWNER_USER,
      body: { snapshot: exportedSnapshot, confirmed: true },
    });
    assert.equal(restoreConfirmed.status, 200);
    assert.ok(restoreConfirmed.data.booksCount >= 1);

    // Platform settings update reflects in /api/platform/status
    const settingsRes = await reqJson(ctx.baseUrl, '/api/admin/platform-settings', {
      method: 'PATCH',
      user: OWNER_USER,
      body: {
        maintenanceMode: true,
        maintenanceMessage: 'Scheduled database compaction window.',
        announcements: [
          {
            id: 'ann-1',
            title: 'Notice',
            message: 'Translation servers upgrading.',
            severity: 'info',
            startsAt: '',
            endsAt: '',
            isActive: true,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    assert.equal(settingsRes.status, 200);

    const publicStatus = await reqJson(ctx.baseUrl, '/api/platform/status', {});
    assert.equal(publicStatus.status, 200);
    assert.equal(publicStatus.data.maintenanceMode, true);
    assert.equal(publicStatus.data.announcements.length, 1);

    // Public abuse report -> moderator resolves
    const abuseRes = await reqJson(ctx.baseUrl, '/api/reports/abuse', {
      method: 'POST',
      user: REGULAR_USER,
      body: { targetType: 'book', targetId: 'book-1', reason: 'Spam comments', details: 'Testing abuse flow' },
    });
    assert.equal(abuseRes.status, 201);

    const resolveAbuse = await reqJson(
      ctx.baseUrl,
      `/api/admin/abuse-reports/${abuseRes.data.report.id}/resolve`,
      {
        method: 'POST',
        user: OWNER_USER,
        body: { status: 'resolved', resolutionNote: 'Cleaned up entry' },
      }
    );
    assert.equal(resolveAbuse.status, 200);
    assert.equal(resolveAbuse.data.abuseReports[0].status, 'resolved');
  } finally {
    if (prevStripeKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevStripeKey;
    if (prevStripeWebhook === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = prevStripeWebhook;
    await ctx.close();
  }
});
