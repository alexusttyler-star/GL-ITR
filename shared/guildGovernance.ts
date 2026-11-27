import type {
  BookSummary,
  ChatBookSharePayload,
  GuildCosmeticPreset,
  GuildElection,
  GuildMember,
  GuildProposal,
  GuildRecord,
  VirtualGiftId,
  VirtualGiftItem,
} from './types';

export const VIRTUAL_GIFT_CATALOG: VirtualGiftItem[] = [
  {
    id: 'tea-offering',
    name: 'Warm Jasmine Tea',
    description: 'A thoughtful silver gift thanking a fellow reader or guildmate.',
    coinType: 'silver',
    cost: 25,
    treasuryContributionPercent: 100,
    emoji: '🍵',
  },
  {
    id: 'jade-scroll',
    name: 'Ink & Jade Scroll',
    description: 'Commends translation notes, annotations, or thoughtful reviews.',
    coinType: 'silver',
    cost: 50,
    treasuryContributionPercent: 100,
    emoji: '📜',
  },
  {
    id: 'starlight-lantern',
    name: 'Starlight Lantern',
    description: 'A celebratory Golden Coin gift supporting a guild hall or favorite novel club.',
    coinType: 'gold',
    cost: 1,
    treasuryContributionPercent: 100,
    emoji: '🏮',
  },
  {
    id: 'imperial-seal',
    name: 'Archivist Seal',
    description: 'Patron-tier Golden Coin tribute to accelerate a guild treasury goal.',
    coinType: 'gold',
    cost: 3,
    treasuryContributionPercent: 100,
    emoji: '🪷',
  },
];

export const GUILD_COSMETIC_PRESETS: GuildCosmeticPreset[] = [
  {
    id: 'cosmetic-indigo-hall',
    name: 'Indigo Reading Hall',
    description: 'Cool cobalt accent frame with classical archivist crest styling.',
    costGold: 0,
    costSilver: 60,
    accentColorHex: '#1E3A8A',
    bannerStyle: 'indigo-hall',
    badgeLabel: 'Archive Hall',
  },
  {
    id: 'cosmetic-parchment',
    name: 'Warm Scriptorium Parchment',
    description: 'Soft heritage parchment header respecting reduced motion & user contrast.',
    costGold: 0,
    costSilver: 80,
    accentColorHex: '#78350F',
    bannerStyle: 'parchment',
    badgeLabel: 'Scriptorium',
  },
  {
    id: 'cosmetic-moss-archive',
    name: 'Botanical Moss Sanctuary',
    description: 'Muted evergreen trim inspired by courtyard gardens.',
    costGold: 1,
    costSilver: 0,
    accentColorHex: '#166534',
    bannerStyle: 'moss-archive',
    badgeLabel: 'Courtyard',
  },
  {
    id: 'cosmetic-crimson-lantern',
    name: 'Lantern Pavilion',
    description: 'Deep vermilion guild frame with high-readability text fallback.',
    costGold: 2,
    costSilver: 0,
    accentColorHex: '#991B1B',
    bannerStyle: 'crimson-lantern',
    badgeLabel: 'Pavilion',
  },
];

export function getVirtualGiftById(giftId: VirtualGiftId): VirtualGiftItem | undefined {
  return VIRTUAL_GIFT_CATALOG.find((g) => g.id === giftId);
}

/**
 * Resolves a spoiler-safe BookSharePayload based on the recipient reader's saved progress.
 * Never reveals the recipient's saved chapter to the sender.
 */
export function isBookShareSpoilerHidden(params: {
  bookShare: ChatBookSharePayload;
  readerChapterByBookId: Record<string, number>;
  manuallyRevealed?: boolean;
}): boolean {
  if (params.manuallyRevealed) return false;
  if (!params.bookShare.isSpoiler && !params.bookShare.chapterNumber) return false;
  const readerChapter = params.readerChapterByBookId[params.bookShare.bookId] ?? 1;
  if (
    typeof params.bookShare.chapterNumber === 'number' &&
    params.bookShare.chapterNumber > readerChapter
  ) {
    return true;
  }
  return Boolean(params.bookShare.isSpoiler);
}

export function buildBookSharePayload(params: {
  book: BookSummary;
  chapterNumber?: number | null;
  excerpt?: string | null;
  isSpoiler?: boolean;
  note?: string;
}): ChatBookSharePayload {
  const chMeta =
    typeof params.chapterNumber === 'number'
      ? params.book.chaptersMeta.find((c) => c.chapterNumber === params.chapterNumber)
      : undefined;
  return {
    bookId: params.book.id,
    title: params.book.title,
    author: params.book.author,
    coverArtUrl: params.book.coverArtUrl,
    chapterNumber: params.chapterNumber ?? null,
    chapterTitle: chMeta?.title ?? null,
    excerpt: params.excerpt?.trim() ? params.excerpt.trim().slice(0, 260) : null,
    isSpoiler: Boolean(params.isSpoiler || (params.chapterNumber && params.chapterNumber > 1)),
    note: params.note?.trim() ? params.note.trim().slice(0, 200) : undefined,
  };
}

