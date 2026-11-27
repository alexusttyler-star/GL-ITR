import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAppPath,
  mapToProfileSection,
  mapToSettingsSection,
  parseAppLocation,
} from './appRoutes';

test('parseAppLocation parses primary destinations, query tabs, /settings vs /profile routes, and reader deep links', () => {
  assert.deepEqual(parseAppLocation('/', ''), { route: 'home' });
  assert.deepEqual(parseAppLocation('/discover', '?tab=trending'), {
    route: 'discover',
    discoverTab: 'trending',
  });
  assert.deepEqual(parseAppLocation('/library', '?tab=passages'), {
    route: 'library',
    libraryTab: 'passages',
  });
  assert.deepEqual(parseAppLocation('/bookmarks', ''), {
    route: 'library',
    libraryTab: 'passages',
  });
  assert.deepEqual(parseAppLocation('/history', ''), {
    route: 'library',
    libraryTab: 'history',
  });
  assert.deepEqual(parseAppLocation('/community', ''), { route: 'community' });
  assert.deepEqual(parseAppLocation('/profile', ''), {
    route: 'profile',
  });
  assert.deepEqual(parseAppLocation('/profile', '?section=accessibility'), {
    route: 'profile',
    profileSection: 'accessibility',
  });
  assert.deepEqual(parseAppLocation('/settings', '?section=translation'), {
    route: 'settings',
    settingsSection: 'languages',
  });
  assert.deepEqual(parseAppLocation('/settings', '?section=providers'), {
    route: 'settings',
    settingsSection: 'providers',
  });
  assert.deepEqual(parseAppLocation('/reader', '?book=book-rain-pavilion&chapter=ch-2'), {
    route: 'reader',
    bookId: 'book-rain-pavilion',
    chapterId: 'ch-2',
  });
});

test('buildAppPath serializes clean canonical URLs for /settings and /profile and maps section IDs', () => {
  assert.equal(buildAppPath({ route: 'home' }), '/');
  assert.equal(buildAppPath({ route: 'discover', discoverTab: 'popular' }), '/discover');
  assert.equal(
    buildAppPath({ route: 'discover', discoverTab: 'recommended' }),
    '/discover?tab=recommended'
  );
  assert.equal(buildAppPath({ route: 'library', libraryTab: 'all' }), '/library');
  assert.equal(
    buildAppPath({ route: 'library', libraryTab: 'collections' }),
    '/library?tab=collections'
  );
  assert.equal(buildAppPath({ route: 'settings', settingsSection: 'reading' }), '/settings');
  assert.equal(
    buildAppPath({ route: 'settings', settingsSection: 'providers' }),
    '/settings?section=providers'
  );
  assert.equal(buildAppPath({ route: 'profile', profileSection: 'overview' }), '/profile');
  assert.equal(
    buildAppPath({ route: 'profile', profileSection: 'privacy' }),
    '/profile?section=privacy'
  );
  assert.equal(
    buildAppPath({ route: 'reader', bookId: 'book-rain-pavilion', chapterId: 'rain-ch-1' }),
    '/reader?book=book-rain-pavilion&chapter=rain-ch-1'
  );
  assert.equal(mapToProfileSection('adult-content'), 'privacy');
  assert.equal(mapToProfileSection('providers'), 'languages');
  assert.equal(mapToProfileSection('account'), 'overview');
  assert.equal(mapToSettingsSection('translation'), 'languages');
  assert.equal(mapToSettingsSection('providers'), 'providers');
  assert.equal(mapToSettingsSection('accessibility'), 'accessibility');
});
