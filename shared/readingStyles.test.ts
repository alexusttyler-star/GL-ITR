import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultGenres, createDefaultRegionalCategories } from './libraryAdmin';
import { filterAndSortCatalog } from './recommendations';
import {
  deriveLegacyReadingStyle,
  findPageIndexForParagraph,
  paginateParagraphsByViewport,
  resolveEffectiveTextDirection,
  resolveReaderConfiguration,
  resolveSwipePageAction,
} from './readingStyles';
import { BOOK_CATEGORIES, LANGUAGE_CODES, LANGUAGE_LABELS, type BookSummary } from './types';

test('resolveReaderConfiguration separates layoutMode, pageTurnDirection, textDirection, and writingMode', () => {
  const rtlPaginated = resolveReaderConfiguration({ readingStyle: 'rtl' });
  assert.equal(rtlPaginated.layoutMode, 'paginated');
  assert.equal(rtlPaginated.pageTurnDirection, 'rtl');
  assert.equal(rtlPaginated.textDirection, 'auto');
  assert.equal(rtlPaginated.writingMode, 'horizontal-tb');
  assert.equal(resolveEffectiveTextDirection(rtlPaginated.textDirection, 'zh'), 'ltr');

  const bottomUpPaginated = resolveReaderConfiguration({
    readerLayoutMode: 'paginated',
    pageTurnDirection: 'bottom-to-top',
    textDirection: 'ltr',
    writingMode: 'vertical-rl',
  });
  assert.equal(bottomUpPaginated.layoutMode, 'paginated');
  assert.equal(bottomUpPaginated.pageTurnDirection, 'bottom-to-top');
  assert.equal(bottomUpPaginated.writingMode, 'vertical-rl');
});

test('paginateParagraphsByViewport preserves logical paragraph order and adapts to small vs large viewports', () => {
  const paragraphs = Array.from({ length: 12 }, (_, idx) => ({
    index: idx,
    text: `Paragraph ${idx + 1}: A lantern sways gently along the canal stone wall while evening mist settles across every arched bridge.`,
  }));

  const phonePages = paginateParagraphsByViewport(paragraphs, {
    viewportWidth: 360,
    viewportHeight: 620,
    fontSize: 20,
    lineHeight: 1.85,
    paragraphSpacing: 'relaxed',
    displayMode: 'side-by-side',
  });

  const desktopPages = paginateParagraphsByViewport(paragraphs, {
    viewportWidth: 960,
    viewportHeight: 920,
    fontSize: 17,
    lineHeight: 1.7,
    paragraphSpacing: 'compact',
    displayMode: 'translated',
  });

  assert.ok(phonePages.length > desktopPages.length);
  const flattened = phonePages.flat().map((p) => p.index);
  assert.deepEqual(
    flattened,
    paragraphs.map((p) => p.index)
  );
  assert.equal(findPageIndexForParagraph(phonePages, 0), 0);
});

test('resolveSwipePageAction handles full-surface swipes for LTR, RTL, and Bottom-to-Top and ignores selections/controls', () => {
  assert.equal(
    resolveSwipePageAction({ direction: 'ltr', deltaX: -65, deltaY: 8 }),
    'next-page'
  );
  assert.equal(
    resolveSwipePageAction({ direction: 'ltr', deltaX: 65, deltaY: -4 }),
    'prev-page'
  );

  assert.equal(
    resolveSwipePageAction({ direction: 'rtl', deltaX: 70, deltaY: 4 }),
    'next-page'
  );
  assert.equal(
    resolveSwipePageAction({ direction: 'rtl', deltaX: -70, deltaY: -3 }),
    'prev-page'
  );

  assert.equal(
    resolveSwipePageAction({ direction: 'bottom-to-top', deltaX: 5, deltaY: -72 }),
    'next-page'
  );
  assert.equal(
    resolveSwipePageAction({ direction: 'bottom-to-top', deltaX: 2, deltaY: 72 }),
    'prev-page'
  );

  assert.equal(
    resolveSwipePageAction({
      direction: 'ltr',
      deltaX: -80,
      deltaY: 0,
      isTextSelected: true,
    }),
    null
  );
  assert.equal(
    resolveSwipePageAction({
      direction: 'ltr',
      deltaX: -80,
      deltaY: 0,
      startedOnInteractiveControl: true,
    }),
    null
  );
  assert.equal(
    resolveSwipePageAction({
      direction: 'ltr',
      deltaX: -80,
      deltaY: 0,
      narrationZonesActive: true,
    }),
    null
  );
});

