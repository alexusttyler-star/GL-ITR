import assert from 'node:assert/strict';
import test from 'node:test';
import {
  consumeRecrawlAttempt,
  evaluateRecrawlQuota,
  formatRecrawlResetCountdown,
  getPaidTierDisplayName,
  isPaidTierEligible,
  RECRAWL_MAX_ATTEMPTS,
  RECRAWL_WINDOW_MS,
} from './recrawlPolicy';

test('evaluateRecrawlQuota allows up to 3 attempts within a 6-hour window', () => {
  const baseMs = Date.parse('2026-11-17T12:00:00.000Z');
  const empty = evaluateRecrawlQuota([], baseMs);
  assert.equal(empty.limit, RECRAWL_MAX_ATTEMPTS);
  assert.equal(empty.used, 0);
  assert.equal(empty.remaining, 3);
  assert.equal(empty.allowed, true);
  assert.equal(empty.resetAt, null);

  const r1 = consumeRecrawlAttempt([], baseMs);
  assert.equal(r1.allowed, true);
  assert.equal(r1.quota.used, 1);
  assert.equal(r1.quota.remaining, 2);

  const r2 = consumeRecrawlAttempt(r1.timestamps, baseMs + 10 * 60_000);
  assert.equal(r2.allowed, true);
  assert.equal(r2.quota.remaining, 1);

  const r3 = consumeRecrawlAttempt(r2.timestamps, baseMs + 20 * 60_000);
  assert.equal(r3.allowed, true);
  assert.equal(r3.quota.used, 3);
  assert.equal(r3.quota.remaining, 0);
  assert.equal(r3.quota.allowed, false);

  // 4th attempt inside 6h window is rejected
  const r4 = consumeRecrawlAttempt(r3.timestamps, baseMs + 30 * 60_000);
  assert.equal(r4.allowed, false);
  assert.equal(r4.quota.used, 3);
  assert.equal(r4.quota.remaining, 0);
  assert.equal(r4.timestamps.length, 3);
  assert.equal(r4.quota.resetAt, new Date(baseMs + RECRAWL_WINDOW_MS).toISOString());
});

test('evaluateRecrawlQuota expires oldest attempts cleanly after 6 hours', () => {
  const baseMs = Date.parse('2026-11-17T06:00:00.000Z');
  const timestamps = [
    new Date(baseMs).toISOString(),
    new Date(baseMs + 60 * 60_000).toISOString(),
    new Date(baseMs + 2 * 60 * 60_000).toISOString(),
  ];

  // 6 hours + 1 second after the first attempt, slot 1 frees up
  const laterMs = baseMs + RECRAWL_WINDOW_MS + 1_000;
  const quota = evaluateRecrawlQuota(timestamps, laterMs);
  assert.equal(quota.used, 2);
  assert.equal(quota.remaining, 1);
  assert.equal(quota.allowed, true);

  const next = consumeRecrawlAttempt(timestamps, laterMs);
  assert.equal(next.allowed, true);
  assert.equal(next.quota.used, 3);
  assert.equal(next.quota.remaining, 0);
});

test('isPaidTierEligible gates retranslation strictly to paid tiers', () => {
  assert.equal(isPaidTierEligible(undefined), false);
  assert.equal(isPaidTierEligible(null), false);
  assert.equal(isPaidTierEligible('free'), false);
  assert.equal(isPaidTierEligible('supporter'), true);
  assert.equal(isPaidTierEligible('scholar'), true);
  assert.equal(isPaidTierEligible('patron'), true);

  assert.equal(getPaidTierDisplayName('free'), 'Free Tier');
  assert.equal(getPaidTierDisplayName('scholar'), 'Scholar Tier');
});

test('formatRecrawlResetCountdown formats readable reset durations', () => {
  const now = Date.parse('2026-11-17T12:00:00.000Z');
  assert.equal(formatRecrawlResetCountdown('2026-11-17T15:30:00.000Z', now), '3h 30m');
  assert.equal(formatRecrawlResetCountdown('2026-11-17T12:45:00.000Z', now), '45m');
  assert.equal(formatRecrawlResetCountdown(null, now), 'Ready now');
});
