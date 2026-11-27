import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express, { type NextFunction, type Request, type Response } from 'express';
import { JsonFileRepository } from './db/repository';
import type { VerifiedFirebaseUser } from './middleware/firebaseAuth';
import { createAdminRouter, createPublicStaffApplicationHandler } from './routes/adminRoutes';

function mockAuthFromHeader(req: Request, _res: Response, next: NextFunction) {
  const raw = req.headers['x-test-user'];
  if (typeof raw === 'string' && raw.trim()) {
    req.firebaseUser = JSON.parse(raw) as VerifiedFirebaseUser;
  }
  next();
}

async function createTestServer() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-admin-test-'));
  const dbPath = path.join(dir, 'db.json');
  const repo = new JsonFileRepository(dbPath);
  const app = express();
  app.use(express.json());
  app.use(mockAuthFromHeader);
  app.post('/api/moderators/apply', ...createPublicStaffApplicationHandler(repo));
  app.use('/api/admin', createAdminRouter(repo));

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

const MOD_USER: VerifiedFirebaseUser = {
  uid: 'staff-mod-1',
  email: 'mei.lin.mod@example.org',
  emailVerified: true,
  name: 'Mei Lin',
  picture: null,
  signInProvider: 'google.com',
};

const REGULAR_USER: VerifiedFirebaseUser = {
  uid: 'reader-uid-99',
  email: 'reader99@example.org',
  emailVerified: true,
  name: 'Reader 99',
  picture: null,
  signInProvider: 'password',
};

test('Admin routes block anonymous (401) and regular users (403) server-side', async () => {
  const ctx = await createTestServer();
  try {
    const anonOverview = await reqJson(ctx.baseUrl, '/api/admin/overview', {});
    assert.equal(anonOverview.status, 401);

    const userOverview = await reqJson(ctx.baseUrl, '/api/admin/overview', {
      user: REGULAR_USER,
    });
    assert.equal(userOverview.status, 403);

    const statusAnon = await reqJson(ctx.baseUrl, '/api/admin/status', {});
    assert.equal(statusAnon.status, 200);
    assert.equal(statusAnon.data.isAdmin, false);

    const statusOwner = await reqJson(ctx.baseUrl, '/api/admin/status', {
      user: OWNER_USER,
    });
    assert.equal(statusOwner.status, 200);
    assert.equal(statusOwner.data.isOwner, true);
    assert.equal(statusOwner.data.accessibleSections.length, 13);
  } finally {
    await ctx.close();
  }
});

test('Moderators cannot self-elevate or modify roles, and denied attempts are audit logged', async () => {
  const ctx = await createTestServer();
  try {
    const escalateRes = await reqJson(ctx.baseUrl, '/api/admin/users/staff-mod-1/role', {
      method: 'PATCH',
      user: MOD_USER,
      body: { role: 'owner' },
    });
    assert.equal(escalateRes.status, 403);

    const logsRes = await reqJson(ctx.baseUrl, '/api/admin/audit-logs?outcome=denied', {
      user: OWNER_USER,
    });
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.data.logs.length >= 1);
  } finally {
    await ctx.close();
  }
});

test('User lifecycle: apply for moderator -> owner approves -> suspend -> restore -> soft delete -> permanent delete with confirmation', async () => {
  const ctx = await createTestServer();
  try {
    // 1. Verified reader applies to become moderator
    const applyRes = await reqJson(ctx.baseUrl, '/api/moderators/apply', {
      method: 'POST',
      user: REGULAR_USER,
      body: {
        requestedRole: 'moderator',
        statement: 'Experienced community moderator helping verify novel submissions.',
        languages: ['en', 'zh'],
        experience: '5 years moderating reader forums',
      },
    });
    assert.equal(applyRes.status, 201);
    const appId = applyRes.data.application.id;

    // 2. Owner approves application -> promotes reader to moderator
    const approveRes = await reqJson(
      ctx.baseUrl,
      `/api/admin/moderators/applications/${appId}/review`,
      {
        method: 'POST',
        user: OWNER_USER,
        body: { decision: 'approved', reviewNotes: 'Strong community background' },
      }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.application.status, 'approved');

    // Verify promoted moderator can view dashboard
    const modDash = await reqJson(ctx.baseUrl, '/api/admin/overview', { user: REGULAR_USER });
    assert.equal(modDash.status, 200);

    // 3. Owner suspends account -> blocked from admin API immediately
    const suspendRes = await reqJson(ctx.baseUrl, `/api/admin/users/${REGULAR_USER.uid}/status`, {
      method: 'PATCH',
      user: OWNER_USER,
      body: { status: 'suspended', reason: 'Cooldown period for review', suspensionHours: 48, confirmed: true },
    });
    assert.equal(suspendRes.status, 200);
    assert.equal(suspendRes.data.user.accountStatus, 'suspended');

    const blockedModDash = await reqJson(ctx.baseUrl, '/api/admin/overview', {
      user: REGULAR_USER,
    });
    assert.equal(blockedModDash.status, 403);

    // 4. Owner restores account
    const restoreRes = await reqJson(ctx.baseUrl, `/api/admin/users/${REGULAR_USER.uid}/status`, {
      method: 'PATCH',
      user: OWNER_USER,
      body: { status: 'active', reason: 'Restored after cooldown', confirmed: true },
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.data.user.accountStatus, 'active');

    // 5. Soft delete requires confirmed=true
    const unconfirmedDel = await reqJson(ctx.baseUrl, `/api/admin/users/${REGULAR_USER.uid}/status`, {
      method: 'PATCH',
      user: OWNER_USER,
      body: { status: 'soft-deleted', reason: 'Cleanup' },
    });
    assert.equal(unconfirmedDel.status, 400);

    const softDel = await reqJson(ctx.baseUrl, `/api/admin/users/${REGULAR_USER.uid}/status`, {
      method: 'PATCH',
      user: OWNER_USER,
      body: { status: 'soft-deleted', reason: 'Account deactivated', confirmed: true },
    });
    assert.equal(softDel.status, 200);
    assert.equal(softDel.data.user.accountStatus, 'soft-deleted');

    // 6. Permanent deletion requires confirmed=true
    const permUnconfirmed = await reqJson(ctx.baseUrl, `/api/admin/users/${REGULAR_USER.uid}`, {
      method: 'DELETE',
      user: OWNER_USER,
      body: { confirmed: false },
    });
    assert.equal(permUnconfirmed.status, 400);

    const permConfirmed = await reqJson(ctx.baseUrl, `/api/admin/users/${REGULAR_USER.uid}`, {
      method: 'DELETE',
      user: OWNER_USER,
      body: { confirmed: true, reason: 'User erasure completed' },
    });
    assert.equal(permConfirmed.status, 200);
    assert.equal(permConfirmed.data.deletedUid, REGULAR_USER.uid);
  } finally {
    await ctx.close();
  }
});