test('resolveEffectiveTextDirection auto-detects RTL for Arabic and Persian and seeds all global genres/languages', () => {
  assert.equal(resolveEffectiveTextDirection('auto', 'ar'), 'rtl');
  assert.equal(resolveEffectiveTextDirection('auto', 'fa'), 'rtl');
  assert.equal(resolveEffectiveTextDirection('ltr', 'ar'), 'ltr');
  assert.equal(resolveEffectiveTextDirection('auto', 'vi'), 'ltr');
  assert.equal(resolveEffectiveTextDirection('auto', 'am'), 'ltr');

  for (const code of LANGUAGE_CODES) {
    assert.ok(LANGUAGE_LABELS[code], `Missing label for ${code}`);
  }
  assert.ok(LANGUAGE_CODES.length >= 35);

  assert.ok(BOOK_CATEGORIES.length >= 45, `Expected >=45 categories, got ${BOOK_CATEGORIES.length}`);
  const genres = createDefaultGenres();
  for (const cat of BOOK_CATEGORIES) {
    assert.equal(
      genres.some((g) => g.name === cat),
      true,
      `Missing default genre definition for "${cat}"`
    );
  }
  const regionals = createDefaultRegionalCategories();
  assert.equal(regionals.some((r) => r.name === 'Vietnam'), true);
  assert.equal(regionals.some((r) => r.name === 'Ethiopia & Horn of Africa'), true);
});

test('resolveSwipePageAction rejects sub-threshold, diagonal noise, and handles vertical swipe directions accurately', () => {
  // Sub-threshold horizontal & vertical swipes should return null
  assert.equal(
    resolveSwipePageAction({ direction: 'ltr', deltaX: -30, deltaY: 0, thresholdPx: 42 }),
    null
  );
  assert.equal(
    resolveSwipePageAction({ direction: 'bottom-to-top', deltaX: 0, deltaY: -39, thresholdPx: 42 }),
    null
  );

  // Diagonal ambiguous motion where dominant axis isn't 1.15x the minor axis should return null
  assert.equal(
    resolveSwipePageAction({ direction: 'ltr', deltaX: -60, deltaY: 58 }),
    null
  );
  assert.equal(
    resolveSwipePageAction({ direction: 'bottom-to-top', deltaX: 55, deltaY: -60 }),
    null
  );

  // Clear vertical bottom-to-top swipes advance/rewind pages regardless of horizontal micro-jitter
  assert.equal(
    resolveSwipePageAction({ direction: 'bottom-to-top', deltaX: 12, deltaY: -85 }),
    'next-page'
  );
  assert.equal(
    resolveSwipePageAction({ direction: 'bottom-to-top', deltaX: -10, deltaY: 85 }),
    'prev-page'
  );
});

test('resolveReaderConfiguration keeps layoutMode, pageTurnDirection, textDirection, and writingMode orthogonal', () => {
  const rtlBookWithLtrTurns = resolveReaderConfiguration({
    readingStyle: 'ltr',
    readerLayoutMode: 'paginated',
    pageTurnDirection: 'ltr',
    textDirection: 'auto',
    writingMode: 'horizontal-tb',
  });
  assert.equal(rtlBookWithLtrTurns.layoutMode, 'paginated');
  assert.equal(rtlBookWithLtrTurns.pageTurnDirection, 'ltr');
  assert.equal(resolveEffectiveTextDirection(rtlBookWithLtrTurns.textDirection, 'ar'), 'rtl');

  const infiniteWithExplicitRtlText = resolveReaderConfiguration({
    readingStyle: 'infinite-scroll',
    readerLayoutMode: 'infinite-scroll',
    textDirection: 'rtl',
    writingMode: 'vertical-lr',
  });
  assert.equal(infiniteWithExplicitRtlText.layoutMode, 'infinite-scroll');
  assert.equal(infiniteWithExplicitRtlText.writingMode, 'vertical-lr');
  assert.equal(resolveEffectiveTextDirection(infiniteWithExplicitRtlText.textDirection, 'en'), 'rtl');
});

