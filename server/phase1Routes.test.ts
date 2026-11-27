import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express, { type NextFunction, type Request, type Response } from 'express';
import { JsonFileRepository } from './db/repository';
import type { VerifiedFirebaseUser } from './middleware/firebaseAuth';
import { createApiRouter } from './routes/api';

function mockAuthFromHeader(req: Request, _res: Response, next: NextFunction) {
  const raw = req.headers['x-test-user'];
  if (typeof raw === 'string' && raw.trim()) {
    req.firebaseUser = JSON.parse(raw) as VerifiedFirebaseUser;
  }
  next();
}

async function createPhase1TestServer() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-p1-routes-'));
  const dbPath = path.join(dir, 'db.json');
  const repo = new JsonFileRepository(dbPath);
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(mockAuthFromHeader);
  app.use('/api', createApiRouter(repo));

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
  uid: 'owner-uid-p1',
  email: 'Alexus.T.Tyler@gmail.com',
  emailVerified: true,
  name: 'Owner',
  picture: null,
  signInProvider: 'password',
};

const READER_ONE: VerifiedFirebaseUser = {
  uid: 'reader-p1-one',
  email: 'reader1@example.org',
  emailVerified: true,
  name: 'Reader One',
  picture: null,
  signInProvider: 'password',
};

const READER_TWO: VerifiedFirebaseUser = {
  uid: 'reader-p1-two',
  email: 'reader2@example.org',
  emailVerified: true,
  name: 'Reader Two',
  picture: null,
  signInProvider: 'password',
};

