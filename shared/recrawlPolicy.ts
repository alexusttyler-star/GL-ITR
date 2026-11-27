import type { PaidTierId, RecrawlQuotaStatus } from './types';

export const RECRAWL_MAX_ATTEMPTS = 3;
export const RECRAWL_WINDOW_HOURS = 6;
export const RECRAWL_WINDOW_MS = RECRAWL_WINDOW_HOURS * 60 * 60 * 1000;

export function pruneRecrawlTimestamps(
  timestamps: string[] | undefined,
  nowMs: number = Date.now()
): string[] {
  if (!Array.isArray(timestamps) || timestamps.length === 0) {
    return [];
  }
  const cutoffMs = nowMs - RECRAWL_WINDOW_MS;
  return timestamps
    .map((iso) => ({ iso, ms: Date.parse(iso) }))
    .filter((entry) => Number.isFinite(entry.ms) && entry.ms > cutoffMs && entry.ms <= nowMs + 60_000)
    .sort((a, b) => a.ms - b.ms)
    .map((entry) => new Date(entry.ms).toISOString());
}

export function evaluateRecrawlQuota(
  timestamps: string[] | undefined,
  nowMs: number = Date.now()
): RecrawlQuotaStatus {
  const active = pruneRecrawlTimestamps(timestamps, nowMs);
  const used = active.length;
  const remaining = Math.max(0, RECRAWL_MAX_ATTEMPTS - used);
  const allowed = used < RECRAWL_MAX_ATTEMPTS;

  const oldestMs = active.length > 0 ? Date.parse(active[0]) : null;
  const resetAt =
    oldestMs !== null && Number.isFinite(oldestMs)
      ? new Date(oldestMs + RECRAWL_WINDOW_MS).toISOString()
      : null;

  return {
    limit: RECRAWL_MAX_ATTEMPTS,
    windowHours: RECRAWL_WINDOW_HOURS,
    used,
    remaining,
    allowed,
    resetAt,
  };
}

export function consumeRecrawlAttempt(
  timestamps: string[] | undefined,
  nowMs: number = Date.now()
): {
  allowed: boolean;
  timestamps: string[];
  quota: RecrawlQuotaStatus;
} {
  const active = pruneRecrawlTimestamps(timestamps, nowMs);
  const currentQuota = evaluateRecrawlQuota(active, nowMs);
  if (!currentQuota.allowed) {
    return {
      allowed: false,
      timestamps: active,
      quota: currentQuota,
    };
  }

  const nextTimestamps = [...active, new Date(nowMs).toISOString()];
  return {
    allowed: true,
    timestamps: nextTimestamps,
    quota: evaluateRecrawlQuota(nextTimestamps, nowMs),
  };
}

export function isPaidTierEligible(tier?: PaidTierId | null, unlimitedTokens = false): boolean {
  return Boolean(unlimitedTokens) || tier === 'supporter' || tier === 'scholar' || tier === 'patron';
}

export function getPaidTierDisplayName(tier?: PaidTierId | null): string {
  switch (tier) {
    case 'supporter':
      return 'Supporter Tier';
    case 'scholar':
      return 'Scholar Tier';
    case 'patron':
      return 'Patron Tier';
    default:
      return 'Free Tier';
  }
}

export function formatRecrawlResetCountdown(resetAt: string | null, nowMs: number = Date.now()): string {
  if (!resetAt) return 'Ready now';
  const targetMs = Date.parse(resetAt);
  if (!Number.isFinite(targetMs)) return 'Soon';
  const diffMs = Math.max(0, targetMs - nowMs);
  if (diffMs <= 60_000) return 'under 1 minute';
  const totalMinutes = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}
