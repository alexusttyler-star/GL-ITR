import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Bookmark as BookmarkIcon,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  Globe,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  Moon,
  MoveVertical,
  PanelLeft,
  Pause,
  Play,
  Ruler,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Sun,
  Volume2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  buildHapticPulsePattern,
  clampMagnifierScale,
  computeReadingRulerTopPx,
  detectEyeTrackingPlatform,
  mergeAccessibilitySettings,
  parseVoiceCommandTranscript,
  resolveEffectiveEyeInputMode,
  resolveEyeTrackingScrollCommand,
  resolveNarrationTouchZoneAction,
  resolveParagraphStepIndex,
  resolveReadingFontClass,
  resolveSensitivityThresholds,
  resolveSpeechBcp47Lang,
  selectBestSpeechVoice,
  shouldTriggerScrollHaptic,
  splitSpeechChunks,
  type HapticPulseEvent,
} from '../../shared/accessibility';
import {
  captureReadingAnchor,
  computeTargetScrollYForAnchor,
} from '../../shared/bookmarkAnchor';
import {
  expandHighlightRange,
  extractHighlightedPhrase,
  isSegmentHighlighted,
  normalizeHighlightRange,
  trimHighlightRange,
  type PhraseHighlightSelection,
} from '../../shared/phraseHighlight';
import {
  findPageIndexForParagraph,
  getAutoScrollDirectionMultiplier,
  paginateParagraphsByViewport,
  READING_STYLE_OPTIONS,
  resolveEffectiveTextDirection,
  resolveReaderConfiguration,
  resolveSpreadNavigationAction,
  resolveSwipePageAction,
} from '../../shared/readingStyles';
import {
  LANGUAGE_LABELS,
  type AutoScrollSpeed,
  type BookSummary,
  type Bookmark,
  type CoinWallet,
  type GlossaryEntry,
  type LanguageCode,
  type MilestoneBadge,
  type PageCommentRecord,
  type ParagraphSpacing,
  type ReaderTheme,
  type ReadingFlowStyle,
  type ReadingMilestonesSummary,
  type ReadingWidth,
  type RecrawlQuotaStatus,
  type TranslatedParagraph,
  type TranslationDisplayMode,
  type TranslationStyle,
  type UserSettings,
} from '../../shared/types';
import {
  tokenizeInteractiveParagraph,
  type TextSegment,
} from '../../shared/wordGlossary';
import { api, type ChapterDetailResponse } from '../services/api';
import {
  HiddenGlossaryPopover,
  type HoveredWordTarget,
} from './HiddenGlossaryPopover';
import { BannerProfileMenu } from './BannerProfileMenu';
import { GlobalSourcesModal } from './GlobalSourcesModal';
import { PageCommentsSection, ParagraphCommentDrawer } from './PageCommentsSection';
import { ReaderSettingsPopup, type ReaderPopupTab } from './ReaderSettingsPopup';
import type { AppRoute } from './TopBar';

interface ReaderViewProps {
  books: BookSummary[];
  booksLoading: boolean;
  activeBookId: string | null;
  activeChapterId: string | null;
  resumeParagraphIndex: number;
  bookmarkJumpTarget?: Bookmark | null;
  onClearBookmarkJumpTarget?: () => void;
  onCreateBookmark?: (payload: {
    bookId: string;
    chapterId: string;
    paragraphIndex: number;
    paragraphOffsetRatio: number;
    scrollY: number;
    scrollRatio: number;
    title?: string;
  }) => Promise<Bookmark>;
  onRenameBookmark?: (bookmarkId: string, title: string) => Promise<void>;
  settings: UserSettings;
  glossaryEntries: GlossaryEntry[];
  completedChapterKeys?: string[];
  milestones?: ReadingMilestonesSummary | null;
  wallet?: CoinWallet | null;
  censorProfanity?: boolean;
  onSelectChapter: (bookId: string, chapterId: string) => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onProgressUpdated: (book: BookSummary) => void;
  onCompleteChapter?: (
    bookId: string,
    chapterId: string
  ) => Promise<{
    newlyUnlockedBadges: MilestoneBadge[];
    milestones: ReadingMilestonesSummary;
  } | void>;
  onNavigate: (route: AppRoute) => void;
  onOpenImport: () => void;
  onOpenLibrary: () => void;
  onOpenSearch: () => void;
  onOpenAuth?: () => void;
  onOpenDetail?: (book: BookSummary) => void;
  onGlossaryChanged: () => Promise<void>;
}

const WIDTH_CLASS_MAP: Record<ReadingWidth, string> = {
  narrow: 'max-w-xl',
  standard: 'max-w-3xl',
  wide: 'max-w-5xl',
};

const COMPARE_WIDTH_CLASS_MAP: Record<ReadingWidth, string> = {
  narrow: 'max-w-4xl',
  standard: 'max-w-5xl',
  wide: 'max-w-6xl',
};

const PARAGRAPH_SPACING_MAP: Record<ParagraphSpacing, string> = {
  compact: 'space-y-3',
  comfortable: 'space-y-6',
  relaxed: 'space-y-10',
};

interface PhraseHighlightState {
  selection: PhraseHighlightSelection;
  segments: TextSegment[];
  anchorRect: HoveredWordTarget['anchorRect'];
}

