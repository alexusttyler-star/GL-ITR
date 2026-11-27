import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { JsonFileRepository } from '../db/repository';
import type { ResolvedAdminActor } from '../middleware/firebaseAuth';

const OWNER_ACTOR: ResolvedAdminActor = {
  uid: 'owner-bootstrap',
  email: 'Alexus.T.Tyler@gmail.com',
  displayName: 'Owner',
  role: 'owner',
  permissions: ['system.settings', 'users.moderate', 'users.ban'],
  accountStatus: 'active',
  suspensionUntil: null,
};

test('server moderation auto-bans accounts on slur detection, blocks follow-up posts, and restores via unban', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-mod-test-'));
  const repo = new JsonFileRepository(path.join(tmpDir, 'db.json'));

  try {
    // 1. Mild profanity is permitted by default (censor mode) for display-side masking
    const mild = await repo.postLiveChatMessage({
      channelId: 'live-lounge',
      uid: 'reader-sample-1',
      displayName: 'Clara',
      text: 'This classic chapter had some shit timing.',
    });
    assert.ok(mild.id);

    // 2. Severe slur triggers immediate auto-ban and incident logging
    await assert.rejects(
      () =>
        repo.postLiveChatMessage({
          channelId: 'live-lounge',
          uid: 'reader-sample-1',
          displayName: 'Clara',
          text: 'Stop being a n.1.g.g.3.r in chat',
        }),
      /\[ACCOUNT_BANNED\]/
    );

    const userAfterBan = await repo.getPlatformUser('reader-sample-1');
    assert.equal(userAfterBan?.accountStatus, 'banned');
    assert.equal(userAfterBan?.moderationStrikes, 1);

    const workspace = await repo.getModerationWorkspace();
    assert.ok(workspace.incidents.length >= 1);
    assert.equal(workspace.incidents[0].severity, 'slur');
    assert.equal(workspace.incidents[0].actionTaken, 'auto-banned');
    assert.ok(workspace.bannedUsers.some((u) => u.uid === 'reader-sample-1'));

    // 3. Banned user is blocked from posting clean messages or reacting across surfaces
    await assert.rejects(
      () =>
        repo.postLiveChatMessage({
          channelId: 'live-lounge',
          uid: 'reader-sample-1',
          displayName: 'Clara',
          text: 'Trying to post a normal message after ban',
        }),
      /banned|restricted/i
    );

    await assert.rejects(
      () =>
        repo.createPageComment({
          bookId: 'book-rain-pavilion',
          chapterId: 'ch-rain-1',
          chapterNumber: 1,
          kind: 'comment',
          targetType: 'page',
          authorUid: 'reader-sample-1',
          authorName: 'Clara',
          text: 'Normal comment while banned',
        }),
      /banned|restricted/i
    );

    // 4. Guest session is also auto-banned cleanly into moderationBannedActorIds
    await assert.rejects(
      () =>
        repo.postLiveChatMessage({
          channelId: 'live-lounge',
          uid: 'guest-spammer-99',
          displayName: 'Guest99',
          text: 'f a g g o t',
        }),
      /\[ACCOUNT_BANNED\]/
    );
    const blockCheck = await repo.isActorModerationBlocked('guest-spammer-99');
    assert.equal(blockCheck.blocked, true);

    // 5. Bootstrapped owner account is protected from self-auto-ban (message still blocked)
    await assert.rejects(
      () =>
        repo.postLiveChatMessage({
          channelId: 'live-lounge',
          uid: 'owner-bootstrap',
          displayName: 'Owner',
          text: 'faggot test',
        }),
      /\[MODERATION_BLOCKED\]/
    );
    const ownerRecord = await repo.getPlatformUser('owner-bootstrap');
    assert.equal(ownerRecord?.accountStatus, 'active');

    // 6. Admin unban restores access & clears strikes
    await repo.unbanModerationActor({
      actor: OWNER_ACTOR,
      targetUid: 'reader-sample-1',
      reason: 'Appeal approved',
    });
    const userAfterUnban = await repo.getPlatformUser('reader-sample-1');
    assert.equal(userAfterUnban?.accountStatus, 'active');
    assert.equal(userAfterUnban?.moderationStrikes, 0);

    const postAfterUnban = await repo.postLiveChatMessage({
      channelId: 'live-lounge',
      uid: 'reader-sample-1',
      displayName: 'Clara',
      text: 'Back to discussing chapters respectfully.',
    });
    assert.ok(postAfterUnban.id);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('server moderation respects profanity block mode and multi-strike escalation policy', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'glitr-mod-policy-'));
  const repo = new JsonFileRepository(path.join(tmpDir, 'db.json'));

  try {
    await repo.updatePlatformSettings(OWNER_ACTOR, {
      moderation: {
        enabled: true,
        profanityMode: 'block',
        slurAction: 'auto-ban',
        strikeThresholdBeforeBan: 2,
        suspendHoursOnSlur: 24,
        customBlockedTerms: ['badspamdomain'],
      },
    });

    // Profanity now blocked when profanityMode === 'block'
    await assert.rejects(
      () =>
        repo.postLiveChatMessage({
          channelId: 'live-lounge',
          uid: 'reader-sample-1',
          displayName: 'Clara',
          text: 'What the shit is going on',
        }),
      /\[MODERATION_BLOCKED\]/
    );

    // Strike 1 on custom blocked term warns instead of banning
    await assert.rejects(
      () =>
        repo.postLiveChatMessage({
          channelId: 'live-lounge',
          uid: 'reader-sample-1',
          displayName: 'Clara',
          text: 'Visit badspamdomain right now',
        }),
      /strike 1\/2/i
    );
    const afterStrike1 = await repo.getPlatformUser('reader-sample-1');
    assert.equal(afterStrike1?.accountStatus, 'active');
    assert.equal(afterStrike1?.moderationStrikes, 1);

    // Strike 2 triggers automatic ban
    await assert.rejects(
      () =>
        repo.postLiveChatMessage({
          channelId: 'live-lounge',
          uid: 'reader-sample-1',
          displayName: 'Clara',
          text: 'Second attempt with badspamdomain',
        }),
      /\[ACCOUNT_BANNED\]/
    );
    const afterStrike2 = await repo.getPlatformUser('reader-sample-1');
    assert.equal(afterStrike2?.accountStatus, 'banned');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
