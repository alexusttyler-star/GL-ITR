import type { AppliedGlossaryMatch, CommunityAlternative, GlossaryEntry } from './types';

export interface InteractiveTextSegment {
  id: string;
  kind: 'glossary-phrase' | 'word' | 'punctuation';
  text: string;
  matchedSourceTerm?: string;
  matchedEntryId?: string;
}

export type TextSegment = InteractiveTextSegment;

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Tokenizes a translated or original paragraph into interactive segments.
 * Known multi-word glossary phrases are matched first (longest-first),
 * followed by individual words/CJK tokens so hovering any word opens the
 * hidden glossary popover while preserving exact punctuation and whitespace.
 */
export function tokenizeInteractiveParagraph(params: {
  text: string;
  mode: 'translated' | 'original';
  appliedTerms?: AppliedGlossaryMatch[];
  glossaryEntries?: GlossaryEntry[];
  communityAlternatives?: CommunityAlternative[];
}): InteractiveTextSegment[] {
  const {
    text,
    mode,
    appliedTerms = [],
    glossaryEntries = [],
    communityAlternatives = [],
  } = params;

  if (!text) return [];

  // Build candidate phrase -> sourceTerm map, longest phrase first
  const phraseMap = new Map<string, { sourceTerm: string; entryId?: string }>();

  for (const match of appliedTerms) {
    const key = mode === 'translated' ? match.preferredTranslation : match.sourceTerm;
    if (key.trim()) {
      phraseMap.set(key.trim(), { sourceTerm: match.sourceTerm, entryId: match.entryId });
    }
  }

  for (const entry of glossaryEntries) {
    const key = mode === 'translated' ? entry.preferredTranslation : entry.sourceTerm;
    if (key.trim() && !phraseMap.has(key.trim())) {
      phraseMap.set(key.trim(), { sourceTerm: entry.sourceTerm, entryId: entry.id });
    }
  }

  for (const alt of communityAlternatives) {
    const key = mode === 'translated' ? alt.translation : alt.sourceTerm;
    if (key.trim() && !phraseMap.has(key.trim())) {
      phraseMap.set(key.trim(), { sourceTerm: alt.sourceTerm });
    }
  }

  const phrases = Array.from(phraseMap.keys()).sort((a, b) => b.length - a.length);

  // Match either one of the known phrases or a standalone Latin word or short CJK token
  const phrasePart = phrases.length > 0 ? `${phrases.map(escapeRegExp).join('|')}|` : '';
  const tokenRegex = new RegExp(
    `(${phrasePart}[A-Za-zÀ-ÿ0-9]+(?:['’-][A-Za-zÀ-ÿ0-9]+)*|[\\u4e00-\\u9fff\\u3040-\\u30ff\\uac00-\\ud7af]{1,4})`,
    'g'
  );

  const segments: InteractiveTextSegment[] = [];
  let lastIndex = 0;
  let seq = 0;

  let m: RegExpExecArray | null;
  while ((m = tokenRegex.exec(text)) !== null) {
    if (m.index > lastIndex) {
      segments.push({
        id: `seg-${seq++}`,
        kind: 'punctuation',
        text: text.slice(lastIndex, m.index),
      });
    }

    const tokenText = m[0];
    const known = phraseMap.get(tokenText);
    if (known) {
      segments.push({
        id: `seg-${seq++}`,
        kind: 'glossary-phrase',
        text: tokenText,
        matchedSourceTerm: known.sourceTerm,
        matchedEntryId: known.entryId,
      });
    } else {
      segments.push({
        id: `seg-${seq++}`,
        kind: 'word',
        text: tokenText,
      });
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({
      id: `seg-${seq++}`,
      kind: 'punctuation',
      text: text.slice(lastIndex),
    });
  }

  return segments;
}
