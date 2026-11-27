import type {
  GlossaryCategory,
  GlossaryEntry,
  LanguageCode,
} from './types';

export type GlossaryVisibilityFilter = 'all' | 'private' | 'public';
export type GlossarySortBy = 'alpha' | 'updated' | 'category';

export interface GlossaryEntryInput {
  bookId?: string | null;
  sourceTerm: string;
  preferredTranslation: string;
  category?: GlossaryCategory;
  sourceLanguage?: LanguageCode;
  targetLanguage?: LanguageCode;
  aliases?: string[] | string;
  notes?: string;
  caseSensitive?: boolean;
  isPublic?: boolean;
}

export interface GlossaryStats {
  total: number;
  personalCount: number;
  starterCount: number;
  globalCount: number;
  bookSpecificCount: number;
  publicCount: number;
  privateCount: number;
}

const VALID_CATEGORIES = new Set<GlossaryCategory>([
  'character',
  'location',
  'title',
  'technique',
  'terminology',
]);

export function normalizeGlossaryAliases(aliases?: string[] | string): string[] {
  const rawList = Array.isArray(aliases)
    ? aliases
    : typeof aliases === 'string'
      ? aliases.split(/[,;\n]+/)
      : [];

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawList) {
    const trimmed = String(item ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
  }
  return cleaned;
}

export function validateGlossaryEntryInput(input: GlossaryEntryInput):
  | {
      ok: true;
      data: {
        bookId: string | null;
        sourceTerm: string;
        preferredTranslation: string;
        category: GlossaryCategory;
        sourceLanguage?: LanguageCode;
        targetLanguage?: LanguageCode;
        aliases: string[];
        notes: string;
        caseSensitive: boolean;
        isPublic: boolean;
      };
    }
  | { ok: false; error: string } {
  const sourceTerm = typeof input.sourceTerm === 'string' ? input.sourceTerm.trim() : '';
  const preferredTranslation =
    typeof input.preferredTranslation === 'string' ? input.preferredTranslation.trim() : '';

  if (!sourceTerm) {
    return { ok: false, error: 'Source term is required.' };
  }
  if (!preferredTranslation) {
    return { ok: false, error: 'Preferred translation is required.' };
  }
  if (sourceTerm.length > 160) {
    return { ok: false, error: 'Source term must be 160 characters or fewer.' };
  }
  if (preferredTranslation.length > 200) {
    return { ok: false, error: 'Preferred translation must be 200 characters or fewer.' };
  }

  const category: GlossaryCategory =
    input.category && VALID_CATEGORIES.has(input.category) ? input.category : 'terminology';

  const aliases = normalizeGlossaryAliases(input.aliases).filter(
    (alias) => alias.toLowerCase() !== sourceTerm.toLowerCase()
  );

  return {
    ok: true,
    data: {
      bookId: input.bookId ? String(input.bookId).trim() || null : null,
      sourceTerm,
      preferredTranslation,
      category,
      ...(input.sourceLanguage ? { sourceLanguage: input.sourceLanguage } : {}),
      ...(input.targetLanguage ? { targetLanguage: input.targetLanguage } : {}),
      aliases,
      notes: typeof input.notes === 'string' ? input.notes.trim() : '',
      caseSensitive: Boolean(input.caseSensitive),
      isPublic: Boolean(input.isPublic),
    },
  };
}

/**
 * Resolves glossary entries visible to a given actor (user or guest session).
 * - Starter defaults have `ownerUid` null/undefined.
 * - Personal entries owned by `actorUid` always show and take precedence over
 *   starter entries with the same normalized `(bookId, sourceTerm)`.
 * - Starter IDs hidden by `actorUid` are omitted for that actor only.
 */
