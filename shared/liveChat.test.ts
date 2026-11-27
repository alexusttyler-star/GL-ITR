import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  dedupeLiveChatMessages,
  dedupeOnlineUsers,
  extractDmThreadIdFromChannel,
  isDmLiveChannelId,
  resolveChatBubbleSwipeAction,
  shouldGroupLiveMessageWithPrevious,
  toggleLiveReactionMap,
  validateLiveChatText,
} from './liveChat';
import type { LiveChatMessage } from './types';

describe('shared/liveChat helpers', () => {
  it('validates and trims live chat message text', () => {
    assert.deepEqual(validateLiveChatText('   '), {
      ok: false,
      error: 'Message cannot be empty.',
    });
    assert.deepEqual(validateLiveChatText('  Hello world!  '), {
      ok: true,
      text: 'Hello world!',
    });
    const overLimit = 'a'.repeat(1501);
    assert.equal(validateLiveChatText(overLimit).ok, false);
  });

  it('deduplicates messages idempotently and preserves chronological order', () => {
    const m1: LiveChatMessage = {
      id: 'msg-1',
      channelId: 'live-lounge',
      senderUid: 'u1',
      senderName: 'Alice',
      text: 'First',
      reactions: {},
      createdAt: '2026-11-23T01:00:00.000Z',
    };
    const m2: LiveChatMessage = {
      id: 'msg-2',
      channelId: 'live-lounge',
      senderUid: 'u2',
      senderName: 'Bob',
      text: 'Second',
      reactions: {},
      createdAt: '2026-11-23T01:01:00.000Z',
    };

    const merged = dedupeLiveChatMessages([m2], [m1, { ...m2, text: 'Second updated' }]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].id, 'msg-1');
    assert.equal(merged[1].text, 'Second updated');
  });

  it('toggles reactions per user and removes empty reaction keys', () => {
    let map: Record<string, string[]> = {};
    map = toggleLiveReactionMap(map, '🔥', 'user-1');
    assert.deepEqual(map, { '🔥': ['user-1'] });
    map = toggleLiveReactionMap(map, '🔥', 'user-2');
    assert.deepEqual(map, { '🔥': ['user-1', 'user-2'] });
    map = toggleLiveReactionMap(map, '🔥', 'user-1');
    assert.deepEqual(map, { '🔥': ['user-2'] });
    map = toggleLiveReactionMap(map, '🔥', 'user-2');
    assert.deepEqual(map, {});
  });

  it('groups consecutive Discord messages from the same sender within 5 minutes', () => {
    const first = { senderUid: 'u1', createdAt: '2026-11-23T01:00:00.000Z' };
    const withinWindow = { senderUid: 'u1', createdAt: '2026-11-23T01:03:00.000Z' };
    const outsideWindow = { senderUid: 'u1', createdAt: '2026-11-23T01:08:00.000Z' };
    const otherUser = { senderUid: 'u2', createdAt: '2026-11-23T01:01:00.000Z' };

    assert.equal(shouldGroupLiveMessageWithPrevious(null, first), false);
    assert.equal(shouldGroupLiveMessageWithPrevious(first, withinWindow), true);
    assert.equal(shouldGroupLiveMessageWithPrevious(first, outsideWindow), false);
    assert.equal(shouldGroupLiveMessageWithPrevious(first, otherUser), false);
  });

  it('parses DM live channel ids and deduplicates online users', () => {
    assert.equal(isDmLiveChannelId('dm:dm-abc123'), true);
    assert.equal(extractDmThreadIdFromChannel('dm:dm-abc123'), 'dm-abc123');
    assert.equal(isDmLiveChannelId('live-lounge'), false);
    assert.equal(extractDmThreadIdFromChannel('live-lounge'), null);

    const online = dedupeOnlineUsers([
      { uid: 'u1', displayName: 'Alice' },
      { uid: 'u1', displayName: 'Alice (Tab 2)' },
      { uid: 'u2', displayName: 'Bob' },
    ]);
    assert.equal(online.length, 2);
  });

  it('resolves chat bubble swipe-to-edge and edge-restore gestures cleanly', () => {
    assert.equal(
      resolveChatBubbleSwipeAction({ surface: 'launcher', deltaX: 28, deltaY: 6 }),
      'hide-to-edge'
    );
    assert.equal(
      resolveChatBubbleSwipeAction({ surface: 'launcher', deltaX: 10, deltaY: 2 }),
      null
    );
    assert.equal(
      resolveChatBubbleSwipeAction({ surface: 'launcher', deltaX: -40, deltaY: 0 }),
      null
    );
    assert.equal(
      resolveChatBubbleSwipeAction({ surface: 'window-header', deltaX: 52, deltaY: 10 }),
      'hide-to-edge'
    );
    assert.equal(
      resolveChatBubbleSwipeAction({ surface: 'edge-restore', deltaX: -24, deltaY: 4 }),
      'restore-from-edge'
    );
  });
});
