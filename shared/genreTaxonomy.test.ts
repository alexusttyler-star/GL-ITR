import assert from 'node:assert/strict';
import test from 'node:test';
import {
  backfillBookTaxonomy,
  createSeedCountryOrigins,
  createSeedCulturalSubgenres,
  createSeedRegionGroupings,
  createSeedTropeTags,
  createSeedUniversalGenres,
} from './genreTaxonomy';
import type { Book } from './types';

test('4-layer genre taxonomy separates Universal Genres, editorial-candidate Cultural Subgenres, Tropes, ISO countries, and Region Groupings', () => {
  const universal = createSeedUniversalGenres();
  const subgenres = createSeedCulturalSubgenres();
  const tropes = createSeedTropeTags();
  const countries = createSeedCountryOrigins();
  const regions = createSeedRegionGroupings();

  // Broad universal genres go far beyond fantasy
  const slugs = new Set(universal.map((g) => g.slug));
  for (const required of [
    'romance',
    'contemporary',
    'historical',
    'mystery',
    'thriller',
    'sci-fi',
    'horror',
    'comedy',
    'drama',
    'slice-of-life',
    'literary-fiction',
    'poetry',
    'non-fiction',
    'memoir',
    'essay',
    'action',
    'adventure',
    'sports',
    'psychological',
    'supernatural',
    'isekai',
    'litrpg',
    'urban-fantasy',
    'villainess',
  ]) {
    assert.equal(slugs.has(required), true, `Missing universal genre ${required}`);
  }

  for (const formatTropeId of [
    'trope-webnovel',
    'trope-manga',
    'trope-manhwa',
    'trope-manhua',
    'trope-webtoon',
  ]) {
    assert.equal(
      tropes.some((t) => t.id === formatTropeId),
      true,
      `Missing format trope ${formatTropeId}`
    );
  }

  // Country/cultural subgenres start as editorial-candidate until promoted
  assert.ok(subgenres.length >= 15);
  for (const sg of subgenres) {
    assert.equal(sg.editorialStatus, 'editorial-candidate');
  }

  // Arab countries & Tibet stay in RegionGroupings rather than fabricated ISO codes
  assert.ok(regions.some((r) => r.id === 'region-mena'));
  assert.ok(regions.some((r) => r.id === 'region-tibet-himalayas'));
  for (const c of countries) {
    assert.match(c.code, /^[A-Z]{2}$/);
  }
  assert.equal(countries.some((c) => c.name.toLowerCase().includes('arab countries')), false);

  // BL / GL / Yaoi / Yuri are NEVER marked adult explicit
  for (const slug of ['bl', 'gl', 'yaoi', 'yuri']) {
    const tag = tropes.find((t) => t.slug === slug);
    assert.ok(tag, `Missing relationship trope ${slug}`);
    assert.equal(tag.isAdultExplicit, false);
  }
});

test('backfillBookTaxonomy maps legacy book categories/regions, defaults workFormat, and marks user uploads private', () => {
  const now = '2026-11-20T00:00:00.000Z';
  const legacyPublic: Book = {
    id: 'b-pub',
    title: 'Sample',
    author: 'Author',
    sourceLanguage: 'vi',
    sourceType: 'authorized-sample',
    category: 'Indigenous Tiên Hiệp & Huyền Huyễn',
    region: 'Southeast Asia',
    popularityScore: 100,
    publishedDate: '2026-01-01',
    isNewRelease: false,
    authorizationNote: 'Authorized',
    synopsis: 'Test',
    chapters: [],
    progress: { chapterId: 'c1', chapterNumber: 1, paragraphIndex: 0, percentComplete: 0, lastReadAt: now },
    createdAt: now,
    updatedAt: now,
  };
  const backfilledPublic = backfillBookTaxonomy(legacyPublic);
  assert.equal(backfilledPublic.workFormat, 'webnovel');
  assert.equal(backfilledPublic.countryOfOriginCode, 'VN');
  assert.equal(backfilledPublic.visibility, 'public');
  assert.ok(backfilledPublic.universalGenreIds?.includes('ugenre-cultivation'));
  assert.ok(backfilledPublic.culturalSubgenreIds?.includes('subgenre-vn-tien-hiep'));

  const explicitManhwa = backfillBookTaxonomy({
    ...legacyPublic,
    id: 'b-manhwa',
    workFormat: 'manhwa',
  });
  assert.equal(explicitManhwa.workFormat, 'manhwa');

  const legacyUpload: Book = {
    ...legacyPublic,
    id: 'b-priv',
    sourceType: 'user-upload',
  };
  const backfilledPrivate = backfillBookTaxonomy(legacyUpload);
  assert.equal(backfilledPrivate.visibility, 'private');
  assert.equal(backfilledPrivate.workRights, 'private-user');
});