/**
 * Non-plutocratic democratic 1-member / 1-vote election tally.
 * Secret ballots contain no voter UID (`voterUids` only tracks participation receipt).
 */
export type GuildElectionTally = {
  totalBallots: number;
  eligibleMembers: number;
  quorumNeeded: number;
  quorumMet: boolean;
  countsByCandidate: Array<{ candidateUid: string; displayName: string; votes: number }>;
  outcome: 'winner' | 'runoff-required' | 'quorum-not-met' | 'no-ballots';
  winnerUid: string | null;
};

export function tallyGuildElection(params: {
  election: GuildElection;
  eligibleMemberCount: number;
}): GuildElectionTally {
  const eligibleMembers = Math.max(1, params.eligibleMemberCount);
  const quorumNeeded = Math.max(
    1,
    Math.ceil((eligibleMembers * (params.election.quorumPercent || 40)) / 100)
  );
  const totalBallots = params.election.ballots.length;
  const quorumMet = totalBallots >= quorumNeeded;

  const countsMap = new Map<string, number>();
  for (const cand of params.election.candidates) {
    countsMap.set(cand.uid, 0);
  }
  for (const ballot of params.election.ballots) {
    if (countsMap.has(ballot.candidateUid)) {
      countsMap.set(ballot.candidateUid, (countsMap.get(ballot.candidateUid) ?? 0) + 1);
    }
  }

  const countsByCandidate = params.election.candidates
    .map((cand) => ({
      candidateUid: cand.uid,
      displayName: cand.displayName,
      votes: countsMap.get(cand.uid) ?? 0,
    }))
    .sort((a, b) => b.votes - a.votes);

  if (totalBallots === 0) {
    return {
      totalBallots,
      eligibleMembers,
      quorumNeeded,
      quorumMet: false,
      countsByCandidate,
      outcome: 'no-ballots',
      winnerUid: null,
    };
  }

  if (!quorumMet) {
    return {
      totalBallots,
      eligibleMembers,
      quorumNeeded,
      quorumMet: false,
      countsByCandidate,
      outcome: 'quorum-not-met',
      winnerUid: null,
    };
  }

  const top = countsByCandidate[0];
  const second = countsByCandidate[1];
  if (top && second && top.votes === second.votes) {
    return {
      totalBallots,
      eligibleMembers,
      quorumNeeded,
      quorumMet: true,
      countsByCandidate,
      outcome: 'runoff-required',
      winnerUid: null,
    };
  }

  return {
    totalBallots,
    eligibleMembers,
    quorumNeeded,
    quorumMet: true,
    countsByCandidate,
    outcome: top ? 'winner' : 'no-ballots',
    winnerUid: top?.candidateUid ?? null,
  };
}

/**
 * Checks whether a Treasury spend or guild governance proposal meets quorum & majority.
 * Personal coin withdrawals from Guild Treasury are strictly forbidden.
 */
export function evaluateGuildProposal(params: {
  proposal: GuildProposal;
  eligibleMemberCount: number;
}): {
  yesVotes: number;
  noVotes: number;
  totalVotes: number;
  quorumNeeded: number;
  quorumMet: boolean;
  approved: boolean;
} {
  const yesVotes = params.proposal.yesVoterUids.length;
  const noVotes = params.proposal.noVoterUids.length;
  const totalVotes = yesVotes + noVotes;
  const quorumNeeded = Math.max(
    1,
    Math.ceil((Math.max(1, params.eligibleMemberCount) * (params.proposal.quorumPercent || 40)) / 100)
  );
  const quorumMet = totalVotes >= quorumNeeded;
  const approved = quorumMet && yesVotes > noVotes;

  return {
    yesVotes,
    noVotes,
    totalVotes,
    quorumNeeded,
    quorumMet,
    approved,
  };
}

export function isGuildOfficer(member: GuildMember | undefined): boolean {
  if (!member) return false;
  return (
    member.role === 'guildmaster' ||
    member.role === 'council' ||
    member.role === 'administrator' ||
    member.role === 'treasurer'
  );
}

