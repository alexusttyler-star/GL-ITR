import type {
  ContentModerationPolicy,
  ModerationSeverity,
} from './types';

export const DEFAULT_MODERATION_POLICY: ContentModerationPolicy = {
  enabled: true,
  profanityMode: 'censor',
  slurAction: 'auto-ban',
  strikeThresholdBeforeBan: 1,
  suspendHoursOnSlur: 72,
  customBlockedTerms: [],
};

export function mergeModerationPolicy(
  patch?: Partial<ContentModerationPolicy> | null
): ContentModerationPolicy {
  const customTermsRaw = Array.isArray(patch?.customBlockedTerms)
    ? patch!.customBlockedTerms
    : DEFAULT_MODERATION_POLICY.customBlockedTerms;
  const customBlockedTerms = Array.from(
    new Set(
      customTermsRaw
        .map((t) => String(t ?? '').trim().toLowerCase())
        .filter((t) => t.length >= 2 && t.length <= 64)
    )
  ).slice(0, 100);

  const strikeRaw = Number(patch?.strikeThresholdBeforeBan);
  const suspendRaw = Number(patch?.suspendHoursOnSlur);

  return {
    enabled:
      typeof patch?.enabled === 'boolean'
        ? patch.enabled
        : DEFAULT_MODERATION_POLICY.enabled,
    profanityMode:
      patch?.profanityMode === 'censor' ||
      patch?.profanityMode === 'block' ||
      patch?.profanityMode === 'allow'
        ? patch.profanityMode
        : DEFAULT_MODERATION_POLICY.profanityMode,
    slurAction:
      patch?.slurAction === 'auto-ban' ||
      patch?.slurAction === 'auto-suspend' ||
      patch?.slurAction === 'block-only'
        ? patch.slurAction
        : DEFAULT_MODERATION_POLICY.slurAction,
    strikeThresholdBeforeBan:
      Number.isFinite(strikeRaw) && strikeRaw >= 1
        ? Math.min(10, Math.round(strikeRaw))
        : DEFAULT_MODERATION_POLICY.strikeThresholdBeforeBan,
    suspendHoursOnSlur:
      Number.isFinite(suspendRaw) && suspendRaw >= 1
        ? Math.min(24 * 365, Math.round(suspendRaw))
        : DEFAULT_MODERATION_POLICY.suspendHoursOnSlur,
    customBlockedTerms,
  };
}

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '|': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  '$': 's',
  '7': 't',
  '+': 't',
  '8': 'b',
  '9': 'g',
};

function foldHomoglyphs(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[01!|34@5$7+89]/g, (ch) => LEET_MAP[ch] ?? ch);
}

/**
 * Normalizes text for moderation inspection while preserving word boundaries
 * and cleaning obfuscated separators (zero-width spaces, accents, leetspeak).
 */