test('deriveLegacyReadingStyle unifies layoutMode and pageTurnDirection mapping consistently', () => {
  assert.equal(deriveLegacyReadingStyle('paginated', 'ltr'), 'ltr');
  assert.equal(deriveLegacyReadingStyle('paginated', 'rtl'), 'rtl');
  assert.equal(deriveLegacyReadingStyle('paginated', 'bottom-to-top'), 'bottom-to-top');
  assert.equal(deriveLegacyReadingStyle('infinite-scroll', 'ltr'), 'infinite-scroll');
  assert.equal(deriveLegacyReadingStyle('vertical', 'ltr'), 'vertical');
  assert.equal(deriveLegacyReadingStyle('vertical', 'bottom-to-top'), 'bottom-to-top');
});

test('paginateParagraphsByViewport adapts cleanly to accessibility letter/word spacing and preserves paragraph page anchor', () => {
  const paragraphs = Array.from({ length: 10 }, (_, idx) => ({
    index: idx,
    text: `Paragraph ${idx + 1}: The mist lingered above the willow canal as lanterns flickered along the wet flagstones.`,
  }));

  const standard = paginateParagraphsByViewport(paragraphs, {
    viewportWidth: 390,
    viewportHeight: 720,
    fontSize: 18,
    lineHeight: 1.75,
    paragraphSpacing: 'comfortable',
    displayMode: 'translated',
  });

  const dyslexiaSpaced = paginateParagraphsByViewport(paragraphs, {
    viewportWidth: 390,
    viewportHeight: 720,
    fontSize: 18,
    lineHeight: 1.75,
    paragraphSpacing: 'comfortable',
    displayMode: 'translated',
    letterSpacingEm: 0.08,
    wordSpacingEm: 0.2,
    wideFontFactor: 1.12,
  });

  assert.ok(dyslexiaSpaced.length >= standard.length);
  assert.deepEqual(
    dyslexiaSpaced.flat().map((p) => p.index),
    paragraphs.map((p) => p.index)
  );
  const targetPage = findPageIndexForParagraph(dyslexiaSpaced, 7);
  assert.ok(dyslexiaSpaced[targetPage].some((p) => p.index === 7));
});

test('filterAndSortCatalog filters cleanly by WorkFormat and expanded Webnovel/Comic categories', () => {
  const now = '2026-11-26T00:00:00.000Z';
  const makeSummary = (id: string, workFormat: BookSummary['workFormat'], category: BookSummary['category']): BookSummary => ({
    id,
    title: `Title ${id}`,
    author: 'Author',
    sourceLanguage: 'ko',
    sourceType: 'authorized-sample',
    workFormat,
    category,
    region: 'East Asia',
    popularityScore: 100,
    publishedDate: '2026-01-01',
    isNewRelease: true,
    authorizationNote: 'Authorized',
    synopsis: 'Tower hunter regression story.',
    chapterCount: 12,
    totalWords: 1200,
    chaptersMeta: Array.from({ length: 12 }, (_, index) => ({
      id: `c${index + 1}`,
      chapterNumber: index + 1,
      title: `Chapter ${index + 1}`,
      wordCount: 100,
    })),
    progress: { chapterId: 'c1', chapterNumber: 1, paragraphIndex: 0, percentComplete: 0, lastReadAt: now },
    createdAt: now,
    updatedAt: now,
  });

  const sample: BookSummary[] = [
    makeSummary('wn', 'webnovel', 'LitRPG & System'),
    makeSummary('mh', 'manhwa', 'Tower, Hunter & Dungeon'),
    makeSummary('mg', 'manga', 'Isekai & Transmigration'),
  ];

  const manhwaOnly = filterAndSortCatalog(sample, {
    tab: 'popular',
    category: 'all',
    region: 'all',
    workFormat: 'manhwa',
  });
  assert.deepEqual(
    manhwaOnly.map((b) => b.id),
    ['mh']
  );

  const mangaCategory = filterAndSortCatalog(sample, {
    tab: 'popular',
    category: 'all',
    selectedCategories: ['Isekai & Transmigration'],
    region: 'all',
  });
  assert.deepEqual(
    mangaCategory.map((b) => b.id),
    ['mg']
  );
});

