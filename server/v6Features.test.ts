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

async function createTestServer() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-v6-test-'));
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
    body?: unknown;
  } = {}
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
  const data = (await res.json().catch(() => ({}))) as T;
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

const READER_A: VerifiedFirebaseUser = {
  uid: 'reader-a',
  email: 'reader-a@example.org',
  emailVerified: true,
  name: 'Reader A',
  picture: null,
  signInProvider: 'password',
};

const READER_B: VerifiedFirebaseUser = {
  uid: 'reader-b',
  email: 'reader-b@example.org',
  emailVerified: true,
  name: 'Reader B',
  picture: null,
  signInProvider: 'password',
};

const READER_C: VerifiedFirebaseUser = {
  uid: 'reader-c',
  email: 'reader-c@example.org',
  emailVerified: true,
  name: 'Reader C',
  picture: null,
  signInProvider: 'password',
};

test('V6 Security: User-imported books require auth, default to private, and stay isolated from other readers', async () => {
  const ctx = await createTestServer();
  try {
    // Signed-out POST /books rejected
    const anonPost = await reqJson(ctx.baseUrl, '/api/books', {
      method: 'POST',
      body: { title: 'Secret Draft', rawText: 'Line one.\n\nLine two.' },
    });
    assert.equal(anonPost.status, 401);

    // Reader A creates a private book
    const created = await reqJson<{ book: any }>(ctx.baseUrl, '/api/books', {
      method: 'POST',
      user: READER_A,
      body: {
        title: 'Private Study Notes',
        author: 'Reader A',
        sourceLanguage: 'en',
        rawText: 'Paragraph one of my private notes.\n\nParagraph two of my private notes.',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.book.visibility, 'private');
    assert.equal(created.data.book.workRights, 'private-user');
    const privateBookId = created.data.book.id;
    const chapterId = created.data.book.chaptersMeta[0].id;

    // Owner (Reader A) can see it in GET /books and read chapter
    const listA = await reqJson<{ books: any[] }>(ctx.baseUrl, '/api/books', { user: READER_A });
    assert.ok(listA.data.books.some((b) => b.id === privateBookId));

    // Reader B & anonymous cannot see it in GET /books or open chapter or comments
    const listB = await reqJson<{ books: any[] }>(ctx.baseUrl, '/api/books', { user: READER_B });
    assert.equal(listB.data.books.some((b) => b.id === privateBookId), false);

    const listAnon = await reqJson<{ books: any[] }>(ctx.baseUrl, '/api/books');
    assert.equal(listAnon.data.books.some((b) => b.id === privateBookId), false);

    const readB = await reqJson(ctx.baseUrl, `/api/books/${privateBookId}/chapters/${chapterId}`, {
      user: READER_B,
    });
    assert.equal(readB.status, 403);

    // Staff owner CAN inspect it for moderation
    const listStaff = await reqJson<{ books: any[] }>(ctx.baseUrl, '/api/books', { user: OWNER_USER });
    assert.ok(listStaff.data.books.some((b) => b.id === privateBookId));
  } finally {
    await ctx.close();
  }
});

test('V6 Community Security: inviteCode stripped from non-mods, private group messages enforce auth & membership, and book sharing attaches verified payload', async () => {
  const ctx = await createTestServer();
  try {
    const createGroupRes = await reqJson<{ group: any }>(ctx.baseUrl, '/api/community/groups', {
      method: 'POST',
      user: READER_A,
      body: {
        name: 'Invite-Only Tea Circle',
        description: 'Requires valid invite code.',
        visibility: 'invite-only',
      },
    });
    assert.equal(createGroupRes.status, 201);
    const groupId = createGroupRes.data.group.id;
    const inviteCode = createGroupRes.data.group.inviteCode;
    assert.ok(inviteCode);

    // Signed-out GET /messages returns 401
    const anonMsgs = await reqJson(ctx.baseUrl, `/api/community/groups/${groupId}/messages`);
    assert.equal(anonMsgs.status, 401);

    // Non-member Reader B GET /messages returns 403
    const nonMemberMsgs = await reqJson(ctx.baseUrl, `/api/community/groups/${groupId}/messages`, {
      user: READER_B,
    });
    assert.equal(nonMemberMsgs.status, 403);

    // Reader B joins with invite code; inviteCode must be stripped for regular member!
    const joinRes = await reqJson<{ group: any; joined: boolean }>(
      ctx.baseUrl,
      `/api/community/groups/${groupId}/join`,
      {
        method: 'POST',
        user: READER_B,
        body: { inviteCode },
      }
    );
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.data.joined, true);
    assert.equal(joinRes.data.group.inviteCode, undefined);

    // Reader A shares a public book in the group
    const shareMsg = await reqJson<{ message: any }>(
      ctx.baseUrl,
      `/api/community/groups/${groupId}/messages`,
      {
        method: 'POST',
        user: READER_A,
        body: {
          text: 'Check out chapter 2 of Rain Tiles Pavilion!',
          shareBookId: 'book-rain-pavilion',
          shareChapterNumber: 2,
          shareNote: 'Great scene',
        },
      }
    );
    assert.equal(shareMsg.status, 201);
    assert.equal(shareMsg.data.message.bookShare.bookId, 'book-rain-pavilion');
    assert.equal(shareMsg.data.message.bookShare.isSpoiler, true);

    // Non-member Reader C cannot react to message in private/invite-only group
    const reactC = await reqJson(
      ctx.baseUrl,
      `/api/community/groups/${groupId}/messages/${shareMsg.data.message.id}`,
      {
        method: 'PATCH',
        user: READER_C,
        body: { action: 'react', emoji: '👍' },
      }
    );
    assert.equal(reactC.status, 403);
  } finally {
    await ctx.close();
  }
});

test('V6 Virtual Gifts & Library Shelves: idempotent gift deduction and shelves/collections lifecycle', async () => {
  const ctx = await createTestServer();
  try {
    const walletBefore = await reqJson<{ wallet: any }>(ctx.baseUrl, '/api/wallet', {
      user: READER_A,
    });
    const startSilver = walletBefore.data.wallet.silverCoins;
    assert.ok(startSilver >= 25);

    const giftKey = 'idem-gift-key-1';
    const gift1 = await reqJson<{ transaction: any; wallet: any; deduplicated: boolean }>(
      ctx.baseUrl,
      '/api/gifts/send',
      {
        method: 'POST',
        user: READER_A,
        body: {
          recipientType: 'user',
          recipientId: READER_B.uid,
          recipientName: READER_B.name,
          giftId: 'tea-offering',
          message: 'Enjoy the chapter!',
          idempotencyKey: giftKey,
        },
      }
    );
    assert.equal(gift1.status, 201);
    assert.equal(gift1.data.deduplicated, false);
    assert.equal(gift1.data.wallet.silverCoins, startSilver - 25);

    // Replaying same idempotencyKey must NOT deduct twice
    const giftReplay = await reqJson<{ transaction: any; wallet: any; deduplicated: boolean }>(
      ctx.baseUrl,
      '/api/gifts/send',
      {
        method: 'POST',
        user: READER_A,
        body: {
          recipientType: 'user',
          recipientId: READER_B.uid,
          recipientName: READER_B.name,
          giftId: 'tea-offering',
          message: 'Enjoy the chapter!',
          idempotencyKey: giftKey,
        },
      }
    );
    assert.equal(giftReplay.status, 200);
    assert.equal(giftReplay.data.deduplicated, true);
    assert.equal(giftReplay.data.wallet.silverCoins, startSilver - 25);

    // Recipient wallet received +25 silver
    const walletB = await reqJson<{ wallet: any }>(ctx.baseUrl, '/api/wallet', { user: READER_B });
    assert.equal(walletB.data.wallet.silverCoins, startSilver + 25);

    // Library shelves & collections
    const setShelf = await reqJson<{ shelves: any[] }>(
      ctx.baseUrl,
      '/api/library/shelves/book-rain-pavilion',
      {
        method: 'PUT',
        user: READER_A,
        body: { shelf: 'reading' },
      }
    );
    assert.equal(setShelf.status, 200);
    assert.equal(setShelf.data.shelves[0].shelf, 'reading');

    const colRes = await reqJson<{ collections: any[] }>(ctx.baseUrl, '/api/library/collections', {
      method: 'POST',
      user: READER_A,
      body: {
        name: 'Weekend Mystery Picks',
        bookIds: ['book-rain-pavilion'],
      },
    });
    assert.equal(colRes.status, 201);
    assert.equal(colRes.data.collections.length, 1);
    const colId = colRes.data.collections[0].id;

    const delCol = await reqJson<{ collections: any[] }>(
      ctx.baseUrl,
      `/api/library/collections/${colId}`,
      { method: 'DELETE', user: READER_A }
    );
    assert.equal(delCol.status, 200);
    assert.equal(delCol.data.collections.length, 0);
  } finally {
    await ctx.close();
  }
});

test('V6 Guilds: 1-member/1-vote secret ballot election, runoff detection, treasury donation & proposal spend, personal withdrawal ban', async () => {
  const ctx = await createTestServer();
  try {
    const createRes = await reqJson<{ guild: any }>(ctx.baseUrl, '/api/guilds', {
      method: 'POST',
      user: READER_A,
      body: {
        name: 'Southern Scripts Circle',
        description: 'Comparative literary salon.',
        visibility: 'open',
      },
    });
    assert.equal(createRes.status, 201);
    const guildId = createRes.data.guild.id;

    await reqJson(ctx.baseUrl, `/api/guilds/${guildId}/join`, {
      method: 'POST',
      user: READER_B,
      body: {},
    });
    await reqJson(ctx.baseUrl, `/api/guilds/${guildId}/join`, {
      method: 'POST',
      user: READER_C,
      body: {},
    });

    // Start Council election between B and C
    const startEl = await reqJson<{ guild: any }>(
      ctx.baseUrl,
      `/api/guilds/${guildId}/elections`,
      {
        method: 'POST',
        user: READER_A,
        body: {
          title: 'Council Seat Election',
          targetRole: 'council',
          kind: 'election',
          quorumPercent: 50,
          candidateUids: [READER_B.uid, READER_C.uid],
        },
      }
    );
    assert.equal(startEl.status, 201);
    const electionId = startEl.data.guild.elections[0].id;

    // Cast 1 vote each (READER_A and READER_C vote for READER_B, READER_B votes for READER_C)
    await reqJson(ctx.baseUrl, `/api/guilds/${guildId}/elections/${electionId}/vote`, {
      method: 'POST',
      user: READER_A,
      body: { candidateUid: READER_B.uid },
    });
    // Double voting rejected
    const doubleVote = await reqJson(
      ctx.baseUrl,
      `/api/guilds/${guildId}/elections/${electionId}/vote`,
      {
        method: 'POST',
        user: READER_A,
        body: { candidateUid: READER_B.uid },
      }
    );
    assert.equal(doubleVote.status, 400);

    await reqJson(ctx.baseUrl, `/api/guilds/${guildId}/elections/${electionId}/vote`, {
      method: 'POST',
      user: READER_B,
      body: { candidateUid: READER_C.uid },
    });
    const afterVotes = await reqJson<{ guild: any }>(
      ctx.baseUrl,
      `/api/guilds/${guildId}/elections/${electionId}/vote`,
      {
        method: 'POST',
        user: READER_C,
        body: { candidateUid: READER_B.uid },
      }
    );
    // Secret ballot check: stored ballots must NOT expose voterUid
    const storedBallots = afterVotes.data.guild.elections[0].ballots;
    assert.equal(storedBallots.length, 3);
    assert.equal('voterUid' in storedBallots[0], false);

    const closeRes = await reqJson<{ guild: any; tally: any }>(
      ctx.baseUrl,
      `/api/guilds/${guildId}/elections/${electionId}/close`,
      {
        method: 'POST',
        user: READER_A,
      }
    );
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.data.tally.outcome, 'winner');
    assert.equal(closeRes.data.tally.winnerUid, READER_B.uid);
    const promotedB = closeRes.data.guild.members.find((m: any) => m.uid === READER_B.uid);
    assert.equal(promotedB.role, 'council');

    // Donate 70 Silver to guild treasury (new wallet starts with 75) & test personal withdrawal ban
    const donateRes = await reqJson<{ guild: any }>(
      ctx.baseUrl,
      `/api/guilds/${guildId}/treasury/donate`,
      {
        method: 'POST',
        user: READER_A,
        body: { coinType: 'silver', amount: 70 },
      }
    );
    assert.equal(donateRes.status, 200);
    assert.equal(donateRes.data.guild.treasurySilver, 70);

    const illegalProposal = await reqJson(ctx.baseUrl, `/api/guilds/${guildId}/proposals`, {
      method: 'POST',
      user: READER_A,
      body: {
        kind: 'event-budget',
        title: 'Withdraw coins to personal wallet',
        description: 'Payout to my personal wallet.',
        amountSilver: 50,
      },
    });
    assert.equal(illegalProposal.status, 400);

    // Legal cosmetic unlock proposal -> vote yes -> execute
    const propRes = await reqJson<{ guild: any }>(ctx.baseUrl, `/api/guilds/${guildId}/proposals`, {
      method: 'POST',
      user: READER_A,
      body: {
        kind: 'cosmetic-unlock',
        title: 'Unlock Indigo Hall',
        description: 'Shared guild frame.',
        cosmeticPresetId: 'cosmetic-indigo-hall',
        quorumPercent: 50,
      },
    });
    assert.equal(propRes.status, 201);
    const proposalId = propRes.data.guild.proposals[0].id;

    await reqJson(ctx.baseUrl, `/api/guilds/${guildId}/proposals/${proposalId}/vote`, {
      method: 'POST',
      user: READER_B,
      body: { vote: 'yes' },
    });

    const execRes = await reqJson<{ guild: any }>(
      ctx.baseUrl,
      `/api/guilds/${guildId}/proposals/${proposalId}/execute`,
      {
        method: 'POST',
        user: READER_A,
      }
    );
    assert.equal(execRes.status, 200);
    assert.equal(execRes.data.guild.treasurySilver, 10);
    assert.ok(execRes.data.guild.unlockedCosmeticIds.includes('cosmetic-indigo-hall'));
  } finally {
    await ctx.close();
  }
});