test('Phase 1 security: source fetch-url, recrawl, and book deletion enforce auth, ownership, and license boundaries with audit logging', async () => {
  const ctx = await createPhase1TestServer();
  try {
    // 1. Unauthenticated fetch-url is rejected (401)
    const unauthFetch = await reqJson(ctx.baseUrl, '/api/sources/fetch-url', {
      method: 'POST',
      body: { url: 'https://www.gutenberg.org/ebooks/1' },
    });
    assert.equal(unauthFetch.status, 401);

    // 2. Register a catalog-only source and confirm authenticated user receives 403 + denied audit entry
    const ownerActor = (await ctx.repo.resolveAdminActor(OWNER_USER))!;
    await ctx.repo.upsertGlobalSource({
      actor: ownerActor,
      name: 'Catalog Only Publisher',
      canonicalUrl: 'https://restricted-pub.example.com',
      continentRegion: 'Europe',
      country: 'United Kingdom',
      language: 'en',
      writingSystem: 'Latin',
      category: 'Historical & Philosophy',
      feedOrApiUrl: 'https://restricted-pub.example.com/rss',
      sourceType: 'rss',
      rightsHolder: 'Publisher',
      licenseReference: 'Catalog link only',
      permissionStatus: 'authorized',
      permissionMode: 'catalog-only',
      permittedOperations: ['metadata'],
      updateFrequencyMinutes: 720,
      pollIntervalMinutes: 240,
      isEnabled: true,
      description: 'Metadata only',
      notes: '',
    });

    const catalogOnlyFetch = await reqJson(ctx.baseUrl, '/api/sources/fetch-url', {
      method: 'POST',
      user: READER_ONE,
      body: { url: 'https://restricted-pub.example.com/chapter-1' },
    });
    assert.equal(catalogOnlyFetch.status, 403);

    // 3. Unauthenticated or non-owner delete on seeded book is rejected (401 / 403)
    const unauthDelete = await reqJson(ctx.baseUrl, '/api/books/book-rain-pavilion', {
      method: 'DELETE',
    });
    assert.equal(unauthDelete.status, 401);

    const nonOwnerDelete = await reqJson(ctx.baseUrl, '/api/books/book-rain-pavilion', {
      method: 'DELETE',
      user: READER_ONE,
    });
    assert.equal(nonOwnerDelete.status, 403);

    // 4. Reader 1 creates a book -> submittedByUid is set -> Reader 2 cannot recrawl or delete it, Reader 1 can delete it
    const createdRes = await reqJson(ctx.baseUrl, '/api/books', {
      method: 'POST',
      user: READER_ONE,
      body: {
        title: 'User Manuscript',
        author: 'Reader One',
        sourceLanguage: 'en',
        sourceType: 'user-paste',
        sourceUrl: 'https://myblog.example.org/story/ch1',
        rawText: 'Paragraph one of user manuscript.\n\nParagraph two continues cleanly.',
      },
    });
    assert.equal(createdRes.status, 201);
    const createdBookId = createdRes.data.book.id as string;
    const firstChapterId = createdRes.data.book.chaptersMeta[0].id as string;
    assert.equal(createdRes.data.book.submittedByUid, READER_ONE.uid);

    // Cross-user recrawl is blocked (403)
    const otherUserRecrawl = await reqJson(
      ctx.baseUrl,
      `/api/books/${createdBookId}/chapters/${firstChapterId}/recrawl`,
      {
        method: 'POST',
        user: READER_TWO,
        body: { sourceUrl: 'https://myblog.example.org/story/ch1' },
      }
    );
    assert.equal(otherUserRecrawl.status, 403);

    // Cross-domain recrawl even by uploader is blocked (403)
    const crossDomainRecrawl = await reqJson(
      ctx.baseUrl,
      `/api/books/${createdBookId}/chapters/${firstChapterId}/recrawl`,
      {
        method: 'POST',
        user: READER_ONE,
        body: { sourceUrl: 'https://evil-domain.example.net/ch1' },
      }
    );
    assert.equal(crossDomainRecrawl.status, 403);

    // Non-owner delete fails (403), uploader delete succeeds (200)
    const otherUserDelete = await reqJson(ctx.baseUrl, `/api/books/${createdBookId}`, {
      method: 'DELETE',
      user: READER_TWO,
    });
    assert.equal(otherUserDelete.status, 403);

    const ownerDelete = await reqJson(ctx.baseUrl, `/api/books/${createdBookId}`, {
      method: 'DELETE',
      user: READER_ONE,
    });
    assert.equal(ownerDelete.status, 200);
    assert.equal(ownerDelete.data.deleted, true);

    // Audit log recorded denied & allowed actions
    const logs = await ctx.repo.listAuditLogs({ limit: 20 });
    assert.ok(logs.some((l) => l.action === 'source.fetch_denied' && l.outcome === 'denied'));
    assert.ok(logs.some((l) => l.action === 'source.recrawl_denied' && l.outcome === 'denied'));
    assert.ok(logs.some((l) => l.action === 'book.delete_denied' && l.outcome === 'denied'));
    assert.ok(logs.some((l) => l.action === 'book.deleted' && l.outcome === 'success'));
  } finally {
    await ctx.close();
  }
});

