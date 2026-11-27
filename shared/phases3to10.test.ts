import assert from 'node:assert/strict';
import test from 'node:test';
import { detectDuplicateBooks, mergeBooksNonDestructively } from './libraryAdmin';
import {
  canEnableLivePayments,
  computePlatformAnalytics,
  createDefaultMembershipPlans,
  createDefaultPaymentProviders,
  evaluateRepeatInfringerStrike,
} from './platformCompliance';
import {
  canIngestFullChapters,
  createDefaultGlobalSources,
  filterNewFeedItems,
  parseRssOrAtomFeed,
  sanitizeSourceForPublicReader,
} from './sourcesRss';
import type {
  Book,
  Bookmark,
  CoinWallet,
  GlobalSourceRecord,
  ModeratorActivityRecord,
  NovelRequest,
  RightsHolderRecord,
  RssReviewQueueItem,
  TranslatedParagraph,
} from './types';

const NOW = '2026-11-18T10:00:00.000Z';

function makeBook(overrides: Partial<Book> & { id: string; title: string }): Book {
  return {
    author: 'Author Name',
    sourceLanguage: 'zh',
    sourceType: 'authorized-sample',
    category: 'Mystery & Archive',
    region: 'East Asia',
    popularityScore: 50,
    publishedDate: '2026-11-01',
    isNewRelease: false,
    catalogStatus: 'published',
    authorizationNote: 'Authorized',
    synopsis: 'Short synopsis.',
    chapters: [
      {
        id: `${overrides.id}-ch-1`,
        bookId: overrides.id,
        chapterNumber: 1,
        title: 'Chapter 1',
        paragraphs: [{ id: `${overrides.id}-ch-1-p-1`, index: 0, text: 'Opening line.', isDialogue: false }],
        wordCount: 2,
      },
    ],
    progress: {
      chapterId: `${overrides.id}-ch-1`,
      chapterNumber: 1,
      paragraphIndex: 0,
      percentComplete: 10,
      lastReadAt: '2026-11-10T10:00:00.000Z',
    },
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
    ...overrides,
  };
}

test('Phase 3: detectDuplicateBooks identifies matching sourceUrl and similar titles', () => {
  const b1 = makeBook({
    id: 'b-1',
    title: 'Chronicle of Misty Pavilions',
    author: 'Lin',
    sourceUrl: 'https://www.example.org/novels/misty',
    chapters: [
      {
        id: 'b-1-ch-1',
        bookId: 'b-1',
        chapterNumber: 1,
        title: 'Ch 1',
        paragraphs: [{ id: 'p1', index: 0, text: 'Alpha', isDialogue: false }],
        wordCount: 1,
      },
      {
        id: 'b-1-ch-2',
        bookId: 'b-1',
        chapterNumber: 2,
        title: 'Ch 2',
        paragraphs: [{ id: 'p2', index: 0, text: 'Beta', isDialogue: false }],
        wordCount: 1,
      },
    ],
  });
  const b2 = makeBook({
    id: 'b-2',
    title: 'Chronicle of Misty Pavilions (Mirror)',
    author: 'Lin',
    sourceUrl: 'http://example.org/novels/misty/',
  });
  const b3 = makeBook({
    id: 'b-3',
    title: 'Completely Distinct Story',
    author: 'Someone Else',
    sourceUrl: 'https://other.example.org/story',
  });

  const pairs = detectDuplicateBooks([b1, b2, b3]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].primaryBookId, 'b-1');
  assert.equal(pairs[0].duplicateBookId, 'b-2');
  assert.equal(pairs[0].similarityScore, 1);
});