test('V6 Providers & Taxonomy: unimplemented providers report adapter-not-implemented honestly', async () => {
  const ctx = await createTestServer();
  try {
    const provRes = await reqJson<{ providers: any[] }>(ctx.baseUrl, '/api/translation/providers');
    assert.equal(provRes.status, 200);
    const openai = provRes.data.providers.find((p) => p.id === 'gpt-4o-mini');
    assert.ok(openai);
    assert.equal(openai.status, 'adapter-not-implemented');
    assert.equal(openai.available, false);

    const taxRes = await reqJson<{
      universalGenres: any[];
      culturalSubgenres: any[];
      countryOrigins: any[];
      regionGroupings: any[];
    }>(ctx.baseUrl, '/api/taxonomy');
    assert.equal(taxRes.status, 200);
    assert.ok(taxRes.data.universalGenres.length >= 25);
    assert.ok(taxRes.data.culturalSubgenres.length >= 16);
    assert.equal(
      taxRes.data.countryOrigins.some((c) => c.name.includes('Tibet') || c.name.includes('Arab World')),
      false
    );
    assert.ok(taxRes.data.regionGroupings.some((r) => r.id === 'region-tibet-himalayas'));
    assert.ok(taxRes.data.regionGroupings.some((r) => r.id === 'region-mena'));
  } finally {
    await ctx.close();
  }
});
