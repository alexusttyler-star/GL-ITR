import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_CONSOLE_SECTIONS,
  assertNoSelfPrivilegeEscalation,
  createDefaultRoleDefinitions,
  filterPlatformUsers,
  getAccessibleAdminSections,
  hasAdminPermission,
  isAccountStatusBlockingAccess,
  resolveEffectivePermissions,
  validateAccountStatusTransition,
} from './adminRbac';
import type { PlatformUserRecord } from './types';

const NOW = '2026-11-17T12:00:00.000Z';

function makeUser(overrides: Partial<PlatformUserRecord>): PlatformUserRecord {
  return {
    uid: 'u-1',
    email: 'user@example.org',
    displayName: 'Test User',
    emailVerified: true,
    role: 'user',
    customPermissions: [],
    revokedPermissions: [],
    accountStatus: 'active',
    suspensionUntil: null,
    statusReason: '',
    deletedAt: null,
    restoredAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    lastActiveAt: NOW,
    ...overrides,
  };
}

test('ADMIN_CONSOLE_SECTIONS exposes all 13 sections in expected order', () => {
  assert.equal(ADMIN_CONSOLE_SECTIONS.length, 13);
  assert.deepEqual(
    ADMIN_CONSOLE_SECTIONS.map((s) => s.id),
    [
      'dashboard',
      'users',
      'roles',
      'library',
      'genres',
      'approvals',
      'sources',
      'revenue',
      'copyright',
      'analytics',
      'system-health',
      'platform-settings',
      'audit-log',
    ]
  );
});

test('Role permissions resolve properly and respect banned/suspended state', () => {
  const defs = createDefaultRoleDefinitions(NOW);
  const owner = makeUser({ uid: 'owner-1', role: 'owner' });
  const mod = makeUser({ uid: 'mod-1', role: 'moderator' });
  const bannedMod = makeUser({ uid: 'mod-2', role: 'moderator', accountStatus: 'banned' });

  assert.equal(getAccessibleAdminSections(owner, defs).length, 13);
  assert.equal(hasAdminPermission(mod, 'users.moderate', defs), true);
  assert.equal(hasAdminPermission(mod, 'roles.manage', defs), false);
  assert.equal(resolveEffectivePermissions(bannedMod, defs).length, 0);
  assert.equal(getAccessibleAdminSections(bannedMod, defs).length, 0);
});

test('Expired temporary suspension automatically restores access', () => {
  const expiredSuspended = makeUser({
    accountStatus: 'suspended',
    suspensionUntil: '2026-11-01T00:00:00.000Z',
  });
  const activeSuspended = makeUser({
    accountStatus: 'suspended',
    suspensionUntil: '2026-12-01T00:00:00.000Z',
  });

  const nowMs = Date.parse('2026-11-17T12:00:00.000Z');
  assert.equal(isAccountStatusBlockingAccess(expiredSuspended, nowMs).blocked, false);
  assert.equal(isAccountStatusBlockingAccess(activeSuspended, nowMs).blocked, true);
});

test('assertNoSelfPrivilegeEscalation blocks moderators from self-elevating or granting unheld permissions', () => {
  const mod = makeUser({ uid: 'mod-1', email: 'mod@example.org', role: 'moderator' });
  const defs = createDefaultRoleDefinitions(NOW);
  const modPerms = resolveEffectivePermissions(mod, defs);

  // Moderator tries to elevate self to admin
  const selfElevate = assertNoSelfPrivilegeEscalation({
    actorUid: mod.uid,
    actorEmail: mod.email,
    actorRole: 'moderator',
    actorPermissions: modPerms,
    targetUser: mod,
    nextRole: 'admin',
  });
  assert.equal(selfElevate.allowed, false);

  // Moderator tries to grant custom permission to self even if role stays moderator
  const selfCustom = assertNoSelfPrivilegeEscalation({
    actorUid: mod.uid,
    actorEmail: mod.email,
    actorRole: 'moderator',
    actorPermissions: modPerms,
    targetUser: mod,
    nextCustomPermissions: ['roles.manage'],
  });
  assert.equal(selfCustom.allowed, false);

  // Owner assigning moderator -> publisher succeeds
  const owner = makeUser({ uid: 'owner-1', email: 'Alexus.T.Tyler@gmail.com', role: 'owner' });
  const ownerPerms = resolveEffectivePermissions(owner, defs);
  const targetReader = makeUser({ uid: 'r-1', email: 'reader@example.org', role: 'user' });
  const validAssign = assertNoSelfPrivilegeEscalation({
    actorUid: owner.uid,
    actorEmail: owner.email,
    actorRole: 'owner',
    actorPermissions: ownerPerms,
    targetUser: targetReader,
    nextRole: 'moderator',
  });
  assert.equal(validAssign.allowed, true);
});

test('validateAccountStatusTransition enforces owner protection and destructive confirmations', () => {
  const owner = makeUser({ uid: 'owner-1', email: 'Alexus.T.Tyler@gmail.com', role: 'owner' });
  const admin = makeUser({ uid: 'adm-1', email: 'admin@example.org', role: 'admin' });
  const reader = makeUser({ uid: 'r-1', email: 'reader@example.org', role: 'user' });
  const defs = createDefaultRoleDefinitions(NOW);
  const adminPerms = resolveEffectivePermissions(admin, defs);

  // Admin cannot ban the owner
  const banOwner = validateAccountStatusTransition({
    actorUid: admin.uid,
    actorEmail: admin.email,
    actorRole: 'admin',
    actorPermissions: adminPerms,
    targetUser: owner,
    nextStatus: 'banned',
    reason: 'Testing',
    confirmed: true,
  });
  assert.equal(banOwner.allowed, false);

  // Ban without confirmed=true fails
  const unconfirmedBan = validateAccountStatusTransition({
    actorUid: admin.uid,
    actorEmail: admin.email,
    actorRole: 'admin',
    actorPermissions: adminPerms,
    targetUser: reader,
    nextStatus: 'banned',
    reason: 'Spam links',
    confirmed: false,
  });
  assert.equal(unconfirmedBan.allowed, false);

  // Confirmed ban succeeds
  const confirmedBan = validateAccountStatusTransition({
    actorUid: admin.uid,
    actorEmail: admin.email,
    actorRole: 'admin',
    actorPermissions: adminPerms,
    targetUser: reader,
    nextStatus: 'banned',
    reason: 'Repeated spam',
    confirmed: true,
  });
  assert.equal(confirmedBan.allowed, true);
});

test('filterPlatformUsers matches search text, role, and status filters', () => {
  const list = [
    makeUser({ uid: '1', displayName: 'Owner', email: 'owner@site.org', role: 'owner' }),
    makeUser({ uid: '2', displayName: 'Mei', email: 'mei@site.org', role: 'moderator', accountStatus: 'suspended', suspensionUntil: '2026-12-30T00:00:00.000Z' }),
    makeUser({ uid: '3', displayName: 'Clara', email: 'clara@site.org', role: 'user' }),
  ];

  assert.equal(filterPlatformUsers(list, { role: 'moderator' }).length, 1);
  assert.equal(filterPlatformUsers(list, { status: 'suspended' }).length, 1);
  assert.equal(filterPlatformUsers(list, { query: 'clara' }).length, 1);
  assert.equal(filterPlatformUsers(list, { staffOnly: true }).length, 2);
});
