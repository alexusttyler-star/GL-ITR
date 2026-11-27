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
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-p2to5-test-'));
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

test('Prompt 4 API: BL/GL non-adult safeguard, tag suggestion -> approve -> apply -> vote rate limit -> report -> merge', async () => {
  const ctx = await createTestServer();
  try {
    // 1. Seed BL/GL tags stay non-adult
    const initialTagsRes = await reqJson<{ tags: any[]; assignments: any[] }>(ctx.baseUrl, '/api/tags');
    assert.equal(initialTagsRes.status, 200);
    const blTag = initialTagsRes.data.tags.find((t) => t.slug === 'bl');
    const glTag = initialTagsRes.data.tags.find((t) => t.slug === 'gl');
    assert.ok(blTag);
    assert.ok(glTag);
    assert.equal(blTag.isAdultExplicit, false);
    assert.equal(glTag.isAdultExplicit, false);
    assert.equal(blTag.family, 'relationship');

    // Admin patch trying to mark BL adult explicit is blocked by safeguard
    const patchBlRes = await reqJson<{ tags: any[] }>(
      ctx.baseUrl,
      `/api/admin/tags/${blTag.id}`,
      {
        method: 'PATCH',
        user: OWNER_USER,
        body: { isAdultExplicit: true },
      }
    );
    assert.equal(patchBlRes.status, 200);
    const updatedBl = patchBlRes.data.tags.find((t) => t.id === blTag.id);
    assert.equal(updatedBl.isAdultExplicit, false);

    // 2. Reader suggests a new tag -> enters moderation queue pending
    const suggestRes = await reqJson<{ tag: any }>(ctx.baseUrl, '/api/tags/suggest', {
      method: 'POST',
      user: READER_A,
      body: {
        label: 'Time Loop Archive',
        family: 'theme',
        description: 'Recurring chronological mystery arcs.',
      },
    });
    assert.equal(suggestRes.status, 201);
    assert.equal(suggestRes.data.tag.status, 'pending');
    const suggestedId = suggestRes.data.tag.id;

    // Suggesting another tag for merge test
    const suggestDupRes = await reqJson<{ tag: any }>(ctx.baseUrl, '/api/tags/suggest', {
      method: 'POST',
      user: READER_A,
      body: {
        label: 'Chrono Loop',
        family: 'theme',
        description: 'Duplicate loop concept.',
      },
    });
    assert.equal(suggestDupRes.status, 201);
    const dupTagId = suggestDupRes.data.tag.id;

    // Cannot apply pending tag before approval
    const applyPendingRes = await reqJson(ctx.baseUrl, '/api/works/book-rain-pavilion/tags', {
      method: 'POST',
      user: READER_A,
      body: { tagId: suggestedId },
    });
    assert.equal(applyPendingRes.status, 400);

    // Non-admin cannot moderate tags
    const unauthModRes = await reqJson(ctx.baseUrl, `/api/admin/tags/${suggestedId}/moderate`, {
      method: 'POST',
      user: READER_A,
      body: { status: 'approved' },
    });
    assert.equal(unauthModRes.status, 403);

    // Admin approves both tags
    await reqJson(ctx.baseUrl, `/api/admin/tags/${suggestedId}/moderate`, {
      method: 'POST',
      user: OWNER_USER,
      body: { status: 'approved' },
    });
    await reqJson(ctx.baseUrl, `/api/admin/tags/${dupTagId}/moderate`, {
      method: 'POST',
      user: OWNER_USER,
      body: { status: 'approved' },
    });

    // Apply approved tag to work
    const applyRes = await reqJson<{ assignments: any[] }>(
      ctx.baseUrl,
      '/api/works/book-rain-pavilion/tags',
      {
        method: 'POST',
        user: READER_A,
        body: { tagId: suggestedId },
      }
    );
    assert.equal(applyRes.status, 201);
    assert.ok(applyRes.data.assignments.some((a) => a.tagId === suggestedId));

    // Red/Blue voting enforces 1 vote per user & rate limit (max 20/min)
    const voteRedRes = await reqJson<{ assignment: any }>(
      ctx.baseUrl,
      `/api/works/book-rain-pavilion/tags/${suggestedId}/vote`,
      {
        method: 'POST',
        user: READER_B,
        body: { vote: 'red' },
      }
    );
    assert.equal(voteRedRes.status, 200);
    assert.equal(voteRedRes.data.assignment.redVotes, 1);

    // Exhaust vote rate limit for READER_B
    let hitRateLimit = false;
    for (let i = 0; i < 25; i += 1) {
      const r = await reqJson(
        ctx.baseUrl,
        `/api/works/book-rain-pavilion/tags/${suggestedId}/vote`,
        {
          method: 'POST',
          user: READER_B,
          body: { vote: i % 2 === 0 ? 'blue' : 'red' },
        }
      );
      if (r.status === 429) {
        hitRateLimit = true;
        break;
      }
    }
    assert.equal(hitRateLimit, true);

    // Report tag assignment -> populates admin tag reports and abuse reports
    const reportRes = await reqJson<{ report: any }>(
      ctx.baseUrl,
      `/api/works/book-rain-pavilion/tags/${suggestedId}/report`,
      {
        method: 'POST',
        user: READER_B,
        body: { reason: 'Misapplied on early chapters' },
      }
    );
    assert.equal(reportRes.status, 201);

    const adminTagsRes = await reqJson<{ tags: any[]; reports: any[] }>(
      ctx.baseUrl,
      '/api/admin/tags',
      { user: OWNER_USER }
    );
    assert.equal(adminTagsRes.status, 200);
    assert.ok(adminTagsRes.data.reports.some((r) => r.id === reportRes.data.report.id));

    // Merge duplicate tag into primary tag
    const mergeRes = await reqJson<{ tags: any[] }>(ctx.baseUrl, '/api/admin/tags/merge', {
      method: 'POST',
      user: OWNER_USER,
      body: { sourceTagId: dupTagId, targetTagId: suggestedId },
    });
    assert.equal(mergeRes.status, 200);
    const mergedDup = mergeRes.data.tags.find((t) => t.id === dupTagId);
    assert.equal(mergedDup.status, 'merged');
    assert.equal(mergedDup.mergedIntoTagId, suggestedId);
  } finally {
    await ctx.close();
  }
});

