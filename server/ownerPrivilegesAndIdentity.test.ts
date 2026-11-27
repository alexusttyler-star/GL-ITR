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
import { createApiRouter } from './routes/api';

function mockAuthFromHeader(req: Request, _res: Response, next: NextFunction) {
  const raw = req.headers['x-test-user'];
  if (typeof raw === 'string' && raw.trim()) {
    req.firebaseUser = JSON.parse(raw) as VerifiedFirebaseUser;
  }
  next();
}

async function createTestServer() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-owner-id-test-'));
  const dbPath = path.join(dir, 'db.json');
  const repo = new JsonFileRepository(dbPath);
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(mockAuthFromHeader);
  app.use('/api/admin', createAdminRouter(repo));
  app.use('/api', createApiRouter(repo));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  return {
    repo,
    baseUrl,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await fs.rm(dir, { recursive: true, force: true });
    },
  };
}

async function reqJson<T = Record<string, any>>(
  baseUrl: string,
  urlPath: string,
  options: {
    method?: string;
    user?: VerifiedFirebaseUser | null;
    clientId?: string;
    body?: unknown;
  } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.user) {
    headers['x-test-user'] = JSON.stringify(options.user);
  }
  if (options.clientId) {
    headers['x-glitr-client-id'] = options.clientId;
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

const OWNER_USER: VerifiedFirebaseUser = {
  uid: 'owner-uid',
  email: 'Alexus.T.Tyler@gmail.com',
  emailVerified: true,
  name: 'Alexus T. Tyler',
  picture: null,
  signInProvider: 'password',
};

const READER_PROMOTED_ADMIN: VerifiedFirebaseUser = {
  uid: 'admin-user-1',
  email: 'staff-admin@example.org',
  emailVerified: true,
  name: 'Staff Admin Real Name',
  picture: null,
  signInProvider: 'password',
};

const READER_USER: VerifiedFirebaseUser = {
  uid: 'reader-regular-1',
  email: 'jane.doe.private@example.org',
  emailVerified: true,
  name: 'Jane Legal Name',
  picture: null,
  signInProvider: 'password',
};

test('Owner and promoted admin receive unlimited tokens and Patron tier without depleting meter', async () => {
  const ctx = await createTestServer();
  try {
    // 1. Verified server owner starts with unlimitedTokens & patron tier
    const ownerWalletRes = await reqJson<{ wallet: any }>(ctx.baseUrl, '/api/wallet', {
      user: OWNER_USER,
    });
    assert.equal(ownerWalletRes.status, 200);
    assert.equal(ownerWalletRes.data.wallet.unlimitedTokens, true);
    assert.equal(ownerWalletRes.data.wallet.unlimitedReason, 'owner');
    assert.equal(ownerWalletRes.data.wallet.paidTier, 'patron');

    // 2. Regular reader remains metered
    const readerWalletRes = await reqJson<{ wallet: any }>(ctx.baseUrl, '/api/wallet', {
      user: READER_USER,
    });
    assert.equal(readerWalletRes.status, 200);
    assert.equal(readerWalletRes.data.wallet.unlimitedTokens, false);
    assert.equal(readerWalletRes.data.wallet.paidTier, 'free');

    // 3. Promote another user to admin via owner and verify admin also gets unlimitedTokens
    await reqJson(ctx.baseUrl, '/api/auth/session', { user: READER_PROMOTED_ADMIN });
    const promoteRes = await reqJson(
      ctx.baseUrl,
      `/api/admin/users/${READER_PROMOTED_ADMIN.uid}/role`,
      {
        method: 'PATCH',
        user: OWNER_USER,
        body: { role: 'admin' },
      }
    );
    assert.equal(promoteRes.status, 200);

    const adminWalletRes = await reqJson<{ wallet: any }>(ctx.baseUrl, '/api/wallet', {
      user: READER_PROMOTED_ADMIN,
    });
    assert.equal(adminWalletRes.status, 200);
    assert.equal(adminWalletRes.data.wallet.unlimitedTokens, true);
    assert.equal(adminWalletRes.data.wallet.unlimitedReason, 'admin');
    assert.equal(adminWalletRes.data.wallet.paidTier, 'patron');

    // 4. Owner can submit and repeatedly Gold-vote on a request without running out of coins
    const submitRes = await reqJson<{ request: any }>(ctx.baseUrl, '/api/requests', {
      method: 'POST',
      user: OWNER_USER,
      body: {
        title: 'Test Chronicle of Starlight',
        author: 'A. Scribe',
        sourceLanguage: 'zh',
        category: 'Historical & Philosophy',
        summary: 'A scholarly test novel.',
      },
    });
    assert.equal(submitRes.status, 201);
    const reqId = submitRes.data.request.id;

    for (let i = 0; i < 6; i += 1) {
      const voteRes = await reqJson<{ wallet: any }>(
        ctx.baseUrl,
        `/api/requests/${reqId}/vote`,
        {
          method: 'POST',
          user: OWNER_USER,
          body: { coinType: 'gold', amount: 5 },
        }
      );
      assert.equal(voteRes.status, 200);
      assert.equal(voteRes.data.wallet.unlimitedTokens, true);
    }

    const booksRes = await reqJson<{ books: any[] }>(ctx.baseUrl, '/api/books', {
      user: OWNER_USER,
    });
    const seedBook = booksRes.data.books.find((b) => b.id === 'book-rain-pavilion');
    assert.ok(seedBook);
    const seedChapterId = seedBook.progress.chapterId;

    // 5. Owner can send high-cost Golden Coin virtual gifts without balance exhaustion
    for (let i = 0; i < 3; i += 1) {
      const giftRes = await reqJson<{ transaction: any; wallet: any }>(
        ctx.baseUrl,
        '/api/gifts/send',
        {
          method: 'POST',
          user: OWNER_USER,
          body: {
            recipientType: 'user',
            recipientId: READER_USER.uid,
            recipientName: 'Lantern Reader',
            giftId: 'imperial-seal',
            message: 'Great curation!',
            idempotencyKey: `owner-gift-${i}`,
            contextBookId: 'book-rain-pavilion',
          },
        }
      );
      assert.equal(giftRes.status, 201);
      assert.equal(giftRes.data.wallet.unlimitedTokens, true);
    }

    // 6. Owner recrawl quota is unlimited
    const recrawlRes = await reqJson<{ quota: any }>(
      ctx.baseUrl,
      `/api/books/book-rain-pavilion/chapters/${seedChapterId}/recrawl-status`,
      { user: OWNER_USER }
    );
    assert.equal(recrawlRes.status, 200);
    assert.equal(recrawlRes.data.quota.unlimited, true);
    assert.equal(recrawlRes.data.quota.allowed, true);
  } finally {
    await ctx.close();
  }
});

test('Public identity hides real name & email by default across session, requests, comments, and chat', async () => {
  const ctx = await createTestServer();
  try {
    // 1. Default session hides legal name and email prefix
    const sessionRes = await reqJson<{ identity: any; publicDisplayName: string }>(
      ctx.baseUrl,
      '/api/auth/session',
      { user: READER_USER }
    );
    assert.equal(sessionRes.status, 200);
    assert.equal(sessionRes.data.identity.hideRealName, true);
    assert.ok(!sessionRes.data.publicDisplayName.includes('Jane'));
    assert.ok(!sessionRes.data.publicDisplayName.toLowerCase().includes('doe'));
    assert.ok(!sessionRes.data.publicDisplayName.includes('@example.org'));

    // 2. Posting a novel request uses anonymous public handle, never real name
    const reqRes = await reqJson<{ request: any }>(ctx.baseUrl, '/api/requests', {
      method: 'POST',
      user: READER_USER,
      body: {
        title: 'Whispering Bamboo Bridge',
        author: 'Anon Poet',
        sourceLanguage: 'ja',
        category: 'Mystery & Archive',
        summary: 'Testing privacy defaults on submissions.',
      },
    });
    assert.equal(reqRes.status, 201);
    assert.ok(!reqRes.data.request.submittedByName.includes('Jane'));
    assert.ok(!reqRes.data.request.submittedByName.includes('jane.doe.private'));

    // 3. Updating pseudonym, username, and epitaph updates publicDisplayName safely
    const updateRes = await reqJson<{ identity: any; publicDisplayName: string }>(
      ctx.baseUrl,
      '/api/account/identity',
      {
        method: 'PUT',
        user: READER_USER,
        body: {
          username: 'bamboo.lantern',
          pseudonym: 'Ink Scribe',
          epitaph: 'Translating rain notes at midnight.',
          identityMode: 'pseudonym',
          hideRealName: true,
        },
      }
    );
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.identity.username, 'bamboo.lantern');
    assert.equal(updateRes.data.identity.pseudonym, 'Ink Scribe');
    assert.equal(updateRes.data.identity.epitaph, 'Translating rain notes at midnight.');
    assert.equal(updateRes.data.publicDisplayName, 'Ink Scribe');

    // 4. Duplicate username claimed by another user returns 409 Conflict
    const dupRes = await reqJson<{ error: string }>(ctx.baseUrl, '/api/account/identity', {
      method: 'PUT',
      user: OWNER_USER,
      body: {
        username: 'bamboo.lantern',
      },
    });
    assert.equal(dupRes.status, 409);
    assert.match(dupRes.data.error, /already claimed/i);

    const booksRes = await reqJson<{ books: any[] }>(ctx.baseUrl, '/api/books', {
      user: READER_USER,
    });
    const seedBook = booksRes.data.books.find((b) => b.id === 'book-rain-pavilion');
    assert.ok(seedBook);

    // 5. Posting a page comment, review, reply, and bubble chat message uses pseudonym & never exposes real name/email
    const commentRes = await reqJson<{ comment: any }>(
      ctx.baseUrl,
      '/api/books/book-rain-pavilion/comments',
      {
        method: 'POST',
        user: READER_USER,
        body: {
          chapterId: seedBook.progress.chapterId,
          targetType: 'page',
          kind: 'comment',
          text: 'Loving this quiet courtyard imagery.',
        },
      }
    );
    assert.equal(commentRes.status, 201);
    assert.equal(commentRes.data.comment.authorName, 'Ink Scribe');

    const reviewRes = await reqJson<{ comment: any }>(
      ctx.baseUrl,
      '/api/books/book-rain-pavilion/comments',
      {
        method: 'POST',
        user: READER_USER,
        body: {
          chapterId: seedBook.progress.chapterId,
          targetType: 'page',
          kind: 'review',
          rating: 5,
          text: 'Masterful pacing and lush prose.',
        },
      }
    );
    assert.equal(reviewRes.status, 201);
    assert.equal(reviewRes.data.comment.authorName, 'Ink Scribe');

    const replyRes = await reqJson<{ comment: any }>(
      ctx.baseUrl,
      `/api/books/book-rain-pavilion/comments/${commentRes.data.comment.id}/replies`,
      {
        method: 'POST',
        user: READER_USER,
        body: { text: 'Adding a follow-up note on stanza two.' },
      }
    );
    assert.equal(replyRes.status, 201);
    assert.equal(replyRes.data.comment.replies[0].authorName, 'Ink Scribe');

    const overviewRes = await reqJson<{ groups: any[] }>(ctx.baseUrl, '/api/community/overview', {
      user: READER_USER,
    });
    assert.equal(overviewRes.status, 200);
    assert.ok(overviewRes.data.groups.length > 0);
    const publicGroupId = overviewRes.data.groups.find((g) => g.visibility === 'public')?.id || overviewRes.data.groups[0].id;
    await reqJson(ctx.baseUrl, `/api/community/groups/${publicGroupId}/join`, {
      method: 'POST',
      user: READER_USER,
      body: {},
    });
    const chatRes = await reqJson<{ message: any }>(
      ctx.baseUrl,
      `/api/community/groups/${publicGroupId}/messages`,
      {
        method: 'POST',
        user: READER_USER,
        body: { text: 'Hello from the reading lounge!' },
      }
    );
    assert.equal(chatRes.status, 201);
    assert.equal(chatRes.data.message.senderName, 'Ink Scribe');

    // 6. Changing pseudonym retroactively updates existing chat messages, comments, reviews, and replies
    const renameRes = await reqJson<{ identity: any; publicDisplayName: string }>(
      ctx.baseUrl,
      '/api/account/identity',
      {
        method: 'PUT',
        user: READER_USER,
        body: {
          pseudonym: 'Midnight Owl',
          identityMode: 'pseudonym',
          hideRealName: true,
        },
      }
    );
    assert.equal(renameRes.status, 200);
    assert.equal(renameRes.data.publicDisplayName, 'Midnight Owl');

    const refreshedComments = await reqJson<{ comments: any[] }>(
      ctx.baseUrl,
      `/api/books/book-rain-pavilion/comments?chapterId=${seedBook.progress.chapterId}`,
      { user: READER_USER }
    );
    const readerComments = refreshedComments.data.comments.filter(
      (c) => c.authorUid === READER_USER.uid
    );
    assert.ok(readerComments.length >= 2);
    for (const c of readerComments) {
      assert.equal(c.authorName, 'Midnight Owl');
      assert.ok(!c.authorName.includes('Jane'));
      for (const r of c.replies) {
        if (r.authorUid === READER_USER.uid) {
          assert.equal(r.authorName, 'Midnight Owl');
        }
      }
    }

    const refreshedChat = await reqJson<{ messages: any[] }>(
      ctx.baseUrl,
      `/api/community/groups/${publicGroupId}/messages`,
      { user: READER_USER }
    );
    const readerMsg = refreshedChat.data.messages.find(
      (m) => m.id === chatRes.data.message.id
    );
    assert.equal(readerMsg.senderName, 'Midnight Owl');
  } finally {
    await ctx.close();
  }
});
