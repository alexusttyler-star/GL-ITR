import type { PublicIdentityMode, PublicIdentityProfile } from './types';

const ANON_ADJECTIVES = [
  'Lantern',
  'Velvet',
  'Misty',
  'Cedar',
  'Amber',
  'River',
  'Silver',
  'Quiet',
  'Indigo',
  'Paper',
  'Harbor',
  'North',
  'Evening',
  'Saffron',
  'Bamboo',
  'Slate',
];

const ANON_NOUNS = [
  'Archivist',
  'Scribe',
  'Traveler',
  'Reader',
  'Chronicle',
  'Chronicler',
  'Pilgrim',
  'Translator',
  'Scholar',
  'Wanderer',
  'Scroll',
  'Annotator',
];

function fnvHash32(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Generates a deterministic, readable anonymous reader handle without ever
 * inspecting or exposing an account email address or legal name.
 */
export function generateAnonymousHandle(seedInput: string): string {
  const hash = fnvHash32(seedInput || 'glitr-reader');
  const adj = ANON_ADJECTIVES[hash % ANON_ADJECTIVES.length];
  const noun = ANON_NOUNS[(hash >>> 6) % ANON_NOUNS.length];
  const code = String((hash % 8999) + 1000);
  return `${adj} ${noun} #${code}`;
}

export function normalizeUsername(raw: string): string {
  const stripped = raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '');
  return stripped.slice(0, 28);
}

export function sanitizePseudonym(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

export function sanitizeEpitaph(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

export function looksLikeEmailAddress(value?: string | null): boolean {
  if (!value) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function createDefaultPublicIdentity(params: {
  uid: string;
  accountDisplayName?: string | null;
  initialPseudonym?: string;
  initialUsername?: string;
  nowIso?: string;
}): PublicIdentityProfile {
  const hash = fnvHash32(params.uid || 'guest');
  const anonBase = generateAnonymousHandle(params.uid);
  const autoUsername = normalizeUsername(
    params.initialUsername || `reader-${(hash % 999999).toString(36)}`
  );
  const safePseudonym = sanitizePseudonym(params.initialPseudonym || '');
  const safeAccountName =
    params.accountDisplayName && !looksLikeEmailAddress(params.accountDisplayName)
      ? sanitizePseudonym(params.accountDisplayName)
      : undefined;

  return {
    uid: params.uid,
    username: autoUsername,
    pseudonym: safePseudonym || anonBase.replace(/\s+#\d+$/, ''),
    epitaph: '',
    identityMode: safePseudonym ? 'pseudonym' : params.initialUsername ? 'username' : 'anonymous',
    hideRealName: true,
    accountDisplayName: safeAccountName,
    updatedAt: params.nowIso ?? new Date().toISOString(),
  };
}

/**
 * Resolves the safe public display label shown across Profile, Chat, Comments,
 * Guilds, Requests, and Gifts. When `hideRealName` is true (the privacy-first default),
 * account names and email addresses are never exposed.
 */
export function resolvePublicDisplayName(
  profile: Partial<PublicIdentityProfile> | null | undefined,
  uid = 'guest'
): string {
  if (!profile) {
    return generateAnonymousHandle(uid);
  }
  const hideRealName = profile.hideRealName !== false;
  const mode: PublicIdentityMode = profile.identityMode ?? 'anonymous';
  const cleanPseudonym = sanitizePseudonym(profile.pseudonym ?? '');
  const cleanUsername = normalizeUsername(profile.username ?? '');
  const cleanAccount =
    !hideRealName && profile.accountDisplayName && !looksLikeEmailAddress(profile.accountDisplayName)
      ? sanitizePseudonym(profile.accountDisplayName)
      : '';

  if (mode === 'account-name' && !hideRealName && cleanAccount) {
    return cleanAccount;
  }
  if (mode === 'username' && cleanUsername) {
    return `@${cleanUsername}`;
  }
  if (mode === 'pseudonym' && cleanPseudonym) {
    return cleanPseudonym;
  }
  if (mode === 'anonymous') {
    return generateAnonymousHandle(uid);
  }
  if (cleanPseudonym) return cleanPseudonym;
  if (cleanUsername) return `@${cleanUsername}`;
  return generateAnonymousHandle(uid);
}

export function formatPublicIdentitySummary(profile: PublicIdentityProfile): {
  primaryLabel: string;
  handleTag: string | null;
  epitaph: string | null;
} {
  const primaryLabel = resolvePublicDisplayName(profile, profile.uid);
  const cleanUsername = normalizeUsername(profile.username);
  const handleTag =
    cleanUsername && primaryLabel !== `@${cleanUsername}` ? `@${cleanUsername}` : null;
  const epitaph = sanitizeEpitaph(profile.epitaph) || null;
  return {
    primaryLabel,
    handleTag,
    epitaph,
  };
}