export function resolveGlossaryEntriesForActor(params: {
  entries: GlossaryEntry[];
  actorUid?: string | null;
  hiddenStarterIdsByUid?: Record<string, string[]>;
  bookId?: string | null;
}): GlossaryEntry[] {
  const actorUid = params.actorUid?.trim() || null;
  const hiddenSet = new Set(
    actorUid && params.hiddenStarterIdsByUid?.[actorUid]
      ? params.hiddenStarterIdsByUid[actorUid]
      : []
  );

  const visible = params.entries.filter((entry) => {
    const owner = entry.ownerUid ?? null;
    if (owner === null) {
      if (hiddenSet.has(entry.id)) return false;
    } else if (actorUid && owner !== actorUid) {
      return false;
    } else if (!actorUid) {
      // Without an actor filter, only expose starter or guest-visible entries
      return owner === null;
    }

    if (params.bookId !== undefined) {
      if (params.bookId === null) {
        return entry.bookId === null;
      }
      return entry.bookId === null || entry.bookId === params.bookId;
    }
    return true;
  });

  // Deduplicate exact (bookId, normalized sourceTerm) preferring actor-owned entries over starter defaults
  const byKey = new Map<string, GlossaryEntry>();
  for (const entry of visible) {
    const key = `${entry.bookId ?? '__global__'}::${entry.sourceTerm.trim().toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, entry);
      continue;
    }
    const entryOwned = Boolean(actorUid && entry.ownerUid === actorUid);
    const existingOwned = Boolean(actorUid && existing.ownerUid === actorUid);
    if (entryOwned && !existingOwned) {
      byKey.set(key, entry);
    } else if (entryOwned === existingOwned && entry.updatedAt > existing.updatedAt) {
      byKey.set(key, entry);
    }
  }

  return Array.from(byKey.values()).sort((a, b) => a.sourceTerm.localeCompare(b.sourceTerm));
}

export function filterAndSortGlossaryEntries(
  entries: GlossaryEntry[],
  filters: {
    searchQuery?: string;
    categoryFilter?: 'all' | GlossaryCategory;
    scopeFilter?: 'all' | 'global' | string;
    visibilityFilter?: GlossaryVisibilityFilter;
    sortBy?: GlossarySortBy;
  }
): GlossaryEntry[] {
  const q = (filters.searchQuery ?? '').trim().toLowerCase();
  const cat = filters.categoryFilter ?? 'all';
  const scope = filters.scopeFilter ?? 'all';
  const visibility = filters.visibilityFilter ?? 'all';
  const sortBy = filters.sortBy ?? 'alpha';

  const filtered = entries.filter((entry) => {
    if (cat !== 'all' && entry.category !== cat) return false;
    if (scope === 'global' && entry.bookId !== null) return false;
    if (scope !== 'all' && scope !== 'global' && entry.bookId !== scope) return false;
    if (visibility === 'private' && entry.isPublic) return false;
    if (visibility === 'public' && !entry.isPublic) return false;
    if (!q) return true;
    const aliasMatch = (entry.aliases ?? []).some((a) => a.toLowerCase().includes(q));
    return (
      entry.sourceTerm.toLowerCase().includes(q) ||
      entry.preferredTranslation.toLowerCase().includes(q) ||
      entry.notes.toLowerCase().includes(q) ||
      aliasMatch
    );
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'updated') {
      return b.updatedAt.localeCompare(a.updatedAt) || a.sourceTerm.localeCompare(b.sourceTerm);
    }
    if (sortBy === 'category') {
      return a.category.localeCompare(b.category) || a.sourceTerm.localeCompare(b.sourceTerm);
    }
    return a.sourceTerm.localeCompare(b.sourceTerm);
  });
}

export function computeGlossaryStats(entries: GlossaryEntry[]): GlossaryStats {
  let personalCount = 0;
  let starterCount = 0;
  let globalCount = 0;
  let bookSpecificCount = 0;
  let publicCount = 0;
  let privateCount = 0;

  for (const entry of entries) {
    if (entry.ownerUid) personalCount += 1;
    else starterCount += 1;

    if (entry.bookId === null) globalCount += 1;
    else bookSpecificCount += 1;

    if (entry.isPublic) publicCount += 1;
    else privateCount += 1;
  }

  return {
    total: entries.length,
    personalCount,
    starterCount,
    globalCount,
    bookSpecificCount,
    publicCount,
    privateCount,
  };
}

export function exportGlossaryToJson(entries: GlossaryEntry[]): string {
  const payload = {
    format: 'glitr-personal-glossary-v1',
    exportedAt: new Date().toISOString(),
    entries: entries.map((e) => ({
      sourceTerm: e.sourceTerm,
      preferredTranslation: e.preferredTranslation,
      category: e.category,
      bookId: e.bookId,
      sourceLanguage: e.sourceLanguage,
      targetLanguage: e.targetLanguage,
      aliases: e.aliases ?? [],
      notes: e.notes,
      caseSensitive: e.caseSensitive,
      isPublic: e.isPublic,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedGlossaryJson(rawJson: string):
  | {
      ok: true;
      items: Array<ReturnType<typeof validateGlossaryEntryInput> extends infer R ? (R extends { ok: true; data: infer D } ? D : never) : never>;
      skippedCount: number;
    }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Paste a valid glossary JSON export or array.' };
  }

  const rawArray = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { entries?: unknown }).entries)
      ? (parsed as { entries: unknown[] }).entries
      : null;

  if (!rawArray) {
    return { ok: false, error: 'JSON must be an array of terms or an object with an "entries" array.' };
  }

  if (rawArray.length === 0) {
    return { ok: false, error: 'No glossary entries found in the JSON payload.' };
  }

  const items: Array<{
    bookId: string | null;
    sourceTerm: string;
    preferredTranslation: string;
    category: GlossaryCategory;
    sourceLanguage?: LanguageCode;
    targetLanguage?: LanguageCode;
    aliases: string[];
    notes: string;
    caseSensitive: boolean;
    isPublic: boolean;
  }> = [];
  let skippedCount = 0;

  for (const raw of rawArray.slice(0, 250)) {
    if (!raw || typeof raw !== 'object') {
      skippedCount += 1;
      continue;
    }
    const obj = raw as Record<string, unknown>;
    const validated = validateGlossaryEntryInput({
      bookId: typeof obj.bookId === 'string' ? obj.bookId : null,
      sourceTerm: typeof obj.sourceTerm === 'string' ? obj.sourceTerm : '',
      preferredTranslation:
        typeof obj.preferredTranslation === 'string' ? obj.preferredTranslation : '',
      category: typeof obj.category === 'string' ? (obj.category as GlossaryCategory) : undefined,
      sourceLanguage:
        typeof obj.sourceLanguage === 'string' ? (obj.sourceLanguage as LanguageCode) : undefined,
      targetLanguage:
        typeof obj.targetLanguage === 'string' ? (obj.targetLanguage as LanguageCode) : undefined,
      aliases: Array.isArray(obj.aliases)
        ? obj.aliases.map(String)
        : typeof obj.aliases === 'string'
          ? obj.aliases
          : undefined,
      notes: typeof obj.notes === 'string' ? obj.notes : '',
      caseSensitive: Boolean(obj.caseSensitive),
      isPublic: Boolean(obj.isPublic),
    });
    if (validated.ok) {
      items.push(validated.data);
    } else {
      skippedCount += 1;
    }
  }

  if (items.length === 0) {
    return {
      ok: false,
      error: 'None of the entries contained both sourceTerm and preferredTranslation.',
    };
  }

  return { ok: true, items, skippedCount };
}
