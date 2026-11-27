import type { AppliedGlossaryMatch, GlossaryEntry } from '../../shared/types';

export interface GlossarySubstitutionResult {
  tokenizedText: string;
  tokens: Array<{
    token: string;
    entry: GlossaryEntry;
  }>;
  appliedMatches: AppliedGlossaryMatch[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAsciiWord(str: string): boolean {
  return /^[A-Za-z0-9\s'-]+$/.test(str);
}

function getTermVariants(entry: GlossaryEntry): string[] {
  const candidates = [entry.sourceTerm, ...(entry.aliases ?? [])]
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  return Array.from(new Set(candidates)).sort((a, b) => b.length - a.length);
}

/**
 * Sorts glossary entries by sourceTerm length descending so longer compound
 * names/techniques match before shorter substrings, then substitutes them
 * with stable sequential placeholder tokens (__GLOSSARY_TERM_0__, etc.).
 */
export function prepareTextWithGlossary(
  sourceText: string,
  entries: GlossaryEntry[]
): GlossarySubstitutionResult {
  const sorted = [...entries]
    .filter((e) => e.sourceTerm.trim().length > 0 && e.preferredTranslation.trim().length > 0)
    .sort((a, b) => b.sourceTerm.length - a.sourceTerm.length);

  let working = sourceText;
  const tokens: Array<{ token: string; entry: GlossaryEntry }> = [];
  const appliedMatches: AppliedGlossaryMatch[] = [];
  const seenIds = new Set<string>();

  for (const entry of sorted) {
    const variants = getTermVariants(entry);
    let matchedAny = false;
    const token = `__GLOSSARY_TERM_${tokens.length}__`;

    for (const variant of variants) {
      const escaped = escapeRegExp(variant);
      const pattern = isAsciiWord(variant) ? `\\b${escaped}\\b` : escaped;
      const flags = entry.caseSensitive ? 'g' : 'gi';
      const regex = new RegExp(pattern, flags);

      if (regex.test(working)) {
        working = working.replace(regex, token);
        matchedAny = true;
      }
    }

    if (matchedAny) {
      tokens.push({ token, entry });
      if (!seenIds.has(entry.id)) {
        seenIds.add(entry.id);
        appliedMatches.push({
          entryId: entry.id,
          sourceTerm: entry.sourceTerm,
          preferredTranslation: entry.preferredTranslation,
          category: entry.category,
        });
      }
    }
  }

  return {
    tokenizedText: working,
    tokens,
    appliedMatches,
  };
}

/**
 * Restores protected glossary tokens into the translated text using the
 * user's preferred translation verbatim.
 */
export function restoreGlossaryTokens(
  translatedText: string,
  tokens: Array<{ token: string; entry: GlossaryEntry }>
): string {
  let result = translatedText;
  for (const { token, entry } of tokens) {
    result = result.split(token).join(entry.preferredTranslation);
  }
  return result;
}

/**
 * Applies user glossary overrides whose sourceTerm matches words/phrases in the
 * translated output when they did not already match in the source language text
 * (e.g. when a user hovers a translated English word and assigns an alternative meaning).
 */
export function applyTargetTextGlossaryOverrides(
  translatedText: string,
  entries: GlossaryEntry[],
  alreadyAppliedMatches: AppliedGlossaryMatch[]
): {
  text: string;
  appliedMatches: AppliedGlossaryMatch[];
} {
  const appliedIds = new Set(alreadyAppliedMatches.map((m) => m.entryId));
  const nextMatches = [...alreadyAppliedMatches];
  let working = translatedText;

  const sorted = [...entries]
    .filter(
      (e) =>
        !appliedIds.has(e.id) &&
        e.sourceTerm.trim().length > 0 &&
        e.preferredTranslation.trim().length > 0 &&
        e.sourceTerm.trim().toLowerCase() !== e.preferredTranslation.trim().toLowerCase()
    )
    .sort((a, b) => b.sourceTerm.length - a.sourceTerm.length);

  for (const entry of sorted) {
    const variants = getTermVariants(entry);
    let matched = false;
    for (const term of variants) {
      if (term.toLowerCase() === entry.preferredTranslation.trim().toLowerCase()) continue;
      const escaped = escapeRegExp(term);
      const pattern = isAsciiWord(term) ? `\\b${escaped}\\b` : escaped;
      const flags = entry.caseSensitive ? 'g' : 'gi';
      const regex = new RegExp(pattern, flags);

      if (regex.test(working)) {
        working = working.replace(regex, entry.preferredTranslation.trim());
        matched = true;
      }
    }
    if (matched) {
      appliedIds.add(entry.id);
      nextMatches.push({
        entryId: entry.id,
        sourceTerm: entry.sourceTerm,
        preferredTranslation: entry.preferredTranslation,
        category: entry.category,
      });
    }
  }

  return {
    text: working,
    appliedMatches: nextMatches,
  };
}