export function ReaderView({
  books,
  booksLoading,
  activeBookId,
  activeChapterId,
  resumeParagraphIndex,
  bookmarkJumpTarget = null,
  onClearBookmarkJumpTarget,
  onCreateBookmark,
  onRenameBookmark,
  settings,
  glossaryEntries,
  completedChapterKeys = [],
  milestones = null,
  wallet = null,
  censorProfanity = true,
  onSelectChapter,
  onUpdateSettings,
  onProgressUpdated,
  onCompleteChapter,
  onNavigate,
  onOpenImport,
  onOpenLibrary,
  onOpenSearch,
  onOpenAuth,
  onOpenDetail,
  onGlossaryChanged,
}: ReaderViewProps) {
  const [chapterData, setChapterData] = useState<ChapterDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [displayMode, setDisplayMode] = useState<TranslationDisplayMode>(
    settings.defaultDisplayMode
  );
  const [targetLanguage, setTargetLanguage] = useState<LanguageCode>(
    settings.preferredTranslationLanguage
  );
  const [style, setStyle] = useState<TranslationStyle>(settings.translationStyle);

  const [translations, setTranslations] = useState<Record<string, TranslatedParagraph>>({});
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [recrawlQuota, setRecrawlQuota] = useState<RecrawlQuotaStatus | null>(null);

  const [showReaderSettings, setShowReaderSettings] = useState(false);
  const [popupTab, setPopupTab] = useState<ReaderPopupTab>('display');
  const [showChapterSidebar, setShowChapterSidebar] = useState(false);
  const [showStylePicker, setShowStylePicker] = useState(false);
  const [showGlobalSourcesModal, setShowGlobalSourcesModal] = useState(false);
  const [focusMode, setFocusMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('glitr_reader_focus_mode') === '1';
    } catch {
      return false;
    }
  });

  // Decoupled Reading Flow, Viewport Pagination, Auto-Scroll & Accessibility State
  const a11y = useMemo(() => mergeAccessibilitySettings(settings.accessibility), [settings.accessibility]);
  const a11yRef = useRef(a11y);
  a11yRef.current = a11y;
  const readerConfig = useMemo(() => resolveReaderConfiguration(settings), [settings]);
  const readingStyle: ReadingFlowStyle = settings.readingStyle || 'vertical';
  const isPaginatedMode = readerConfig.layoutMode === 'paginated';
  const readingMainRef = useRef<HTMLElement | null>(null);
  const [viewportBox, setViewportBox] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? Math.min(760, window.innerWidth) : 720,
    height: typeof window !== 'undefined' ? window.innerHeight : 760,
  });
  const [currentSpreadPage, setCurrentSpreadPage] = useState(0);
  const [pageTurnAnimClass, setPageTurnAnimClass] = useState<string>('');
  const pageTurnTimerRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; startedOnInteractive: boolean } | null>(null);
  const touchSwipeStartRef = useRef<{ x: number; y: number; startedOnInteractive: boolean } | null>(null);
  const lastSwipeTurnAtRef = useRef<number>(0);
  const didPaginatedResumeKeyRef = useRef<string | null>(null);
  const suppressNextSurfaceTapRef = useRef(false);

  const [appendedChapters, setAppendedChapters] = useState<ChapterDetailResponse[]>([]);
  const [loadingMoreInfinite, setLoadingMoreInfinite] = useState(false);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [autoAdvanceOnScrollEnd, setAutoAdvanceOnScrollEnd] = useState(false);
  const lastActiveAutoSpeedRef = useRef<Exclude<AutoScrollSpeed, 'off'>>('medium');
  const manualPauseUntilRef = useRef<number>(0);
  const infiniteSentinelRef = useRef<HTMLDivElement | null>(null);
  const didBottomAnchorRef = useRef<string | null>(null);

  // Accessibility live state: Reading Ruler, Dimming, TTS Narration, Voice Commands
  const [focusedParagraphIndex, setFocusedParagraphIndex] = useState(0);
  const [rulerTopPx, setRulerTopPx] = useState(240);
  const [ttsState, setTtsState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [ttsParagraphIndex, setTtsParagraphIndex] = useState(0);
  const [activeTtsCaption, setActiveTtsCaption] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceCommandInput, setVoiceCommandInput] = useState('');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [eyeScrollPaused, setEyeScrollPaused] = useState(false);
  const [eyeLiveZone, setEyeLiveZone] = useState<'up-zone' | 'neutral' | 'down-zone'>('neutral');
  const [eyeCameraError, setEyeCameraError] = useState<string | null>(null);
  const eyePlatform = useMemo(
    () =>
      detectEyeTrackingPlatform(
        typeof navigator !== 'undefined' ? navigator.userAgent : ''
      ),
    []
  );
  const effectiveEyeInputMode = useMemo(
    () =>
      resolveEffectiveEyeInputMode(
        a11y.eyeTrackingScroll.inputMode,
        eyePlatform
      ),
    [a11y.eyeTrackingScroll.inputMode, eyePlatform]
  );
  const eyePointerYRatioRef = useRef(0.5);
  const eyeHasPostResumeSampleRef = useRef(false);
  const eyeZoneEnteredAtRef = useRef<number>(0);
  const eyeLastZoneRef = useRef<'up-zone' | 'neutral' | 'down-zone'>('neutral');
  const eyeManualPauseUntilRef = useRef<number>(0);
  const eyeCameraBaselineYRef = useRef<number | null>(null);
  const ttsActiveRef = useRef(false);
  const ttsSessionTokenRef = useRef(0);
  const ttsUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const ttsFallbackTimerRef = useRef<number | null>(null);
  const ttsKeepAliveTimerRef = useRef<number | null>(null);
  const thresholds = useMemo(() => resolveSensitivityThresholds(a11y), [a11y]);
  const thresholdsRef = useRef(thresholds);
  thresholdsRef.current = thresholds;
  const surfaceTapOriginRef = useRef<{ x: number; y: number } | null>(null);

  const [revealedOriginals, setRevealedOriginals] = useState<Record<string, boolean>>({});
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [completingChapter, setCompletingChapter] = useState(false);

  // Word-click glossary & tap-and-hold phrase highlight state
  const [activeGlossaryWord, setActiveGlossaryWord] = useState<HoveredWordTarget | null>(null);
  const [phraseHighlightState, setPhraseHighlightState] = useState<PhraseHighlightState | null>(null);

  // Non-overlapping paragraph/sentence commenting & page reviews state
  const [pageComments, setPageComments] = useState<PageCommentRecord[]>([]);
  const [pageCommentsLoading, setPageCommentsLoading] = useState(false);
  const [activeCommentParagraphId, setActiveCommentParagraphId] = useState<string | null>(null);

  // Toolbar bookmark state
  const [savingBookmark, setSavingBookmark] = useState(false);
  const [savedBookmarkPrompt, setSavedBookmarkPrompt] = useState<{
    bookmark: Bookmark;
    titleInput: string;
  } | null>(null);
  const [bookmarkTitleSaving, setBookmarkTitleSaving] = useState(false);

  // Tap-and-hold gesture refs
  const holdTimerRef = useRef<number | null>(null);
  const isHoldingPhraseRef = useRef(false);
  const lastExtendedSegIndexRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  const activeHoldContextRef = useRef<{
    paragraphId: string;
    mode: 'original' | 'translated';
    segments: TextSegment[];
    originalParagraphText: string;
  } | null>(null);

  // Auto-resume scroll & interaction tracking refs
  const lastSavedParagraphRef = useRef<number>(resumeParagraphIndex);
  const currentActiveParagraphRef = useRef<number>(resumeParagraphIndex);
  const lastManualParagraphFocusAtRef = useRef<number>(0);
  const saveProgressTimerRef = useRef<number | null>(null);
  const didAutoScrollRef = useRef<string | null>(null);
  const suppressProgressSaveUntilRef = useRef<number>(0);
  const onProgressUpdatedRef = useRef(onProgressUpdated);
  onProgressUpdatedRef.current = onProgressUpdated;

  const focusParagraphByIndex = useCallback(
    (index: number, targetEl?: HTMLElement | null) => {
      setFocusedParagraphIndex(index);
      currentActiveParagraphRef.current = index;
      lastManualParagraphFocusAtRef.current = Date.now();
      const currentA11y = a11yRef.current;
      if (currentA11y.readingRulerEnabled) {
        const el =
          targetEl ??
          document.querySelector<HTMLElement>(`[data-paragraph-index="${index}"]`);
        if (el) {
          const rect = el.getBoundingClientRect();
          setRulerTopPx(
            computeReadingRulerTopPx({
              elementTop: rect.top,
              elementHeight: rect.height,
              rulerHeightPx: currentA11y.readingRulerHeightPx,
              viewportHeight: window.innerHeight,
            })
          );
        }
      }
    },
    []
  );

  useEffect(() => {
    try {
      window.sessionStorage.setItem('glitr_reader_focus_mode', focusMode ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [focusMode]);

  useEffect(() => {
    if (!a11y.readingRulerEnabled) return;
    const snap = () => {
      const el = document.querySelector<HTMLElement>(
        `[data-paragraph-index="${focusedParagraphIndex}"]`
      );
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setRulerTopPx(
        computeReadingRulerTopPx({
          elementTop: rect.top,
          elementHeight: rect.height,
          rulerHeightPx: a11y.readingRulerHeightPx,
          viewportHeight: window.innerHeight,
        })
      );
    };
    const raf = window.requestAnimationFrame(snap);
    return () => window.cancelAnimationFrame(raf);
  }, [a11y.readingRulerEnabled, a11y.readingRulerHeightPx, focusedParagraphIndex, chapterData?.chapter.id, currentSpreadPage]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearHoldTimer();
  }, [clearHoldTimer]);

  // Global pointer tracking for tap-and-hold phrase highlighting
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (pointerOriginRef.current && holdTimerRef.current !== null && !isHoldingPhraseRef.current) {
        const dx = e.clientX - pointerOriginRef.current.x;
        const dy = e.clientY - pointerOriginRef.current.y;
        if (Math.hypot(dx, dy) > thresholdsRef.current.tapMoveTolerancePx) {
          clearHoldTimer();
          pointerOriginRef.current = null;
        }
      }

      if (!isHoldingPhraseRef.current || !activeHoldContextRef.current) return;
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const tokenEl = hit?.closest<HTMLElement>('[data-word-token]');
      if (!tokenEl) return;

      const hitParagraphId = tokenEl.dataset.paragraphId;
      const hitMode = tokenEl.dataset.tokenMode as 'original' | 'translated' | undefined;
      const hitSegIndex = Number(tokenEl.dataset.segmentIndex);

      if (
        hitParagraphId === activeHoldContextRef.current.paragraphId &&
        hitMode === activeHoldContextRef.current.mode &&
        !Number.isNaN(hitSegIndex)
      ) {
        const rect = tokenEl.getBoundingClientRect();
        if (lastExtendedSegIndexRef.current !== hitSegIndex) {
          lastExtendedSegIndexRef.current = hitSegIndex;
          const now = Date.now();
          if (now - lastHighlightHapticAtRef.current >= 140) {
            lastHighlightHapticAtRef.current = now;
            triggerHapticRef.current('highlight');
          }
        }
        setPhraseHighlightState((prev) => {
          if (!prev) return prev;
          if (prev.selection.endSegmentIndex === hitSegIndex) return prev;
          return {
            ...prev,
            selection: {
              ...prev.selection,
              endSegmentIndex: hitSegIndex,
            },
            anchorRect: {
              top: rect.top,
              left: rect.left,
              bottom: rect.bottom,
              right: rect.right,
            },
          };
        });
      }
    };

    const handlePointerUp = () => {
      clearHoldTimer();
      pointerOriginRef.current = null;
      if (isHoldingPhraseRef.current) {
        isHoldingPhraseRef.current = false;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [clearHoldTimer]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const hasOpenOverlay =
          showReaderSettings ||
          showChapterSidebar ||
          showStylePicker ||
          showGlobalSourcesModal ||
          Boolean(activeCommentParagraphId) ||
          Boolean(activeGlossaryWord) ||
          Boolean(phraseHighlightState) ||
          Boolean(savedBookmarkPrompt);
        setShowReaderSettings(false);
        setShowChapterSidebar(false);
        setShowStylePicker(false);
        setShowGlobalSourcesModal(false);
        setActiveCommentParagraphId(null);
        setActiveGlossaryWord(null);
        setPhraseHighlightState(null);
        setSavedBookmarkPrompt(null);
        if (!hasOpenOverlay && focusMode) {
          setFocusMode(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showReaderSettings,
    showChapterSidebar,
    showStylePicker,
    showGlobalSourcesModal,
    activeCommentParagraphId,
    activeGlossaryWord,
    phraseHighlightState,
    savedBookmarkPrompt,
    focusMode,
  ]);

  useEffect(() => {
    setDisplayMode(settings.defaultDisplayMode);
    setTargetLanguage(settings.preferredTranslationLanguage);
    setStyle(settings.translationStyle);
  }, [
    settings.defaultDisplayMode,
    settings.preferredTranslationLanguage,
    settings.translationStyle,
  ]);

  const loadChapter = useCallback(
    async (bookId: string, chapterId: string) => {
      const data = await api.getChapter(
        bookId,
        chapterId,
        targetLanguage,
        style,
        settings.activeProviderId
      );
      setChapterData(data);
      setTranslations(data.translations);
      setRecrawlQuota(data.recrawlQuota ?? null);
      return data;
    },
    [targetLanguage, style, settings.activeProviderId]
  );

  useEffect(() => {
    if (!activeBookId || !activeChapterId) {
      setChapterData(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setTranslationError(null);
    setActiveGlossaryWord(null);
    setPhraseHighlightState(null);
    setCurrentSpreadPage(0);
    setAppendedChapters([]);
    didAutoScrollRef.current = null;
    didBottomAnchorRef.current = null;

    api
      .getChapter(
        activeBookId,
        activeChapterId,
        targetLanguage,
        style,
        settings.activeProviderId
      )
      .then((data) => {
        if (cancelled) return;
        setChapterData(data);
        setTranslations(data.translations);
        setRecrawlQuota(data.recrawlQuota ?? null);
        setRevealedOriginals({});
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load chapter.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeBookId, activeChapterId, targetLanguage, style, settings.activeProviderId]);

  // Observe reading surface width & viewport height for responsive viewport-aware pagination
  useEffect(() => {
    const updateDims = () => {
      const containerW = readingMainRef.current?.clientWidth || window.innerWidth;
      setViewportBox({
        width: Math.max(280, containerW),
        height: Math.max(420, window.innerHeight),
      });
    };
    updateDims();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && readingMainRef.current) {
      observer = new ResizeObserver(() => updateDims());
      observer.observe(readingMainRef.current);
    }
    let orientationTimer: number | null = null;
    const handleOrientation = () => {
      updateDims();
      if (orientationTimer !== null) window.clearTimeout(orientationTimer);
      orientationTimer = window.setTimeout(updateDims, 140);
    };
    window.addEventListener('resize', updateDims, { passive: true });
    window.addEventListener('orientationchange', handleOrientation, { passive: true });
    return () => {
      observer?.disconnect();
      if (orientationTimer !== null) window.clearTimeout(orientationTimer);
      window.removeEventListener('resize', updateDims);
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, [chapterData?.chapter.id, settings.readingWidth, displayMode]);

  const wideFontFactor =
    a11y.dyslexiaFont === 'opendyslexic-fallback'
      ? 1.12
      : a11y.dyslexiaFont === 'lexend' || a11y.dyslexiaFont === 'atkinson'
        ? 1.07
        : 1;

  const spreadPages = useMemo(() => {
    if (!chapterData || !isPaginatedMode) return [];
    return paginateParagraphsByViewport(chapterData.chapter.paragraphs, {
      viewportWidth: viewportBox.width,
      viewportHeight: viewportBox.height,
      fontSize: settings.fontSize,
      lineHeight: settings.lineHeight,
      paragraphSpacing: settings.paragraphSpacing,
      displayMode,
      letterSpacingEm: a11y.letterSpacingEm,
      wordSpacingEm: a11y.wordSpacingEm,
      wideFontFactor,
    });
  }, [
    chapterData,
    isPaginatedMode,
    viewportBox.width,
    viewportBox.height,
    settings.fontSize,
    settings.lineHeight,
    settings.paragraphSpacing,
    displayMode,
    a11y.letterSpacingEm,
    a11y.wordSpacingEm,
    wideFontFactor,
  ]);

  const triggerHaptic = useCallback(
    (event: HapticPulseEvent) => {
      if (!a11y.hapticsEnabled) return;
      if (event === 'page-turn' && !a11y.hapticTriggers.pageSwipe) return;
      if (event === 'scroll-step' && !a11y.hapticTriggers.scroll) return;
      if (event === 'highlight' && !a11y.hapticTriggers.highlight) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(
          buildHapticPulsePattern(a11y.hapticPatternMode, event, a11y.hapticSpeed)
        );
      }
    },
    [
      a11y.hapticsEnabled,
      a11y.hapticPatternMode,
      a11y.hapticSpeed,
      a11y.hapticTriggers.scroll,
      a11y.hapticTriggers.pageSwipe,
      a11y.hapticTriggers.highlight,
    ]
  );

  const triggerHapticRef = useRef(triggerHaptic);
  triggerHapticRef.current = triggerHaptic;
  const flushProgressRef = useRef<((paragraphIndex: number) => void) | null>(null);
  const lastScrollHapticYRef = useRef(0);
  const lastScrollHapticAtRef = useRef(0);
  const lastHighlightHapticAtRef = useRef(0);

  const turnSpreadPage = useCallback(
    (action: 'next-page' | 'prev-page') => {
      if (!isPaginatedMode || spreadPages.length === 0) return;
      setCurrentSpreadPage((prev) => {
        const next =
          action === 'next-page'
            ? Math.min(spreadPages.length - 1, prev + 1)
            : Math.max(0, prev - 1);
        if (next !== prev) {
          const anim =
            readerConfig.pageTurnDirection === 'bottom-to-top'
              ? action === 'next-page'
                ? 'page-turn-enter-up'
                : 'page-turn-enter-down'
              : readerConfig.pageTurnDirection === 'rtl'
                ? action === 'next-page'
                  ? 'page-turn-enter-prev'
                  : 'page-turn-enter-next'
                : action === 'next-page'
                  ? 'page-turn-enter-next'
                  : 'page-turn-enter-prev';
          setPageTurnAnimClass(anim);
          if (pageTurnTimerRef.current !== null) window.clearTimeout(pageTurnTimerRef.current);
          pageTurnTimerRef.current = window.setTimeout(() => setPageTurnAnimClass(''), 250);
          triggerHaptic('page-turn');
          if (typeof window !== 'undefined' && window.scrollY > 48) {
            window.scrollTo({ top: 0, behavior: 'auto' });
          }
          const firstPara = spreadPages[next]?.[0];
          if (firstPara) {
            currentActiveParagraphRef.current = firstPara.index;
            setFocusedParagraphIndex(firstPara.index);
            if (saveProgressTimerRef.current !== null) {
              window.clearTimeout(saveProgressTimerRef.current);
            }
            saveProgressTimerRef.current = window.setTimeout(() => {
              flushProgressRef.current?.(firstPara.index);
            }, 380);
          }
        }
        return next;
      });
    },
    [isPaginatedMode, spreadPages, readerConfig.pageTurnDirection, triggerHaptic]
  );

  // Preserve reading anchor on initial resume AND across repagination/resize/rotation without losing place
  useEffect(() => {
    if (!isPaginatedMode || spreadPages.length === 0) {
      setCurrentSpreadPage(0);
      return;
    }
    if (chapterData) {
      const resumeKey = `${chapterData.book.id}:${chapterData.chapter.id}`;
      if (didPaginatedResumeKeyRef.current !== resumeKey) {
        didPaginatedResumeKeyRef.current = resumeKey;
        const initialTarget =
          bookmarkJumpTarget &&
          bookmarkJumpTarget.bookId === chapterData.book.id &&
          bookmarkJumpTarget.chapterId === chapterData.chapter.id
            ? bookmarkJumpTarget.paragraphIndex
            : resumeParagraphIndex > 0
              ? resumeParagraphIndex
              : chapterData.book.progress.chapterId === chapterData.chapter.id
                ? chapterData.book.progress.paragraphIndex
                : 0;
        if (initialTarget > 0) {
          currentActiveParagraphRef.current = initialTarget;
          setFocusedParagraphIndex(initialTarget);
        }
      }
    }
    const anchored = findPageIndexForParagraph(spreadPages, currentActiveParagraphRef.current);
    setCurrentSpreadPage((prev) =>
      Math.min(spreadPages.length - 1, Math.max(0, anchored >= 0 ? anchored : prev))
    );
  }, [isPaginatedMode, spreadPages, chapterData, resumeParagraphIndex, bookmarkJumpTarget]);

  // Keep bookmarkJumpTarget aligned with paginated spreads
  useEffect(() => {
    if (!chapterData || !bookmarkJumpTarget || !isPaginatedMode) return;
    if (
      bookmarkJumpTarget.bookId !== chapterData.book.id ||
      bookmarkJumpTarget.chapterId !== chapterData.chapter.id
    ) {
      return;
    }
    currentActiveParagraphRef.current = bookmarkJumpTarget.paragraphIndex;
    const targetPage = findPageIndexForParagraph(spreadPages, bookmarkJumpTarget.paragraphIndex);
    setCurrentSpreadPage(targetPage);
  }, [chapterData, bookmarkJumpTarget, isPaginatedMode, spreadPages]);

  // Screen-reader aria-live announcement on chapter / spread page transition
  useEffect(() => {
    if (!a11y.ariaLiveReading || !chapterData) return;
    const pageSegment =
      isPaginatedMode && spreadPages.length > 0
        ? `, Page ${currentSpreadPage + 1} of ${spreadPages.length}`
        : '';
    setLiveAnnouncement(
      `${chapterData.book.title}, ${chapterData.chapter.title}${pageSegment}`
    );
  }, [a11y.ariaLiveReading, chapterData, isPaginatedMode, currentSpreadPage, spreadPages.length]);

  // Anchor to bottom cleanly only in non-paginated bottom-to-top scroll mode
  useEffect(() => {
    if (
      readerConfig.layoutMode === 'paginated' ||
      readerConfig.pageTurnDirection !== 'bottom-to-top' ||
      !chapterData ||
      loading ||
      bookmarkJumpTarget
    ) {
      return;
    }
    const key = `${chapterData.book.id}:${chapterData.chapter.id}:btt`;
    if (didBottomAnchorRef.current === key) return;
    didBottomAnchorRef.current = key;
    window.requestAnimationFrame(() => {
      window.scrollTo({
        top: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
        behavior: 'auto',
      });
    });
  }, [readerConfig.layoutMode, readerConfig.pageTurnDirection, chapterData, loading, bookmarkJumpTarget]);

  // Exact reading-position bookmark jump restoration (accurate across font size, reading width, and theme changes)
  useEffect(() => {
    if (!chapterData || loading || !bookmarkJumpTarget) return;
    if (
      bookmarkJumpTarget.bookId !== chapterData.book.id ||
      bookmarkJumpTarget.chapterId !== chapterData.chapter.id
    ) {
      return;
    }

    const chapterKey = `${chapterData.book.id}:${chapterData.chapter.id}`;
    didAutoScrollRef.current = chapterKey;
    suppressProgressSaveUntilRef.current = Date.now() + 1000;

    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(
          `[data-paragraph-index="${bookmarkJumpTarget.paragraphIndex}"]`
        );
        let targetY = bookmarkJumpTarget.scrollY ?? 0;
        if (el) {
          const rect = el.getBoundingClientRect();
          targetY = computeTargetScrollYForAnchor({
            elementTopInDocument: rect.top + window.scrollY,
            elementHeight: rect.height,
            paragraphOffsetRatio: bookmarkJumpTarget.paragraphOffsetRatio ?? 0,
            viewportHeight: window.innerHeight,
            fallbackScrollY: bookmarkJumpTarget.scrollY ?? 0,
          });
        } else if (typeof bookmarkJumpTarget.scrollRatio === 'number') {
          const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          targetY = Math.round(bookmarkJumpTarget.scrollRatio * maxScroll);
        }

        window.scrollTo({
          top: targetY,
          behavior: settings.scrollBehavior === 'instant' ? 'auto' : 'smooth',
        });

        const label =
          bookmarkJumpTarget.title && bookmarkJumpTarget.title.trim().length > 0
            ? bookmarkJumpTarget.title
            : `§ ${String(bookmarkJumpTarget.paragraphIndex + 1).padStart(2, '0')}`;
        setStatusToast(`Jumped to bookmark: ${label}`);
        window.setTimeout(() => setStatusToast(null), 2800);
        onClearBookmarkJumpTarget?.();
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [
    chapterData,
    loading,
    bookmarkJumpTarget,
    settings.scrollBehavior,
    onClearBookmarkJumpTarget,
  ]);

  // Auto-resume scroll to saved paragraph when returning to a book/chapter (kept separate from bookmarks)
  useEffect(() => {
    if (!chapterData || loading) return;
    if (
      bookmarkJumpTarget &&
      bookmarkJumpTarget.bookId === chapterData.book.id &&
      bookmarkJumpTarget.chapterId === chapterData.chapter.id
    ) {
      return;
    }

    const chapterKey = `${chapterData.book.id}:${chapterData.chapter.id}`;
    if (didAutoScrollRef.current === chapterKey) return;
    didAutoScrollRef.current = chapterKey;

    const targetIndex =
      resumeParagraphIndex > 0
        ? resumeParagraphIndex
        : chapterData.book.progress.chapterId === chapterData.chapter.id
          ? chapterData.book.progress.paragraphIndex
          : 0;

    if (targetIndex > 0 && settings.autoResumeScroll) {
      lastSavedParagraphRef.current = targetIndex;
      currentActiveParagraphRef.current = targetIndex;
      window.requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(
          `[data-paragraph-index="${targetIndex}"]`
        );
        if (el) {
          el.scrollIntoView({
            behavior: settings.scrollBehavior === 'instant' ? 'auto' : 'smooth',
            block: 'center',
          });
          setStatusToast(`Auto-resumed at § ${String(targetIndex + 1).padStart(2, '0')}`);
          window.setTimeout(() => setStatusToast(null), 2600);
        }
      });
    } else {
      lastSavedParagraphRef.current = targetIndex;
      currentActiveParagraphRef.current = targetIndex;
    }
  }, [
    chapterData,
    loading,
    resumeParagraphIndex,
    bookmarkJumpTarget,
    settings.autoResumeScroll,
    settings.scrollBehavior,
  ]);

  const loadPageComments = useCallback(async () => {
    if (!activeBookId || !activeChapterId) {
      setPageComments([]);
      return;
    }
    setPageCommentsLoading(true);
    try {
      const res = await api.getPageComments(activeBookId, { chapterId: activeChapterId });
      setPageComments(res.comments);
    } catch {
      setPageComments([]);
    } finally {
      setPageCommentsLoading(false);
    }
  }, [activeBookId, activeChapterId]);

  useEffect(() => {
    setActiveCommentParagraphId(null);
    void loadPageComments();
  }, [loadPageComments]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = () => {
      void loadPageComments();
    };
    window.addEventListener('glitr:page-comments-updated', handler);
    window.addEventListener('glitr:identity-updated', handler);
    return () => {
      window.removeEventListener('glitr:page-comments-updated', handler);
      window.removeEventListener('glitr:identity-updated', handler);
    };
  }, [loadPageComments]);

  // Track manual wheel / touch interaction so auto-scroll yields smoothly to user scrolling
  useEffect(() => {
    if (settings.autoScrollSpeed === 'off') {
      setAutoScrollPaused(false);
      return;
    }
    lastActiveAutoSpeedRef.current = settings.autoScrollSpeed;
    const pauseBriefly = () => {
      manualPauseUntilRef.current = Date.now() + 1400;
    };
    window.addEventListener('wheel', pauseBriefly, { passive: true });
    window.addEventListener('touchstart', pauseBriefly, { passive: true });
    return () => {
      window.removeEventListener('wheel', pauseBriefly);
      window.removeEventListener('touchstart', pauseBriefly);
    };
  }, [settings.autoScrollSpeed]);

  // Interactive Auto-Scroll reader loop (supports bottom-to-top reversal & pause tolerance)
  useEffect(() => {
    if (
      settings.autoScrollSpeed === 'off' ||
      autoScrollPaused ||
      !chapterData ||
      loading ||
      showReaderSettings ||
      showChapterSidebar ||
      Boolean(activeGlossaryWord) ||
      Boolean(phraseHighlightState) ||
      isPaginatedMode
    ) {
      return;
    }

    const pxPerSecond =
      settings.autoScrollSpeed === 'slow'
        ? 22
        : settings.autoScrollSpeed === 'medium'
          ? 46
          : 80;
    const direction = getAutoScrollDirectionMultiplier(
      readerConfig.pageTurnDirection === 'bottom-to-top' ? 'bottom-to-top' : readingStyle
    );
    let rafId = 0;
    let lastTime = performance.now();
    let carry = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      if (Date.now() >= manualPauseUntilRef.current) {
        carry += pxPerSecond * dt;
        const step = Math.floor(carry);
        if (step >= 1) {
          carry -= step;
          window.scrollBy(0, step * direction);
        }
      }

      const atLimit =
        direction < 0
          ? window.scrollY <= 1
          : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

      if (!atLimit) {
        rafId = window.requestAnimationFrame(tick);
      } else if (direction > 0 && autoAdvanceOnScrollEnd && readerConfig.layoutMode === 'vertical') {
        const meta = chapterData.book.chaptersMeta;
        const curIdx = meta.findIndex((c) => c.id === chapterData.chapter.id);
        const upcoming = curIdx >= 0 && curIdx < meta.length - 1 ? meta[curIdx + 1] : null;
        if (upcoming) {
          onSelectChapter(chapterData.book.id, upcoming.id);
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    settings.autoScrollSpeed,
    autoScrollPaused,
    autoAdvanceOnScrollEnd,
    readingStyle,
    readerConfig.layoutMode,
    readerConfig.pageTurnDirection,
    isPaginatedMode,
    chapterData,
    loading,
    showReaderSettings,
    showChapterSidebar,
    activeGlossaryWord,
    phraseHighlightState,
    onSelectChapter,
  ]);

  // Eye-Tracked Bi-Directional Auto-Scroll (iOS 18+ Accessibility Eye Tracking Cursor / Dwell + Optional Camera Assist)
  useEffect(() => {
    const eyeCfg = a11y.eyeTrackingScroll;
    if (!eyeCfg.enabled) {
      setEyeScrollPaused(false);
      setEyeLiveZone('neutral');
      setEyeCameraError(null);
      eyePointerYRatioRef.current = 0.5;
      eyeHasPostResumeSampleRef.current = false;
      eyeLastZoneRef.current = 'neutral';
      return;
    }

    const isIgnoredEyeTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el?.closest?.(
          'button, a, select, input, textarea, label, [role="dialog"], [data-testid="eye-scroll-fab"], [data-testid="reader-top-banner"], [data-testid="reader-tts-bar"], [data-testid="reader-voice-command-bar"], [data-testid="autoscroll-control-bar"], [data-testid="reader-magnifier-lens"], [data-testid="reader-sr-step-bar"]'
        )
      );
    };

    const onPointerSample = (clientY: number, target: EventTarget | null) => {
      if (effectiveEyeInputMode !== 'pointer-dwell') return;
      if (eyeScrollPaused || showReaderSettings) return;
      if (isIgnoredEyeTarget(target)) return;
      const vh = Math.max(1, window.innerHeight);
      eyePointerYRatioRef.current = Math.min(1, Math.max(0, clientY / vh));
      eyeHasPostResumeSampleRef.current = true;
    };

    const handlePointerMove = (e: PointerEvent) => onPointerSample(e.clientY, e.target);
    const handlePointerDown = (e: PointerEvent) => onPointerSample(e.clientY, e.target);
    const handleManualInteract = () => {
      if (eyeCfg.pauseOnManualScroll) {
        eyeManualPauseUntilRef.current = Date.now() + 1400;
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('wheel', handleManualInteract, { passive: true });
    window.addEventListener('touchmove', handleManualInteract, { passive: true });

    let stream: MediaStream | null = null;
    let camTimer: number | null = null;
    let cancelled = false;

    if (effectiveEyeInputMode === 'camera-gaze' && !eyeScrollPaused && !showReaderSettings) {
      eyeCameraBaselineYRef.current = null;
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const requestWebcam = async () => {
          try {
            return await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: 'user' }, width: { ideal: 160 }, height: { ideal: 120 } },
              audio: false,
            });
          } catch (err) {
            const errName = err instanceof DOMException ? err.name : '';
            if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
              throw err;
            }
            return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          }
        };

        void requestWebcam()
          .then((media) => {
            if (cancelled) {
              media.getTracks().forEach((t) => t.stop());
              return;
            }
            stream = media;
            setEyeCameraError(null);
            const video = document.createElement('video');
            video.playsInline = true;
            video.muted = true;
            video.srcObject = media;
            void video.play().catch(() => {});

            const canvas = document.createElement('canvas');
            canvas.width = 64;
            canvas.height = 48;
            const ctx2d = canvas.getContext('2d', { willReadFrequently: true });
            const samples: number[] = [];

            camTimer = window.setInterval(() => {
              if (!ctx2d || video.readyState < 2) return;
              ctx2d.drawImage(video, 0, 0, 64, 48);
              const img = ctx2d.getImageData(12, 8, 40, 32);
              const data = img.data;
              let weightedY = 0;
              let weightSum = 0;
              for (let y = 0; y < 32; y += 2) {
                for (let x = 0; x < 40; x += 2) {
                  const idx = (y * 40 + x) * 4;
                  const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
                  if (lum > 45) {
                    const weight = lum / 255;
                    weightedY += (y / 32) * weight;
                    weightSum += weight;
                  }
                }
              }
              if (weightSum > 0) {
                const centroidY = weightedY / weightSum;
                if (eyeCameraBaselineYRef.current === null) {
                  samples.push(centroidY);
                  if (samples.length >= 4) {
                    eyeCameraBaselineYRef.current =
                      samples.reduce((sum, v) => sum + v, 0) / samples.length;
                  }
                } else {
                  const delta = centroidY - eyeCameraBaselineYRef.current;
                  eyePointerYRatioRef.current = Math.min(1, Math.max(0, 0.5 + delta * 3.6));
                  eyeHasPostResumeSampleRef.current = true;
                }
              }
            }, 120);
          })
          .catch(() => {
            if (!cancelled) {
              setEyeCameraError(
                'PC / front camera unavailable — allow permission or switch to Pointer Dwell.'
              );
            }
          });
      } else {
        setEyeCameraError('Camera API unavailable in this browser.');
      }
    }

    return () => {
      cancelled = true;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('wheel', handleManualInteract);
      window.removeEventListener('touchmove', handleManualInteract);
      if (camTimer !== null) window.clearInterval(camTimer);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [
    a11y.eyeTrackingScroll.enabled,
    effectiveEyeInputMode,
    a11y.eyeTrackingScroll.pauseOnManualScroll,
    eyeScrollPaused,
    showReaderSettings,
  ]);

  useEffect(() => {
    const eyeCfg = a11y.eyeTrackingScroll;
    if (
      !eyeCfg.enabled ||
      eyeScrollPaused ||
      !chapterData ||
      loading ||
      showReaderSettings ||
      showChapterSidebar ||
      Boolean(activeGlossaryWord) ||
      Boolean(phraseHighlightState) ||
      isPaginatedMode
    ) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let carry = 0;

    const stepLoop = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      const nowMs = Date.now();

      if (!eyeHasPostResumeSampleRef.current) {
        if (eyeLastZoneRef.current !== 'neutral') {
          eyeLastZoneRef.current = 'neutral';
          setEyeLiveZone('neutral');
        }
        carry = 0;
        rafId = window.requestAnimationFrame(stepLoop);
        return;
      }

      const cmd = resolveEyeTrackingScrollCommand({
        yRatio: eyePointerYRatioRef.current,
        config: { ...eyeCfg, inputMode: effectiveEyeInputMode },
      });

      if (cmd.zoneLabel !== eyeLastZoneRef.current) {
        eyeLastZoneRef.current = cmd.zoneLabel;
        eyeZoneEnteredAtRef.current = nowMs;
        setEyeLiveZone(cmd.zoneLabel);
      }

      const dwellElapsed = nowMs - eyeZoneEnteredAtRef.current >= eyeCfg.dwellMs;
      if (
        cmd.direction !== 0 &&
        dwellElapsed &&
        nowMs >= eyeManualPauseUntilRef.current
      ) {
        carry += cmd.speedPxPerSec * dt;
        const step = Math.floor(carry);
        if (step >= 1) {
          carry -= step;
          window.scrollBy(0, step * cmd.direction);
        }
      } else {
        carry = 0;
      }

      rafId = window.requestAnimationFrame(stepLoop);
    };

    rafId = window.requestAnimationFrame(stepLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    a11y.eyeTrackingScroll,
    effectiveEyeInputMode,
    eyeScrollPaused,
    chapterData,
    loading,
    showReaderSettings,
    showChapterSidebar,
    activeGlossaryWord,
    phraseHighlightState,
    isPaginatedMode,
  ]);

  const flushProgress = useCallback(
    (paragraphIndex: number) => {
      if (!chapterData) return;
      lastSavedParagraphRef.current = paragraphIndex;
      currentActiveParagraphRef.current = paragraphIndex;
      try {
        window.localStorage.setItem(
          'glitr_last_reading_position',
          JSON.stringify({
            bookId: chapterData.book.id,
            chapterId: chapterData.chapter.id,
            paragraphIndex,
            lastReadAt: new Date().toISOString(),
          })
        );
      } catch {
        // Ignore storage errors
      }
      void api
        .updateProgress(chapterData.book.id, chapterData.chapter.id, paragraphIndex)
        .then(({ book }) => onProgressUpdatedRef.current(book))
        .catch(() => {});
    },
    [chapterData]
  );
  flushProgressRef.current = flushProgress;

  // Automatic Scroll + Unmount Progress Tracking (saves position as user reads)
  useEffect(() => {
    if (!chapterData || loading) return;

    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-paragraph-index]'));
    if (nodes.length === 0) return;

    const scheduleSave = (idx: number) => {
      currentActiveParagraphRef.current = idx;
      if (idx === lastSavedParagraphRef.current) return;
      if (saveProgressTimerRef.current !== null) {
        window.clearTimeout(saveProgressTimerRef.current);
      }
      saveProgressTimerRef.current = window.setTimeout(() => {
        flushProgress(idx);
      }, 450);
    };

    const handleScroll = () => {
      if (Date.now() < suppressProgressSaveUntilRef.current) return;
      if (window.scrollY <= 8) return;
      const nowMs = Date.now();
      if (
        shouldTriggerScrollHaptic({
          scrollY: window.scrollY,
          lastPulseScrollY: lastScrollHapticYRef.current,
          nowMs,
          lastPulseAtMs: lastScrollHapticAtRef.current,
        })
      ) {
        lastScrollHapticYRef.current = window.scrollY;
        lastScrollHapticAtRef.current = nowMs;
        triggerHapticRef.current('scroll-step');
      }
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (atBottom) {
        const lastNode = nodes[nodes.length - 1];
        const idx = Number(lastNode.dataset.paragraphIndex);
        if (!Number.isNaN(idx)) scheduleSave(idx);
        return;
      }

      const anchorY = window.innerHeight * 0.35;
      let closestIdx: number | null = null;
      let closestDist = Infinity;
      for (const node of nodes) {
        const rect = node.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
        const center = rect.top + rect.height / 2;
        const dist = Math.abs(center - anchorY);
        if (dist < closestDist) {
          closestDist = dist;
          const idx = Number(node.dataset.paragraphIndex);
          if (!Number.isNaN(idx)) closestIdx = idx;
        }
      }
      if (closestIdx !== null) {
        scheduleSave(closestIdx);
        const currentA11y = a11yRef.current;
        if (
          (currentA11y.dimSurroundingParagraphs ||
            currentA11y.readingRulerEnabled ||
            currentA11y.magnifierEnabled) &&
          Date.now() - lastManualParagraphFocusAtRef.current > 1200
        ) {
          setFocusedParagraphIndex(closestIdx);
          if (currentA11y.readingRulerEnabled) {
            const matchedNode = nodes.find(
              (n) => Number(n.dataset.paragraphIndex) === closestIdx
            );
            if (matchedNode) {
              const rect = matchedNode.getBoundingClientRect();
              setRulerTopPx(
                computeReadingRulerTopPx({
                  elementTop: rect.top,
                  elementHeight: rect.height,
                  rulerHeightPx: currentA11y.readingRulerHeightPx,
                  viewportHeight: window.innerHeight,
                })
              );
            }
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (saveProgressTimerRef.current !== null) {
        window.clearTimeout(saveProgressTimerRef.current);
        saveProgressTimerRef.current = null;
      }
      if (currentActiveParagraphRef.current !== lastSavedParagraphRef.current) {
        flushProgress(currentActiveParagraphRef.current);
      }
    };
  }, [chapterData, loading, flushProgress]);

  const chaptersMeta = chapterData?.book.chaptersMeta ?? [];
  const currentChapterIndex = useMemo(
    () => chaptersMeta.findIndex((c) => c.id === chapterData?.chapter.id),
    [chaptersMeta, chapterData?.chapter.id]
  );

  const prevChapter = currentChapterIndex > 0 ? chaptersMeta[currentChapterIndex - 1] : null;
  const nextChapter =
    currentChapterIndex >= 0 && currentChapterIndex < chaptersMeta.length - 1
      ? chaptersMeta[currentChapterIndex + 1]
      : null;

  const nextInfiniteChapterMeta = useMemo(() => {
    if (!chapterData) return null;
    const loadedIds = new Set([
      chapterData.chapter.id,
      ...appendedChapters.map((c) => c.chapter.id),
    ]);
    const lastId =
      appendedChapters.length > 0
        ? appendedChapters[appendedChapters.length - 1].chapter.id
        : chapterData.chapter.id;
    const lastIdx = chaptersMeta.findIndex((c) => c.id === lastId);
    if (lastIdx < 0 || lastIdx >= chaptersMeta.length - 1) return null;
    const candidate = chaptersMeta[lastIdx + 1];
    return loadedIds.has(candidate.id) ? null : candidate;
  }, [chapterData, appendedChapters, chaptersMeta]);

  const loadNextInfiniteChapter = useCallback(async () => {
    if (!chapterData || !nextInfiniteChapterMeta || loadingMoreInfinite) return;
    setLoadingMoreInfinite(true);
    try {
      const nextData = await api.getChapter(
        chapterData.book.id,
        nextInfiniteChapterMeta.id,
        targetLanguage,
        style,
        settings.activeProviderId
      );
      setAppendedChapters((prev) =>
        prev.some((c) => c.chapter.id === nextData.chapter.id) ? prev : [...prev, nextData]
      );
      setTranslations((prev) => ({ ...prev, ...nextData.translations }));
    } catch {
      // Keep UI interactive if next chapter load fails temporarily
    } finally {
      setLoadingMoreInfinite(false);
    }
  }, [
    chapterData,
    nextInfiniteChapterMeta,
    loadingMoreInfinite,
    targetLanguage,
    style,
    settings.activeProviderId,
  ]);

  useEffect(() => {
    if (readerConfig.layoutMode !== 'infinite-scroll' || !infiniteSentinelRef.current || !nextInfiniteChapterMeta) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadNextInfiniteChapter();
        }
      },
      { rootMargin: '320px 0px' }
    );
    observer.observe(infiniteSentinelRef.current);
    return () => observer.disconnect();
  }, [readerConfig.layoutMode, nextInfiniteChapterMeta, loadNextInfiniteChapter]);

  // Keyboard arrow navigation for LTR, RTL & Bottom-to-Top paginated modes
  useEffect(() => {
    if (!isPaginatedMode || spreadPages.length <= 1) return;
    const handleSpreadKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const action = resolveSpreadNavigationAction({
          style: readerConfig.pageTurnDirection,
          visualSide: e.key === 'ArrowLeft' ? 'left' : 'right',
        });
        turnSpreadPage(action);
      } else if (
        readerConfig.pageTurnDirection === 'bottom-to-top' &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        turnSpreadPage(e.key === 'ArrowUp' ? 'next-page' : 'prev-page');
      }
    };
    window.addEventListener('keydown', handleSpreadKey);
    return () => window.removeEventListener('keydown', handleSpreadKey);
  }, [isPaginatedMode, spreadPages.length, readerConfig.pageTurnDirection, turnSpreadPage]);

  // Web Speech API TTS Narration Controller (chunked, race-safe, with voice & caption fallback)
  const clearTtsTimers = useCallback(() => {
    if (ttsFallbackTimerRef.current !== null) {
      window.clearTimeout(ttsFallbackTimerRef.current);
      ttsFallbackTimerRef.current = null;
    }
    if (ttsKeepAliveTimerRef.current !== null) {
      window.clearInterval(ttsKeepAliveTimerRef.current);
      ttsKeepAliveTimerRef.current = null;
    }
  }, []);

  const stopTts = useCallback(() => {
    ttsSessionTokenRef.current += 1;
    ttsActiveRef.current = false;
    ttsUtteranceRef.current = null;
    clearTtsTimers();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsState('idle');
    setActiveTtsCaption('');
  }, [clearTtsTimers]);

  const speakParagraphAt = useCallback(
    (index: number) => {
      if (!chapterData) return;
      const paras = chapterData.chapter.paragraphs;
      if (index < 0 || index >= paras.length) {
        stopTts();
        return;
      }

      const para = paras[index];
      const tr = translations[para.id];
      const textToSpeak =
        displayMode === 'original' ? para.text : tr?.translatedText || para.text;

      ttsSessionTokenRef.current += 1;
      const sessionToken = ttsSessionTokenRef.current;
      clearTtsTimers();

      const synth =
        typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis
          : null;
      if (synth) {
        synth.cancel();
      }

      ttsActiveRef.current = true;
      setTtsParagraphIndex(index);
      setFocusedParagraphIndex(index);
      setActiveTtsCaption(textToSpeak);
      setTtsState('playing');

      const startCaptionFallback = (reasonToast?: string) => {
        if (ttsSessionTokenRef.current !== sessionToken || !ttsActiveRef.current) return;
        clearTtsTimers();
        if (reasonToast) {
          setStatusToast(reasonToast);
          window.setTimeout(() => setStatusToast(null), 2600);
        }
        const approxMs = Math.max(
          1600,
          Math.min(12000, Math.round((textToSpeak.length / Math.max(0.5, a11y.ttsRate)) * 48))
        );
        ttsFallbackTimerRef.current = window.setTimeout(() => {
          if (ttsSessionTokenRef.current !== sessionToken || !ttsActiveRef.current) return;
          if (index + 1 < paras.length) {
            speakParagraphAt(index + 1);
          } else {
            stopTts();
          }
        }, approxMs);
      };

      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
        startCaptionFallback('Audio synthesizer unavailable; advancing narrator captions.');
        return;
      }

      const chunks = splitSpeechChunks(textToSpeak);
      const speechLang = resolveSpeechBcp47Lang(
        displayMode === 'original' ? chapterData.book.sourceLanguage : targetLanguage
      );
      const voices = synth.getVoices();
      const chosenVoice = selectBestSpeechVoice(voices, a11y.ttsVoiceName, speechLang);

      let chunkIdx = 0;
      let retriedWithoutVoice = false;

      const speakNextChunk = () => {
        if (ttsSessionTokenRef.current !== sessionToken || !ttsActiveRef.current) return;
        if (chunkIdx >= chunks.length) {
          if (index + 1 < paras.length) {
            speakParagraphAt(index + 1);
          } else {
            stopTts();
          }
          return;
        }

        const chunkText = chunks[chunkIdx];
        const utter = new SpeechSynthesisUtterance(chunkText);
        ttsUtteranceRef.current = utter;
        utter.lang = speechLang;
        utter.rate = a11y.ttsRate;
        utter.pitch = a11y.ttsPitch;
        utter.volume = Math.min(1, Math.max(0, a11y.ttsVolume ?? 1));
        if (chosenVoice && !retriedWithoutVoice) {
          utter.voice = chosenVoice;
        }

        let settled = false;
        const startGuardTimer = window.setTimeout(() => {
          if (
            !settled &&
            ttsSessionTokenRef.current === sessionToken &&
            ttsActiveRef.current &&
            !synth.speaking &&
            !synth.pending
          ) {
            settled = true;
            startCaptionFallback();
          }
        }, 1200);

        utter.onstart = () => {
          window.clearTimeout(startGuardTimer);
        };
        utter.onend = () => {
          window.clearTimeout(startGuardTimer);
          settled = true;
          if (ttsSessionTokenRef.current !== sessionToken || !ttsActiveRef.current) return;
          chunkIdx += 1;
          speakNextChunk();
        };
        utter.onerror = (ev) => {
          window.clearTimeout(startGuardTimer);
          settled = true;
          if (ttsSessionTokenRef.current !== sessionToken || !ttsActiveRef.current) return;
          if (ev.error === 'interrupted' || ev.error === 'canceled') return;
          if (chosenVoice && !retriedWithoutVoice) {
            retriedWithoutVoice = true;
            speakNextChunk();
            return;
          }
          startCaptionFallback('Audio playback unavailable in browser; advancing narrator captions.');
        };

        synth.speak(utter);
      };

      ttsKeepAliveTimerRef.current = window.setInterval(() => {
        if (ttsSessionTokenRef.current !== sessionToken || !ttsActiveRef.current) return;
        if (synth.paused) synth.resume();
      }, 9000);

      ttsFallbackTimerRef.current = window.setTimeout(() => {
        if (ttsSessionTokenRef.current === sessionToken && ttsActiveRef.current) {
          speakNextChunk();
        }
      }, 45);
    },
    [
      chapterData,
      translations,
      displayMode,
      targetLanguage,
      a11y.ttsRate,
      a11y.ttsPitch,
      a11y.ttsVolume,
      a11y.ttsVoiceName,
      clearTtsTimers,
      stopTts,
    ]
  );

  const handleToggleTtsPlayPause = useCallback(() => {
    if (ttsState === 'playing') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.pause();
      }
      clearTtsTimers();
      setTtsState('paused');
    } else if (ttsState === 'paused') {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setTtsState('playing');
      } else {
        speakParagraphAt(ttsParagraphIndex);
      }
    } else {
      speakParagraphAt(ttsParagraphIndex);
    }
  }, [ttsState, ttsParagraphIndex, speakParagraphAt, clearTtsTimers]);

  useEffect(() => {
    return () => {
      ttsSessionTokenRef.current += 1;
      ttsActiveRef.current = false;
      clearTtsTimers();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [activeChapterId, clearTtsTimers]);

  const isCurrentChapterCompleted = Boolean(
    chapterData &&
      completedChapterKeys.includes(`${chapterData.book.id}:${chapterData.chapter.id}`)
  );

  const handleCompleteCurrentChapter = async (silentIfNoUnlock = false) => {
    if (!chapterData || !onCompleteChapter || completingChapter) return;
    setCompletingChapter(true);
    try {
      const res = await onCompleteChapter(chapterData.book.id, chapterData.chapter.id);
      if (res && res.newlyUnlockedBadges.length > 0) {
        const badgeNames = res.newlyUnlockedBadges.map((b) => b.title).join(', ');
        setStatusToast(
          `Badge unlocked: ${badgeNames} · Status: ${res.milestones.profileStatus.title}`
        );
        window.setTimeout(() => setStatusToast(null), 4000);
      } else if (!silentIfNoUnlock) {
        setStatusToast('Chapter marked complete and reading streak updated.');
        window.setTimeout(() => setStatusToast(null), 3000);
      }
    } finally {
      setCompletingChapter(false);
    }
  };

  const handleSaveToolbarBookmark = async () => {
    if (!chapterData || !onCreateBookmark || savingBookmark) return;
    setSavingBookmark(true);
    try {
      const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-paragraph-index]'));
      const boxes = nodes
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const idx = Number(el.dataset.paragraphIndex);
          return {
            paragraphIndex: Number.isNaN(idx) ? 0 : idx,
            topInViewport: rect.top,
            height: rect.height,
          };
        })
        .filter((b) => b.height > 0);

      const anchor = captureReadingAnchor({
        boxes,
        viewportHeight: window.innerHeight,
        scrollY: window.scrollY,
        scrollHeight: document.documentElement.scrollHeight,
      });

      const created = await onCreateBookmark({
        bookId: chapterData.book.id,
        chapterId: chapterData.chapter.id,
        paragraphIndex: anchor.paragraphIndex,
        paragraphOffsetRatio: anchor.paragraphOffsetRatio,
        scrollY: anchor.scrollY,
        scrollRatio: anchor.scrollRatio,
      });

      setSavedBookmarkPrompt({
        bookmark: created,
        titleInput: created.title || '',
      });
    } catch {
      setStatusToast('Could not save bookmark. Please try again.');
      window.setTimeout(() => setStatusToast(null), 2600);
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleSaveBookmarkTitle = async () => {
    if (!savedBookmarkPrompt || !onRenameBookmark || bookmarkTitleSaving) return;
    setBookmarkTitleSaving(true);
    try {
      const trimmed = savedBookmarkPrompt.titleInput.trim();
      if (trimmed.length > 0) {
        await onRenameBookmark(savedBookmarkPrompt.bookmark.id, trimmed);
        setStatusToast(`Saved bookmark "${trimmed}"`);
      } else {
        setStatusToast(
          `Bookmarked ${chapterData?.chapter.title ?? 'chapter'} · § ${savedBookmarkPrompt.bookmark.paragraphIndex + 1}`
        );
      }
      setSavedBookmarkPrompt(null);
      window.setTimeout(() => setStatusToast(null), 2600);
    } finally {
      setBookmarkTitleSaving(false);
    }
  };

  const handleQuickDisplaySwitch = (mode: TranslationDisplayMode) => {
    setDisplayMode(mode);
    void onUpdateSettings({ defaultDisplayMode: mode });
  };

  const handleRecrawlPage = useCallback(
    async (sourceUrl?: string) => {
      if (!chapterData) return;
      try {
        const res = await api.recrawlChapterPage(chapterData.book.id, chapterData.chapter.id, {
          sourceUrl,
          targetLanguage,
          style,
          providerId: settings.activeProviderId,
        });
        setRecrawlQuota(res.quota);
        setTranslations(res.translations);
        setChapterData((prev) =>
          prev
            ? {
                ...prev,
                book: {
                  ...prev.book,
                  sourceUrl: res.book.sourceUrl ?? prev.book.sourceUrl,
                  progress: res.book.progress,
                  chaptersMeta: res.book.chaptersMeta,
                },
                chapter: res.chapter,
                translations: res.translations,
                recrawlQuota: res.quota,
              }
            : prev
        );
        onProgressUpdatedRef.current(res.book);
        setStatusToast(res.message);
        window.setTimeout(() => setStatusToast(null), 3200);
      } catch (err) {
        try {
          const latest = await api.getRecrawlStatus(chapterData.book.id, chapterData.chapter.id);
          setRecrawlQuota(latest.quota);
        } catch {
          // Ignore status refresh failure
        }
        throw err;
      }
    },
    [chapterData, targetLanguage, style, settings.activeProviderId]
  );

  const handleRetranslate = useCallback(
    async (scope: 'chapter' | 'book') => {
      if (!chapterData) return;
      const res = await api.retranslateBookOrPage(chapterData.book.id, {
        scope,
        chapterId: chapterData.chapter.id,
        targetLanguage,
        style,
        providerId: settings.activeProviderId,
      });
      setTranslations(res.translations);
      setStatusToast(res.message);
      window.setTimeout(() => setStatusToast(null), 3200);
    },
    [chapterData, targetLanguage, style, settings.activeProviderId]
  );

  const executeVoiceTranscript = useCallback(
    (rawTranscript: string) => {
      const intent = parseVoiceCommandTranscript(rawTranscript);
      switch (intent.type) {
        case 'next-page':
          if (isPaginatedMode) {
            turnSpreadPage('next-page');
          } else if (nextChapter && chapterData) {
            onSelectChapter(chapterData.book.id, nextChapter.id);
          }
          setStatusToast('Voice command: Next');
          break;
        case 'prev-page':
          if (isPaginatedMode) {
            turnSpreadPage('prev-page');
          } else if (prevChapter && chapterData) {
            onSelectChapter(chapterData.book.id, prevChapter.id);
          }
          setStatusToast('Voice command: Previous');
          break;
        case 'start-tts':
          speakParagraphAt(ttsParagraphIndex);
          setStatusToast('Voice command: Reading aloud');
          break;
        case 'pause-tts':
          if (ttsState === 'playing') handleToggleTtsPlayPause();
          setStatusToast('Voice command: Paused narration');
          break;
        case 'stop-tts':
          stopTts();
          setStatusToast('Voice command: Stopped narration');
          break;
        case 'toggle-ruler':
          void onUpdateSettings({
            accessibility: { ...a11y, readingRulerEnabled: !a11y.readingRulerEnabled },
          });
          setStatusToast('Voice command: Toggled reading ruler');
          break;
        case 'bookmark':
          void handleSaveToolbarBookmark();
          break;
        case 'navigate':
          onNavigate(intent.route);
          break;
        default:
          setStatusToast(`Unrecognized voice command: "${intent.transcript}"`);
      }
      window.setTimeout(() => setStatusToast(null), 2400);
    },
    [
      isPaginatedMode,
      turnSpreadPage,
      nextChapter,
      prevChapter,
      chapterData,
      onSelectChapter,
      speakParagraphAt,
      ttsParagraphIndex,
      ttsState,
      handleToggleTtsPlayPause,
      stopTts,
      onUpdateSettings,
      a11y,
      onNavigate,
    ]
  );

  const handleStartBrowserVoiceRecognition = () => {
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setStatusToast('Live SpeechRecognition is unavailable; use the command box below.');
      window.setTimeout(() => setStatusToast(null), 2600);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = targetLanguage || 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setVoiceListening(true);
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setVoiceCommandInput(transcript);
          executeVoiceTranscript(transcript);
        }
      };
      rec.onerror = () => setVoiceListening(false);
      rec.onend = () => setVoiceListening(false);
      rec.start();
    } catch {
      setVoiceListening(false);
    }
  };

  const handleSurfaceTap = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressNextSurfaceTapRef.current) {
      suppressNextSurfaceTapRef.current = false;
      return;
    }
    if (surfaceTapOriginRef.current) {
      const dist = Math.hypot(
        event.clientX - surfaceTapOriginRef.current.x,
        event.clientY - surfaceTapOriginRef.current.y
      );
      surfaceTapOriginRef.current = null;
      if (dist > thresholdsRef.current.surfaceTapMovePx) {
        return;
      }
    }
    const selection = window.getSelection()?.toString().trim();
    if (selection && selection.length > 0) return;

    const targetEl = event.target as HTMLElement | null;
    if (
      targetEl?.closest(
        'button, a, select, input, textarea, label, [role="dialog"], [data-word-token], [data-comment-trigger], [data-testid="phrase-highlight-bar"], [data-testid="paragraph-comment-drawer"], [data-testid="page-comments-section"], [data-testid="bookmark-saved-banner"], [data-testid="floating-view-toggle"], [data-testid="reader-top-banner"], [data-testid="banner-profile-popover"], [data-testid="profile-sidebar-backdrop"], [data-testid="chapter-sidebar"], [data-testid="reader-tts-bar"], [data-testid="reader-voice-command-bar"], [data-testid="eye-scroll-fab"], [data-testid="reader-magnifier-lens"], [data-testid="reader-sr-step-bar"]'
      )
    ) {
      return;
    }

    if (activeGlossaryWord) {
      setActiveGlossaryWord(null);
      return;
    }
    if (phraseHighlightState) {
      setPhraseHighlightState(null);
      return;
    }

    // Tap screen to pause eye-tracked auto-scroll cleanly
    if (a11y.eyeTrackingScroll.enabled && a11y.eyeTrackingScroll.pauseOnTap && !eyeScrollPaused) {
      setEyeScrollPaused(true);
      setStatusToast('Eye-tracking scroll paused — tap Play at bottom-left to resume.');
      window.setTimeout(() => setStatusToast(null), 2400);
      return;
    }

    // Customizable Narration Touch Zones take precedence over options tap when active
    if (a11y.narrationTouchZones.enabled && readingMainRef.current) {
      const rect = readingMainRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const xRatio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        const yRatio = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
        const action = resolveNarrationTouchZoneAction({
          xRatio,
          yRatio,
          config: a11y.narrationTouchZones,
        });
        if (action !== 'none') {
          if (action === 'rewind') {
            speakParagraphAt(Math.max(0, ttsParagraphIndex - 1));
          } else if (action === 'fast-forward') {
            speakParagraphAt(ttsParagraphIndex + 1);
          } else if (action === 'pause-resume') {
            handleToggleTtsPlayPause();
          } else if (action === 'stop') {
            stopTts();
          }
          return;
        }
      }
    }

    setPopupTab('display');
    setShowReaderSettings((prev) => !prev);
  };

  // Drag-to-Select multi-word phrase lookup
  const handleParagraphMouseUp = (originalParagraphText: string) => {
    if (isHoldingPhraseRef.current || suppressNextClickRef.current) return;
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() ?? '';
    if (selectedText.length < 2 || !sel || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    setShowReaderSettings(false);
    setPhraseHighlightState(null);
    setActiveGlossaryWord({
      tokenText: selectedText,
      originalParagraphText,
      mode: 'translated',
      anchorRect: {
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        right: rect.right,
      },
    });
  };

  const openWordPopover = (
    el: HTMLElement,
    params: {
      tokenText: string;
      matchedSourceTerm?: string;
      matchedEntryId?: string;
      originalParagraphText: string;
      mode: 'translated' | 'original';
    }
  ) => {
    const rect = el.getBoundingClientRect();
    setShowReaderSettings(false);
    setPhraseHighlightState(null);
    setActiveGlossaryWord({
      ...params,
      anchorRect: {
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        right: rect.right,
      },
    });
  };

  const handleTokenPointerDown = (
    e: ReactPointerEvent<HTMLElement>,
    params: {
      paragraphId: string;
      mode: 'original' | 'translated';
      segIndex: number;
      segments: TextSegment[];
      originalParagraphText: string;
    }
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearHoldTimer();
    const targetEl = e.currentTarget;
    pointerOriginRef.current = { x: e.clientX, y: e.clientY };
    activeHoldContextRef.current = {
      paragraphId: params.paragraphId,
      mode: params.mode,
      segments: params.segments,
      originalParagraphText: params.originalParagraphText,
    };

    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      isHoldingPhraseRef.current = true;
      lastExtendedSegIndexRef.current = params.segIndex;
      suppressNextClickRef.current = true;
      setActiveGlossaryWord(null);
      setShowReaderSettings(false);
      lastHighlightHapticAtRef.current = Date.now();
      triggerHapticRef.current('highlight');
      const rect = targetEl.getBoundingClientRect();
      setPhraseHighlightState({
        selection: {
          paragraphId: params.paragraphId,
          mode: params.mode,
          startSegmentIndex: params.segIndex,
          endSegmentIndex: params.segIndex,
          originalParagraphText: params.originalParagraphText,
        },
        segments: params.segments,
        anchorRect: {
          top: rect.top,
          left: rect.left,
          bottom: rect.bottom,
          right: rect.right,
        },
      });
    }, thresholdsRef.current.holdMs);
  };

  const renderInteractiveText = (params: {
    paragraphId: string;
    text: string;
    mode: 'translated' | 'original';
    originalParagraphText: string;
    translated?: TranslatedParagraph;
  }) => {
    const segments = tokenizeInteractiveParagraph({
      text: params.text,
      mode: params.mode,
      appliedTerms: params.translated?.appliedGlossaryTerms,
      glossaryEntries,
    });

    const isParagraphHighlighted =
      phraseHighlightState &&
      phraseHighlightState.selection.paragraphId === params.paragraphId &&
      phraseHighlightState.selection.mode === params.mode;

    return segments.map((seg, segIndex) => {
      const highlighted = Boolean(
        isParagraphHighlighted &&
          isSegmentHighlighted(
            segIndex,
            phraseHighlightState.selection.startSegmentIndex,
            phraseHighlightState.selection.endSegmentIndex
          )
      );

      if (seg.kind === 'punctuation') {
        return (
          <span
            key={seg.id}
            className={
              highlighted
                ? 'bg-amber-200/80 sepia:bg-amber-300/60 dark:bg-amber-500/35'
                : undefined
            }
          >
            {seg.text}
          </span>
        );
      }
      const isKnownPhrase = seg.kind === 'glossary-phrase';
      return (
        <span
          key={seg.id}
          data-word-token={seg.text}
          data-paragraph-id={params.paragraphId}
          data-token-mode={params.mode}
          data-segment-index={segIndex}
          data-phrase-highlighted={highlighted ? 'true' : undefined}
          data-glossary-term={isKnownPhrase ? seg.text : undefined}
          onPointerDown={(e) =>
            handleTokenPointerDown(e, {
              paragraphId: params.paragraphId,
              mode: params.mode,
              segIndex,
              segments,
              originalParagraphText: params.originalParagraphText,
            })
          }
          onContextMenu={(e) => {
            if (isHoldingPhraseRef.current || suppressNextClickRef.current) {
              e.preventDefault();
            }
          }}
          onClick={(e) => {
            e.stopPropagation();
            const parentArticle = e.currentTarget.closest<HTMLElement>('[data-paragraph-index]');
            const parentIdx = Number(parentArticle?.dataset.paragraphIndex);
            if (!Number.isNaN(parentIdx)) {
              focusParagraphByIndex(parentIdx, parentArticle);
            }
            if (suppressNextClickRef.current) {
              suppressNextClickRef.current = false;
              return;
            }
            if (pointerOriginRef.current) {
              const dist = Math.hypot(
                e.clientX - pointerOriginRef.current.x,
                e.clientY - pointerOriginRef.current.y
              );
              if (dist > thresholdsRef.current.tapMoveTolerancePx) {
                return;
              }
            }
            const selectionText = window.getSelection()?.toString().trim();
            if (selectionText && selectionText.length > 0) return;

            openWordPopover(e.currentTarget, {
              tokenText: seg.text,
              matchedSourceTerm: seg.matchedSourceTerm,
              matchedEntryId: seg.matchedEntryId,
              originalParagraphText: params.originalParagraphText,
              mode: params.mode,
            });
          }}
          className={`inline cursor-pointer select-text rounded-sm transition-colors hover:bg-[#1E3A8A]/10 dark:hover:bg-[#60A5FA]/15 ${
            highlighted
              ? 'bg-amber-200/85 sepia:bg-amber-300/65 dark:bg-amber-500/35 px-0.5 text-[#1C1917] dark:text-[#FEF3C7]'
              : ''
          } ${
            isKnownPhrase && settings.showGlossaryHints
              ? 'underline decoration-dotted decoration-[#1E3A8A]/40 sepia:decoration-[#78350F]/45 dark:decoration-[#93C5FD]/45 underline-offset-4'
              : ''
          }`}
        >
          {seg.text}
        </span>
      );
    });
  };

  if (booksLoading && books.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12" aria-busy="true" aria-label="Loading library">
        <div className="space-y-6">
          <div className="h-7 w-1/2 animate-pulse rounded bg-[#E5DFD3]/70 dark:bg-[#22252B]" />
          <div className="h-4 w-1/3 animate-pulse rounded bg-[#E5DFD3]/50 dark:bg-[#22252B]" />
          <div className="h-24 w-full animate-pulse rounded bg-[#E5DFD3]/40 dark:bg-[#22252B]" />
        </div>
      </main>
    );
  }

  if (books.length === 0 || !activeBookId || !activeChapterId) {
    return (
      <section className="mx-auto max-w-2xl px-6 py-20 text-center">
        <BookOpen
          className="mx-auto h-10 w-10 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
          aria-hidden="true"
        />
        <h1 className="mt-4 font-reading text-2xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]">
          No Reading Source Selected
        </h1>
        <p className="mt-2 text-sm text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
          Choose an authorized work from your library or import your own text to begin reading.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Back to Home
          </button>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] cursor-pointer"
          >
            Open Library
          </button>
        </div>
      </section>
    );
  }

  const isCompareLayout = displayMode === 'side-by-side';
  const containerWidthClass = isCompareLayout
    ? COMPARE_WIDTH_CLASS_MAP[settings.readingWidth]
    : WIDTH_CLASS_MAP[settings.readingWidth];

  const readingFontClass = resolveReadingFontClass({
    fontFamily: settings.fontFamily,
    dyslexiaFont: a11y.dyslexiaFont,
  });

  const pageTintClass =
    a11y.pageTint === 'cream'
      ? 'a11y-tint-cream'
      : a11y.pageTint === 'soft-blue'
        ? 'a11y-tint-soft-blue'
        : a11y.pageTint === 'mint'
          ? 'a11y-tint-mint'
          : a11y.pageTint === 'warm-peach'
            ? 'a11y-tint-warm-peach'
            : '';

  const nextTheme: ReaderTheme =
    settings.theme === 'light' ? 'sepia' : settings.theme === 'sepia' ? 'dark' : 'light';

  return (
    <div
      data-testid="reader-surface"
      onClick={handleSurfaceTap}
      onPointerDown={(e) => {
        surfaceTapOriginRef.current = { x: e.clientX, y: e.clientY };
        if (!isPaginatedMode) return;
        const targetEl = e.target as HTMLElement | null;
        const startedOnInteractive = Boolean(
          targetEl?.closest(
            'button, a, select, input, textarea, label, [role="dialog"], [data-comment-trigger], [data-testid="phrase-highlight-bar"], [data-testid="paragraph-comment-drawer"], [data-testid="bookmark-saved-banner"], [data-testid="reader-top-banner"], [data-testid="reader-tts-bar"], [data-testid="reader-voice-command-bar"], [data-testid="reader-magnifier-lens"], [data-testid="reader-sr-step-bar"]'
          )
        );
        swipeStartRef.current = { x: e.clientX, y: e.clientY, startedOnInteractive };
      }}
      onPointerCancel={() => {
        surfaceTapOriginRef.current = null;
        swipeStartRef.current = null;
      }}
      onPointerUp={(e) => {
        const selText = window.getSelection()?.toString().trim();
        if (selText && selText.length > 0 && !isHoldingPhraseRef.current) {
          const now = Date.now();
          if (now - lastHighlightHapticAtRef.current >= 200) {
            lastHighlightHapticAtRef.current = now;
            triggerHapticRef.current('highlight');
          }
        }
        if (!isPaginatedMode || !swipeStartRef.current) return;
        const start = swipeStartRef.current;
        swipeStartRef.current = null;
        if (Date.now() - lastSwipeTurnAtRef.current < 160) return;
        const action = resolveSwipePageAction({
          direction: readerConfig.pageTurnDirection,
          deltaX: e.clientX - start.x,
          deltaY: e.clientY - start.y,
          thresholdPx: thresholdsRef.current.swipeThresholdPx,
          isTextSelected: Boolean(selText && selText.length > 0),
          startedOnInteractiveControl: start.startedOnInteractive,
          narrationZonesActive: a11y.narrationTouchZones.enabled,
        });
        if (action) {
          lastSwipeTurnAtRef.current = Date.now();
          suppressNextSurfaceTapRef.current = true;
          suppressNextClickRef.current = true;
          clearHoldTimer();
          window.setTimeout(() => {
            suppressNextSurfaceTapRef.current = false;
            suppressNextClickRef.current = false;
          }, 180);
          turnSpreadPage(action);
        }
      }}
      onTouchStart={(e) => {
        if (!isPaginatedMode) return;
        const touch = e.touches[0];
        if (!touch) return;
        const targetEl = e.target as HTMLElement | null;
        const startedOnInteractive = Boolean(
          targetEl?.closest(
            'button, a, select, input, textarea, label, [role="dialog"], [data-comment-trigger], [data-testid="phrase-highlight-bar"], [data-testid="paragraph-comment-drawer"], [data-testid="bookmark-saved-banner"], [data-testid="reader-top-banner"], [data-testid="reader-tts-bar"], [data-testid="reader-voice-command-bar"], [data-testid="reader-magnifier-lens"], [data-testid="reader-sr-step-bar"]'
          )
        );
        touchSwipeStartRef.current = { x: touch.clientX, y: touch.clientY, startedOnInteractive };
      }}
      onTouchCancel={() => {
        touchSwipeStartRef.current = null;
      }}
      onTouchEnd={(e) => {
        if (!isPaginatedMode || !touchSwipeStartRef.current) return;
        const start = touchSwipeStartRef.current;
        touchSwipeStartRef.current = null;
        const touch = e.changedTouches[0];
        if (!touch) return;
        if (Date.now() - lastSwipeTurnAtRef.current < 160) return;
        const selText = window.getSelection()?.toString().trim();
        const action = resolveSwipePageAction({
          direction: readerConfig.pageTurnDirection,
          deltaX: touch.clientX - start.x,
          deltaY: touch.clientY - start.y,
          thresholdPx: thresholdsRef.current.swipeThresholdPx,
          isTextSelected: Boolean(selText && selText.length > 0),
          startedOnInteractiveControl: start.startedOnInteractive,
          narrationZonesActive: a11y.narrationTouchZones.enabled,
        });
        if (action) {
          lastSwipeTurnAtRef.current = Date.now();
          swipeStartRef.current = null;
          suppressNextSurfaceTapRef.current = true;
          suppressNextClickRef.current = true;
          clearHoldTimer();
          window.setTimeout(() => {
            suppressNextSurfaceTapRef.current = false;
            suppressNextClickRef.current = false;
          }, 200);
          turnSpreadPage(action);
        }
      }}
      style={{
        touchAction:
          isPaginatedMode && readerConfig.pageTurnDirection === 'bottom-to-top'
            ? 'none'
            : 'pan-y',
      }}
      className={`min-h-screen pb-24 cursor-default overflow-x-clip ${pageTintClass}`}
    >
      {/* Screen Reader Live Region */}
      {(a11y.ariaLiveReading || a11y.screenReaderStepBar) && (
        <div aria-live="polite" className="sr-only" data-testid="reader-aria-live">
          {liveAnnouncement}
        </div>
      )}

      {/* Hairline Reading Progress Bar at Top Edge */}
      {chapterData && (
        <div className="fixed top-0 inset-x-0 z-40 h-0.5 bg-[#E5DFD3] sepia:bg-[#DFD2B7] dark:bg-[#2D3139]">
          <div
            className="h-full bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#60A5FA] transition-[width] duration-300"
            style={{ width: `${chapterData.book.progress.percentComplete}%` }}
          />
        </div>
      )}

      {focusMode && (
        <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPopupTab('display');
              setShowReaderSettings(true);
            }}
            data-testid="reader-focus-options-btn"
            aria-label="Open reader options while in focus mode"
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#D6CEBE] sepia:border-[#DFD2B7] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 px-3 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] shadow-lg backdrop-blur-sm cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Options</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFocusMode(false);
            }}
            data-testid="reader-exit-focus-btn"
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#D6CEBE] sepia:border-[#DFD2B7] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 px-3.5 py-2 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] shadow-lg backdrop-blur-sm cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exit Focus Mode</span>
          </button>
        </div>
      )}

      {/* Simple Top Banner: Chapters sidebar toggle + Site Name (Home) + Search + Light Mode Switch */}
      {!focusMode && (
      <header
        data-testid="reader-top-banner"
        className="sticky top-0 z-30 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5]/95 sepia:bg-[#F4ECD8]/95 dark:bg-[#121316]/95 backdrop-blur-sm"
      >
        <div className="mx-auto flex h-12 max-w-screen-2xl items-center justify-between gap-1 px-2 sm:gap-1.5 sm:px-4 lg:px-6">
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowChapterSidebar((v) => !v)}
              aria-expanded={showChapterSidebar}
              aria-label="Toggle chapter navigation sidebar"
              data-testid="toggle-chapter-sidebar"
              className="min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] sm:min-h-[32px] sm:min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] shrink-0 cursor-pointer"
            >
              <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Chapters</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('home')}
              title="Global Library: International Translation Reader (GL:ITR)"
              aria-label="Global Library: International Translation Reader (GL:ITR)"
              className="min-h-[40px] min-[375px]:min-h-[42px] sm:min-h-[32px] inline-flex items-center font-reading text-xs sm:text-sm font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#1E3A8A] sepia:hover:text-[#78350F] dark:hover:text-[#93C5FD]"
            >
              GL:ITR
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0">
            {chapterData && onOpenDetail && (() => {
              const matchedDetailBook = books.find((b) => b.id === chapterData.book.id);
              if (!matchedDetailBook) return null;
              return (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDetail(matchedDetailBook);
                  }}
                  aria-label="Open book details, tags, and similar novels"
                  data-testid="reader-details-trigger"
                  className="hidden min-[380px]:inline-flex min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] sm:min-h-[32px] sm:min-w-0 items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">Info</span>
                </button>
              );
            })()}
            {/* Reader Options Popup Trigger */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPopupTab('display');
                setShowReaderSettings(true);
              }}
              aria-label="Open reader options"
              data-testid="reader-options-trigger"
              className="min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] sm:min-h-[32px] sm:min-w-0 inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Options</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFocusMode(true);
              }}
              aria-label="Enter distraction-free focus mode"
              data-testid="reader-focus-mode-btn"
              className="hidden sm:inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Focus</span>
            </button>

            {/* Quick Reading Style Switcher */}
            <div className="relative hidden sm:block" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setShowStylePicker((v) => !v)}
                aria-expanded={showStylePicker}
                aria-label="Choose reading style and flow direction"
                data-testid="reader-style-trigger"
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="font-code text-[11px] font-semibold">
                  {READING_STYLE_OPTIONS.find((o) => o.id === readingStyle)?.directionHint ?? '↓'}
                </span>
                <span className="hidden xl:inline">
                  {READING_STYLE_OPTIONS.find((o) => o.id === readingStyle)?.shortLabel ?? 'Style'}
                </span>
              </button>

              {showStylePicker && (
                <div
                  role="menu"
                  aria-label="Reading styles"
                  data-testid="reader-style-popover"
                  className="absolute right-0 top-10 z-40 w-64 rounded-xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-2 shadow-xl space-y-1"
                >
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#78716C] dark:text-[#8E8A82]">
                    Reading Style
                  </p>
                  {READING_STYLE_OPTIONS.map((opt) => {
                    const active = readingStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        data-testid={`reader-style-option-${opt.id}`}
                        onClick={() => {
                          setShowStylePicker(false);
                          const mappedLayout =
                            opt.id === 'infinite-scroll'
                              ? 'infinite-scroll'
                              : opt.id === 'ltr' || opt.id === 'rtl'
                                ? 'paginated'
                                : 'vertical';
                          const mappedDir =
                            opt.id === 'rtl'
                              ? 'rtl'
                              : opt.id === 'bottom-to-top'
                                ? 'bottom-to-top'
                                : 'ltr';
                          void onUpdateSettings({
                            readingStyle: opt.id,
                            readerLayoutMode: mappedLayout,
                            pageTurnDirection: mappedDir,
                          });
                          setStatusToast(`Reading style: ${opt.label}`);
                          window.setTimeout(() => setStatusToast(null), 2200);
                        }}
                        className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                            : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:bg-[#F3EFE8] sepia:hover:bg-[#EAE0CA] dark:hover:bg-[#22252B]'
                        }`}
                      >
                        <span className="font-code font-semibold shrink-0">{opt.directionHint}</span>
                        <span className="min-w-0">
                          <span className="block font-medium">{opt.label}</span>
                          <span
                            className={`block text-[10px] ${
                              active ? 'text-white/85' : 'text-[#78716C] dark:text-[#A19E95]'
                            }`}
                          >
                            {opt.shortLabel}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Interactive Auto-Scroll Toggle (sm+ in header; always accessible in Options on mobile) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (settings.autoScrollSpeed === 'off') {
                  setAutoScrollPaused(false);
                  void onUpdateSettings({ autoScrollSpeed: lastActiveAutoSpeedRef.current });
                } else {
                  void onUpdateSettings({ autoScrollSpeed: 'off' });
                }
              }}
              aria-pressed={settings.autoScrollSpeed !== 'off'}
              aria-label={
                settings.autoScrollSpeed === 'off' ? 'Start auto-scroll' : 'Stop auto-scroll'
              }
              data-testid="reader-autoscroll-toggle"
              className={`hidden sm:inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                settings.autoScrollSpeed !== 'off'
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] sepia:border-[#78350F] sepia:bg-[#78350F] dark:border-[#2563EB] dark:bg-[#2563EB] text-white'
                  : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A]'
              }`}
            >
              <MoveVertical className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">
                {settings.autoScrollSpeed === 'off'
                  ? 'Auto-Scroll'
                  : `Scroll: ${settings.autoScrollSpeed}`}
              </span>
            </button>

            {onCreateBookmark && (
              <button
                type="button"
                disabled={!chapterData || savingBookmark}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleSaveToolbarBookmark();
                }}
                aria-label="Bookmark current reading position"
                data-testid="reader-toolbar-bookmark-btn"
                className="min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] sm:min-h-[32px] sm:min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] disabled:opacity-50 cursor-pointer"
              >
                <BookmarkIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">{savingBookmark ? 'Saving...' : 'Bookmark'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowGlobalSourcesModal(true);
              }}
              aria-label="Open Global Literary Sources"
              data-testid="reader-sources-button"
              className="a11y-hide-in-simplified hidden sm:inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Sources</span>
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search titles"
              data-testid="top-search-button"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Search</span>
            </button>

            {/* Mobile Light Mode Cycle Switch (< sm) */}
            <button
              type="button"
              onClick={() => void onUpdateSettings({ theme: nextTheme })}
              aria-label={`Switch light mode (current: ${settings.theme})`}
              className="sm:hidden min-h-[40px] min-w-[38px] min-[375px]:min-h-[42px] min-[375px]:min-w-[42px] inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-1.5 text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] cursor-pointer"
            >
              {settings.theme === 'light' ? (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              ) : settings.theme === 'sepia' ? (
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {/* Segmented Light Mode Switch (sm+) */}
            <div
              role="group"
              aria-label="Light mode switch"
              data-testid="theme-mode-switch"
              className="hidden sm:flex items-center gap-0.5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-0.5"
            >
              {(['light', 'sepia', 'dark'] as ReaderTheme[]).map((theme) => {
                const active = settings.theme === theme;
                return (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => void onUpdateSettings({ theme })}
                    aria-label={`Switch to ${theme} mode`}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                        : 'text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:text-[#1C1917] dark:hover:text-[#ECEAE4]'
                    }`}
                  >
                    {theme === 'light' ? (
                      <Sun className="h-3 w-3" aria-hidden="true" />
                    ) : theme === 'sepia' ? (
                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Moon className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span className="hidden 2xl:inline">{theme}</span>
                  </button>
                );
              })}
            </div>

            {onOpenAuth && (
              <BannerProfileMenu
                activeRoute="reader"
                topOffsetClass="top-12"
                compactMobile
                milestones={milestones}
                onOpenAuth={onOpenAuth}
                onNavigate={onNavigate}
              />
            )}
          </div>
        </div>
      </header>
      )}

      {/* Non-intrusive Bookmark Saved & Optional Naming Banner */}
      {savedBookmarkPrompt && (
        <div
          role="region"
          aria-label="Bookmark saved"
          data-testid="bookmark-saved-banner"
          onClick={(e) => e.stopPropagation()}
          className="fixed top-14 left-1/2 z-30 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-lg rounded-xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 p-3 shadow-xl backdrop-blur-sm"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
              Saved exact position · § {savedBookmarkPrompt.bookmark.paragraphIndex + 1}
            </span>
            <button
              type="button"
              onClick={() => setSavedBookmarkPrompt(null)}
              aria-label="Dismiss bookmark confirmation"
              className="rounded p-1 text-[#57534E] dark:text-[#A19E95] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <label htmlFor="bookmark-quick-title" className="sr-only">
              Optional bookmark title
            </label>
            <input
              id="bookmark-quick-title"
              type="text"
              value={savedBookmarkPrompt.titleInput}
              onChange={(e) =>
                setSavedBookmarkPrompt((prev) =>
                  prev ? { ...prev, titleInput: e.target.value } : prev
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSaveBookmarkTitle();
                }
              }}
              placeholder="Optional bookmark title..."
              className="min-w-0 flex-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1.5 text-xs text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
            />
            <button
              type="button"
              disabled={bookmarkTitleSaving}
              onClick={() => void handleSaveBookmarkTitle()}
              className="rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
            >
              {bookmarkTitleSaving ? 'Saving...' : 'Save Title'}
            </button>
          </div>
        </div>
      )}

      {/* Main Distraction-Free Reading Surface */}
      <main
        ref={readingMainRef}
        onPointerMove={(e) => {
          if (a11y.readingRulerEnabled) {
            setRulerTopPx(Math.max(48, e.clientY - Math.round(a11y.readingRulerHeightPx / 2)));
          }
        }}
        className={`relative mx-auto px-3.5 pt-5 sm:pt-8 sm:px-6 ${
          a11y.ttsEnabled ||
          a11y.voiceCommandsEnabled ||
          settings.autoScrollSpeed !== 'off' ||
          a11y.eyeTrackingScroll.enabled ||
          a11y.magnifierEnabled ||
          a11y.screenReaderStepBar ||
          phraseHighlightState
            ? 'pb-[calc(14.5rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(6rem+env(safe-area-inset-bottom))]'
        } ${containerWidthClass}`}
      >
        {a11y.readingRulerEnabled && (
          <div
            aria-hidden="true"
            data-testid="reading-ruler-band"
            style={{ top: `${rulerTopPx}px`, height: `${a11y.readingRulerHeightPx}px` }}
            className="pointer-events-none fixed inset-x-0 z-20 border-y-2 border-[#1E3A8A]/45 dark:border-[#60A5FA]/50 bg-[#1E3A8A]/5 dark:bg-[#60A5FA]/8"
          />
        )}
        {loading && (
          <div className="space-y-6 py-8" aria-busy="true" aria-label="Loading pre-translated chapter">
            <div className="h-7 w-2/3 animate-pulse rounded bg-[#E5DFD3]/70 dark:bg-[#22252B]" />
            <div className="h-4 w-1/3 animate-pulse rounded bg-[#E5DFD3]/50 dark:bg-[#22252B]" />
            <div className="space-y-4 pt-4">
              <div className="h-20 w-full animate-pulse rounded bg-[#E5DFD3]/40 dark:bg-[#22252B]" />
              <div className="h-20 w-full animate-pulse rounded bg-[#E5DFD3]/40 dark:bg-[#22252B]" />
            </div>
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-6 text-sm text-red-800 dark:text-red-300"
          >
            <p className="font-medium">Unable to load chapter</p>
            <p className="mt-1">{error}</p>
          </div>
        )}

        {!loading && !error && chapterData && (
          <>
            {/* Minimal Editorial Chapter Header + Clean In-Flow Translation Controls */}
            {!focusMode && (
            <header
              data-testid="reader-chapter-header"
              className="border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  <span>{chapterData.book.title}</span>
                  <span aria-hidden="true">·</span>
                  <span>{chapterData.book.author}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {LANGUAGE_LABELS[chapterData.book.sourceLanguage]} →{' '}
                    {LANGUAGE_LABELS[targetLanguage]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {chapterData.book.progress.percentComplete}% read
                  </span>
                </div>

                {/* Clean In-Flow Chapter Utility Strip: quick translation mode + chapter arrows + Share */}
                <div
                  className="flex flex-wrap items-center gap-1.5 sm:gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <label htmlFor="reader-quick-display-select" className="sr-only">
                    Translation display mode
                  </label>
                  <select
                    id="reader-quick-display-select"
                    data-testid="reader-quick-display-select"
                    aria-label="Translation display mode"
                    value={displayMode}
                    onChange={(e) =>
                      handleQuickDisplaySwitch(e.target.value as TranslationDisplayMode)
                    }
                    className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 py-1.5 text-[11px] font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none cursor-pointer"
                  >
                    <option value="translated">Translated</option>
                    <option value="original-above">Original Above</option>
                    <option value="translation-above">Translation Above</option>
                    <option value="side-by-side">Side-by-Side</option>
                    <option value="original">Original Only</option>
                  </select>

                  <div className="flex sm:hidden items-center gap-1">
                    <button
                      type="button"
                      disabled={!prevChapter}
                      onClick={() => {
                        if (prevChapter) {
                          onSelectChapter(chapterData.book.id, prevChapter.id);
                        }
                      }}
                      aria-label="Previous chapter"
                      className="inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 py-1.5 text-[11px] font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!nextChapter}
                      onClick={() => {
                        if (nextChapter) {
                          onSelectChapter(chapterData.book.id, nextChapter.id);
                        }
                      }}
                      aria-label="Next chapter"
                      className="inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 py-1.5 text-[11px] font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {onOpenDetail && (() => {
                    const matchedDetailBook = books.find((b) => b.id === chapterData.book.id);
                    if (!matchedDetailBook) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => onOpenDetail(matchedDetailBook)}
                        aria-label="Open book details, tags, and similar novels"
                        className="min-[380px]:hidden inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2 py-1.5 text-[11px] font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        <span>Info</span>
                      </button>
                    );
                  })()}

                  <button
                    type="button"
                    data-testid="reader-share-chapter-btn"
                    onClick={() => {
                      const shareText = `${chapterData.book.title} — ${chapterData.chapter.title} on GL:ITR`;
                      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                        void navigator.clipboard.writeText(shareText).catch(() => {});
                      }
                      setStatusToast('Chapter citation copied — share it in Community Rooms or Guilds.');
                      window.setTimeout(() => setStatusToast(null), 3000);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Share2 className="h-3 w-3" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>
              </div>

              <h1
                className={`mt-3 ${
                  a11y.dyslexiaFont !== 'default' ? readingFontClass : 'font-reading'
                } text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] text-balance`}
              >
                {chapterData.chapter.title}
              </h1>

              <p className="mt-1.5 text-[11px] sm:text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Tap any word for glossary · Hold to highlight phrases · Use Options for display, translation, reading flow, and Focus Mode.
              </p>

              {translationError && (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-2.5 text-xs text-red-800 dark:text-red-300"
                >
                  {translationError}
                </div>
              )}
            </header>
            )}

            {/* Active Reading Layout Status Strip (Paginated & Bottom-to-Top Modes) */}
            {isPaginatedMode && spreadPages.length > 0 && (
              <div
                data-testid="paginated-spread-controls"
                onClick={(e) => e.stopPropagation()}
                className="mt-4 sm:mt-5 flex flex-wrap items-center justify-between gap-1.5 sm:gap-3 rounded-xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 sm:px-4 py-2 text-[11px] sm:text-xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    const action = resolveSpreadNavigationAction({
                      style: readerConfig.pageTurnDirection,
                      visualSide: 'left',
                    });
                    turnSpreadPage(action);
                  }}
                  disabled={
                    readerConfig.pageTurnDirection === 'rtl'
                      ? currentSpreadPage >= spreadPages.length - 1
                      : currentSpreadPage <= 0
                  }
                  data-testid="spread-nav-left"
                  className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2 sm:px-3 py-1.5 font-medium whitespace-nowrap disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{readerConfig.pageTurnDirection === 'rtl' ? 'Next' : 'Prev'}</span>
                </button>

                <span className="font-code tabular-nums text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] text-center whitespace-nowrap">
                  {readerConfig.pageTurnDirection === 'rtl'
                    ? 'RTL'
                    : readerConfig.pageTurnDirection === 'bottom-to-top'
                      ? 'Up'
                      : 'LTR'}{' '}
                  · {currentSpreadPage + 1}/{spreadPages.length}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    const action = resolveSpreadNavigationAction({
                      style: readerConfig.pageTurnDirection,
                      visualSide: 'right',
                    });
                    turnSpreadPage(action);
                  }}
                  disabled={
                    readerConfig.pageTurnDirection === 'rtl'
                      ? currentSpreadPage <= 0
                      : currentSpreadPage >= spreadPages.length - 1
                  }
                  data-testid="spread-nav-right"
                  className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] px-2 sm:px-3 py-1.5 font-medium whitespace-nowrap disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>{readerConfig.pageTurnDirection === 'rtl' ? 'Prev' : 'Next'}</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {readerConfig.pageTurnDirection === 'bottom-to-top' && (
              <div
                data-testid="bottom-to-top-banner"
                className="mt-5 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#1A1C20] px-3.5 py-2 text-xs text-[#57534E] dark:text-[#A19E95]"
              >
                Bottom → Top direction active: logical paragraph order stays intact while{' '}
                {isPaginatedMode
                  ? 'swiping up on the page advances forward.'
                  : 'Auto-Scroll glides upward.'}
              </div>
            )}

            {a11y.narrationTouchZones.enabled && (
              <div
                data-testid="narration-touch-zones-banner"
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E3A8A]/30 bg-[#1E3A8A]/8 dark:bg-[#60A5FA]/10 px-3 py-2 text-[11px] text-[#1E3A8A] dark:text-[#93C5FD]"
              >
                <span>
                  Narration Touch Zones active — Left: {a11y.narrationTouchZones.left} · Center:{' '}
                  {a11y.narrationTouchZones.center} · Right: {a11y.narrationTouchZones.right} · Bottom:{' '}
                  {a11y.narrationTouchZones.bottom}
                </span>
                <Ruler className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </div>
            )}

            {/* Pre-Translated Paragraph-by-Paragraph Reading Flow (Logical Paragraph Order Preserved) */}
            <div
              key={isPaginatedMode ? `page-${currentSpreadPage}` : 'flow'}
              dir={resolveEffectiveTextDirection(readerConfig.textDirection, chapterData.book.sourceLanguage)}
              style={{
                writingMode: readerConfig.writingMode,
                maxHeight: readerConfig.writingMode !== 'horizontal-tb' ? '72vh' : undefined,
                overflowX: readerConfig.writingMode !== 'horizontal-tb' ? 'auto' : undefined,
              }}
              data-reading-style={readingStyle}
              data-layout-mode={readerConfig.layoutMode}
              data-page-direction={readerConfig.pageTurnDirection}
              data-writing-mode={readerConfig.writingMode}
              className={`mt-8 ${PARAGRAPH_SPACING_MAP[settings.paragraphSpacing]} ${
                isPaginatedMode ? pageTurnAnimClass : ''
              }`}
              data-testid="reader-paragraphs"
            >
              {(isPaginatedMode
                ? spreadPages[currentSpreadPage] ?? []
                : chapterData.chapter.paragraphs
              ).map((paragraph) => {
                const translated = translations[paragraph.id];
                const isOriginalRevealed = Boolean(revealedOriginals[paragraph.id]);
                const smallSubtextPx = Math.max(12, Math.round(settings.fontSize * 0.72));
                const isFocused = paragraph.index === focusedParagraphIndex;
                const dimClass =
                  a11y.dimSurroundingParagraphs && !isFocused ? 'opacity-45' : 'opacity-100';
                const typographyStyle = {
                  fontSize: `${settings.fontSize}px`,
                  lineHeight: settings.lineHeight,
                  letterSpacing: a11y.letterSpacingEm > 0 ? `${a11y.letterSpacingEm}em` : undefined,
                  wordSpacing: a11y.wordSpacingEm > 0 ? `${a11y.wordSpacingEm}em` : undefined,
                  textAlign: a11y.forceLeftAlign ? ('left' as const) : undefined,
                };

                return (
                  <article
                    key={paragraph.id}
                    data-paragraph-index={paragraph.index}
                    data-focused-paragraph={isFocused ? 'true' : 'false'}
                    onPointerDownCapture={(e) =>
                      focusParagraphByIndex(paragraph.index, e.currentTarget)
                    }
                    onClick={(e) => focusParagraphByIndex(paragraph.index, e.currentTarget)}
                    onMouseUp={() => handleParagraphMouseUp(paragraph.text)}
                    onPointerUp={() => handleParagraphMouseUp(paragraph.text)}
                    className={`group scroll-mt-20 rounded-xl p-2.5 mx-0 sm:-mx-2.5 transition-all hover:bg-[#FFFFFF]/55 sepia:hover:bg-[#FAF4E4]/65 dark:hover:bg-[#1A1C20]/50 ${dimClass} ${
                      (a11y.dimSurroundingParagraphs || a11y.readingRulerEnabled) && isFocused
                        ? 'ring-1 ring-[#1E3A8A]/35 sepia:ring-[#78350F]/35 dark:ring-[#60A5FA]/40 bg-[#FFFFFF]/80 sepia:bg-[#FAF4E4]/85 dark:bg-[#1A1C20]/75'
                        : ''
                    } ${
                      ttsState !== 'idle' && ttsParagraphIndex === paragraph.index
                        ? 'ring-2 ring-[#1E3A8A]/45 dark:ring-[#60A5FA]/50 bg-[#1E3A8A]/5'
                        : ''
                    }`}
                  >
                    {(() => {
                      const paraCommentCount = pageComments.filter(
                        (c) =>
                          c.paragraphId === paragraph.id ||
                          c.paragraphIndex === paragraph.index
                      ).length;
                      const drawerOpen = activeCommentParagraphId === paragraph.id;
                      return (
                        <div className="a11y-hide-in-simplified mb-1.5 flex items-center justify-between gap-2 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                          <button
                            type="button"
                            data-comment-trigger="true"
                            data-testid={`paragraph-comment-btn-${paragraph.index}`}
                            aria-label={`Comment on paragraph ${paragraph.index + 1}${paraCommentCount > 0 ? ` (${paraCommentCount})` : ''}`}
                            aria-expanded={drawerOpen}
                            onPointerDown={(e) => e.stopPropagation()}
                            onMouseUp={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveGlossaryWord(null);
                              setPhraseHighlightState(null);
                              setActiveCommentParagraphId((prev) =>
                                prev === paragraph.id ? null : paragraph.id
                              );
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium transition-opacity cursor-pointer ${
                              drawerOpen || paraCommentCount > 0
                                ? 'opacity-100 bg-[#1E3A8A]/10 sepia:bg-[#78350F]/10 dark:bg-[#2563EB]/20 text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]'
                                : 'opacity-65 group-hover:opacity-100 hover:bg-[#E5DFD3]/50 dark:hover:bg-[#22252B]'
                            }`}
                          >
                            <MessageSquarePlus className="h-3 w-3" aria-hidden="true" />
                            <span>
                              Comment{paraCommentCount > 0 ? ` (${paraCommentCount})` : ''}
                            </span>
                          </button>

                          {displayMode === 'translated' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRevealedOriginals((prev) => ({
                                  ...prev,
                                  [paragraph.id]: !prev[paragraph.id],
                                }));
                              }}
                              className="inline-flex items-center gap-1 opacity-70 hover:opacity-100 hover:text-[#1C1917] dark:hover:text-[#ECEAE4] cursor-pointer"
                            >
                              <Columns2 className="h-3 w-3" aria-hidden="true" />
                              <span>{isOriginalRevealed ? 'Hide Original' : 'Compare Original'}</span>
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {/* 1. Side-by-Side Comparison Layout */}
                    {displayMode === 'side-by-side' && (
                      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-8">
                        <p
                          style={typographyStyle}
                          className={`${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] ${
                            paragraph.isDialogue ? 'pl-3' : ''
                          }`}
                        >
                          {renderInteractiveText({
                            paragraphId: paragraph.id,
                            text: paragraph.text,
                            mode: 'original',
                            originalParagraphText: paragraph.text,
                            translated,
                          })}
                        </p>

                        <div className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-3 md:border-t-0 md:border-l md:pl-8 md:pt-0">
                          {translated ? (
                            <p
                              style={typographyStyle}
                              className={`${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] ${
                                paragraph.isDialogue ? 'italic' : ''
                              }`}
                            >
                              {renderInteractiveText({
                                paragraphId: paragraph.id,
                                text: translated.translatedText,
                                mode: 'translated',
                                originalParagraphText: paragraph.text,
                                translated,
                              })}
                            </p>
                          ) : (
                            <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                              Preparing translation...
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* 2. Original Only */}
                    {displayMode === 'original' && (
                      <p
                        style={typographyStyle}
                        className={`${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] ${
                          paragraph.isDialogue ? 'pl-3' : ''
                        }`}
                      >
                        {renderInteractiveText({
                          paragraphId: paragraph.id,
                          text: paragraph.text,
                          mode: 'original',
                          originalParagraphText: paragraph.text,
                          translated,
                        })}
                      </p>
                    )}

                    {/* 3. Original Text in Small Font Above Translation */}
                    {(displayMode === 'original-above' || displayMode === 'bilingual') && (
                      <div className="space-y-1.5" data-testid="layout-original-above">
                        <p
                          style={{ fontSize: `${smallSubtextPx}px`, lineHeight: 1.55 }}
                          className={`${readingFontClass} text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]`}
                        >
                          {renderInteractiveText({
                            paragraphId: paragraph.id,
                            text: paragraph.text,
                            mode: 'original',
                            originalParagraphText: paragraph.text,
                            translated,
                          })}
                        </p>

                        {translated && (
                          <p
                            style={typographyStyle}
                            className={`${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] ${
                              paragraph.isDialogue ? 'italic' : ''
                            }`}
                          >
                            {renderInteractiveText({
                              paragraphId: paragraph.id,
                              text: translated.translatedText,
                              mode: 'translated',
                              originalParagraphText: paragraph.text,
                              translated,
                            })}
                          </p>
                        )}
                      </div>
                    )}

                    {/* 4. Translation in Small Font Above Original Text */}
                    {displayMode === 'translation-above' && (
                      <div className="space-y-1.5" data-testid="layout-translation-above">
                        {translated && (
                          <p
                            style={{ fontSize: `${smallSubtextPx}px`, lineHeight: 1.55 }}
                            className={`${readingFontClass} text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] ${
                              paragraph.isDialogue ? 'italic' : ''
                            }`}
                          >
                            {renderInteractiveText({
                              paragraphId: paragraph.id,
                              text: translated.translatedText,
                              mode: 'translated',
                              originalParagraphText: paragraph.text,
                              translated,
                            })}
                          </p>
                        )}

                        <p
                          style={typographyStyle}
                          className={`${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] ${
                            paragraph.isDialogue ? 'pl-3' : ''
                          }`}
                        >
                          {renderInteractiveText({
                            paragraphId: paragraph.id,
                            text: paragraph.text,
                            mode: 'original',
                            originalParagraphText: paragraph.text,
                            translated,
                          })}
                        </p>
                      </div>
                    )}

                    {/* 5. Translated Only */}
                    {displayMode === 'translated' && (
                      <div className="space-y-3" data-testid="layout-translated-only">
                        {translated ? (
                          <p
                            style={typographyStyle}
                            className={`${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] ${
                              paragraph.isDialogue ? 'italic' : ''
                            }`}
                          >
                            {renderInteractiveText({
                              paragraphId: paragraph.id,
                              text: translated.translatedText,
                              mode: 'translated',
                              originalParagraphText: paragraph.text,
                              translated,
                            })}
                          </p>
                        ) : (
                          <p className="text-xs text-[#57534E] dark:text-[#A19E95]">
                            Preparing translation...
                          </p>
                        )}

                        {isOriginalRevealed && (
                          <div className="rounded-lg bg-[#F3EFE8] sepia:bg-[#EADFC6] dark:bg-[#22252B] px-4 py-3">
                            <div className="text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                              Original ({LANGUAGE_LABELS[chapterData.book.sourceLanguage]})
                            </div>
                            <p
                              style={{
                                letterSpacing:
                                  a11y.letterSpacingEm > 0 ? `${a11y.letterSpacingEm}em` : undefined,
                                wordSpacing:
                                  a11y.wordSpacingEm > 0 ? `${a11y.wordSpacingEm}em` : undefined,
                                textAlign: a11y.forceLeftAlign ? ('left' as const) : undefined,
                              }}
                              className={`mt-1 ${readingFontClass} text-base text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]`}
                            >
                              {paragraph.text}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {activeCommentParagraphId === paragraph.id && (
                      <ParagraphCommentDrawer
                        bookId={chapterData.book.id}
                        chapterId={chapterData.chapter.id}
                        chapterNumber={chapterData.chapter.chapterNumber}
                        paragraphId={paragraph.id}
                        paragraphIndex={paragraph.index}
                        originalText={paragraph.text}
                        translatedText={translated?.translatedText}
                        existingComments={pageComments.filter(
                          (c) =>
                            c.paragraphId === paragraph.id ||
                            c.paragraphIndex === paragraph.index
                        )}
                        censorProfanity={censorProfanity}
                        onClose={() => setActiveCommentParagraphId(null)}
                        onCommentCreated={(created) =>
                          setPageComments((prev) => [created, ...prev])
                        }
                        onCommentUpdated={(updated) =>
                          setPageComments((prev) =>
                            prev.map((c) => (c.id === updated.id ? updated : c))
                          )
                        }
                      />
                    )}
                  </article>
                );
              })}
            </div>

            {/* Infinite Scroll Appended Chapters */}
            {readerConfig.layoutMode === 'infinite-scroll' && (
              <div className="mt-10 space-y-12" data-testid="infinite-scroll-stream">
                {appendedChapters.map((extraCh) => (
                  <section
                    key={extraCh.chapter.id}
                    className="border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-8"
                  >
                    <p className="text-xs font-code uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                      Chapter {extraCh.chapter.chapterNumber}
                    </p>
                    <h2
                      className={`mt-1 ${
                        a11y.dyslexiaFont !== 'default' ? readingFontClass : 'font-reading'
                      } text-2xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]`}
                    >
                      {extraCh.chapter.title}
                    </h2>
                    <div className={`mt-6 ${PARAGRAPH_SPACING_MAP[settings.paragraphSpacing]}`}>
                      {extraCh.chapter.paragraphs.map((p) => {
                        const tr = extraCh.translations[p.id] ?? translations[p.id];
                        return (
                          <article
                            key={p.id}
                            className={`rounded-xl p-2.5 mx-0 sm:-mx-2.5 transition-opacity ${
                              a11y.dimSurroundingParagraphs ? 'opacity-45 hover:opacity-100' : 'opacity-100'
                            }`}
                          >
                            {displayMode === 'side-by-side' ? (
                              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-8">
                                <p
                                  style={{
                                    fontSize: `${settings.fontSize}px`,
                                    lineHeight: settings.lineHeight,
                                  }}
                                  className={`${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]`}
                                >
                                  {p.text}
                                </p>
                                <p
                                  style={{
                                    fontSize: `${settings.fontSize}px`,
                                    lineHeight: settings.lineHeight,
                                  }}
                                  className={`${readingFontClass} border-t border-[#E5DFD3] dark:border-[#2D3139] pt-3 md:border-t-0 md:border-l md:pl-8 md:pt-0 text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]`}
                                >
                                  {tr?.translatedText ?? 'Preparing translation...'}
                                </p>
                              </div>
                            ) : (
                              <p
                                style={{
                                  fontSize: `${settings.fontSize}px`,
                                  lineHeight: settings.lineHeight,
                                }}
                                className={`${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]`}
                              >
                                {displayMode === 'original'
                                  ? p.text
                                  : tr?.translatedText ?? p.text}
                              </p>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {nextInfiniteChapterMeta && (
                  <div
                    ref={infiniteSentinelRef}
                    data-testid="infinite-scroll-sentinel"
                    className="flex flex-col items-center justify-center gap-2 border-t border-dashed border-[#D6CEBE] dark:border-[#3A3F4B] py-6 text-xs text-[#57534E] dark:text-[#A19E95]"
                  >
                    <span>
                      {loadingMoreInfinite
                        ? `Loading ${nextInfiniteChapterMeta.title}...`
                        : `Next in continuous flow: ${nextInfiniteChapterMeta.title}`}
                    </span>
                    <button
                      type="button"
                      disabled={loadingMoreInfinite}
                      onClick={() => void loadNextInfiniteChapter()}
                      className="rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FFFFFF] dark:bg-[#1A1C20] px-3 py-1.5 font-medium text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
                    >
                      {loadingMoreInfinite ? 'Appending Chapter...' : 'Load Next Chapter Now'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Bottom Chapter Footer Navigation */}
            <footer className="mt-10 sm:mt-12 flex flex-wrap items-center justify-between gap-2 sm:gap-3 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pt-5 sm:pt-6">
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => onSelectChapter(chapterData.book.id, prevChapter.id)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 sm:gap-2 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[110px] min-[375px]:max-w-[140px] sm:max-w-[180px]">{prevChapter.title}</span>
                </button>
              ) : (
                <span className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  Beginning of source
                </span>
              )}

              {onCompleteChapter && (
                <button
                  type="button"
                  data-testid="mark-chapter-complete-btn"
                  disabled={completingChapter}
                  onClick={() => void handleCompleteCurrentChapter(false)}
                  className={`min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border px-3 sm:px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                    isCurrentChapterCompleted
                      ? 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                      : 'border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {completingChapter
                      ? 'Saving...'
                      : isCurrentChapterCompleted
                        ? 'Chapter Completed'
                        : 'Mark Chapter Complete'}
                  </span>
                </button>
              )}

              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!isCurrentChapterCompleted) {
                      void handleCompleteCurrentChapter(true);
                    }
                    onSelectChapter(chapterData.book.id, nextChapter.id);
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white hover:opacity-90 cursor-pointer"
                >
                  <span className="truncate max-w-[110px] min-[375px]:max-w-[140px] sm:max-w-[180px]">{nextChapter.title}</span>
                  <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <span className="text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                  End of available chapters
                </span>
              )}
            </footer>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  document
                    .getElementById('reader-page-comments')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] hover:underline cursor-pointer"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jump to Page Comments &amp; Reviews ({pageComments.length})</span>
              </button>
            </div>

            <PageCommentsSection
              bookId={chapterData.book.id}
              chapterId={chapterData.chapter.id}
              chapterNumber={chapterData.chapter.chapterNumber}
              comments={pageComments}
              loading={pageCommentsLoading}
              censorProfanity={censorProfanity}
              onCommentCreated={(created) =>
                setPageComments((prev) => [created, ...prev])
              }
              onCommentUpdated={(updated) =>
                setPageComments((prev) =>
                  prev.map((c) => (c.id === updated.id ? updated : c))
                )
              }
            />
          </>
        )}
      </main>

      {/* Tabbed Reader Options Popup (separated from Glossary) */}
      <ReaderSettingsPopup
        isOpen={showReaderSettings}
        initialTab={popupTab}
        onClose={() => setShowReaderSettings(false)}
        bookTitle={chapterData?.book.title}
        percentComplete={chapterData?.book.progress.percentComplete ?? 0}
        books={books}
        activeBookId={activeBookId}
        activeChapterId={activeChapterId}
        chaptersMeta={chaptersMeta}
        prevChapter={prevChapter}
        nextChapter={nextChapter}
        displayMode={displayMode}
        targetLanguage={targetLanguage}
        style={style}
        settings={settings}
        chapterSourceUrl={chapterData?.chapter.sourceUrl || chapterData?.book.sourceUrl || null}
        recrawlQuota={recrawlQuota}
        paidTier={wallet?.paidTier ?? 'free'}
        unlimitedTokens={wallet?.unlimitedTokens ?? false}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((v) => !v)}
        onUpdateSettings={onUpdateSettings}
        onChangeDisplayMode={handleQuickDisplaySwitch}
        onChangeTargetLanguage={(nextLang) => {
          setTargetLanguage(nextLang);
          void onUpdateSettings({ preferredTranslationLanguage: nextLang });
        }}
        onChangeStyle={(nextStyle) => {
          setStyle(nextStyle);
          void onUpdateSettings({ translationStyle: nextStyle });
        }}
        onSelectChapter={onSelectChapter}
        onOpenChapterSidebar={() => setShowChapterSidebar(true)}
        onNavigate={onNavigate}
        onOpenImport={onOpenImport}
        onRecrawlPage={handleRecrawlPage}
        onRetranslate={handleRetranslate}
      />

      {/* Tap-and-Hold Floating Phrase Highlight Bar */}
      {phraseHighlightState && !activeGlossaryWord && (
        <div
          role="region"
          aria-label="Highlighted phrase controls"
          data-testid="phrase-highlight-bar"
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 w-[calc(100%-1rem)] max-w-lg rounded-xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 p-2.5 sm:p-3 shadow-2xl backdrop-blur-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
                Highlighted Phrase
              </div>
              <p className="mt-0.5 font-reading text-sm font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                “
                {extractHighlightedPhrase(
                  phraseHighlightState.segments,
                  phraseHighlightState.selection.startSegmentIndex,
                  phraseHighlightState.selection.endSegmentIndex
                )}
                ”
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPhraseHighlightState(null)}
              aria-label="Clear phrase highlight"
              className="rounded-md p-1 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#F3EFE8] sepia:hover:bg-[#EADFC6] dark:hover:bg-[#22252B] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setPhraseHighlightState((prev) =>
                    prev
                      ? {
                          ...prev,
                          selection: expandHighlightRange(
                            prev.selection,
                            'left',
                            prev.segments
                          ),
                        }
                      : prev
                  )
                }
                className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] cursor-pointer"
              >
                ← Extend
              </button>
              <button
                type="button"
                disabled={
                  normalizeHighlightRange(
                    phraseHighlightState.selection.startSegmentIndex,
                    phraseHighlightState.selection.endSegmentIndex
                  ).start ===
                  normalizeHighlightRange(
                    phraseHighlightState.selection.startSegmentIndex,
                    phraseHighlightState.selection.endSegmentIndex
                  ).end
                }
                onClick={() =>
                  setPhraseHighlightState((prev) =>
                    prev
                      ? {
                          ...prev,
                          selection: trimHighlightRange(
                            prev.selection,
                            'right',
                            prev.segments
                          ),
                        }
                      : prev
                  )
                }
                className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Shrink
              </button>
              <button
                type="button"
                onClick={() =>
                  setPhraseHighlightState((prev) =>
                    prev
                      ? {
                          ...prev,
                          selection: expandHighlightRange(
                            prev.selection,
                            'right',
                            prev.segments
                          ),
                        }
                      : prev
                  )
                }
                className="rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-2.5 py-1 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] cursor-pointer"
              >
                Extend →
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const phraseText = extractHighlightedPhrase(
                  phraseHighlightState.segments,
                  phraseHighlightState.selection.startSegmentIndex,
                  phraseHighlightState.selection.endSegmentIndex
                );
                if (!phraseText) return;
                setActiveGlossaryWord({
                  tokenText: phraseText,
                  matchedSourceTerm:
                    phraseHighlightState.selection.mode === 'original' ? phraseText : undefined,
                  originalParagraphText: phraseHighlightState.selection.originalParagraphText,
                  mode: phraseHighlightState.selection.mode,
                  anchorRect: phraseHighlightState.anchorRect,
                });
                setPhraseHighlightState(null);
              }}
              className="rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
            >
              Modify Phrase
            </button>
          </div>
        </div>
      )}

      {/* Word-Click & Phrase Glossary Popover (only opens on click or phrase highlight) */}
      {activeGlossaryWord && chapterData && (
        <HiddenGlossaryPopover
          target={activeGlossaryWord}
          bookId={chapterData.book.id}
          bookTitle={chapterData.book.title}
          sourceLanguage={chapterData.book.sourceLanguage}
          targetLanguage={targetLanguage}
          onClose={() => setActiveGlossaryWord(null)}
          onAppliedMeaning={async () => {
            await onGlossaryChanged();
            await loadChapter(chapterData.book.id, chapterData.chapter.id);
            setStatusToast('Alternative meaning saved and applied across your book.');
            window.setTimeout(() => setStatusToast(null), 3200);
          }}
        />
      )}

      {/* Hidden Slide-Out Chapter Navigation Sidebar */}
      {showChapterSidebar && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chapter navigation sidebar"
          data-testid="chapter-sidebar"
          onClick={() => setShowChapterSidebar(false)}
          className="fixed inset-0 z-40 flex bg-black/35 backdrop-blur-[1px]"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-[85vw] max-w-80 flex-col border-r border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#16181D] shadow-2xl pb-[env(safe-area-inset-bottom)]"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] p-4">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                  Chapters
                </p>
                <h2 className="mt-0.5 font-reading text-base font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] truncate">
                  {chapterData?.book.title ?? 'Library'}
                </h2>
                {chapterData && (
                  <p className="mt-0.5 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] truncate">
                    {chapterData.book.author}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowChapterSidebar(false)}
                aria-label="Close chapter sidebar"
                className="rounded-lg p-1.5 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#E5DFD3]/60 sepia:hover:bg-[#EADFC6] dark:hover:bg-[#22252B] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] px-4 py-3">
              <label htmlFor="sidebar-book-select" className="sr-only">
                Switch book
              </label>
              <select
                id="sidebar-book-select"
                value={activeBookId}
                onChange={(e) => {
                  const chosen = books.find((b) => b.id === e.target.value);
                  if (chosen) {
                    onSelectChapter(chosen.id, chosen.progress.chapterId);
                  }
                }}
                className="w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] focus:border-[#1E3A8A] focus:outline-none"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
            </div>

            <nav
              aria-label="Chapters in book"
              className="flex-1 overflow-y-auto divide-y divide-[#E5DFD3]/70 sepia:divide-[#DFD2B7]/70 dark:divide-[#2D3139]/70"
            >
              {chaptersMeta.map((ch) => {
                const isCurrent = ch.id === activeChapterId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      if (chapterData) {
                        onSelectChapter(chapterData.book.id, ch.id);
                      }
                      setShowChapterSidebar(false);
                    }}
                    aria-current={isCurrent ? 'location' : undefined}
                    className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors cursor-pointer ${
                      isCurrent
                        ? 'border-l-2 border-[#1E3A8A] sepia:border-[#78350F] dark:border-[#60A5FA] bg-[#1E3A8A]/10 sepia:bg-[#78350F]/10 dark:bg-[#2563EB]/15'
                        : 'hover:bg-[#FFFFFF]/70 sepia:hover:bg-[#FAF4E4]/70 dark:hover:bg-[#22252B]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums">
                        Chapter {ch.chapterNumber}
                      </div>
                      <div
                        className={`mt-0.5 text-xs font-medium leading-snug ${
                          isCurrent
                            ? 'text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]'
                            : 'text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]'
                        }`}
                      >
                        {ch.title}
                      </div>
                    </div>
                    <span className="text-[11px] text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] tabular-nums shrink-0">
                      {ch.wordCount}u
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center justify-between gap-2 border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] p-3">
              <button
                type="button"
                disabled={!prevChapter || !chapterData}
                onClick={() => {
                  if (prevChapter && chapterData) {
                    onSelectChapter(chapterData.book.id, prevChapter.id);
                    setShowChapterSidebar(false);
                  }
                }}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] px-3 py-1.5 text-xs font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={!nextChapter || !chapterData}
                onClick={() => {
                  if (nextChapter && chapterData) {
                    onSelectChapter(chapterData.book.id, nextChapter.id);
                    setShowChapterSidebar(false);
                  }
                }}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </aside>
        </div>
      )}
      {/* Docked Bottom Auto-Scroll Control Bar */}
      {settings.autoScrollSpeed !== 'off' && !phraseHighlightState && (
        <div
          role="region"
          aria-label="Auto-scroll playback controls"
          data-testid="autoscroll-control-bar"
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 -translate-x-1/2 w-[calc(100%-1rem)] sm:w-auto max-w-lg flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 px-2.5 sm:px-3.5 py-2 shadow-2xl backdrop-blur-sm text-xs"
        >
          <button
            type="button"
            onClick={() => setAutoScrollPaused((p) => !p)}
            data-testid="autoscroll-play-pause"
            className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-2.5 py-1.5 font-medium text-white cursor-pointer"
          >
            {autoScrollPaused ? (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] p-0.5">
            {(['slow', 'medium', 'fast'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => {
                  lastActiveAutoSpeedRef.current = sp;
                  setAutoScrollPaused(false);
                  void onUpdateSettings({ autoScrollSpeed: sp });
                }}
                className={`rounded px-2 py-1 capitalize font-medium cursor-pointer ${
                  settings.autoScrollSpeed === sp
                    ? 'bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] text-white'
                    : 'text-[#57534E] dark:text-[#A19E95]'
                }`}
              >
                {sp}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#57534E] dark:text-[#A19E95] cursor-pointer">
            <input
              type="checkbox"
              checked={autoAdvanceOnScrollEnd}
              onChange={(e) => setAutoAdvanceOnScrollEnd(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#D6CEBE]"
            />
            <span>Auto-next</span>
          </label>

          <button
            type="button"
            onClick={() => void onUpdateSettings({ autoScrollSpeed: 'off' })}
            aria-label="Turn off auto-scroll"
            className="rounded-lg p-1 text-[#57534E] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Web Speech API TTS Narration Bar */}
      {a11y.ttsEnabled && chapterData && !phraseHighlightState && (() => {
        const previewPara = chapterData.chapter.paragraphs[ttsParagraphIndex];
        const previewTr = previewPara ? translations[previewPara.id] : undefined;
        const captionText =
          activeTtsCaption ||
          (previewPara
            ? displayMode === 'original'
              ? previewPara.text
              : previewTr?.translatedText || previewPara.text
            : '');
        return (
          <div
            role="region"
            aria-label="Text-to-speech narration controls"
            data-testid="reader-tts-bar"
            onClick={(e) => e.stopPropagation()}
            className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] sm:bottom-4 left-1/2 z-30 -translate-x-1/2 flex flex-col gap-1 sm:gap-1.5 rounded-xl border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 dark:bg-[#1A1C20]/95 px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-xl backdrop-blur-sm text-xs w-[calc(100%-1rem)] sm:w-auto max-w-md"
          >
            {a11y.ttsCaptionsEnabled && captionText && (
              <p
                data-testid="reader-tts-caption"
                className="max-w-md rounded-lg bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-[11px] leading-snug text-[#1C1917] dark:text-[#ECEAE4] truncate sm:whitespace-normal sm:line-clamp-2"
              >
                {captionText}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1 font-medium text-[#1E3A8A] dark:text-[#93C5FD] whitespace-nowrap shrink-0">
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>§ {ttsParagraphIndex + 1}</span>
              </span>
              <button
                type="button"
                onClick={() => speakParagraphAt(Math.max(0, ttsParagraphIndex - 1))}
                aria-label="Previous narrated paragraph"
                className="inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] p-1.5 shrink-0 cursor-pointer"
              >
                <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleToggleTtsPlayPause}
                data-testid="tts-play-pause-btn"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1E3A8A] dark:bg-[#2563EB] px-2.5 py-1.5 font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                {ttsState === 'playing' ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{ttsState === 'paused' ? 'Resume' : 'Read Aloud'}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => speakParagraphAt(ttsParagraphIndex + 1)}
                aria-label="Next narrated paragraph"
                className="inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] p-1.5 shrink-0 cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={stopTts}
                aria-label="Stop narration"
                className="inline-flex items-center justify-center rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] p-1.5 shrink-0 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#57534E] dark:text-[#A19E95] shrink-0">
                <span className="sr-only">Narration volume</span>
                <input
                  type="range"
                  aria-label="Narration volume"
                  data-testid="reader-tts-volume-slider"
                  min={0}
                  max={1}
                  step={0.05}
                  value={a11y.ttsVolume ?? 1}
                  onChange={(e) =>
                    void onUpdateSettings({
                      accessibility: { ...a11y, ttsVolume: Number(e.target.value) },
                    })
                  }
                  className="w-16 accent-[#1E3A8A]"
                />
                <span className="font-code tabular-nums w-8 text-right">
                  {Math.round((a11y.ttsVolume ?? 1) * 100)}%
                </span>
              </label>

              <button
                type="button"
                aria-pressed={a11y.ttsCaptionsEnabled}
                onClick={() =>
                  void onUpdateSettings({
                    accessibility: { ...a11y, ttsCaptionsEnabled: !a11y.ttsCaptionsEnabled },
                  })
                }
                data-testid="reader-tts-captions-btn"
                className={`inline-flex items-center justify-center rounded-lg border px-2 py-1 text-[11px] font-medium shrink-0 cursor-pointer ${
                  a11y.ttsCaptionsEnabled
                    ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB]'
                    : 'border-[#E5DFD3] dark:border-[#2D3139] text-[#57534E] dark:text-[#A19E95]'
                }`}
              >
                CC
              </button>
            </div>
          </div>
        );
      })()}

      {/* Push-to-Talk Browser Voice Command Bar */}
      {a11y.voiceCommandsEnabled && !phraseHighlightState && (
        <div
          role="region"
          aria-label="Push-to-talk browser voice command bar"
          data-testid="reader-voice-command-bar"
          onClick={(e) => e.stopPropagation()}
          className={`fixed ${a11y.ttsEnabled ? 'bottom-[calc(10.25rem+env(safe-area-inset-bottom))] sm:bottom-28' : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]'} left-2 sm:left-4 z-30 flex items-center gap-1.5 rounded-xl border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 dark:bg-[#1A1C20]/95 px-2.5 py-1.5 shadow-lg text-xs w-[calc(100%-1rem)] sm:w-auto max-w-md`}
        >
          <button
            type="button"
            onClick={handleStartBrowserVoiceRecognition}
            data-testid="voice-ptt-btn"
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium text-white shrink-0 cursor-pointer ${
              voiceListening ? 'bg-red-600' : 'bg-[#1E3A8A] dark:bg-[#2563EB]'
            }`}
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{voiceListening ? 'Listening...' : 'Push-to-Talk'}</span>
          </button>
          <input
            type="text"
            value={voiceCommandInput}
            onChange={(e) => setVoiceCommandInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && voiceCommandInput.trim()) {
                e.preventDefault();
                executeVoiceTranscript(voiceCommandInput);
                setVoiceCommandInput('');
              }
            }}
            placeholder="Type command (e.g. next page)..."
            aria-label="Local voice command input"
            className="min-w-0 flex-1 sm:w-48 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 py-1 text-xs"
          />
        </div>
      )}

      {/* Gaze Edge Zone Subtle Visual Guides when Eye-Tracking Auto-Scroll is Active */}
      {a11y.eyeTrackingScroll.enabled &&
        !eyeScrollPaused &&
        !isPaginatedMode &&
        a11y.eyeTrackingScroll.showEdgeZonesGuide && (
          <>
            {a11y.eyeTrackingScroll.directionMode === 'bidirectional' && (
              <div
                aria-hidden="true"
                className={`pointer-events-none fixed top-12 inset-x-0 z-10 h-6 transition-opacity ${
                  eyeLiveZone === 'up-zone'
                    ? 'bg-gradient-to-b from-[#1E3A8A]/20 to-transparent opacity-100'
                    : 'bg-gradient-to-b from-[#1E3A8A]/5 to-transparent opacity-60'
                }`}
              />
            )}
            <div
              aria-hidden="true"
              className={`pointer-events-none fixed bottom-0 inset-x-0 z-10 h-8 transition-opacity ${
                eyeLiveZone === 'down-zone'
                  ? 'bg-gradient-to-t from-[#1E3A8A]/20 to-transparent opacity-100'
                  : 'bg-gradient-to-t from-[#1E3A8A]/5 to-transparent opacity-60'
              }`}
            />
          </>
        )}

      {/* Bottom-Left Floating Play/Pause Control for Eye-Tracked Auto-Scroll */}
      {a11y.eyeTrackingScroll.enabled && !phraseHighlightState && (
        <div
          data-testid="eye-scroll-fab"
          onClick={(e) => e.stopPropagation()}
          className={`fixed ${
            a11y.ttsEnabled && a11y.voiceCommandsEnabled
              ? 'bottom-[calc(14rem+env(safe-area-inset-bottom))] sm:bottom-44'
              : a11y.ttsEnabled
                ? 'bottom-[calc(10.25rem+env(safe-area-inset-bottom))] sm:bottom-28'
                : a11y.voiceCommandsEnabled
                  ? 'bottom-[calc(5rem+env(safe-area-inset-bottom))]'
                  : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
          } left-2.5 sm:left-6 z-30 flex items-center gap-1.5 max-w-[calc(100%-4.5rem)] rounded-full border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 dark:bg-[#1A1C20]/95 px-2.5 sm:px-3 py-1.5 shadow-xl backdrop-blur-sm text-xs`}
        >
          <button
            type="button"
            data-testid="eye-scroll-fab-toggle"
            aria-label={eyeScrollPaused ? 'Resume eye-tracked auto-scroll' : 'Pause eye-tracked auto-scroll'}
            onClick={() => {
              eyePointerYRatioRef.current = 0.5;
              eyeLastZoneRef.current = 'neutral';
              eyeHasPostResumeSampleRef.current = false;
              setEyeLiveZone('neutral');
              setEyeScrollPaused((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 font-medium text-[#1C1917] dark:text-[#ECEAE4] cursor-pointer"
          >
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1E3A8A] dark:bg-[#2563EB] text-white">
              {eyeScrollPaused ? (
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
            <Eye className="h-3.5 w-3.5 text-[#1E3A8A] dark:text-[#93C5FD]" aria-hidden="true" />
            <span>
              {eyeScrollPaused
                ? 'Resume Eye Scroll'
                : eyeLiveZone === 'up-zone'
                  ? 'Scrolling ↑'
                  : eyeLiveZone === 'down-zone'
                    ? 'Scrolling ↓'
                    : 'Eye Scroll Ready'}
            </span>
          </button>

          {effectiveEyeInputMode === 'camera-gaze' && !eyeScrollPaused && (
            <button
              type="button"
              onClick={() => {
                eyeCameraBaselineYRef.current = null;
                setStatusToast('Recalibrating neutral eye position...');
                window.setTimeout(() => setStatusToast(null), 1600);
              }}
              className="ml-1 rounded-full border border-[#E5DFD3] dark:border-[#2D3139] px-2 py-0.5 text-[11px] text-[#57534E] dark:text-[#A19E95] hover:border-[#1E3A8A] cursor-pointer"
            >
              Calibrate
            </button>
          )}
          {eyeCameraError && (
            <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-300 max-w-[140px] truncate" title={eyeCameraError}>
              {eyeCameraError}
            </span>
          )}
        </div>
      )}

      {/* Reading Magnifier Lens */}
      {a11y.magnifierEnabled && chapterData && !phraseHighlightState && (() => {
        const paragraphs = chapterData.chapter.paragraphs;
        const clampedIdx = Math.min(Math.max(0, focusedParagraphIndex), Math.max(0, paragraphs.length - 1));
        const activePara = paragraphs[clampedIdx];
        if (!activePara) return null;
        const tr = translations[activePara.id];
        const lensText =
          displayMode === 'original'
            ? activePara.text
            : tr?.translatedText || activePara.text;
        const zoomFactor = clampMagnifierScale(a11y.magnifierScale);
        const zoomedPx = Math.min(44, Math.max(18, Math.round(settings.fontSize * zoomFactor)));
        const hasBottomDock =
          a11y.ttsEnabled || settings.autoScrollSpeed !== 'off' || a11y.screenReaderStepBar;
        return (
          <section
            aria-label="Reading magnifier lens"
            data-testid="reader-magnifier-lens"
            onClick={(e) => e.stopPropagation()}
            className={`fixed ${
              hasBottomDock
                ? 'bottom-[calc(8.75rem+env(safe-area-inset-bottom))] sm:bottom-[7.5rem]'
                : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:bottom-[4.5rem]'
            } right-2 sm:right-6 z-30 w-[calc(100%-1rem)] sm:w-[26rem] max-w-md rounded-2xl border border-[#1E3A8A]/35 sepia:border-[#78350F]/40 dark:border-[#60A5FA]/40 bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 p-3 shadow-2xl backdrop-blur-sm`}
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139]">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Magnifier · § {clampedIdx + 1} · {zoomFactor.toFixed(2)}×</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateSettings({
                      accessibility: {
                        ...a11y,
                        magnifierScale: clampMagnifierScale(zoomFactor - 0.15),
                      },
                    })
                  }
                  aria-label="Decrease magnifier zoom"
                  className="min-h-[28px] min-w-[28px] rounded border border-[#E5DFD3] dark:border-[#2D3139] px-1.5 text-xs font-medium text-[#1C1917] dark:text-[#ECEAE4] cursor-pointer"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateSettings({
                      accessibility: {
                        ...a11y,
                        magnifierScale: clampMagnifierScale(zoomFactor + 0.15),
                      },
                    })
                  }
                  aria-label="Increase magnifier zoom"
                  className="min-h-[28px] min-w-[28px] rounded border border-[#E5DFD3] dark:border-[#2D3139] px-1.5 text-xs font-medium text-[#1C1917] dark:text-[#ECEAE4] cursor-pointer"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateSettings({
                      accessibility: { ...a11y, magnifierEnabled: false },
                    })
                  }
                  aria-label="Close magnifier lens"
                  className="min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded text-[#57534E] dark:text-[#A19E95] hover:bg-[#F3EFE8] dark:hover:bg-[#22252B] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <p
              dir={resolveEffectiveTextDirection(
                readerConfig.textDirection,
                chapterData.book.sourceLanguage
              )}
              style={{
                fontSize: `${zoomedPx}px`,
                lineHeight: 1.45,
                letterSpacing: a11y.letterSpacingEm > 0 ? `${a11y.letterSpacingEm}em` : undefined,
                wordSpacing: a11y.wordSpacingEm > 0 ? `${a11y.wordSpacingEm}em` : undefined,
                textAlign: a11y.forceLeftAlign ? ('left' as const) : undefined,
              }}
              className={`mt-2 max-h-44 overflow-y-auto pb-1 pr-1 ${readingFontClass} text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]`}
            >
              {lensText}
            </p>
          </section>
        );
      })()}

      {/* Screen-Reader & Braille Paragraph Step Bar */}
      {a11y.screenReaderStepBar && chapterData && !phraseHighlightState && (() => {
        const paragraphs = chapterData.chapter.paragraphs;
        const totalParagraphs = paragraphs.length;
        const activeIdx = Math.min(Math.max(0, focusedParagraphIndex), Math.max(0, totalParagraphs - 1));
        const jumpToParagraph = (delta: -1 | 0 | 1) => {
          if (totalParagraphs === 0) return;
          const nextIdx =
            delta === 0
              ? activeIdx
              : resolveParagraphStepIndex({
                  currentIndex: activeIdx,
                  delta,
                  totalParagraphs,
                });
          focusParagraphByIndex(nextIdx);
          const p = paragraphs[nextIdx];
          if (p) {
            const tr = translations[p.id];
            const spoken =
              displayMode === 'original' ? p.text : tr?.translatedText || p.text;
            setLiveAnnouncement(`Paragraph ${nextIdx + 1} of ${totalParagraphs}: ${spoken}`);
          }
          if (isPaginatedMode && spreadPages.length > 0) {
            const pageIdx = findPageIndexForParagraph(spreadPages, nextIdx);
            if (pageIdx >= 0) setCurrentSpreadPage(pageIdx);
          } else {
            window.requestAnimationFrame(() => {
              const targetNode = document.querySelector<HTMLElement>(
                `[data-paragraph-index="${nextIdx}"]`
              );
              targetNode?.scrollIntoView({
                behavior: a11y.reducedMotion || settings.scrollBehavior === 'instant' ? 'auto' : 'smooth',
                block: 'nearest',
              });
              if (a11yRef.current.readingRulerEnabled && targetNode) {
                window.setTimeout(() => {
                  const rect = targetNode.getBoundingClientRect();
                  setRulerTopPx(
                    computeReadingRulerTopPx({
                      elementTop: rect.top,
                      elementHeight: rect.height,
                      rulerHeightPx: a11yRef.current.readingRulerHeightPx,
                      viewportHeight: window.innerHeight,
                    })
                  );
                }, 140);
              }
            });
          }
        };

        return (
          <nav
            aria-label="Paragraph step navigation"
            data-testid="reader-sr-step-bar"
            onClick={(e) => e.stopPropagation()}
            className={`fixed ${
              a11y.ttsEnabled || settings.autoScrollSpeed !== 'off'
                ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:bottom-20'
                : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))] sm:bottom-4'
            } left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 sm:gap-1.5 rounded-xl border border-[#D6CEBE] dark:border-[#3A3F4B] bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 px-2 sm:px-2.5 py-1.5 shadow-xl backdrop-blur-sm text-[11px] sm:text-xs text-[#1C1917] dark:text-[#ECEAE4] max-w-[calc(100%-1rem)]`}
          >
            <button
              type="button"
              disabled={activeIdx <= 0}
              onClick={() => jumpToParagraph(-1)}
              data-testid="sr-step-prev-btn"
              className="min-h-[36px] inline-flex items-center gap-0.5 sm:gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 sm:px-2.5 py-1 font-medium text-[#1C1917] dark:text-[#ECEAE4] whitespace-nowrap disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Prev §</span>
            </button>
            <span className="font-code tabular-nums px-1 sm:px-1.5 text-[#57534E] dark:text-[#A19E95] whitespace-nowrap">
              § {activeIdx + 1} / {Math.max(1, totalParagraphs)}
            </span>
            <button
              type="button"
              disabled={activeIdx >= totalParagraphs - 1}
              onClick={() => jumpToParagraph(1)}
              data-testid="sr-step-next-btn"
              className="min-h-[36px] inline-flex items-center gap-0.5 sm:gap-1 rounded-lg border border-[#E5DFD3] dark:border-[#2D3139] bg-[#FAF8F5] dark:bg-[#121316] px-2 sm:px-2.5 py-1 font-medium text-[#1C1917] dark:text-[#ECEAE4] whitespace-nowrap disabled:opacity-40 cursor-pointer"
            >
              <span>Next §</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => jumpToParagraph(0)}
              data-testid="sr-step-announce-btn"
              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-2 sm:px-2.5 py-1 font-medium text-white cursor-pointer whitespace-nowrap"
            >
              Announce §
            </button>
          </nav>
        );
      })()}

      {statusToast && !showReaderSettings && (
        <div
          role="status"
          data-testid="reader-status-toast"
          className="fixed top-16 left-1/2 z-40 -translate-x-1/2 w-auto max-w-xs rounded-lg border border-[#1E3A8A]/30 sepia:border-[#78350F]/35 dark:border-[#60A5FA]/40 bg-[#FFFFFF]/95 sepia:bg-[#FAF4E4]/95 dark:bg-[#1A1C20]/95 px-3.5 py-2 text-center text-xs font-medium text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] shadow-lg backdrop-blur-sm"
        >
          {statusToast}
        </div>
      )}
      <GlobalSourcesModal
        isOpen={showGlobalSourcesModal}
        onClose={() => setShowGlobalSourcesModal(false)}
      />
    </div>
  );
}
