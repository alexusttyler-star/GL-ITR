import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultPublicIdentity,
  formatPublicIdentitySummary,
  generateAnonymousHandle,
  normalizeUsername,
  resolvePublicDisplayName,
} from './userIdentity';

test('default public identity hides real name and never exposes email local-part', () => {
  const profile = createDefaultPublicIdentity({
    uid: 'uid-alice-42',
    accountDisplayName: 'Alice Realname',
  });
  assert.equal(profile.hideRealName, true);
  assert.equal(profile.identityMode, 'anonymous');

  const resolved = resolvePublicDisplayName(profile, profile.uid);
  assert.ok(!resolved.includes('Alice'));
  assert.ok(!resolved.includes('@'));
  assert.equal(resolved, generateAnonymousHandle('uid-alice-42'));
});

test('pseudonym, username, and explicit unhidden account-name resolve as configured', () => {
  const base = createDefaultPublicIdentity({
    uid: 'uid-bob-99',
    accountDisplayName: 'Robert Smith',
  });

  const withPseudo = {
    ...base,
    pseudonym: 'Night Owl Scribe',
    username: normalizeUsername('NightOwl!_99'),
    epitaph: 'Keeper of lost translations.',
    identityMode: 'pseudonym' as const,
    hideRealName: true,
  };
  assert.equal(resolvePublicDisplayName(withPseudo, base.uid), 'Night Owl Scribe');
  assert.deepEqual(formatPublicIdentitySummary(withPseudo), {
    primaryLabel: 'Night Owl Scribe',
    handleTag: '@nightowl-_99',
    epitaph: 'Keeper of lost translations.',
  });

  const asUsername = { ...withPseudo, identityMode: 'username' as const };
  assert.equal(resolvePublicDisplayName(asUsername, base.uid), '@nightowl-_99');

  // Even if mode is account-name, hideRealName=true prevents exposing real name
  const guardedAccount = { ...withPseudo, identityMode: 'account-name' as const, hideRealName: true };
  assert.notEqual(resolvePublicDisplayName(guardedAccount, base.uid), 'Robert Smith');

  // Opting out of hideRealName unlocks accountDisplayName
  const revealedAccount = {
    ...withPseudo,
    identityMode: 'account-name' as const,
    hideRealName: false,
  };
  assert.equal(resolvePublicDisplayName(revealedAccount, base.uid), 'Robert Smith');
});