export function createSeedGuilds(): GuildRecord[] {
  const now = '2026-11-16T09:00:00.000Z';
  return [
    {
      id: 'guild-lantern-archivists',
      slug: 'lantern-archivists',
      name: 'The Lantern Archivists Guild',
      crest: '🏮',
      motto: 'Shared glossaries, respectful debate, one member one vote.',
      description:
        'A cross-regional reading guild exploring classical and indigenous speculative literature with rotating elected council stewards.',
      visibility: 'open',
      focusCountryCodes: ['CN', 'VN', 'IR', 'NG'],
      focusSubgenreIds: ['subgenre-xianxia-cultivation', 'subgenre-vn-tien-hiep'],
      members: [
        { uid: 'owner-bootstrap', displayName: 'Lantern Keeper', role: 'guildmaster', joinedAt: now, standing: 'active' },
        { uid: 'staff-mod-1', displayName: 'Mei Lin', role: 'council', joinedAt: now, standing: 'active' },
        { uid: 'staff-pub-1', displayName: 'Haruki Sato', role: 'treasurer', joinedAt: now, standing: 'active' },
        { uid: 'reader-sample-1', displayName: 'Clara Morales', role: 'member', joinedAt: now, standing: 'active' },
      ],
      joinRequests: [],
      channels: [
        { id: 'hall', name: 'Guild Hall', topic: 'Welcome lounge and weekly reading picks.', kind: 'hall' },
        { id: 'council', name: 'Council Chamber', topic: 'Governance, quorum notices, and treasury stewardship.', kind: 'council' },
        { id: 'club-1', name: 'Blue Tiles Circle', topic: 'Spoiler-guarded chapter discussions.', kind: 'reading-club' },
      ],
      messages: [
        {
          id: 'guildmsg-seed-1',
          groupId: 'guild-lantern-archivists:hall',
          senderUid: 'owner-bootstrap',
          senderName: 'Lantern Keeper',
          senderRole: 'owner',
          text: 'Welcome to The Lantern Archivists! Every member holds 1 equal vote in council elections and treasury unlocks.',
          reactions: { '🏮': ['staff-mod-1', 'reader-sample-1'] },
          createdAt: now,
        },
      ],
      sharedBookIds: ['book-rain-pavilion'],
      treasuryGold: 2,
      treasurySilver: 140,
      treasuryLedger: [
        {
          id: 'gtreasury-seed-1',
          guildId: 'guild-lantern-archivists',
          kind: 'donation',
          actorUid: 'owner-bootstrap',
          actorName: 'Lantern Keeper',
          goldDelta: 2,
          silverDelta: 140,
          summary: 'Founding guild endowment for shared hall cosmetics and reading events.',
          createdAt: now,
        },
      ],
      unlockedCosmeticIds: ['cosmetic-indigo-hall'],
      activeCosmeticId: 'cosmetic-indigo-hall',
      elections: [
        {
          id: 'election-seed-1',
          guildId: 'guild-lantern-archivists',
          title: 'Autumn Council Steward Election',
          targetRole: 'council',
          kind: 'election',
          status: 'open',
          quorumPercent: 50,
          candidates: [
            {
              uid: 'staff-mod-1',
              displayName: 'Mei Lin',
              manifesto: 'Focus on spoiler-safe weekend buddy reads and regional folklore spotlights.',
              nominatedAt: now,
            },
            {
              uid: 'reader-sample-1',
              displayName: 'Clara Morales',
              manifesto: 'Expand Spanish & Vietnamese shared glossary exchanges for new members.',
              nominatedAt: now,
            },
          ],
          voterUids: [],
          ballots: [],
          startsAt: now,
          closesAt: '2026-12-30T23:59:00.000Z',
        },
      ],
      proposals: [
        {
          id: 'proposal-seed-1',
          guildId: 'guild-lantern-archivists',
          kind: 'cosmetic-unlock',
          title: 'Unlock Warm Scriptorium Parchment Hall Theme',
          description: 'Spend 80 Silver from Guild Treasury (never personal wallets) to unlock Warm Scriptorium styling.',
          amountSilver: 80,
          amountGold: 0,
          cosmeticPresetId: 'cosmetic-parchment',
          proposedByUid: 'staff-mod-1',
          proposedByName: 'Mei Lin',
          quorumPercent: 50,
          yesVoterUids: ['staff-mod-1'],
          noVoterUids: [],
          status: 'open',
          createdAt: now,
        },
      ],
      meetings: [
        {
          id: 'meeting-seed-1',
          guildId: 'guild-lantern-archivists',
          title: 'Chapter 1-2 Cross-Script Translation Salon',
          agenda: 'Compare idiom glossaries and elect Autumn Council Steward.',
          bookId: 'book-rain-pavilion',
          chapterNumber: 1,
          scheduledFor: '2026-11-28T18:00:00.000Z',
          createdByUid: 'staff-mod-1',
          attendeeUids: ['owner-bootstrap', 'staff-mod-1'],
        },
      ],
      createdByUid: 'owner-bootstrap',
      createdAt: now,
      updatedAt: now,
    },
  ];
}
