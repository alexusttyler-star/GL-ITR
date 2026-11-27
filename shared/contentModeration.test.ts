import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  censorProfanityText,
  inspectContentForModeration,
  mergeModerationPolicy,
  normalizeForModeration,
} from './contentModeration';

describe('Content moderation and profanity censoring', () => {
  it('masks mild profanity cleanly while preventing Scunthorpe false positives', () => {
    const input = 'This classic tale has real passion, assassin lore, and wtf shit timing.';
    const censored = censorProfanityText(input, true);

    assert.match(censored, /classic/);
    assert.match(censored, /passion/);
    assert.match(censored, /assassin/);
    assert.ok(!censored.toLowerCase().includes('shit'));
    assert.ok(!censored.toLowerCase().includes('wtf'));
    assert.match(censored, /s\*\*\*/);
    assert.equal(censorProfanityText(input, false), input);
  });

  it('masks obfuscated leetspeak and punctuated profanity when censor is enabled', () => {
    const censoredPunct = censorProfanityText('What the f.u.c.k!', true);
    assert.ok(!censoredPunct.toLowerCase().includes('f.u.c.k'));
    assert.match(censoredPunct, /^What the f\*+!$/);
    assert.ok(!censorProfanityText('Total b!tch move', true).toLowerCase().includes('b!tch'));
  });

  it('detects hate slurs across normal, punctuated, and spaced-out evasions', () => {
    const plain = inspectContentForModeration('You are a faggot');
    assert.equal(plain.allowed, false);
    assert.equal(plain.severity, 'slur');

    const spaced = inspectContentForModeration('f a g g o t in chat');
    assert.equal(spaced.allowed, false);
    assert.equal(spaced.severity, 'slur');

    const leet = inspectContentForModeration('n.1.g.g.3.r');
    assert.equal(leet.allowed, false);
    assert.equal(leet.severity, 'slur');
  });

  it('allows clean literary discussion including words with tricky substrings', () => {
    const res = inspectContentForModeration(
      'I read Charles Dickens with tremendous passion; classic translation analysis!'
    );
    assert.equal(res.allowed, true);
    assert.equal(res.severity, null);
  });

  it('respects profanityMode allow/censor vs block and admin customBlockedTerms', () => {
    const mildInCensorMode = inspectContentForModeration('holy shit that chapter!', {
      profanityMode: 'censor',
    });
    assert.equal(mildInCensorMode.allowed, true);

    const mildInBlockMode = inspectContentForModeration('holy shit that chapter!', {
      profanityMode: 'block',
    });
    assert.equal(mildInBlockMode.allowed, false);
    assert.equal(mildInBlockMode.severity, 'profanity');

    const customHit = inspectContentForModeration('visit spamsite now', {
      customBlockedTerms: ['spamsite'],
    });
    assert.equal(customHit.allowed, false);
    assert.equal(customHit.severity, 'custom-blocked');
    assert.equal(customHit.matchedCategory, 'custom-term:spamsite');
  });

  it('normalizes zero-width characters and accents consistently', () => {
    const norm = normalizeForModeration('h\u200be\u200cl\u200dl\u200do wörld');
    assert.equal(norm, 'hello world');
    const policy = mergeModerationPolicy({ strikeThresholdBeforeBan: 2, customBlockedTerms: ['Foo ', 'foo'] });
    assert.equal(policy.strikeThresholdBeforeBan, 2);
    assert.deepEqual(policy.customBlockedTerms, ['foo']);
  });
});
