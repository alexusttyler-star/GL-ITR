import { useEffect, useState, type FormEvent } from 'react';
import { Globe2, Users, X } from 'lucide-react';
import {
  GLOSSARY_CATEGORY_LABELS,
  type CommunityAlternative,
  type GlossaryCategory,
  type GlossaryEntry,
  type LanguageCode,
} from '../../shared/types';
import { api } from '../services/api';

export interface HoveredWordTarget {
  tokenText: string;
  matchedSourceTerm?: string;
  matchedEntryId?: string;
  originalParagraphText: string;
  mode: 'translated' | 'original';
  anchorRect: {
    top: number;
    left: number;
    bottom: number;
    right: number;
  };
}

interface HiddenGlossaryPopoverProps {
  target: HoveredWordTarget;
  bookId: string;
  bookTitle: string;
  sourceLanguage: LanguageCode;
  targetLanguage: LanguageCode;
  onClose: () => void;
  onAppliedMeaning: () => Promise<void>;
}

export function HiddenGlossaryPopover({
  target,
  bookId,
  bookTitle,
  sourceLanguage,
  targetLanguage,
  onClose,
  onAppliedMeaning,
}: HiddenGlossaryPopoverProps) {
  const [loading, setLoading] = useState(true);
  const [alternatives, setAlternatives] = useState<CommunityAlternative[]>([]);
  const [personalEntries, setPersonalEntries] = useState<GlossaryEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const initialSourceTerm =
    target.matchedSourceTerm ||
    (target.mode === 'original' ? target.tokenText : target.tokenText);

  const [sourceTermInput, setSourceTermInput] = useState(initialSourceTerm);
  const [customTranslation, setCustomTranslation] = useState('');
  const [category, setCategory] = useState<GlossaryCategory>('terminology');
  const [scope, setScope] = useState<'book' | 'global'>('book');
  const [makePublic, setMakePublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSourceTermInput(
      target.matchedSourceTerm || target.tokenText
    );
    setCustomTranslation('');
    setError(null);
    setLoading(true);

    api
      .lookupGlossaryAlternatives({
        sourceTerm: target.matchedSourceTerm,
        word: target.tokenText,
        bookId,
      })
      .then((res) => {
        setAlternatives(res.communityAlternatives);
        setPersonalEntries(res.personalEntries);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load alternative meanings.');
      })
      .finally(() => setLoading(false));
  }, [target.tokenText, target.matchedSourceTerm, bookId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSelectAlternative = async (alt: CommunityAlternative) => {
    setApplyingId(alt.id);
    setError(null);
    try {
      await api.selectCommunityAlternative({
        alternativeId: alt.id,
        bookId: scope === 'book' ? bookId : null,
      });
      await onAppliedMeaning();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply alternative.');
    } finally {
      setApplyingId(null);
    }
  };

  const handlePublishOrSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!sourceTermInput.trim() || !customTranslation.trim()) {
      setError('Original term and alternative translation are required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.publishAlternativeMeaning({
        sourceTerm: sourceTermInput.trim(),
        translation: customTranslation.trim(),
        bookId: scope === 'book' ? bookId : null,
        category,
        notes: '',
        sourceLanguage,
        targetLanguage,
        makePublic,
      });
      await onAppliedMeaning();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save alternative meaning.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishExistingPrivate = async (entry: GlossaryEntry) => {
    setSubmitting(true);
    setError(null);
    try {
      await api.publishAlternativeMeaning({
        sourceTerm: entry.sourceTerm,
        translation: entry.preferredTranslation,
        bookId: entry.bookId,
        category: entry.category,
        notes: entry.notes,
        sourceLanguage,
        targetLanguage,
        makePublic: true,
      });
      await onAppliedMeaning();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish entry.');
    } finally {
      setSubmitting(false);
    }
  };

  // Compute safe desktop viewport position without overflowing edges
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 900;
  const isMobile = viewportWidth < 640;
  const popoverWidth = 360;
  const estimatedMaxHeight = Math.min(320, Math.round(viewportHeight * 0.36));
  const clampedLeft = Math.min(
    Math.max(12, target.anchorRect.left),
    Math.max(12, viewportWidth - popoverWidth - 16)
  );
  const openAbove =
    target.anchorRect.bottom + estimatedMaxHeight > viewportHeight - 16 &&
    target.anchorRect.top > estimatedMaxHeight + 24;
  const topPos = openAbove
    ? Math.max(16, target.anchorRect.top - 8)
    : Math.max(16, Math.min(target.anchorRect.bottom + 6, viewportHeight - estimatedMaxHeight - 16));

  return (
    <div
      role="dialog"
      aria-label={`Glossary options for ${target.tokenText}`}
      data-testid="hidden-glossary-popover"
      onClick={(e) => e.stopPropagation()}
      style={
        isMobile
          ? undefined
          : {
              position: 'fixed',
              left: `${clampedLeft}px`,
              top: `${topPos}px`,
              transform: openAbove ? 'translateY(-100%)' : undefined,
              width: `${popoverWidth}px`,
              maxHeight: `${estimatedMaxHeight}px`,
            }
      }
      className={
        isMobile
          ? 'fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 h-[36dvh] max-h-[38dvh] overflow-y-auto overscroll-contain rounded-xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3 shadow-2xl'
          : 'z-50 overflow-y-auto overscroll-contain rounded-xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-3.5 shadow-2xl'
      }
    >
      {/* Header showing Selected Word/Phrase & Original Source Text */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            Glossary · Word &amp; Phrase Lookup
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
            <span className="font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
              {target.tokenText}
            </span>
            {target.matchedSourceTerm && target.matchedSourceTerm !== target.tokenText && (
              <span className="text-xs text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                Original: {target.matchedSourceTerm}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] line-clamp-2">
            Source passage: <span className="font-reading text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">{target.originalParagraphText}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close word glossary"
          className="rounded-md p-1 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#F3EFE8] sepia:hover:bg-[#EADFC6] dark:hover:bg-[#22252B] hover:text-[#1C1917] dark:hover:text-[#ECEAE4] cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scope Switcher: This Novel vs All Novels */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[#57534E] dark:text-[#A19E95]">Apply going forward to:</span>
        <div
          role="group"
          aria-label="Glossary application scope"
          className="flex items-center rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] p-0.5"
        >
          <button
            type="button"
            onClick={() => setScope('book')}
            title={bookTitle}
            className={`rounded px-2 py-1 text-xs font-medium cursor-pointer ${
              scope === 'book'
                ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                : 'text-[#57534E] dark:text-[#A19E95]'
            }`}
          >
            This Novel
          </button>
          <button
            type="button"
            onClick={() => setScope('global')}
            className={`rounded px-2 py-1 text-xs font-medium cursor-pointer ${
              scope === 'global'
                ? 'bg-[#1E3A8A] dark:bg-[#2563EB] text-white'
                : 'text-[#57534E] dark:text-[#A19E95]'
            }`}
          >
            All Novels
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-800 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Personal Match & Publish Option */}
      {personalEntries.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <div className="text-xs font-medium text-[#57534E] dark:text-[#A19E95]">
            Your Active Preference
          </div>
          {personalEntries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#F3EFE8]/60 dark:bg-[#22252B]/60 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-semibold text-[#1C1917] dark:text-[#ECEAE4] truncate">
                  {entry.preferredTranslation}
                </div>
                <div className="text-[#57534E] dark:text-[#A19E95]">
                  {entry.bookId ? 'This novel' : 'All novels'} ·{' '}
                  {entry.isPublic ? 'Published publicly' : 'Private'}
                </div>
              </div>
              {!entry.isPublic && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handlePublishExistingPrivate(entry)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#1E3A8A] dark:border-[#60A5FA] px-2 py-1 text-xs font-medium text-[#1E3A8A] dark:text-[#93C5FD] hover:bg-[#1E3A8A]/10 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Globe2 className="h-3 w-3" aria-hidden="true" />
                  <span>Publish</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Community Alternative Meanings List */}
      <div className="mt-3">
        <div className="flex items-center justify-between text-xs font-medium text-[#57534E] dark:text-[#A19E95]">
          <span>Community Alternative Meanings</span>
          {!loading && (
            <span className="font-code tabular-nums">{alternatives.length} options</span>
          )}
        </div>

        {loading ? (
          <div className="mt-2 space-y-2">
            <div className="h-10 animate-pulse rounded-lg bg-[#E5DFD3]/50 dark:bg-[#22252B]" />
            <div className="h-10 animate-pulse rounded-lg bg-[#E5DFD3]/50 dark:bg-[#22252B]" />
          </div>
        ) : alternatives.length === 0 ? (
          <p className="mt-2 rounded-lg border border-dashed border-[#E5DFD3] dark:border-[#2D3139] px-3 py-2.5 text-xs text-[#57534E] dark:text-[#A19E95]">
            No published community alternatives for this term yet. Add yours below and optionally publish it for other readers.
          </p>
        ) : (
          <ul className="mt-2 max-h-24 space-y-1.5 overflow-y-auto pr-0.5">
            {alternatives.map((alt) => (
              <li
                key={alt.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#1C1917] dark:text-[#ECEAE4] truncate">
                    {alt.translation}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[#57534E] dark:text-[#A19E95]">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      {alt.usageCount} {alt.usageCount === 1 ? 'reader' : 'readers'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{alt.publishedBy}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={applyingId === alt.id}
                  onClick={() => void handleSelectAlternative(alt)}
                  className="rounded-md bg-[#1E3A8A] dark:bg-[#2563EB] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {applyingId === alt.id ? 'Applying...' : 'Use'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Custom Alternative Meaning Form */}
      <form
        onSubmit={handlePublishOrSave}
        className="mt-3 space-y-2 border-t border-[#E5DFD3] dark:border-[#2D3139] pt-2.5"
      >
        <div className="text-xs font-semibold text-[#1C1917] dark:text-[#ECEAE4]">
          Input Alternative Meaning
        </div>

        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="hover-gloss-source"
              className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
            >
              Original / Target Phrase
            </label>
            <input
              id="hover-gloss-source"
              type="text"
              value={sourceTermInput}
              onChange={(e) => setSourceTermInput(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="hover-gloss-category"
              className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
            >
              Category
            </label>
            <select
              id="hover-gloss-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as GlossaryCategory)}
              className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
            >
              {Object.entries(GLOSSARY_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="hover-gloss-alternative"
            className="block text-[11px] font-medium text-[#57534E] dark:text-[#A19E95]"
          >
            Your Alternative Translation
          </label>
          <input
            id="hover-gloss-alternative"
            type="text"
            value={customTranslation}
            onChange={(e) => setCustomTranslation(e.target.value)}
            placeholder="Type preferred meaning..."
            className="mt-1 w-full rounded-md border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A19E95] cursor-pointer">
          <input
            type="checkbox"
            checked={makePublic}
            onChange={(e) => setMakePublic(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[#D6CEBE] text-[#1E3A8A]"
          />
          <span>Publish publicly to community alternatives list</span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-3 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] dark:hover:bg-[#3B82F6] disabled:opacity-50 cursor-pointer"
        >
          {submitting ? 'Saving...' : 'Save & Apply Going Forward'}
        </button>
      </form>
    </div>
  );
}
