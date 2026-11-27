import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Download,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { TAG_FAMILY_LABELS } from '../../shared/communityTags';
import {
  BOOK_CATEGORIES,
  type BookCategory,
  type CommunityTag,
  type TasteReaction,
  type TasteSurveyProfile,
} from '../../shared/types';
import { api } from '../services/api';

interface TasteSurveyModalProps {
  isOpen: boolean;
  tags: CommunityTag[];
  tasteProfile: TasteSurveyProfile | null;
  onClose: () => void;
  onUpdated: (profile: TasteSurveyProfile) => void;
}

interface SurveyCardItem {
  kind: 'category' | 'tag';
  key: string;
  label: string;
  familyLabel: string;
  description: string;
}

const CATALOG_CATEGORIES: readonly BookCategory[] = BOOK_CATEGORIES;

export function TasteSurveyModal({
  isOpen,
  tags,
  tasteProfile,
  onClose,
  onUpdated,
}: TasteSurveyModalProps) {
  const [tagReactions, setTagReactions] = useState<Record<string, TasteReaction>>(
    tasteProfile?.tagReactions ?? {}
  );
  const [categoryReactions, setCategoryReactions] = useState<Record<string, TasteReaction>>(
    tasteProfile?.categoryReactions ?? {}
  );
  const [cardIndex, setCardIndex] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const tagReactionsRef = useRef<Record<string, TasteReaction>>(tasteProfile?.tagReactions ?? {});
  const catReactionsRef = useRef<Record<string, TasteReaction>>(
    tasteProfile?.categoryReactions ?? {}
  );
  const cardIndexRef = useRef(0);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingSavesRef = useRef(0);
  const flingTimerRef = useRef<number | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const nextTags = tasteProfile?.tagReactions ?? {};
      const nextCats = tasteProfile?.categoryReactions ?? {};
      setTagReactions(nextTags);
      setCategoryReactions(nextCats);
      tagReactionsRef.current = nextTags;
      catReactionsRef.current = nextCats;
      setCardIndex(0);
      cardIndexRef.current = 0;
      setDragOffset({ x: 0, y: 0 });
      setIsDragging(false);
      setStatusMsg(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, tasteProfile]);

  useEffect(() => {
    return () => {
      if (flingTimerRef.current) {
        window.clearTimeout(flingTimerRef.current);
      }
    };
  }, []);

  const deck = useMemo<SurveyCardItem[]>(() => {
    const catCards: SurveyCardItem[] = CATALOG_CATEGORIES.map((cat) => ({
      kind: 'category',
      key: cat,
      label: cat,
      familyLabel: 'Catalog Genre',
      description: 'Core regional literary shelf in GL:ITR Discover & Recommendations.',
    }));
    const tagCards: SurveyCardItem[] = tags
      .filter((t) => t.status === 'approved' && !t.isAdultExplicit)
      .slice(0, 14)
      .map((t) => ({
        kind: 'tag',
        key: t.id,
        label: t.label,
        familyLabel: TAG_FAMILY_LABELS[t.family],
        description: t.description,
      }));
    return [...tagCards, ...catCards];
  }, [tags]);

  const currentCard = deck[cardIndex] ?? null;

  const enqueuePersistReaction = useCallback(
    (
      nextTagReactions: Record<string, TasteReaction>,
      nextCatReactions: Record<string, TasteReaction>,
      completed: boolean
    ) => {
      pendingSavesRef.current += 1;
      setSyncing(true);
      saveQueueRef.current = saveQueueRef.current
        .catch(() => {})
        .then(async () => {
          try {
            const res = await api.updateTasteProfile({
              tagReactions: nextTagReactions,
              categoryReactions: nextCatReactions,
              completed,
            });
            onUpdated(res.profile);
          } catch (err) {
            setStatusMsg(err instanceof Error ? err.message : 'Failed to save taste choice.');
          } finally {
            pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
            if (pendingSavesRef.current === 0) {
              setSyncing(false);
            }
          }
        });
    },
    [onUpdated]
  );

  const handleReact = useCallback(
    (reaction: TasteReaction) => {
      const idx = cardIndexRef.current;
      const card = deck[idx];
      if (!card) return;

      const nextTags =
        card.kind === 'tag'
          ? { ...tagReactionsRef.current, [card.key]: reaction }
          : tagReactionsRef.current;
      const nextCats =
        card.kind === 'category'
          ? { ...catReactionsRef.current, [card.key]: reaction }
          : catReactionsRef.current;

      tagReactionsRef.current = nextTags;
      catReactionsRef.current = nextCats;
      setTagReactions(nextTags);
      setCategoryReactions(nextCats);

      const nextIndex = idx + 1;
      const isDone = nextIndex >= deck.length;
      const clampedNext = isDone ? deck.length : nextIndex;
      cardIndexRef.current = clampedNext;
      setCardIndex(clampedNext);
      setDragOffset({ x: 0, y: 0 });
      setIsDragging(false);

      enqueuePersistReaction(nextTags, nextCats, isDone);
    },
    [deck, enqueuePersistReaction]
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentCard) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleReact('dislike');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleReact('like');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleReact('neutral');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleReact('strong-dislike');
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleReact('favorite');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, currentCard, handleReact]);

  if (!isOpen) return null;

  const handleReset = async () => {
    setSyncing(true);
    setStatusMsg(null);
    try {
      const res = await api.resetTasteProfile();
      tagReactionsRef.current = {};
      catReactionsRef.current = {};
      setTagReactions({});
      setCategoryReactions({});
      cardIndexRef.current = 0;
      setCardIndex(0);
      setDragOffset({ x: 0, y: 0 });
      onUpdated(res.profile);
      setStatusMsg('Taste profile reset cleanly.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to reset taste profile.');
    } finally {
      setSyncing(false);
    }
  };

  const handleUndo = () => {
    if (cardIndexRef.current <= 0) return;
    const prev = cardIndexRef.current - 1;
    cardIndexRef.current = prev;
    setCardIndex(prev);
    setDragOffset({ x: 0, y: 0 });
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      tagReactions,
      categoryReactions,
      completedAt: tasteProfile?.completedAt ?? null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'glitr-my-taste-profile.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMsg('Exported Taste JSON.');
  };

  const currentExistingReaction = currentCard
    ? currentCard.kind === 'tag'
      ? tagReactions[currentCard.key]
      : categoryReactions[currentCard.key]
    : undefined;

  const dragIntent: TasteReaction | null = (() => {
    const { x, y } = dragOffset;
    if (Math.abs(x) < 28 && Math.abs(y) < 28) return null;
    if (Math.abs(x) >= Math.abs(y)) {
      return x > 0 ? 'like' : 'dislike';
    }
    return y < 0 ? 'neutral' : 'strong-dislike';
  })();

  const triggerFlingAndReact = (reaction: TasteReaction, targetX: number, targetY: number) => {
    setIsDragging(false);
    setDragOffset({ x: targetX, y: targetY });
    if (flingTimerRef.current) window.clearTimeout(flingTimerRef.current);
    flingTimerRef.current = window.setTimeout(() => {
      handleReact(reaction);
    }, 150);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="taste-survey-title"
      data-testid="taste-survey-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] p-5 sm:p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]" aria-hidden="true" />
            <div>
              <h2
                id="taste-survey-title"
                className="font-reading text-lg font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]"
              >
                My Taste Preferences
              </h2>
              <p className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                Swipe card like Tinder on touchscreens, or use keyboard arrows &amp; buttons on desktop.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Skip and close taste survey"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F3EFE8] dark:text-[#9CA3AF] dark:hover:bg-[#181B22] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4">
          {currentCard ? (
            <>
              <div className="mb-2 flex items-center justify-between text-[11px] font-code text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                <span>
                  Card {cardIndex + 1} of {deck.length}
                </span>
                {currentExistingReaction ? (
                  <span className="font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#60A5FA]">
                    Saved: {currentExistingReaction}
                  </span>
                ) : syncing ? (
                  <span className="text-[10px]">Saving…</span>
                ) : null}
              </div>

              {/* Tinder-style Interactive Swipe Stack */}
              <div className="relative overflow-hidden rounded-xl py-1">
                <div
                  onPointerDown={(e) => {
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // Ignore capture fallback
                    }
                    dragStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
                    setIsDragging(true);
                  }}
                  onPointerMove={(e) => {
                    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;
                    setDragOffset({
                      x: e.clientX - dragStartRef.current.x,
                      y: e.clientY - dragStartRef.current.y,
                    });
                  }}
                  onPointerCancel={() => {
                    dragStartRef.current = null;
                    setIsDragging(false);
                    setDragOffset({ x: 0, y: 0 });
                  }}
                  onPointerUp={(e) => {
                    if (!dragStartRef.current) return;
                    const dx = e.clientX - dragStartRef.current.x;
                    const dy = e.clientY - dragStartRef.current.y;
                    dragStartRef.current = null;
                    setIsDragging(false);

                    if (Math.abs(dx) < 42 && Math.abs(dy) < 42) {
                      setDragOffset({ x: 0, y: 0 });
                      return;
                    }
                    if (Math.abs(dx) >= Math.abs(dy)) {
                      triggerFlingAndReact(dx > 0 ? 'like' : 'dislike', dx > 0 ? 280 : -280, dy * 0.4);
                    } else {
                      triggerFlingAndReact(dy < 0 ? 'neutral' : 'strong-dislike', dx * 0.4, dy < 0 ? -220 : 220);
                    }
                  }}
                  style={{
                    touchAction: 'none',
                    transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.045}deg)`,
                    transition: isDragging
                      ? 'none'
                      : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                  data-testid="taste-card-surface"
                  className="relative select-none rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#181B22] p-6 text-center cursor-grab active:cursor-grabbing"
                >
                  {dragIntent && (
                    <div
                      data-testid="taste-swipe-stamp"
                      className={`pointer-events-none inline-block mb-2 rounded-md border-2 px-3 py-0.5 font-code text-xs font-bold uppercase tracking-widest ${
                        dragIntent === 'like'
                          ? 'border-emerald-500 text-emerald-500'
                          : dragIntent === 'dislike'
                            ? 'border-amber-500 text-amber-500'
                            : dragIntent === 'strong-dislike'
                              ? 'border-red-500 text-red-500'
                              : 'border-sky-500 text-sky-500'
                      }`}
                    >
                      {dragIntent === 'like'
                        ? 'LIKE →'
                        : dragIntent === 'dislike'
                          ? '← DISLIKE'
                          : dragIntent === 'strong-dislike'
                            ? '↓ STRONG DISLIKE'
                            : '↑ NEUTRAL'}
                    </div>
                  )}

                  <span className="inline-block rounded-md border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#12141A] px-2.5 py-0.5 text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                    {currentCard.familyLabel}
                  </span>
                  <h3 className="mt-3 font-reading text-2xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
                    {currentCard.label}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                    {currentCard.description}
                  </p>
                </div>
              </div>

              {/* Mobile Tinder Swipe Guide + Compact Undo / Favorite */}
              <div className="mt-3 sm:hidden space-y-2.5">
                <p
                  data-testid="mobile-swipe-hint"
                  className="text-center text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]"
                >
                  Swipe Right: Like · Swipe Left: Dislike · Up: Neutral · Down: Strong Dislike
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={cardIndex === 0}
                    onClick={handleUndo}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-3.5 py-2 text-xs font-medium text-[#57534E] dark:text-[#9CA3AF] disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Undo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReact('favorite')}
                    data-testid="taste-mobile-btn-favorite"
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Super Favorite</span>
                  </button>
                </div>
              </div>

              {/* Desktop Explicit Gesture Controls */}
              <div className="mt-4 hidden sm:grid grid-cols-5 gap-2">
                <button
                  type="button"
                  onClick={() => handleReact('dislike')}
                  data-testid="taste-btn-dislike"
                  className="min-h-[44px] inline-flex flex-col items-center justify-center gap-0.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] px-2 py-2 text-[11px] font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#E5E7EB] hover:border-slate-400 dark:hover:border-slate-300 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dislike</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReact('strong-dislike')}
                  data-testid="taste-btn-strong-dislike"
                  className="min-h-[44px] inline-flex flex-col items-center justify-center gap-0.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] px-2 py-2 text-[11px] font-medium text-red-700 dark:text-red-400 hover:border-red-500 cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Strong Dislike</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReact('neutral')}
                  data-testid="taste-btn-neutral"
                  className="min-h-[44px] inline-flex flex-col items-center justify-center gap-0.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] px-2 py-2 text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF] hover:border-[#2563EB] cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Neutral</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReact('like')}
                  data-testid="taste-btn-like"
                  className="min-h-[44px] inline-flex flex-col items-center justify-center gap-0.5 rounded-lg border border-[#1E3A8A]/40 sepia:border-[#78350F]/40 dark:border-[#2563EB]/50 bg-[#1E3A8A]/5 dark:bg-[#2563EB]/15 px-2 py-2 text-[11px] font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] cursor-pointer"
                >
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Like</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReact('favorite')}
                  data-testid="taste-btn-favorite"
                  className="min-h-[44px] inline-flex flex-col items-center justify-center gap-0.5 rounded-lg bg-[#2563EB] px-2 py-2 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                >
                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Favorite</span>
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#181B22] p-5 text-center space-y-2">
              <p className="font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#F1F3F5]">
                My Taste Survey Complete
              </p>
              <p className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#9CA3AF]">
                Your likes, favorites, and strong dislikes now guide Recommendations unless you search directly or toggle Personalization Off.
              </p>
              <button
                type="button"
                onClick={() => {
                  cardIndexRef.current = 0;
                  setCardIndex(0);
                }}
                className="mt-2 rounded-lg border border-[#E5DFD3] dark:border-[#262A34] px-3 py-1.5 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] cursor-pointer"
              >
                Review Cards Again
              </button>
            </div>
          )}
        </div>

        {statusMsg && (
          <p role="status" className="mt-3 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
            {statusMsg}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleReset()}
              data-testid="taste-reset-btn"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] px-3 py-1.5 text-xs font-medium text-[#57534E] dark:text-[#9CA3AF] hover:text-[#1C1917] dark:hover:text-[#F1F3F5] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Taste</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              data-testid="taste-export-btn"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#262A34] px-3 py-1.5 text-xs font-medium text-[#57534E] dark:text-[#9CA3AF] hover:text-[#1C1917] dark:hover:text-[#F1F3F5] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
          >
            Done / Skip
          </button>
        </div>
      </div>
    </div>
  );
}
