import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DATA_RETENTION_POLICY,
  canEnableLivePayments,
  createDefaultPaymentProviders,
  evaluateRefundRequest,
  evaluateSourceIngestionAccess,
} from './platformCompliance';
import { createDefaultGlobalSources } from './sourcesRss';
import type { Book, GlobalSourceRecord, RevenueTransactionRecord } from './types';

const NOW = '2026-11-18T12:00:00.000Z';

function makeSource(overrides: Partial<GlobalSourceRecord>): GlobalSourceRecord {
  return {
    ...createDefaultGlobalSources(NOW)[0],
    ...overrides,
  };
}

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-test-1',
    title: 'Sample Chronicle',
    author: 'Author A',
    sourceLanguage: 'zh',
    sourceType: 'authorized-sample',
    category: 'Mystery & Archive',
    region: 'East Asia',
    popularityScore: 100,
    publishedDate: '2026-11-10',
    isNewRelease: false,
    catalogStatus: 'published',
    authorizationNote: 'Authorized sample',
    synopsis: 'Synopsis',
    chapters: [
      {
        id: 'book-test-1-ch-1',
        bookId: 'book-test-1',
        chapterNumber: 1,
        title: 'Chapter 1',
        paragraphs: [{ id: 'p1', index: 0, text: 'Line 1', isDialogue: false }],
        wordCount: 2,
      },
    ],
    progress: {
      chapterId: 'book-test-1-ch-1',
      chapterNumber: 1,
      paragraphIndex: 0,
      percentComplete: 0,
      lastReadAt: NOW,
    },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

test('Phase 1 Security: evaluateSourceIngestionAccess requires verified non-blocked auth and blocks catalog-only/suspended sources', () => {
  const sources: GlobalSourceRecord[] = [
    makeSource({
      id: 'src-catalog',
      name: 'Catalog Only Press',
      canonicalUrl: 'https://catalog-only.example.org',
      permissionMode: 'catalog-only',
      permissionStatus: 'authorized',
      isEnabled: true,
    }),
    makeSource({
      id: 'src-licensed',
      name: 'Open Heritage Feed',
      canonicalUrl: 'https://open-heritage.example.org',
      permissionMode: 'licensed-translation',
      permissionStatus: 'authorized',
      licenseReference: 'PD-2026',
      isEnabled: true,
    }),
    makeSource({
      id: 'src-disabled',
      name: 'Disabled Source',
      canonicalUrl: 'https://disabled.example.org',
      permissionMode: 'licensed-translation',
      permissionStatus: 'authorized',
      licenseReference: 'PD-2026',
      isEnabled: false,
    }),
  ];

  // Unauthenticated fetch rejected with 401
  const unauth = evaluateSourceIngestionAccess({
    action: 'fetch-url',
    url: 'https://open-heritage.example.org/work-1',
    actorUid: null,
    globalSources: sources,
  });
  assert.equal(unauth.allowed, false);
  assert.equal(unauth.statusCode, 401);

  // Blocked user rejected with 403
  const blockedUser = evaluateSourceIngestionAccess({
    action: 'fetch-url',
    url: 'https://open-heritage.example.org/work-1',
    actorUid: 'u1',
    actorBlocked: true,
    actorBlockedReason: 'Suspended',
    globalSources: sources,
  });
  assert.equal(blockedUser.allowed, false);
  assert.equal(blockedUser.statusCode, 403);

  // Catalog-only source fetch rejected with 403
  const catalogBlocked = evaluateSourceIngestionAccess({
    action: 'fetch-url',
    url: 'https://www.catalog-only.example.org/chapter/1',
    actorUid: 'u1',
    globalSources: sources,
  });
  assert.equal(catalogBlocked.allowed, false);
  assert.equal(catalogBlocked.statusCode, 403);

  // Disabled licensed source rejected with 403
  const disabledBlocked = evaluateSourceIngestionAccess({
    action: 'fetch-url',
    url: 'https://disabled.example.org/story',
    actorUid: 'u1',
    globalSources: sources,
  });
  assert.equal(disabledBlocked.allowed, false);
  assert.equal(disabledBlocked.statusCode, 403);

  // Active licensed source allowed
  const licensedAllowed = evaluateSourceIngestionAccess({
    action: 'fetch-url',
    url: 'https://open-heritage.example.org/work-1',
    actorUid: 'u1',
    globalSources: sources,
  });
  assert.equal(licensedAllowed.allowed, true);
  assert.equal(licensedAllowed.matchedSource?.id, 'src-licensed');
});