test('Phase 3: mergeBooksNonDestructively preserves unique chapters, higher progress, and remaps bookmarks', () => {
  const primary = makeBook({
    id: 'b-primary',
    title: 'Midnight Archive',
    synopsis: 'Short',
    popularityScore: 80,
    progress: {
      chapterId: 'b-primary-ch-1',
      chapterNumber: 1,
      paragraphIndex: 0,
      percentComplete: 15,
      lastReadAt: '2026-11-10T10:00:00.000Z',
    },
  });
  const duplicate = makeBook({
    id: 'b-dup',
    title: 'Midnight Archive Copy',
    synopsis: 'A much longer and richer archival synopsis for the edition.',
    popularityScore: 140,
    chapters: [
      {
        id: 'b-dup-ch-1',
        bookId: 'b-dup',
        chapterNumber: 1,
        title: 'Chapter 1',
        paragraphs: [{ id: 'd-p1', index: 0, text: 'Opening line.', isDialogue: false }],
        wordCount: 2,
      },
      {
        id: 'b-dup-ch-2',
        bookId: 'b-dup',
        chapterNumber: 2,
        title: 'Chapter 2 Exclusive',
        paragraphs: [{ id: 'd-p2', index: 0, text: 'Unique second chapter content.', isDialogue: false }],
        wordCount: 4,
      },
    ],
    progress: {
      chapterId: 'b-dup-ch-2',
      chapterNumber: 2,
      paragraphIndex: 0,
      percentComplete: 85,
      lastReadAt: '2026-11-16T10:00:00.000Z',
    },
  });
  const bookmarks: Bookmark[] = [
    {
      id: 'bm-1',
      bookId: 'b-dup',
      bookTitle: 'Midnight Archive Copy',
      chapterId: 'b-dup-ch-2',
      chapterNumber: 2,
      chapterTitle: 'Chapter 2 Exclusive',
      paragraphIndex: 0,
      excerpt: 'Unique second chapter',
      note: 'Save spot',
      createdAt: NOW,
    },
    {
      id: 'bm-other',
      bookId: 'b-unrelated',
      chapterId: 'u-1',
      chapterNumber: 1,
      chapterTitle: 'Ch 1',
      paragraphIndex: 0,
      excerpt: 'Unrelated',
      note: '',
      createdAt: NOW,
    },
  ];

  const merged = mergeBooksNonDestructively({
    primary,
    duplicate,
    bookmarks,
    nowIso: NOW,
  });

  assert.equal(merged.mergedPrimary.chapters.length, 2);
  assert.equal(merged.appendedChaptersCount, 1);
  assert.equal(merged.mergedPrimary.progress.percentComplete, 85);
  assert.equal(merged.mergedPrimary.popularityScore, 140);
  assert.equal(merged.mergedPrimary.synopsis, duplicate.synopsis);
  assert.equal(merged.updatedDuplicate.catalogStatus, 'archived');
  assert.equal(merged.remappedBookmarksCount, 1);
  assert.equal(merged.remappedBookmarks[0].bookId, 'b-primary');
  assert.equal(merged.remappedBookmarks[0].bookTitle, 'Midnight Archive');
  assert.equal(merged.remappedBookmarks[1].bookId, 'b-unrelated');
});

test('Phase 5–7: canIngestFullChapters enforces strict rights boundary & sanitizeSourceForPublicReader strips internal fields', () => {
  const catalogOnly: GlobalSourceRecord = {
    ...createDefaultGlobalSources(NOW)[0],
    permissionMode: 'catalog-only',
    permissionStatus: 'authorized',
    licenseReference: 'Catalog referral',
    feedOrApiUrl: 'https://secret-internal-endpoint.example.org/rss',
    notes: 'Internal legal notes should stay hidden from public readers',
  };
  assert.equal(canIngestFullChapters(catalogOnly).allowed, false);

  const authUpdates: GlobalSourceRecord = {
    ...catalogOnly,
    permissionMode: 'authorized-updates',
  };
  assert.equal(canIngestFullChapters(authUpdates).allowed, false);

  const missingLicense: GlobalSourceRecord = {
    ...catalogOnly,
    permissionMode: 'licensed-translation',
    licenseReference: '   ',
  };
  assert.equal(canIngestFullChapters(missingLicense).allowed, false);

  const suspendedLicensed: GlobalSourceRecord = {
    ...catalogOnly,
    permissionMode: 'licensed-translation',
    permissionStatus: 'suspended',
  };
  assert.equal(canIngestFullChapters(suspendedLicensed).allowed, false);

  const validLicensed: GlobalSourceRecord = {
    ...catalogOnly,
    permissionMode: 'licensed-translation',
    permissionStatus: 'authorized',
    licenseReference: 'PD-2026-VERIFIED',
  };
  assert.equal(canIngestFullChapters(validLicensed).allowed, true);

  const sanitized = sanitizeSourceForPublicReader(validLicensed) as unknown as Record<string, unknown>;
  assert.equal('licenseReference' in sanitized, false);
  assert.equal('feedOrApiUrl' in sanitized, false);
  assert.equal('notes' in sanitized, false);
  assert.equal(sanitized.supportsInAppTranslation, true);
  assert.equal(sanitizeSourceForPublicReader(catalogOnly).supportsInAppTranslation, false);
});

