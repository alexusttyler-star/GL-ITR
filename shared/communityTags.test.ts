import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyWorkTagVote,
  computeTagSentimentSummary,
  createSeedCommunityTags,
  createSeedWorkTagAssignments,
  DEFAULT_ADULT_CONTENT_GATE,
  inferSafeAdultFlag,
  isWorkAllowedByAdultGate,
} from './communityTags';
import { filterAndSortCatalog, getRecommendedWorks } from './recommendations';
import type { BookSummary, TasteSurveyProfile } from './types';

function makeBook(id: string, title: string, category: BookSummary['category'], pop: number): BookSummary {
  return {
    id,
    title,
    author: 'Sample Author',
    sourceLanguage: 'zh',
    sourceType: 'authorized-sample',
    category,
    region: 'East Asia',
    popularityScore: pop,
    publishedDate: '2026-11-12',
    isNewRelease: true,
    authorizationNote: 'Authorized',
    synopsis: 'Sample synopsis',
    chapterCount: 2,
    totalWords: 400,
    progress: {
      chapterId: `${id}-ch-1`,
      chapterNumber: 1,
      paragraphIndex: 0,
      percentComplete: 0,
      lastReadAt: '2026-11-15T10:00:00.000Z',
    },
    chaptersMeta: [{ id: `${id}-ch-1`, chapterNumber: 1, title: 'Ch 1', wordCount: 200 }],
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-11-15T10:00:00.000Z',
  };
}

test('BL, GL, Yaoi, Yuri remain non-adult relationship tags and never auto-classify as explicit', () => {
  const seeds = createSeedCommunityTags();
  for (const slug of ['bl', 'gl', 'yaoi', 'yuri']) {
    const tag = seeds.find((t) => t.slug === slug);
    assert.ok(tag, `Seed tag ${slug} must exist`);
    assert.equal(tag.family, 'relationship');
    assert.equal(tag.isAdultExplicit, false);
    assert.equal(
      inferSafeAdultFlag({
        slug,
        label: tag.label,
        family: 'relationship',
        requestedAdultExplicit: true,
      }),
      false
    );
  }
});

test('Red/Blue sentiment requires minimum votes threshold, 1 vote per user, and Wilson confidence scoring', () => {
  const lowSample = computeTagSentimentSummary(3, 0);
  assert.equal(lowSample.meetsThreshold, false);
  assert.equal(lowSample.label, 'Needs More Votes');

  const endorsed = computeTagSentimentSummary(9, 1);
  assert.equal(endorsed.meetsThreshold, true);
  assert.equal(endorsed.label, 'Blue Endorsed');
  assert.equal(endorsed.bluePercent, 90);
  assert.ok(endorsed.wilsonBlueScore > 0.6);

  const assignment = createSeedWorkTagAssignments()[0];
  const voted = applyWorkTagVote(assignment, 'reader-u1', 'red');
  assert.equal(voted.redVotes, assignment.redVotes + 1);
  assert.equal(voted.userVotes['reader-u1'], 'red');

  // Re-voting same color toggles vote off rather than double-counting
  const toggledOff = applyWorkTagVote(voted, 'reader-u1', 'red');
  assert.equal(toggledOff.redVotes, assignment.redVotes);
  assert.equal(toggledOff.userVotes['reader-u1'], undefined);
});

test('Adult gate, Taste preferences, disablePersonalization, and direct search overrides behave cleanly', () => {
  const tags = createSeedCommunityTags();
  const explicitTag = tags.find((t) => t.id === 'tag-explicit-sexual-content')!;
  const blTag = tags.find((t) => t.id === 'tag-bl')!;

  assert.equal(
    isWorkAllowedByAdultGate({ bookTags: [blTag], gate: DEFAULT_ADULT_CONTENT_GATE }),
    true
  );
  assert.equal(
    isWorkAllowedByAdultGate({ bookTags: [explicitTag], gate: DEFAULT_ADULT_CONTENT_GATE }),
    false
  );
  assert.equal(
    isWorkAllowedByAdultGate({
      bookTags: [explicitTag],
      gate: {
        selfAttested: true,
        attestedAt: '2026-11-16T00:00:00.000Z',
        policyVersion: '2026-11-self-attestation-v1',
        showExplicitContent: true,
      },
    }),
    true
  );

  const books = [
    makeBook('b-xianxia', 'Azure Peak', 'Xianxia & Cultivation', 500),
    makeBook('b-slice', 'Winter Tea', 'Slice of Life', 900),
  ];

  const taste: TasteSurveyProfile = {
    uid: 'u1',
    tagReactions: {},
    categoryReactions: {
      'Xianxia & Cultivation': 'favorite',
      'Slice of Life': 'strong-dislike',
    },
    completedAt: '2026-11-16T00:00:00.000Z',
    updatedAt: '2026-11-16T00:00:00.000Z',
  };

  const personalizedRecs = getRecommendedWorks(books, 2, { tasteProfile: taste });
  assert.equal(personalizedRecs[0].book.id, 'b-xianxia');

  const unpersonalizedRecs = getRecommendedWorks(books, 2, {
    tasteProfile: taste,
    disablePersonalization: true,
  });
  assert.equal(unpersonalizedRecs[0].book.id, 'b-slice');

  // Strong dislike suppressed in general browse, but visible on explicit search
  const generalBrowse = filterAndSortCatalog(books, {
    tab: 'popular',
    category: 'all',
    region: 'all',
    tasteProfile: taste,
  });
  assert.equal(generalBrowse.some((b) => b.id === 'b-slice'), false);

  const directSearch = filterAndSortCatalog(books, {
    tab: 'popular',
    category: 'all',
    region: 'all',
    searchQuery: 'Winter Tea',
    tasteProfile: taste,
  });
  assert.equal(directSearch.some((b) => b.id === 'b-slice'), true);
});