test('Prompt 4 API: Adult Content self-attestation gate and My Taste persistence & reset', async () => {
  const ctx = await createTestServer();
  try {
    const gateRes = await reqJson<{ settings: any }>(ctx.baseUrl, '/api/settings/adult-gate', {
      method: 'POST',
      user: READER_A,
      body: { selfAttested: true, showExplicitContent: true },
    });
    assert.equal(gateRes.status, 200);
    assert.equal(gateRes.data.settings.adultContentGate.selfAttested, true);
    assert.equal(gateRes.data.settings.adultContentGate.showExplicitContent, true);
    assert.ok(gateRes.data.settings.adultContentGate.attestedAt);
    assert.ok(gateRes.data.settings.adultContentGate.policyVersion);

    const saveTaste = await reqJson<{ profile: any }>(ctx.baseUrl, '/api/taste', {
      method: 'PUT',
      user: READER_A,
      body: {
        tagReactions: { 'tag-mystery': 'favorite', 'tag-gore': 'strong-dislike' },
        completed: true,
      },
    });
    assert.equal(saveTaste.status, 200);
    assert.equal(saveTaste.data.profile.tagReactions['tag-mystery'], 'favorite');
    assert.ok(saveTaste.data.profile.completedAt);

    const resetTaste = await reqJson<{ profile: any }>(ctx.baseUrl, '/api/taste', {
      method: 'DELETE',
      user: READER_A,
    });
    assert.equal(resetTaste.status, 200);
    assert.deepEqual(resetTaste.data.profile.tagReactions, {});
    assert.equal(resetTaste.data.profile.completedAt, null);
  } finally {
    await ctx.close();
  }
});

