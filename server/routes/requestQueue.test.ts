import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  BOOTSTRAPPED_OWNER_EMAIL,
  isVerifiedBootstrappedOwner,
  verifyFirebaseJwtWithCerts,
} from '../middleware/firebaseAuth';
import { JsonFileRepository } from '../db/repository';
import { TranslationEngine } from '../translation/engine';

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signMockFirebaseJwt(params: {
  privateKey: string;
  kid: string;
  projectId: string;
  sub: string;
  email: string;
  emailVerified: boolean;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', kid: params.kid, typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      aud: params.projectId,
      iss: `https://securetoken.google.com/${params.projectId}`,
      sub: params.sub,
      email: params.email,
      email_verified: params.emailVerified,
      auth_time: nowSec - 10,
      iat: nowSec - 10,
      exp: nowSec + 3600,
      firebase: { sign_in_provider: 'google.com' },
    })
  );
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  signer.end();
  const signature = toBase64Url(signer.sign(params.privateKey));
  return `${header}.${payload}.${signature}`;
}

test('admin authorization distinguishes verified owner, approved publisher, unverified email, and standard reader', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-admin-test-'));
  const repo = new JsonFileRepository(path.join(tmpDir, 'db.json'));

  try {
    const ownerJwt = signMockFirebaseJwt({
      privateKey,
      kid: 'kid-1',
      projectId: 'lyrical-factor-4flln',
      sub: 'owner-uid',
      email: BOOTSTRAPPED_OWNER_EMAIL,
      emailVerified: true,
    });
    const verifiedOwner = verifyFirebaseJwtWithCerts(ownerJwt, {
      projectId: 'lyrical-factor-4flln',
      certsByKid: { 'kid-1': publicKey },
    });
    assert.equal(isVerifiedBootstrappedOwner(verifiedOwner), true);
    assert.equal(await repo.isApprovedAdmin(verifiedOwner.email, verifiedOwner.uid), true);

    const unverifiedOwnerJwt = signMockFirebaseJwt({
      privateKey,
      kid: 'kid-1',
      projectId: 'lyrical-factor-4flln',
      sub: 'owner-uid',
      email: BOOTSTRAPPED_OWNER_EMAIL,
      emailVerified: false,
    });
    const unverifiedOwner = verifyFirebaseJwtWithCerts(unverifiedOwnerJwt, {
      projectId: 'lyrical-factor-4flln',
      certsByKid: { 'kid-1': publicKey },
    });
    assert.equal(isVerifiedBootstrappedOwner(unverifiedOwner), false);

    // Non-admin user is rejected until added by an admin
    assert.equal(await repo.isApprovedAdmin('translator@example.com', 'uid-2'), false);
    await repo.addApprovedAdmin({
      email: 'translator@example.com',
      displayName: 'Lead Translator',
      addedByEmail: BOOTSTRAPPED_OWNER_EMAIL,
    });
    assert.equal(await repo.isApprovedAdmin('translator@example.com', 'uid-2'), true);

    // Bootstrapped owner cannot be removed
    await assert.rejects(
      () => repo.removeApprovedAdmin(BOOTSTRAPPED_OWNER_EMAIL),
      /cannot be removed/i
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('end-to-end novel request queue, daily goal -> 100 silver -> 1 gold vote, AI translate & publish', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-queue-e2e-'));
  const repo = new JsonFileRepository(path.join(tmpDir, 'db.json'));
  const engine = new TranslationEngine();

  try {
    const uid = 'reader-test-1';

    // 1. User submits a novel request with cover art, name, author, summary + chapter 1
    const submitted = await repo.submitNovelRequest({
      title: 'Moonlit Tea Covenant',
      author: 'S. Hoshino',
      summary: 'Two scribes decipher forgotten harbor ledgers beneath lantern eaves.',
      coverArtUrl: 'preset:botanical-codex',
      sourceLanguage: 'zh',
      category: 'Mystery & Archive',
      region: 'East Asia',
      submittedByUid: uid,
      submittedByName: 'Reader One',
      sampleChapterTitle: 'Chapter 1: Harbor Ledger',
      sampleRawText: '夜雨落在青瓦檐上，石阶被浸得发亮。\n\n「不必惊慌，先用听风诀探查西侧石壁。」',
    });
    assert.equal(submitted.status, 'queued');
    assert.equal(submitted.priorityScore, 0);

    // 2. Claim daily reading goal (+25 silver onto 75 starter silver = 100 silver)
    const { wallet: initWallet, goals } = await repo.getWalletAndGoals(uid);
    assert.equal(initWallet.silverCoins, 75);
    assert.equal(goals.find((g) => g.id === 'daily-reading')?.completed, true);

    const afterClaim = await repo.claimDailyGoal(uid, 'daily-reading');
    assert.equal(afterClaim.silverAwarded, 25);
    assert.equal(afterClaim.wallet.silverCoins, 100);

    // 3. Convert 100 Silver Coins -> 1 Golden Coin
    const afterConvert = await repo.convertWalletSilverToGold(uid, 1);
    assert.equal(afterConvert.silverSpent, 100);
    assert.equal(afterConvert.goldGained, 1);
    assert.equal(afterConvert.wallet.silverCoins, 0);
    assert.equal(afterConvert.wallet.goldCoins, 3);

    // 4. Cast Golden Coin vote on submitted novel request (+100 priority points)
    const afterVote = await repo.voteNovelRequest(uid, submitted.id, 'gold', 3);
    assert.equal(afterVote.wallet.goldCoins, 0);
    assert.equal(afterVote.request.goldVotes, 3);
    assert.equal(afterVote.request.priorityScore, 300);

    // 5. Admin runs server-side translation & publishes to Library
    const srcChapter = submitted.sourceChapters[0];
    const translation = await engine.translate(
      {
        bookId: submitted.id,
        chapterId: srcChapter.id,
        sourceLanguage: 'zh',
        targetLanguage: 'en',
        style: 'literary',
        paragraphs: [
          {
            id: `${srcChapter.id}-p-1`,
            index: 0,
            text: '夜雨落在青瓦檐上，石阶被浸得发亮。',
            isDialogue: false,
          },
        ],
        glossaryEntries: [],
      },
      'mock-translator'
    );

    await repo.updateNovelRequestAdmin(submitted.id, {
      status: 'translated-review',
      translatedChapters: [
        {
          chapterNumber: 1,
          title: srcChapter.title,
          providerId: translation.providerId,
          providerLabel: translation.providerLabel,
          isMock: translation.isMock,
          translatedAt: new Date().toISOString(),
          paragraphs: translation.items.map((item) => ({
            paragraphIndex: item.paragraphIndex,
            originalText: item.originalText,
            translatedText: item.translatedText,
            isDialogue: false,
          })),
        },
      ],
    });

    const published = await repo.publishNovelRequest(submitted.id, {
      activeProviderId: 'mock-translator',
    });
    assert.ok(published);
    assert.equal(published.request.status, 'published');
    assert.equal(published.book.title, 'Moonlit Tea Covenant');
    assert.equal(published.book.coverArtUrl, 'preset:botanical-codex');

    const books = await repo.getBooks();
    assert.equal(books.some((b) => b.id === published.book.id), true);

    const libraryState = await repo.getUserLibraryState(uid);
    assert.equal(
      libraryState.shelves.some(
        (entry) => entry.bookId === published.book.id && entry.shelf === 'want-to-read'
      ),
      true
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
