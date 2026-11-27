import type {
  BookSummary,
  ChatBotId,
  ChatBotPreference,
  ChatGroup,
  ChatMessage,
  ChatNotificationPrefs,
  ChatPrivacySettings,
  CommunityTag,
  TasteSurveyProfile,
} from './types';

export const DEFAULT_CHAT_PRIVACY_SETTINGS: ChatPrivacySettings = {
  whoCanMessageMe: 'everyone',
  blockedUserIds: [],
  mutedThreadIds: [],
  archivedThreadIds: [],
  updatedAt: '2026-11-15T10:00:00.000Z',
};

export const DEFAULT_CHAT_NOTIFICATION_PREFS: ChatNotificationPrefs = {
  showUnreadBadge: true,
  soundEnabled: false,
  previewOnBanner: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
};

export function createDefaultBotPreferences(nowIso = new Date().toISOString()): ChatBotPreference[] {
  return [
    {
      botId: 'platform-notifications',
      optedIn: false,
      muted: false,
      allowReadTaste: false,
      updatedAt: nowIso,
    },
    {
      botId: 'recommendation-bot',
      optedIn: false,
      muted: false,
      allowReadTaste: false,
      updatedAt: nowIso,
    },
    {
      botId: 'community-assistant',
      optedIn: false,
      muted: false,
      allowReadTaste: false,
      updatedAt: nowIso,
    },
  ];
}

/**
 * Novel Spoiler Boundary Check:
 * Returns true if a group message references a chapter strictly ahead of the reader's
 * current chapter in that book, OR is explicitly spoiler-tagged.
 * Note: Does NOT expose the user's progress chapter to other group members.
 */
export function isMessageHiddenBySpoilerBoundary(params: {
  message: Pick<ChatMessage, 'bookId' | 'chapterNumber' | 'isSpoilerTagged' | 'deletedAt'>;
  groupBookId?: string | null;
  readerChapterByBookId: Record<string, number>;
  revealedMessageIds?: Set<string>;
  messageId?: string;
}): { hidden: boolean; reason: 'chapter-ahead' | 'spoiler-tagged' | null } {
  if (params.message.deletedAt) {
    return { hidden: false, reason: null };
  }
  if (params.messageId && params.revealedMessageIds?.has(params.messageId)) {
    return { hidden: false, reason: null };
  }

  const effectiveBookId = params.message.bookId ?? params.groupBookId ?? null;
  const msgChapter = params.message.chapterNumber ?? null;

  if (effectiveBookId && typeof msgChapter === 'number' && msgChapter > 0) {
    const readerChapter = params.readerChapterByBookId[effectiveBookId] ?? 1;
    if (msgChapter > readerChapter) {
      return { hidden: true, reason: 'chapter-ahead' };
    }
  }

  if (params.message.isSpoilerTagged) {
    return { hidden: true, reason: 'spoiler-tagged' };
  }

  return { hidden: false, reason: null };
}

export function canUserSendDirectMessage(params: {
  senderUid: string;
  recipientUid: string;
  recipientPrivacy: ChatPrivacySettings;
  senderPrivacy: ChatPrivacySettings;
  shareMutualGroup?: boolean;
}): { allowed: boolean; startsAsRequest: boolean; reason?: string } {
  if (params.senderUid === params.recipientUid) {
    return { allowed: false, startsAsRequest: false, reason: 'Cannot direct message yourself.' };
  }
  if (params.recipientPrivacy.blockedUserIds.includes(params.senderUid)) {
    return {
      allowed: false,
      startsAsRequest: false,
      reason: 'Recipient is not accepting messages from this account.',
    };
  }
  if (params.senderPrivacy.blockedUserIds.includes(params.recipientUid)) {
    return {
      allowed: false,
      startsAsRequest: false,
      reason: 'Unblock this reader before sending a direct message.',
    };
  }
  if (params.recipientPrivacy.whoCanMessageMe === 'nobody') {
    return {
      allowed: false,
      startsAsRequest: false,
      reason: 'Recipient has disabled incoming direct messages.',
    };
  }
  if (params.recipientPrivacy.whoCanMessageMe === 'mutuals' && !params.shareMutualGroup) {
    return {
      allowed: false,
      startsAsRequest: false,
      reason: 'Recipient only accepts direct messages from shared group members.',
    };
  }
  return { allowed: true, startsAsRequest: true };
}

export function checkSlowModeAllowed(params: {
  slowModeSeconds: number;
  lastSentIso: string | null | undefined;
  nowMs?: number;
}): { allowed: boolean; waitSeconds: number } {
  if (!params.slowModeSeconds || params.slowModeSeconds <= 0 || !params.lastSentIso) {
    return { allowed: true, waitSeconds: 0 };
  }
  const now = params.nowMs ?? Date.now();
  const prevMs = Date.parse(params.lastSentIso);
  if (!Number.isFinite(prevMs)) return { allowed: true, waitSeconds: 0 };
  const elapsedSec = (now - prevMs) / 1000;
  if (elapsedSec >= params.slowModeSeconds) {
    return { allowed: true, waitSeconds: 0 };
  }
  return {
    allowed: false,
    waitSeconds: Math.ceil(params.slowModeSeconds - elapsedSec),
  };
}