export function normalizeForModeration(text: string): string {
  return foldHomoglyphs(String(text || ''))
    .replace(/[^\p{L}\p{N}\s*._-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds a compact string with non-alphanumeric separators stripped inside spaced-letter runs
 * (e.g., "n i g g e r" -> "nigger", "n.i.g.g.e.r" -> "nigger") without merging normal multi-letter words.
 */
function collapseSpacedEvasions(text: string): string {
  const folded = foldHomoglyphs(String(text || ''))
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Collapse sequences of single-character tokens like "n i g g e r" or "f u c k"
  const tokens = folded.split(' ');
  const out: string[] = [];
  let singleRun: string[] = [];
  for (const tok of tokens) {
    if (tok.length === 1 && /[\p{L}\p{N}]/u.test(tok)) {
      singleRun.push(tok);
    } else {
      if (singleRun.length >= 3) {
        out.push(singleRun.join(''));
      } else {
        out.push(...singleRun);
      }
      singleRun = [];
      if (tok) out.push(tok);
    }
  }
  if (singleRun.length >= 3) {
    out.push(singleRun.join(''));
  } else {
    out.push(...singleRun);
  }
  return out.join(' ');
}

function collapsePunctuatedTokens(text: string): string {
  return foldHomoglyphs(String(text || ''))
    .replace(/([\p{L}\p{N}])[._*+\-/\\]+(?=[\p{L}\p{N}])/gu, '$1')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Severe hate slurs & dehumanizing hate terms (checked at word boundaries across normal, spaced, and punctuated forms)
const SLUR_PATTERNS: Array<{ category: string; regex: RegExp }> = [
  {
    category: 'racial-slur',
    regex: /\b(nigg(?:er|a|ers|as|let|lets|ro|roid)|chink(?:s|y)?|gook(?:s)?|wetback(?:s)?|beaner(?:s)?|kike(?:s)?|raghead(?:s)?|towelhead(?:s)?|paki(?:s)?|coon(?:s)?|darkie(?:s)?|spic(?:s)?|zipperhead(?:s)?)\b/i,
  },
  {
    category: 'homophobic-transphobic-slur',
    regex: /\b(fag(?:got|gots|s|gy)?|dyke(?:s)?|tranny|trannies|shemale(?:s)?)\b/i,
  },
  {
    category: 'ableist-slur',
    regex: /\b(retard(?:ed|s|edly)?|mongoloid(?:s)?)\b/i,
  },
  {
    category: 'self-harm-incitement',
    regex: /\b(kys|kill yourself|go kill urself)\b/i,
  },
];

// Mild/moderate profanity roots matched strictly at word boundaries to avoid Scunthorpe false positives
// (classic, passion, assassin, Dickens, analysis, basement, shell remain completely untouched)
const PROFANITY_REGEX =
  /\b(fuck(?:er|ers|ing|ed|s)?|f\*+ck(?:er|ing|ed|s)?|fck|wtf|shit(?:ty|s|ting|head|show)?|sh\*+t|bullshit|bitch(?:es|ing|y)?|b\*+tch(?:es)?|asshole(?:s)?|bastard(?:s)?|cunt(?:s)?|dickhead(?:s)?|motherfucker(?:s)?|slut(?:s|ty)?|whore(?:s)?|damn(?:ed|it)?|piss(?:ed|ing)?)\b/gi;

const EVASIVE_PROFANITY_WORDS = [
  'fuck',
  'fucker',
  'fucking',
  'fucked',
  'fucks',
  'shit',
  'shitty',
  'bullshit',
  'bitch',
  'bitches',
  'bitching',
  'asshole',
  'assholes',
  'bastard',
  'cunt',
  'dickhead',
  'motherfucker',
  'slut',
  'whore',
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskTokenPreserveFirst(token: string): string {
  const letters = Array.from(token);
  if (letters.length <= 1) return '*';
  return letters[0] + '*'.repeat(Math.max(2, letters.length - 1));
}

export function censorProfanityText(text: string, enabled = true): string {
  if (!enabled || !text) return text;

  let masked = String(text).replace(PROFANITY_REGEX, (match) => maskTokenPreserveFirst(match));

  // Mask slurs as well if any historical message contains one
  for (const slur of SLUR_PATTERNS) {
    const globalSlur = new RegExp(slur.regex.source, 'gi');
    masked = masked.replace(globalSlur, (match) => maskTokenPreserveFirst(match));
  }

  // Mask punctuated/leetspeak profanity tokens individually while keeping punctuation spacing intact
  masked = masked.replace(/\S+/g, (word) => {
    const parts = word.match(/^([^a-zA-Z0-9*@!$+|]*)(.*?)([.,!?;:'"()[\]{}]+)?$/);
    const leading = parts?.[1] ?? '';
    const core = parts?.[2] ?? word;
    const trailing = parts?.[3] ?? '';
    const stripped = foldHomoglyphs(core).replace(/[^a-z0-9]/g, '');
    if (!stripped) return word;
    if (EVASIVE_PROFANITY_WORDS.includes(stripped)) {
      return `${leading}${maskTokenPreserveFirst(core)}${trailing}`;
    }
    return word;
  });

  return masked;
}

export interface ContentModerationInspection {
  allowed: boolean;
  severity: ModerationSeverity | null;
  matchedCategory: string | null;
  sanitizedExcerpt: string;
}

export function inspectContentForModeration(
  text: string,
  policyInput?: Partial<ContentModerationPolicy> | null
): ContentModerationInspection {
  const policy = mergeModerationPolicy(policyInput);
  if (!policy.enabled || !text || !text.trim()) {
    return {
      allowed: true,
      severity: null,
      matchedCategory: null,
      sanitizedExcerpt: '',
    };
  }

  const normalized = normalizeForModeration(text);
  const punctuatedCollapsed = collapsePunctuatedTokens(text);
  const spacedCollapsed = collapseSpacedEvasions(text);
  const forms = [normalized, punctuatedCollapsed, spacedCollapsed];

  // 1. Slurs & severe hate / self-harm incitement (always checked first)
  for (const entry of SLUR_PATTERNS) {
    if (forms.some((form) => entry.regex.test(form))) {
      return {
        allowed: false,
        severity: 'slur',
        matchedCategory: entry.category,
        sanitizedExcerpt: censorProfanityText(text, true).slice(0, 140),
      };
    }
  }

  // 2. Admin custom blocked terms
  for (const term of policy.customBlockedTerms) {
    const escaped = escapeRegex(foldHomoglyphs(term));
    if (!escaped) continue;
    const termRegex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (forms.some((form) => termRegex.test(form))) {
      return {
        allowed: false,
        severity: 'custom-blocked',
        matchedCategory: `custom-term:${term}`,
        sanitizedExcerpt: text.trim().slice(0, 140),
      };
    }
  }

  // 3. Mild/moderate profanity (blocks server-side ONLY when policy.profanityMode === 'block')
  if (policy.profanityMode === 'block') {
    const profanityCheck = new RegExp(PROFANITY_REGEX.source, 'i');
    const hasProfanity =
      profanityCheck.test(text) ||
      forms.some((form) => {
        if (profanityCheck.test(form)) return true;
        return form
          .split(/\s+/)
          .some((tok) => EVASIVE_PROFANITY_WORDS.includes(tok));
      });
    if (hasProfanity) {
      return {
        allowed: false,
        severity: 'profanity',
        matchedCategory: 'profanity-filter',
        sanitizedExcerpt: censorProfanityText(text, true).slice(0, 140),
      };
    }
  }

  return {
    allowed: true,
    severity: null,
    matchedCategory: null,
    sanitizedExcerpt: '',
  };
}