test('Phase 6: parseRssOrAtomFeed parses both RSS and Atom XML and filterNewFeedItems deduplicates', () => {
  const rssXml = `<?xml version="1.0"?>
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[Chapter 10: Lanterns]]></title>
        <link>https://pub.example.org/ch10</link>
        <guid>guid-10</guid>
        <description>&lt;p&gt;Brief &amp; clean summary.&lt;/p&gt;</description>
        <pubDate>Tue, 17 Nov 2026 08:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Chapter 11: Dawn</title>
        <link>https://pub.example.org/ch11</link>
        <guid>guid-11</guid>
        <description>Second update</description>
      </item>
    </channel></rss>`;

  const rssItems = parseRssOrAtomFeed(rssXml);
  assert.equal(rssItems.length, 2);
  assert.equal(rssItems[0].title, 'Chapter 10: Lanterns');
  assert.equal(rssItems[0].summary, 'Brief & clean summary.');

  const atomXml = `<?xml version="1.0"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <id>atom-1</id>
        <title>Atom Release One</title>
        <link href="https://atom.example.org/1" />
        <summary>Atom summary text</summary>
        <updated>2026-11-17T09:00:00Z</updated>
      </entry>
    </feed>`;

  const atomItems = parseRssOrAtomFeed(atomXml);
  assert.equal(atomItems.length, 1);
  assert.equal(atomItems[0].guid, 'atom-1');
  assert.equal(atomItems[0].link, 'https://atom.example.org/1');

  const source = createDefaultGlobalSources(NOW)[0];
  const existingQueue: RssReviewQueueItem[] = [
    {
      id: 'rssq-existing',
      sourceId: source.id,
      sourceName: source.name,
      permissionMode: source.permissionMode,
      guid: 'guid-10',
      title: 'Chapter 10: Lanterns',
      link: 'https://pub.example.org/ch10',
      summary: 'Brief & clean summary.',
      publishedAt: NOW,
      detectedAt: NOW,
      status: 'pending',
    },
  ];
  const filtered = filterNewFeedItems(source, rssItems, existingQueue, NOW);
  assert.equal(filtered.duplicateCount, 1);
  assert.equal(filtered.newItems.length, 1);
  assert.equal(filtered.newItems[0].guid, 'guid-11');
});

test('Phase 8: canEnableLivePayments blocks live mode until credentials, onboarding, webhooks, and payout readiness are verified', () => {
  const providers = createDefaultPaymentProviders({}, NOW);
  const stripe = providers.find((p) => p.id === 'stripe')!;
  assert.equal(canEnableLivePayments(stripe).allowed, false);
  assert.equal(
    canEnableLivePayments({
      ...stripe,
      onboardingComplete: true,
      webhookVerified: true,
      payoutReady: true,
    }).allowed,
    false
  );
  assert.equal(
    canEnableLivePayments({
      ...stripe,
      apiKeyConfigured: true,
      webhookSecretConfigured: true,
      onboardingComplete: true,
      webhookVerified: false,
      payoutReady: true,
    }).allowed,
    false
  );
  assert.equal(
    canEnableLivePayments({
      ...stripe,
      apiKeyConfigured: true,
      webhookSecretConfigured: true,
      onboardingComplete: true,
      webhookVerified: true,
      payoutReady: true,
    }).allowed,
    true
  );
  assert.ok(createDefaultMembershipPlans(NOW).length >= 3);
});

