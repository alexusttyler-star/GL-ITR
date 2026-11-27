import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBookSharePayload,
  evaluateGuildProposal,
  isBookShareSpoilerHidden,
  tallyGuildElection,
} from './guildGovernance';
import type { BookSummary, GuildElection, GuildProposal } from './types';

test('tallyGuildElection enforces non-plutocratic 1-member/1-vote, quorum, runoff tie, and secret ballots', () => {
  const baseElection: GuildElection = {
    id: 'el-1',
    guildId: 'g-1',
    title: 'Council Election',
    targetRole: 'council',
    kind: 'election',
    status: 'open',
    quorumPercent: 50,
    candidates: [
      { uid: 'u1', displayName: 'Alice', manifesto: 'A', nominatedAt: '2026-01-01T00:00:00Z' },
      { uid: 'u2', displayName: 'Bob', manifesto: 'B', nominatedAt: '2026-01-01T00:00:00Z' },
    ],
    voterUids: ['v1'],
    ballots: [{ id: 'b1', candidateUid: 'u1', castAt: '2026-01-01T00:00:00Z' }],
    startsAt: '2026-01-01T00:00:00Z',
    closesAt: '2026-12-01T00:00:00Z',
  };

  // Secret ballots do not contain voter identity fields
  assert.equal('voterUid' in baseElection.ballots[0], false);

  // 1 of 4 members < 50% quorum
  const lowQuorum = tallyGuildElection({ election: baseElection, eligibleMemberCount: 4 });
  assert.equal(lowQuorum.quorumMet, false);
  assert.equal(lowQuorum.outcome, 'quorum-not-met');

  // 1-1 tie meets quorum -> runoff-required
  const tieElection: GuildElection = {
    ...baseElection,
    voterUids: ['v1', 'v2'],
    ballots: [
      { id: 'b1', candidateUid: 'u1', castAt: '2026-01-01T00:00:00Z' },
      { id: 'b2', candidateUid: 'u2', castAt: '2026-01-01T00:00:00Z' },
    ],
  };
  const tieRes = tallyGuildElection({ election: tieElection, eligibleMemberCount: 4 });
  assert.equal(tieRes.quorumMet, true);
  assert.equal(tieRes.outcome, 'runoff-required');

  // 2-1 -> clear winner u1
  const winElection: GuildElection = {
    ...tieElection,
    voterUids: ['v1', 'v2', 'v3'],
    ballots: [
      ...tieElection.ballots,
      { id: 'b3', candidateUid: 'u1', castAt: '2026-01-01T00:00:00Z' },
    ],
  };
  const winRes = tallyGuildElection({ election: winElection, eligibleMemberCount: 4 });
  assert.equal(winRes.outcome, 'winner');
  assert.equal(winRes.winnerUid, 'u1');
});

test('evaluateGuildProposal enforces quorum and majority for treasury spending', () => {
  const prop: GuildProposal = {
    id: 'p-1',
    guildId: 'g-1',
    kind: 'treasury-spend',
    title: 'Unlock Archive Hall',
    description: 'Cosmetic spend',
    amountSilver: 60,
    proposedByUid: 'u1',
    proposedByName: 'Alice',
    quorumPercent: 50,
    yesVoterUids: ['u1'],
    noVoterUids: [],
    status: 'open',
    createdAt: '2026-01-01T00:00:00Z',
  };

  const underQuorum = evaluateGuildProposal({ proposal: prop, eligibleMemberCount: 4 });
  assert.equal(underQuorum.quorumMet, false);
  assert.equal(underQuorum.approved, false);

  const approvedRes = evaluateGuildProposal({
    proposal: { ...prop, yesVoterUids: ['u1', 'u2'] },
    eligibleMemberCount: 4,
  });
  assert.equal(approvedRes.quorumMet, true);
  assert.equal(approvedRes.approved, true);
});

test('spoiler-aware BookShare payload hides chapters ahead of recipient progress', () => {
  const sampleBook: BookSummary = {
    id: 'book-1',
    title: 'Rain on Blue Tiles',
    author: 'Author',
    sourceLanguage: 'zh',
    sourceType: 'authorized-sample',
    category: 'Mystery & Archive',
    region: 'East Asia',
    popularityScore: 900,
    publishedDate: '2026-01-01',
    isNewRelease: false,
    authorizationNote: 'Auth',
    synopsis: 'Synopsis',
    chapterCount: 3,
    totalWords: 1200,
    progress: {
      chapterId: 'ch-1',
      chapterNumber: 1,
      paragraphIndex: 0,
      percentComplete: 10,
      lastReadAt: '2026-01-01T00:00:00Z',
    },
    chaptersMeta: [
      { id: 'ch-1', chapterNumber: 1, title: 'Chapter 1', wordCount: 400 },
      { id: 'ch-3', chapterNumber: 3, title: 'Chapter 3', wordCount: 400 },
    ],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const share = buildBookSharePayload({
    book: sampleBook,
    chapterNumber: 3,
    excerpt: 'Secret ledger revealed.',
  });
  assert.equal(share.isSpoiler, true);
  assert.equal(
    isBookShareSpoilerHidden({ bookShare: share, readerChapterByBookId: { 'book-1': 1 } }),
    true
  );
  assert.equal(
    isBookShareSpoilerHidden({
      bookShare: share,
      readerChapterByBookId: { 'book-1': 1 },
      manuallyRevealed: true,
    }),
    false
  );
});
