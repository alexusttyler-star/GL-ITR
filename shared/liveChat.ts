import type {
  LiveChatChannel,
  LiveChatMessage,
  LiveChatOnlineUser,
} from './types';

export const DEFAULT_LIVE_CHAT_CHANNELS: LiveChatChannel[] = [
  {
    id: 'live-lounge',
    slug: 'live-lounge',
    name: 'live-lounge',
    topic: 'Real-time Discord-style reader hangout for quick thoughts, reading check-ins, and live chat.',
    category: 'general',
  },
  {
    id: 'translation-desk',
    slug: 'translation-desk',
    name: 'translation-desk',
    topic: 'Real-time translator & terminology chat for idiom questions and live proofreading.',
    category: 'translations',
  },
  {
    id: 'no-spoilers-casual',
    slug: 'no-spoilers-casual',
    name: 'no-spoilers-casual',
    topic: 'Spoiler-free real-time chat about pacing, genres, and favorite translations.',
    category: 'spoilers-free',
  },
];

export const LIVE_CHAT_DM_CHANNEL_PREFIX = 'dm:';

export function isDmLiveChannelId(channelId: string): boolean {
  return channelId.startsWith(LIVE_CHAT_DM_CHANNEL_PREFIX);
}

export function extractDmThreadIdFromChannel(channelId: string): string | null {
  if (!isDmLiveChannelId(channelId)) return null;
  const raw = channelId.slice(LIVE_CHAT_DM_CHANNEL_PREFIX.length).trim();
  return raw || null;
}

export function sanitizeLiveChatText(raw: string): string {
  return raw.replace(/\r\n/g, '\n').trim();
}

export function validateLiveChatText(raw: string): { ok: true; text: string } | { ok: false; error: string } {
  const clean = sanitizeLiveChatText(raw);
  if (!clean) {
    return { ok: false, error: 'Message cannot be empty.' };
  }
  if (clean.length > 1500) {
    return { ok: false, error: 'Message cannot exceed 1500 characters.' };
  }
  return { ok: true, text: clean };
}

export function dedupeLiveChatMessages(
  existing: LiveChatMessage[],
  incoming: LiveChatMessage[] | LiveChatMessage
): LiveChatMessage[] {
  const incomingList = Array.isArray(incoming) ? incoming : [incoming];
  if (incomingList.length === 0) return existing;

  const byId = new Map<string, LiveChatMessage>();
  for (const msg of existing) {
    byId.set(msg.id, msg);
  }
  for (const msg of incomingList) {
    byId.set(msg.id, msg);
  }
  return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function toggleLiveReactionMap(
  reactions: Record<string, string[]>,
  emoji: string,
  uid: string
): Record<string, string[]> {
  const cleanEmoji = emoji.trim().slice(0, 8) || '👍';
  const next: Record<string, string[]> = {};
  for (const [key, users] of Object.entries(reactions)) {
    next[key] = [...users];
  }
  const current = next[cleanEmoji] ?? [];
  if (current.includes(uid)) {
    const filtered = current.filter((id) => id !== uid);
    if (filtered.length > 0) {
      next[cleanEmoji] = filtered;
    } else {
      delete next[cleanEmoji];
    }
  } else {
    next[cleanEmoji] = [...current, uid];
  }
  return next;
}

export function shouldGroupLiveMessageWithPrevious(
  prev: Pick<LiveChatMessage, 'senderUid' | 'createdAt'> | undefined | null,
  current: Pick<LiveChatMessage, 'senderUid' | 'createdAt'>,
  windowMs = 5 * 60 * 1000
): boolean {
  if (!prev) return false;
  if (prev.senderUid !== current.senderUid) return false;
  const prevMs = Date.parse(prev.createdAt);
  const currMs = Date.parse(current.createdAt);
  if (!Number.isFinite(prevMs) || !Number.isFinite(currMs)) return false;
  return currMs - prevMs >= 0 && currMs - prevMs <= windowMs;
}

export function dedupeOnlineUsers(users: LiveChatOnlineUser[]): LiveChatOnlineUser[] {
  const byUid = new Map<string, LiveChatOnlineUser>();
  for (const user of users) {
    if (!user.uid) continue;
    byUid.set(user.uid, user);
  }
  return Array.from(byUid.values());
}

export function createSeedLiveChatMessages(): LiveChatMessage[] {
  const base = Date.now() - 1000 * 60 * 42;
  return [
    {
      id: 'live-seed-1',
      channelId: 'live-lounge',
      senderUid: 'seed-curator',
      senderName: 'Curator Lin',
      senderRole: 'moderator',
      text: 'Welcome to the real-time Live Lounge! Messages here stream instantaneously across connected readers without cluttering discussion threads.',
      reactions: { '👋': ['seed-reader-2'] },
      createdAt: new Date(base).toISOString(),
    },
    {
      id: 'live-seed-2',
      channelId: 'live-lounge',
      senderUid: 'seed-reader-2',
      senderName: 'NightOwlTranslator',
      senderRole: 'member',
      text: 'Just finished Chapter 4 of Rain Pavilion Courtyard — the autumn rain pacing hits differently in Obsidian Dark.',
      reactions: { '✨': ['seed-curator'] },
      createdAt: new Date(base + 1000 * 60 * 6).toISOString(),
    },
    {
      id: 'live-seed-3',
      channelId: 'translation-desk',
      senderUid: 'seed-curator',
      senderName: 'Curator Lin',
      senderRole: 'moderator',
      text: 'Drop tricky honorifics or idiom lines here for quick live feedback from fellow translators.',
      reactions: {},
      createdAt: new Date(base + 1000 * 60 * 12).toISOString(),
    },
    {
      id: 'live-seed-4',
      channelId: 'no-spoilers-casual',
      senderUid: 'seed-reader-2',
      senderName: 'NightOwlTranslator',
      senderRole: 'member',
      text: 'Keep plot twists out of this channel! Great spot for general recs and cozy reading check-ins.',
      reactions: { '👍': ['seed-curator'] },
      createdAt: new Date(base + 1000 * 60 * 18).toISOString(),
    },
  ];
}

export type ChatBubbleSwipeSurface = 'launcher' | 'window-header' | 'edge-restore';

export function resolveChatBubbleSwipeAction(params: {
  surface: ChatBubbleSwipeSurface;
  deltaX: number;
  deltaY: number;
}): 'hide-to-edge' | 'restore-from-edge' | null {
  const { surface, deltaX, deltaY } = params;
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);

  if (surface === 'edge-restore') {
    if (deltaX <= -18 && absX >= absY * 0.8) {
      return 'restore-from-edge';
    }
    return null;
  }

  const threshold = surface === 'window-header' ? 44 : 22;
  if (deltaX >= threshold && absX >= absY * 0.75) {
    return 'hide-to-edge';
  }
  return null;
}