test('Phase 9: evaluateRepeatInfringerStrike escalates warned at 1-2 strikes and suspended at 3+', () => {
  const holder: RightsHolderRecord = {
    id: 'rh-1',
    name: 'Test Publisher',
    contactEmail: 'rights@publisher.org',
    organization: 'Test Org',
    verified: true,
    strikeCount: 0,
    status: 'active',
    notes: '',
    createdAt: NOW,
    updatedAt: NOW,
  };
  const s1 = evaluateRepeatInfringerStrike(holder, 1);
  assert.equal(s1.nextStrikes, 1);
  assert.equal(s1.nextStatus, 'warned');

  const s2 = evaluateRepeatInfringerStrike({ ...holder, strikeCount: 1, status: 'warned' }, 1);
  assert.equal(s2.nextStrikes, 2);
  assert.equal(s2.nextStatus, 'warned');

  const s3 = evaluateRepeatInfringerStrike({ ...holder, strikeCount: 2, status: 'warned' }, 1);
  assert.equal(s3.nextStrikes, 3);
  assert.equal(s3.nextStatus, 'suspended');
});

test('Phase 10: computePlatformAnalytics aggregates books, wallets, requests, translations, and moderator actions', () => {
  const activeBook = makeBook({ id: 'b-a', title: 'Book A', popularityScore: 95, sourceLanguage: 'zh' });
  const removedBook = makeBook({
    id: 'b-r',
    title: 'Removed Book',
    popularityScore: 999,
    catalogStatus: 'removed',
  });
  const requests: NovelRequest[] = [
    {
      id: 'req-1',
      title: 'Req 1',
      author: 'Author',
      summary: 'Summary',
      coverArtUrl: 'preset:botanical-codex',
      sourceLanguage: 'ja',
      category: 'Speculative',
      region: 'East Asia',
      submittedByUid: 'u1',
      submittedByName: 'Reader',
      status: 'queued',
      goldVotes: 4,
      silverVotes: 15,
      priorityScore: 415,
      sourceChapters: [],
      translatedChapters: [],
      translationTargetLanguage: 'en',
      translationStyle: 'natural',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  const wallets: Record<string, CoinWallet> = {
    u1: {
      uid: 'u1',
      goldCoins: 3,
      silverCoins: 45,
      lifetimeGoldPurchased: 0,
      lifetimeSilverEarned: 45,
      totalSilverConverted: 0,
      paidTier: 'free',
      lastGoalResetDate: '2026-11-18',
      claimedDailyGoals: [],
      updatedAt: NOW,
    },
  };
  const translations: Record<string, TranslatedParagraph> = {
    k1: {
      paragraphId: 'p1',
      paragraphIndex: 0,
      originalText: 'A',
      translatedText: 'A',
      targetLanguage: 'en',
      style: 'natural',
      providerId: 'mock-translator',
      providerLabel: 'Mock',
      isMock: true,
      appliedGlossaryTerms: [],
      translatedAt: NOW,
    },
  };
  const moderatorActivity: ModeratorActivityRecord[] = [
    {
      id: 'act-1',
      actorUid: 'owner-1',
      actorEmail: 'owner@site.org',
      actorRole: 'owner',
      action: 'book.metadata_updated',
      targetType: 'book',
      targetId: 'b-a',
      summary: 'Updated metadata',
      createdAt: NOW,
    },
  ];

  const analytics = computePlatformAnalytics({
    books: [activeBook, removedBook],
    requests,
    translations,
    wallets,
    moderatorActivity,
  });

  assert.equal(analytics.topBooks.length, 1);
  assert.equal(analytics.topBooks[0].id, 'b-a');
  assert.equal(analytics.totalTranslatedParagraphs, 1);
  assert.equal(analytics.totalGoldCoinsInWallets, 3);
  assert.equal(analytics.totalSilverCoinsInWallets, 45);
  assert.equal(analytics.totalRequestGoldVotes, 4);
  assert.equal(analytics.totalRequestSilverVotes, 15);
  assert.equal(analytics.moderatorActionCounts[0].count, 1);
});