test('Prompt 5 API: Chat groups, private join queue, slow-mode, spoiler chapter metadata, DM privacy & bot Taste consent', async () => {
  const ctx = await createTestServer();
  try {
    // Create private group with slow mode 30s
    const createGroupRes = await reqJson<{ group: any }>(ctx.baseUrl, '/api/community/groups', {
      method: 'POST',
      user: READER_A,
      body: {
        name: 'Private Archive Salon',
        description: 'Careful pacing with chapter spoiler tags.',
        visibility: 'private',
        bookId: 'book-rain-pavilion',
        slowModeSeconds: 30,
      },
    });
    assert.equal(createGroupRes.status, 201);
    const groupId = createGroupRes.data.group.id;

    // READER_B requests to join private group
    const joinReqRes = await reqJson<{ group: any; joined: boolean; pendingRequest: boolean }>(
      ctx.baseUrl,
      `/api/community/groups/${groupId}/join`,
      {
        method: 'POST',
        user: READER_B,
        body: { note: 'Caught up to Ch 2' },
      }
    );
    assert.equal(joinReqRes.status, 200);
    assert.equal(joinReqRes.data.joined, false);
    assert.equal(joinReqRes.data.pendingRequest, true);
    const requestId = joinReqRes.data.group.joinRequests[0].id;

    // READER_A (owner) approves join request
    const approveRes = await reqJson<{ group: any }>(
      ctx.baseUrl,
      `/api/community/groups/${groupId}/requests/${requestId}`,
      {
        method: 'POST',
        user: READER_A,
        body: { decision: 'approved' },
      }
    );
    assert.equal(approveRes.status, 200);
    assert.ok(approveRes.data.group.members.some((m: any) => m.uid === READER_B.uid));

    // READER_B sends chapter-3 spoiler message -> succeeds, second message within 30s blocked by slow mode
    const msg1Res = await reqJson<{ message: any }>(
      ctx.baseUrl,
      `/api/community/groups/${groupId}/messages`,
      {
        method: 'POST',
        user: READER_B,
        body: {
          text: 'Chapter 3 ledger twist!',
          bookId: 'book-rain-pavilion',
          chapterNumber: 3,
          isSpoilerTagged: true,
        },
      }
    );
    assert.equal(msg1Res.status, 201);
    assert.equal(msg1Res.data.message.chapterNumber, 3);
    assert.equal(msg1Res.data.message.isSpoilerTagged, true);

    const msg2Res = await reqJson(ctx.baseUrl, `/api/community/groups/${groupId}/messages`, {
      method: 'POST',
      user: READER_B,
      body: { text: 'Second rapid message' },
    });
    assert.equal(msg2Res.status, 429);

    // DM privacy enforcement: READER_B sets whoCanMessageMe = 'nobody' -> READER_A blocked
    await reqJson(ctx.baseUrl, '/api/community/privacy', {
      method: 'PUT',
      user: READER_B,
      body: { whoCanMessageMe: 'nobody' },
    });
    const blockedDmRes = await reqJson(ctx.baseUrl, '/api/community/dms', {
      method: 'POST',
      user: READER_A,
      body: { recipientUid: READER_B.uid, recipientName: READER_B.name, text: 'Hello?' },
    });
    assert.equal(blockedDmRes.status, 403);

    // READER_B allows 'everyone' -> DM succeeds
    await reqJson(ctx.baseUrl, '/api/community/privacy', {
      method: 'PUT',
      user: READER_B,
      body: { whoCanMessageMe: 'everyone' },
    });
    const allowedDmRes = await reqJson<{ thread: any; message: any }>(
      ctx.baseUrl,
      '/api/community/dms',
      {
        method: 'POST',
        user: READER_A,
        body: { recipientUid: READER_B.uid, recipientName: READER_B.name, text: 'Welcome!' },
      }
    );
    assert.equal(allowedDmRes.status, 201);
    assert.equal(allowedDmRes.data.message.text, 'Welcome!');

    // Recommendation Bot checks explicit opt-in & allowReadTaste consent
    await reqJson(ctx.baseUrl, '/api/taste', {
      method: 'PUT',
      user: READER_A,
      body: { tagReactions: { 'tag-mystery': 'favorite' } },
    });
    const botOptOutAsk = await reqJson<{ reply: string }>(
      ctx.baseUrl,
      '/api/community/bots/recommendation-bot/ask',
      {
        method: 'POST',
        user: READER_A,
        body: { prompt: 'Suggest something' },
      }
    );
    assert.equal(botOptOutAsk.status, 200);
    assert.match(botOptOutAsk.data.reply, /opt in to this bot/i);

    await reqJson(ctx.baseUrl, '/api/community/bots/recommendation-bot', {
      method: 'PUT',
      user: READER_A,
      body: { optedIn: true, muted: false, allowReadTaste: true },
    });
    const botOptInAsk = await reqJson<{ reply: string; notifications: any[] }>(
      ctx.baseUrl,
      '/api/community/bots/recommendation-bot/ask',
      {
        method: 'POST',
        user: READER_A,
        body: { prompt: 'Recommend novels matching my taste' },
      }
    );
    assert.equal(botOptInAsk.status, 200);
    assert.match(botOptInAsk.data.reply, /Taste tags/i);
    assert.ok(botOptInAsk.data.notifications.length >= 1);
  } finally {
    await ctx.close();
  }
});