test('Phase 1 Security: recrawl blocks non-uploader overwriting sample books or cross-domain hijacking', () => {
  const sampleBook = makeBook({
    id: 'sample-1',
    sourceType: 'authorized-sample',
    sourceUrl: 'https://sample.example.org/ch1',
  });
  const userBook = makeBook({
    id: 'user-book-1',
    sourceType: 'web-url',
    sourceUrl: 'https://myblog.example.org/ch1',
    submittedByUid: 'owner-reader',
  });

  // Non-staff user cannot recrawl built-in authorized sample book
  const denySample = evaluateSourceIngestionAccess({
    action: 'recrawl',
    url: 'https://other.example.org/evil',
    actorUid: 'random-reader',
    isStaffLibraryManager: false,
    globalSources: [],
    book: sampleBook,
  });
  assert.equal(denySample.allowed, false);
  assert.equal(denySample.statusCode, 403);

  // Non-owner cannot recrawl another user's uploaded URL book
  const denyOtherOwner = evaluateSourceIngestionAccess({
    action: 'recrawl',
    url: 'https://myblog.example.org/ch1',
    actorUid: 'other-reader',
    isStaffLibraryManager: false,
    globalSources: [],
    book: userBook,
  });
  assert.equal(denyOtherOwner.allowed, false);

  // Uploader cannot hijack recrawl to an unrelated domain
  const denyCrossDomain = evaluateSourceIngestionAccess({
    action: 'recrawl',
    url: 'https://unrelated.example.org/ch1',
    actorUid: 'owner-reader',
    isStaffLibraryManager: false,
    globalSources: [],
    book: userBook,
  });
  assert.equal(denyCrossDomain.allowed, false);

  // Uploader can recrawl same domain
  const allowSameDomain = evaluateSourceIngestionAccess({
    action: 'recrawl',
    url: 'https://myblog.example.org/ch2',
    actorUid: 'owner-reader',
    isStaffLibraryManager: false,
    globalSources: [],
    book: userBook,
  });
  assert.equal(allowSameDomain.allowed, true);

  // Removed/restricted book cannot be recrawled even by staff
  const denyRemoved = evaluateSourceIngestionAccess({
    action: 'recrawl',
    url: 'https://myblog.example.org/ch1',
    actorUid: 'admin-1',
    isStaffLibraryManager: true,
    globalSources: [],
    book: makeBook({ catalogStatus: 'removed', sourceUrl: 'https://myblog.example.org/ch1' }),
  });
  assert.equal(denyRemoved.allowed, false);
});

test('Phase 1 Security: payment live gate & refund integrity reject unconfigured live billing and unreconciled live refunds', () => {
  const stripe = createDefaultPaymentProviders(
    { STRIPE_SECRET_KEY: 'sk_test_mock', STRIPE_WEBHOOK_SECRET: 'whsec_mock' },
    NOW
  ).find((p) => p.id === 'stripe')!;

  assert.equal(
    canEnableLivePayments({
      ...stripe,
      onboardingComplete: true,
      webhookVerified: true,
      payoutReady: false,
    }).allowed,
    false
  );
  assert.equal(
    canEnableLivePayments({
      ...stripe,
      onboardingComplete: true,
      webhookVerified: true,
      payoutReady: true,
    }).allowed,
    true
  );

  const tx: RevenueTransactionRecord = {
    id: 'tx-100',
    uid: 'u1',
    userEmail: 'reader@example.org',
    providerId: 'stripe',
    planId: 'scholar',
    amountUsd: 14.99,
    currency: 'USD',
    status: 'completed',
    createdAt: NOW,
  };

  // Live provider rejects local sandbox-ledger refund without external refund reference
  const liveNoRef = evaluateRefundRequest({
    tx,
    provider: {
      ...stripe,
      mode: 'live',
      onboardingComplete: true,
      webhookVerified: true,
      payoutReady: true,
    },
    reason: 'Duplicate charge',
    refundMode: 'sandbox-ledger',
  });
  assert.equal(liveNoRef.allowed, false);

  // Live provider accepts explicit external gateway reconciliation reference
  const liveWithRef = evaluateRefundRequest({
    tx,
    provider: {
      ...stripe,
      mode: 'live',
      onboardingComplete: true,
      webhookVerified: true,
      payoutReady: true,
    },
    reason: 'Duplicate charge',
    refundMode: 'external-reference',
    externalRefundRef: 're_3PxStripe1234',
  });
  assert.equal(liveWithRef.allowed, true);
  assert.equal(liveWithRef.refundMode, 'external-reference');
});

test('Phase 1 Security: canonical retention policy discloses deletion scope and Starter Tier admin limitation', () => {
  assert.ok(DATA_RETENTION_POLICY.policyVersion.length > 0);
  assert.ok(DATA_RETENTION_POLICY.deletedOrAnonymizedSummary.length >= 2);
  assert.ok(DATA_RETENTION_POLICY.retainedRecordsSummary.length >= 2);
  assert.match(DATA_RETENTION_POLICY.adminDeletionLimitationNotice, /Firebase Starter Tier/i);
});
