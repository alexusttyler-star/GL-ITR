import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBotReply,
  canUserSendDirectMessage,
  checkSlowModeAllowed,
  createDefaultBotPreferences,
  DEFAULT_CHAT_PRIVACY_SETTINGS,
  isMessageHiddenBySpoilerBoundary,
} from './communityChat';

test('Novel spoiler boundary hides messages from chapters ahead without leaking user progress', () => {
  const aheadMsg = {
    bookId: 'book-rain-pavilion',
    chapterNumber: 5,
    isSpoilerTagged: false,
    deletedAt: null,
  };
  const currentMsg = {
    bookId: 'book-rain-pavilion',
    chapterNumber: 2,
    isSpoilerTagged: false,
    deletedAt: null,
  };

  const checkAhead = isMessageHiddenBySpoilerBoundary({
    message: aheadMsg,
    readerChapterByBookId: { 'book-rain-pavilion': 2 },
    messageId: 'm-ahead',
  });
  assert.equal(checkAhead.hidden, true);
  assert.equal(checkAhead.reason, 'chapter-ahead');

  const checkCurrent = isMessageHiddenBySpoilerBoundary({
    message: currentMsg,
    readerChapterByBookId: { 'book-rain-pavilion': 2 },
    messageId: 'm-current',
  });
  assert.equal(checkCurrent.hidden, false);

  const checkRevealed = isMessageHiddenBySpoilerBoundary({
    message: aheadMsg,
    readerChapterByBookId: { 'book-rain-pavilion': 2 },
    revealedMessageIds: new Set(['m-ahead']),
    messageId: 'm-ahead',
  });
  assert.equal(checkRevealed.hidden, false);
});

test('DM privacy, blocking, slow mode rate limit, and opt-in bot consent work cleanly', () => {
  const recipientNoDms = {
    ...DEFAULT_CHAT_PRIVACY_SETTINGS,
    whoCanMessageMe: 'nobody' as const,
  };
  assert.equal(
    canUserSendDirectMessage({
      senderUid: 'u1',
      recipientUid: 'u2',
      senderPrivacy: DEFAULT_CHAT_PRIVACY_SETTINGS,
      recipientPrivacy: recipientNoDms,
    }).allowed,
    false
  );

  const blockedRecipient = {
    ...DEFAULT_CHAT_PRIVACY_SETTINGS,
    blockedUserIds: ['u1'],
  };
  assert.equal(
    canUserSendDirectMessage({
      senderUid: 'u1',
      recipientUid: 'u2',
      senderPrivacy: DEFAULT_CHAT_PRIVACY_SETTINGS,
      recipientPrivacy: blockedRecipient,
    }).allowed,
    false
  );

  const slowDenied = checkSlowModeAllowed({
    slowModeSeconds: 10,
    lastSentIso: '2026-11-18T10:00:00.000Z',
    nowMs: Date.parse('2026-11-18T10:00:04.000Z'),
  });
  assert.equal(slowDenied.allowed, false);
  assert.equal(slowDenied.waitSeconds, 6);

  const bots = createDefaultBotPreferences();
  const recBot = bots.find((b) => b.botId === 'recommendation-bot')!;
  const deniedReply = buildBotReply({
    botId: 'recommendation-bot',
    prompt: 'recommend',
    botPref: recBot,
    books: [],
    tags: [],
  });
  assert.match(deniedReply, /Opt in/);

  const noConsentReply = buildBotReply({
    botId: 'recommendation-bot',
    prompt: 'recommend',
    botPref: { ...recBot, optedIn: true, allowReadTaste: false },
    books: [],
    tags: [],
  });
  assert.match(noConsentReply, /taste consent is OFF/);
});