export function buildBotReply(params: {
  botId: ChatBotId;
  prompt: string;
  botPref: ChatBotPreference;
  books: BookSummary[];
  tags: CommunityTag[];
  tasteProfile?: TasteSurveyProfile | null;
}): string {
  if (!params.botPref.optedIn) {
    return 'Opt in to this bot first to receive automated messages.';
  }
  if (params.botId === 'platform-notifications') {
    return `Subscribed to GL:ITR release & moderation alerts (${params.books.length} active catalog books tracked). You can mute or opt out anytime.`;
  }
  if (params.botId === 'recommendation-bot') {
    if (!params.botPref.allowReadTaste) {
      const top = [...params.books].sort((a, b) => b.popularityScore - a.popularityScore).slice(0, 2);
      return `Popular catalog picks (taste consent is OFF, so recommendations are non-personalized): ${top
        .map((b) => `"${b.title}" (${b.category})`)
        .join(', ')}. Enable "Allow reading My Taste" if you want personalized matches.`;
    }
    const likedTags = Object.entries(params.tasteProfile?.tagReactions ?? {})
      .filter(([, r]) => r === 'like' || r === 'favorite')
      .map(([tagId]) => params.tags.find((t) => t.id === tagId)?.label ?? tagId);
    const topBooks = [...params.books]
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, 3);
    return likedTags.length > 0
      ? `Based on your Taste tags (${likedTags.slice(0, 3).join(', ')}): try ${topBooks
          .map((b) => `"${b.title}"`)
          .join(', ')}.`
      : `Your Taste profile has no liked tags yet—complete My Taste or pick popular titles like "${topBooks[0]?.title ?? 'Rain on Blue Tiles'}".`;
  }
  // community-assistant
  const q = params.prompt.toLowerCase();
  if (q.includes('spoiler')) {
    return 'Spoiler Protection: messages linked to chapters ahead of your saved progress are blurred automatically in book clubs and never reveal your reading position.';
  }
  if (q.includes('dm') || q.includes('privacy')) {
    return 'DM Privacy Notice: Direct messages on GL:ITR are stored on the platform server for delivery and moderation rather than end-to-end encrypted. Adjust who can message you in Community > Direct Messages > Privacy.';
  }
  return 'Community Assistant ready! Ask about spoiler boundaries, DM privacy, tag etiquette, or group slow mode.';
}

export function createSeedChatGroups(): ChatGroup[] {
  const now = '2026-11-15T10:00:00.000Z';
  return [
    {
      id: 'group-rain-pavilion',
      name: 'Rain on Blue Tiles Readers Club',
      description:
        'Discuss Azure Cloud Sect chapters safely with automatic chapter-ahead spoiler protection.',
      visibility: 'public',
      bookId: 'book-rain-pavilion',
      bookTitle: '青瓦听雨录 · Rain on Blue Tiles',
      slowModeSeconds: 5,
      createdByUid: 'owner-bootstrap',
      members: [
        { uid: 'owner-bootstrap', displayName: 'Lantern Keeper (Owner)', role: 'owner', joinedAt: now },
        { uid: 'staff-mod-1', displayName: 'Mei Lin', role: 'moderator', joinedAt: now },
        { uid: 'reader-sample-1', displayName: 'Clara Morales', role: 'member', joinedAt: now },
      ],
      joinRequests: [],
      pinnedMessageIds: ['chatmsg-seed-1'],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'group-translation-lounge',
      name: 'Translation & Glossary Craft',
      description:
        'Share terminology choices, idioms, and cross-regional translation notes.',
      visibility: 'public',
      bookId: null,
      slowModeSeconds: 0,
      createdByUid: 'staff-mod-1',
      members: [
        { uid: 'staff-mod-1', displayName: 'Mei Lin', role: 'owner', joinedAt: now },
        { uid: 'staff-pub-1', displayName: 'Haruki Sato', role: 'admin', joinedAt: now },
      ],
      joinRequests: [],
      pinnedMessageIds: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createSeedChatMessages(): ChatMessage[] {
  const now = '2026-11-15T10:05:00.000Z';
  return [
    {
      id: 'chatmsg-seed-1',
      groupId: 'group-rain-pavilion',
      senderUid: 'staff-mod-1',
      senderName: 'Mei Lin',
      senderRole: 'moderator',
      text: 'Welcome to the Rain on Blue Tiles club! Always tag chapter numbers when discussing later twists.',
      bookId: 'book-rain-pavilion',
      chapterNumber: 1,
      isSpoilerTagged: false,
      reactions: { '👍': ['owner-bootstrap', 'reader-sample-1'] },
      createdAt: now,
    },
    {
      id: 'chatmsg-seed-2',
      groupId: 'group-rain-pavilion',
      senderUid: 'owner-bootstrap',
      senderName: 'Lantern Keeper',
      senderRole: 'owner',
      text: 'In Chapter 2, Gu Qingyan returns to the snow-lit study and notices the remnant seal mark from the western wall!',
      bookId: 'book-rain-pavilion',
      chapterNumber: 2,
      isSpoilerTagged: false,
      reactions: {},
      createdAt: '2026-11-15T10:08:00.000Z',
    },
  ];
}