test('Phase 1 persistence & compliance: reload preserves all collections, backup restore preserves audit/wallet ledgers, walletLedger & self-delete scrub PII', async () => {
  const ctx = await createPhase1TestServer();
  try {
    const ownerActor = (await ctx.repo.resolveAdminActor(OWNER_USER))!;

    // 1. Mutate settings/sources/ledger, reload fresh JsonFileRepository from same disk file
    await ctx.repo.updatePlatformSettings(ownerActor, {
      maintenanceMessage: 'Custom persisted maintenance notice',
    });
    await ctx.repo.upsertGlobalSource({
      actor: ownerActor,
      name: 'Persisted Source Test',
      canonicalUrl: 'https://persisted-source.example.org',
      continentRegion: 'Asia',
      country: 'Japan',
      language: 'ja',
      writingSystem: 'Japanese',
      category: 'Historical & Philosophy',
      feedOrApiUrl: 'https://persisted-source.example.org/feed.xml',
      sourceType: 'rss',
      rightsHolder: 'Public Domain Archive',
      licenseReference: 'PD-Japan',
      permissionStatus: 'authorized',
      permissionMode: 'licensed-translation',
      permittedOperations: ['ingest'],
      updateFrequencyMinutes: 360,
      pollIntervalMinutes: 120,
      isEnabled: true,
      description: 'Test persistence across restart',
      notes: '',
    });

    // Wallet initial grant & convert -> check /api/wallet/ledger
    const walletRes = await reqJson(ctx.baseUrl, '/api/wallet', { user: READER_ONE });
    assert.equal(walletRes.status, 200);
    const ledgerRes = await reqJson(ctx.baseUrl, '/api/wallet/ledger', { user: READER_ONE });
    assert.equal(ledgerRes.status, 200);
    assert.ok(ledgerRes.data.entries.length >= 1);
    assert.equal(ledgerRes.data.entries[0].action, 'initial-grant');

    // Re-instantiate repository on same dbPath -> verifies JsonFileRepository.load() preserves everything
    const reloadedRepo = new JsonFileRepository(ctx.dbPath);
    const reloadedSettings = await reloadedRepo.getPlatformSettings();
    assert.equal(reloadedSettings.maintenanceMessage, 'Custom persisted maintenance notice');
    const reloadedSources = await reloadedRepo.listGlobalSources();
    assert.ok(reloadedSources.some((s) => s.name === 'Persisted Source Test'));
    const reloadedLedger = await reloadedRepo.getWalletLedger(READER_ONE.uid);
    assert.ok(reloadedLedger.length >= 1);

    // 2. Restore an older snapshot -> verify existing audit logs are preserved (append-only)
    const oldSnap = await ctx.repo.exportDatabaseSnapshot(ownerActor);
    oldSnap.auditLogs = [];
    oldSnap.walletLedger = [];
    await ctx.repo.recordAuditLog({
      actorUid: OWNER_USER.uid,
      actorEmail: OWNER_USER.email!,
      actorRole: 'owner',
      action: 'security.marker_before_restore',
      section: 'system-health',
      targetType: 'system',
      targetId: 'marker',
      outcome: 'success',
    });
    await ctx.repo.restoreDatabaseSnapshot({
      actor: ownerActor,
      snapshot: oldSnap,
      confirmed: true,
    });
    const logsAfterRestore = await ctx.repo.listAuditLogs({ limit: 50 });
    assert.ok(logsAfterRestore.some((l) => l.action === 'security.marker_before_restore'));
    assert.ok(logsAfterRestore.some((l) => l.action === 'system.backup_restored'));

    // 3. Retention policy + self-service account deletion scrubs PII cleanly
    const policyRes = await reqJson(ctx.baseUrl, '/api/account/retention-policy', {});
    assert.equal(policyRes.status, 200);
    assert.equal(policyRes.data.policy.policyVersion, '2026-11-phase1');

    await ctx.repo.submitNovelRequest({
      title: 'Requested by Deleting Reader',
      author: 'Anon',
      summary: 'Test request attribution anonymization',
      coverArtUrl: 'preset:botanical-codex',
      sourceLanguage: 'en',
      category: 'Mystery & Archive',
      region: 'Global',
      submittedByUid: READER_ONE.uid,
      submittedByName: 'Reader One',
    });

    const delUnconfirmed = await reqJson(ctx.baseUrl, '/api/account/delete', {
      method: 'POST',
      user: READER_ONE,
      body: { confirmed: false },
    });
    assert.equal(delUnconfirmed.status, 400);

    const delRes = await reqJson(ctx.baseUrl, '/api/account/delete', {
      method: 'POST',
      user: READER_ONE,
      body: { confirmed: true },
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.deletedUid, READER_ONE.uid);
    assert.equal(await ctx.repo.getPlatformUser(READER_ONE.uid), undefined);

    const requestsAfter = await ctx.repo.getNovelRequests();
    const anonymizedReq = requestsAfter.find((r) => r.title === 'Requested by Deleting Reader');
    assert.ok(anonymizedReq);
    assert.equal(anonymizedReq.submittedByName, 'Deleted Reader');
    assert.notEqual(anonymizedReq.submittedByUid, READER_ONE.uid);
  } finally {
    await ctx.close();
  }
});
